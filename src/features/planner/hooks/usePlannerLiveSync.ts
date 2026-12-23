import { useEffect, useRef } from 'react';
import { usePlannerStore } from '@/features/planner/store/plannerStore';
import {
  mapMilestoneRow,
  mapTimeOffRow,
  type LoadedTaskWindow,
} from '@/features/planner/store/plannerStore.helpers';
import { fetchBoardTaskIds, fetchTaskDeltaSince } from '@/infrastructure/tasks/boardTasksRepository';
import {
  fetchMilestoneRowsByIds,
  fetchPlannerChanges,
  fetchTasksByIds,
  fetchTimeOffRowsInWindow,
} from '@/infrastructure/planner/plannerLiveRepository';
import { openPlannerLiveChannel } from '@/infrastructure/planner/plannerLiveChannel';
import { showConnectionLostToast, showConnectionRestoredToast } from '@/features/planner/lib/syncStatusToasts';
import { hasPlannerRows, judgeEmptyLists, wouldEmptyPlanner } from '@/features/planner/lib/emptyWorkspace';
import { createFallbackBackoff } from '@/shared/domain/syncBackoff';
import { listenForTabReturn } from '@/shared/lib/tabReturn';
import { takeFromSet } from '@/shared/lib/takeFromSet';
import { createTimeoutSlot } from '@/shared/lib/timeoutSlot';
import {
  findStaleTaskIds,
  isTaskInBoardScope,
  isTaskInLoadScopes,
  isTaskInWindow,
  type TaskLoadScopes,
} from '@/shared/domain/taskLoadScopes';

const EVENT_FLUSH_MS = 320;
const EVENT_BATCH_SIZE = 120;
const INTERACTION_RETRY_MS = 220;
const INITIAL_RECONCILE_DELAY_MS = 15_000;
// One return to the tab fires focus, pageshow and visibilitychange together.
const FOCUS_RECONCILE_COALESCE_MS = 2_000;
// While the channel is healthy realtime already delivers changes, so quick
// switching between tabs doesn't need a full reconcile every time.
const FOCUS_RECONCILE_MIN_INTERVAL_MS = 60_000;

export const usePlannerLiveSync = (
  workspaceId: string | null,
  loadedRange: LoadedTaskWindow | null,
) => {
  const upsertTasks = usePlannerStore((state) => state.upsertTasks);
  const removeTasksByIds = usePlannerStore((state) => state.removeTasksByIds);
  const upsertMilestones = usePlannerStore((state) => state.upsertMilestones);
  const removeMilestonesByIds = usePlannerStore((state) => state.removeMilestonesByIds);
  const refreshTaskCommentCounts = usePlannerStore((state) => state.refreshTaskCommentCounts);

  const lastTaskSyncAtRef = useRef<string | null>(null);
  const lastMilestoneSyncAtRef = useRef<string | null>(null);
  const lastTaskCommentSyncAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (!workspaceId || !loadedRange || loadedRange.workspaceId !== workspaceId) {
      lastTaskSyncAtRef.current = null;
      lastMilestoneSyncAtRef.current = null;
      lastTaskCommentSyncAtRef.current = null;
      return;
    }

    let active = true;
    let lifecycleEpoch = 0;
    const pendingTaskUpserts = new Set<string>();
    const pendingMilestoneUpserts = new Set<string>();
    const pendingTaskCommentCountRefreshes = new Set<string>();
    const flushTimer = createTimeoutSlot();
    const fallbackTimer = createTimeoutSlot();
    const initialReconcileTimer = createTimeoutSlot();
    const disconnectTimer = createTimeoutSlot();
    const timeOffRefreshTimer = createTimeoutSlot();
    let syncInFlight = false;
    let flushRequested = false;
    let reconcileRequested = false;
    const fallbackBackoff = createFallbackBackoff();
    let channelHealthy = true;
    let hasSubscribedOnce = false;
    let channelEpoch = 0;
    let reconnectInFlight = false;
    let lastReconnectAttemptAt = 0;
    let lastFocusReconcileAt = 0;
    // The window was just loaded, which counts as a fresh reconcile.
    let lastReconcileCompletedAt = Date.now();
    // This window is known to be really empty, so that it is asked about once.
    let knownEmpty = false;
    const rangeRef: LoadedTaskWindow = loadedRange;
    const workspaceRef = workspaceId;
    // The window is fixed for this subscription's lifetime (a new window
    // re-runs the effect); the board scope is read live, so toggling the board
    // does not tear down the channel.
    const currentScopes = (): TaskLoadScopes => {
      const board = usePlannerStore.getState().boardScope;
      return {
        window: rangeRef,
        board: board && board.workspaceId === workspaceRef ? board : null,
      };
    };

    lastTaskSyncAtRef.current ??= new Date().toISOString();
    lastMilestoneSyncAtRef.current ??= new Date().toISOString();
    lastTaskCommentSyncAtRef.current ??= new Date().toISOString();

    const isLifecycleActive = (epoch: number) => active && epoch === lifecycleEpoch;

    const canRunReconcileNow = () => (
      typeof document === 'undefined' || !document.hidden
    );

    const retryReconcileLater = () => {
      fallbackBackoff.grow();
      if (channelHealthy || !active || typeof window === 'undefined' || !canRunReconcileNow()) return;
      fallbackTimer.set(() => {
        reconcileRequested = true;
        void runSyncRunner();
      }, fallbackBackoff.delayMs());
    };

    const runSyncRunner = async () => {
      if (!active || syncInFlight) return;
      syncInFlight = true;
      // "Still a member" holds for the lists read right after that answer.
      let memberConfirmed = false;
      try {
        while (active) {
          const shouldRunFlush = flushRequested;
          const shouldRunReconcile = reconcileRequested && canRunReconcileNow();
          if (!shouldRunFlush && !shouldRunReconcile) {
            break;
          }

          if (shouldRunFlush) {
            flushRequested = false;
            const interactionUntil = usePlannerStore.getState().timelineInteractingUntil;
            const shouldDeferUpserts = (
              Date.now() < interactionUntil
              && (pendingTaskUpserts.size > 0 || pendingMilestoneUpserts.size > 0)
            );

            if (shouldDeferUpserts) {
              scheduleFlush(INTERACTION_RETRY_MS);
            } else {
              const taskUpsertIds = takeFromSet(pendingTaskUpserts, EVENT_BATCH_SIZE);
              if (taskUpsertIds.length > 0) {
                const taskQueryEpoch = lifecycleEpoch;
                const tasksRes = await fetchTasksByIds(workspaceRef, taskUpsertIds);

                if (!isLifecycleActive(taskQueryEpoch)) {
                  break;
                }

                if ('error' in tasksRes) {
                  console.error(tasksRes.error);
                  taskUpsertIds.forEach((id) => pendingTaskUpserts.add(id));
                  reconcileRequested = true;
                } else {
                  const scopes = currentScopes();
                  const scopedById = new Map(
                    tasksRes.data
                      .filter((task) => isTaskInLoadScopes(task, scopes))
                      .map((task) => [task.id, task]),
                  );
                  if (scopedById.size > 0) {
                    upsertTasks(Array.from(scopedById.values()));
                    scopedById.forEach((_task, id) => pendingTaskCommentCountRefreshes.add(id));
                  }
                  // Missing (deleted or no longer visible) or outside every scope.
                  const removeIds = taskUpsertIds.filter((id) => !scopedById.has(id));
                  if (tasksRes.data.length === 0 && wouldEmptyPlanner(removeIds)) {
                    // Left to the reconcile: it asks first whether the person is still here.
                    reconcileRequested = true;
                  } else if (removeIds.length > 0) {
                    removeTasksByIds(removeIds);
                  }
                }
              }

              const milestoneUpsertIds = takeFromSet(pendingMilestoneUpserts, EVENT_BATCH_SIZE);
              if (milestoneUpsertIds.length > 0) {
                const milestoneQueryEpoch = lifecycleEpoch;
                const milestonesRes = await fetchMilestoneRowsByIds(workspaceRef, milestoneUpsertIds);

                if (!isLifecycleActive(milestoneQueryEpoch)) {
                  break;
                }

                if ('error' in milestonesRes) {
                  console.error(milestonesRes.error);
                  milestoneUpsertIds.forEach((id) => pendingMilestoneUpserts.add(id));
                  reconcileRequested = true;
                } else {
                  const rows = milestonesRes.data;
                  const returnedIds = new Set(rows.map((row) => row.id));
                  if (rows.length > 0) {
                    upsertMilestones(rows.map(mapMilestoneRow));
                  }
                  // Milestones are not windowed by date (unlike tasks), so a
                  // row missing from the response means it was deleted.
                  const removeIds = milestoneUpsertIds.filter((id) => !returnedIds.has(id));
                  if (rows.length === 0 && wouldEmptyPlanner(removeIds)) {
                    reconcileRequested = true;
                  } else if (removeIds.length > 0) {
                    removeMilestonesByIds(removeIds);
                  }
                }
              }

              const taskCommentRefreshIds = takeFromSet(
                pendingTaskCommentCountRefreshes,
                EVENT_BATCH_SIZE,
              );
              if (taskCommentRefreshIds.length > 0) {
                const taskCommentRefreshEpoch = lifecycleEpoch;
                const refreshResult = await refreshTaskCommentCounts(workspaceRef, taskCommentRefreshIds);
                if (!isLifecycleActive(taskCommentRefreshEpoch)) {
                  break;
                }
                if (refreshResult.error) {
                  taskCommentRefreshIds.forEach((taskId) => pendingTaskCommentCountRefreshes.add(taskId));
                  reconcileRequested = true;
                }
              }

              if (
                active
                && typeof window !== 'undefined'
                && (
                  pendingTaskUpserts.size > 0
                  || pendingMilestoneUpserts.size > 0
                  || pendingTaskCommentCountRefreshes.size > 0
                )
              ) {
                scheduleFlush(80);
              }
            }
          }

          if (reconcileRequested) {
            if (!canRunReconcileNow()) {
              break;
            }
            reconcileRequested = false;
            const askedAlready = memberConfirmed;
            memberConfirmed = false;

            const reconcileEpoch = lifecycleEpoch;
            const reconcileScopes = currentScopes();
            const reconcileBoard = reconcileScopes.board;
            const nowIso = new Date().toISOString();
            const taskSince = lastTaskSyncAtRef.current ?? nowIso;
            const milestoneSince = lastMilestoneSyncAtRef.current ?? nowIso;
            const taskCommentSince = lastTaskCommentSyncAtRef.current ?? nowIso;

            const changesRes = await fetchPlannerChanges(workspaceRef, rangeRef, {
              tasks: taskSince,
              milestones: milestoneSince,
              comments: taskCommentSince,
            });
            // The board has no date window: its delta and id list are
            // workspace-wide. Only fetched while a board scope is claimed.
            const [boardDeltaRes, boardIdsRes] = reconcileBoard
              ? await Promise.all([
                fetchTaskDeltaSince(workspaceRef, taskSince),
                fetchBoardTaskIds(reconcileBoard),
              ])
              : [null, null];

            if (!isLifecycleActive(reconcileEpoch)) {
              break;
            }

            const boardError = (boardDeltaRes && 'error' in boardDeltaRes ? boardDeltaRes.error : null)
              ?? (boardIdsRes && 'error' in boardIdsRes ? boardIdsRes.error : null);
            if ('error' in changesRes || boardError) {
              console.error('error' in changesRes ? changesRes.error : boardError);
              retryReconcileLater();
              continue;
            }

            const {
              changedTasks,
              changedMilestones,
              windowTaskIds,
              milestoneIds,
              commentedTaskIds,
            } = changesRes.data;

            const boardTaskIds = boardIdsRes && 'data' in boardIdsRes ? boardIdsRes.data : [];
            if (windowTaskIds.length > 0 || milestoneIds.length > 0 || boardTaskIds.length > 0) {
              knownEmpty = false;
            } else if (!knownEmpty || hasPlannerRows()) {
              // Someone taken out of the workspace gets the same empty answer:
              // ask before clearing the screen.
              const verdict = await judgeEmptyLists(workspaceRef, askedAlready);
              if (!isLifecycleActive(reconcileEpoch) || verdict === 'removed') {
                break;
              }
              if (verdict === 'reread') {
                memberConfirmed = true;
                reconcileRequested = true;
                continue;
              }
              if (verdict === 'unknown' && hasPlannerRows()) {
                retryReconcileLater();
                continue;
              }
              knownEmpty = verdict === 'empty';
            }

            const boardDeltaTasks = boardDeltaRes && 'data' in boardDeltaRes && reconcileBoard
              ? boardDeltaRes.data.filter((task) => isTaskInBoardScope(task, reconcileBoard))
              : [];
            if (changedTasks.length > 0 || boardDeltaTasks.length > 0) {
              upsertTasks([...changedTasks, ...boardDeltaTasks]);
            }
            if (changedMilestones.length > 0) {
              upsertMilestones(changedMilestones.map(mapMilestoneRow));
            }

            const staleTaskIds = findStaleTaskIds(
              usePlannerStore.getState().tasks,
              rangeRef,
              reconcileBoard,
              new Set(windowTaskIds),
              new Set(boardTaskIds),
            );
            if (staleTaskIds.length > 0) {
              removeTasksByIds(staleTaskIds);
            }

            // The id list above is the full workspace set (milestones are not
            // windowed), so any local milestone missing from it was deleted.
            const remoteMilestoneIds = new Set(milestoneIds);
            const staleMilestoneIds = usePlannerStore.getState().milestones
              .filter((milestone) => !remoteMilestoneIds.has(milestone.id))
              .map((milestone) => milestone.id);
            if (staleMilestoneIds.length > 0) {
              removeMilestonesByIds(staleMilestoneIds);
            }

            const taskCommentRefreshIds = new Set(commentedTaskIds);
            changedTasks.forEach((task) => {
              if (isTaskInWindow(task, rangeRef)) {
                taskCommentRefreshIds.add(task.id);
              }
            });
            boardDeltaTasks.forEach((task) => taskCommentRefreshIds.add(task.id));
            if (taskCommentRefreshIds.size > 0) {
              const taskCommentRefreshEpoch = lifecycleEpoch;
              const refreshResult = await refreshTaskCommentCounts(workspaceRef, Array.from(taskCommentRefreshIds));
              if (!isLifecycleActive(taskCommentRefreshEpoch)) {
                break;
              }
              if (refreshResult.error) {
                fallbackBackoff.grow();
                continue;
              }
            }

            lastTaskSyncAtRef.current = nowIso;
            lastMilestoneSyncAtRef.current = nowIso;
            lastTaskCommentSyncAtRef.current = nowIso;
            lastReconcileCompletedAt = Date.now();
            fallbackBackoff.reset();
          }
        }
      } finally {
        syncInFlight = false;
        if (active && (flushRequested || (reconcileRequested && canRunReconcileNow()))) {
          void runSyncRunner();
        }
      }
    };

    const scheduleFlush = (delayMs = EVENT_FLUSH_MS) => {
      if (!active || typeof window === 'undefined') return;
      flushTimer.set(() => {
        flushRequested = true;
        void runSyncRunner();
      }, delayMs);
    };

    const requestReconcile = (_reason: 'focus' | 'fallback' | 'resubscribe' | 'channel' | 'emptied') => {
      if (!active) return;
      reconcileRequested = true;
      // Events missed while disconnected are invisible to the time-off channel,
      // so a reconcile refetches its window too.
      void refreshTimeOff();
      void runSyncRunner();
    };

    const scheduleFallbackPoll = () => {
      if (!active || typeof window === 'undefined') return;
      if (channelHealthy) return;
      if (!canRunReconcileNow()) return;
      fallbackTimer.set(() => requestReconcile('fallback'), fallbackBackoff.delayMs());
    };

    // A deleted workspace takes its rows away one by one, each a plain delete:
    // the last one is the moment to ask whether the workspace is still there.
    const removeDeletedRow = (id: string, removeByIds: (ids: string[]) => void) => {
      const isLastRow = wouldEmptyPlanner([id]);
      removeByIds([id]);
      if (!isLastRow) return;
      knownEmpty = false;
      requestReconcile('emptied');
    };

    const queueTaskUpsert = (id: string) => {
      pendingTaskUpserts.add(id);
      scheduleFlush();
    };

    const queueTaskDelete = (id: string) => {
      pendingTaskUpserts.delete(id);
      removeDeletedRow(id, removeTasksByIds);
    };

    const queueMilestoneUpsert = (id: string) => {
      pendingMilestoneUpserts.add(id);
      scheduleFlush();
    };

    const queueMilestoneDelete = (id: string) => {
      pendingMilestoneUpserts.delete(id);
      removeDeletedRow(id, removeMilestonesByIds);
    };

    // time_off is sparse (a handful of rows per workspace), so a realtime event
    // just refetches the loaded window instead of the per-id reconcile the tasks
    // pipeline needs. Debounced so a burst of edits costs one request.
    const refreshTimeOff = async () => {
      if (!active) return;
      // rangeRef is the window this effect was built for — the same source the
      // task pipeline uses, and unlike store.loadedRange it is guaranteed to be
      // in sync with workspaceRef for the lifetime of this subscription.
      const timeOffRes = await fetchTimeOffRowsInWindow(workspaceRef, rangeRef);
      if (!active) return;
      if ('error' in timeOffRes) {
        console.error(timeOffRes.error);
        return;
      }
      usePlannerStore.getState().setTimeOff(timeOffRes.data.map(mapTimeOffRow));
    };

    const queueTimeOffRefresh = () => {
      if (!active || typeof window === 'undefined') return;
      timeOffRefreshTimer.set(() => {
        void refreshTimeOff();
      }, EVENT_FLUSH_MS);
    };

    const queueTaskCommentCountRefresh = (taskId: string) => {
      pendingTaskCommentCountRefreshes.add(taskId);
      scheduleFlush();
    };

    const handleChannelStatus = (status: string, epoch: number) => {
      if (!active || epoch !== channelEpoch) return;
      if (status === 'SUBSCRIBED') {
        if (disconnectTimer.pending) {
          disconnectTimer.clear();
        } else if (!channelHealthy) {
          showConnectionRestoredToast();
        }
        channelHealthy = true;
        usePlannerStore.getState().setSyncHealthy(true);
        fallbackBackoff.reset();
        fallbackTimer.clear();
        if (!hasSubscribedOnce) {
          hasSubscribedOnce = true;
          if (typeof window === 'undefined') {
            requestReconcile('resubscribe');
            return;
          }
          initialReconcileTimer.set(() => requestReconcile('resubscribe'), INITIAL_RECONCILE_DELAY_MS);
          return;
        }
        requestReconcile('resubscribe');
        return;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelHealthy = false;
        usePlannerStore.getState().setSyncHealthy(false);
        if (!disconnectTimer.pending) {
          disconnectTimer.set(showConnectionLostToast, 5000);
        }
        initialReconcileTimer.clear();
        fallbackBackoff.grow();
        requestReconcile('channel');
        scheduleFallbackPoll();
      }
    };

    const buildChannel = () => {
      const epoch = channelEpoch;
      return openPlannerLiveChannel(workspaceRef, {
        onTaskCommentChange: (taskId) => {
          if (!active) return;
          queueTaskCommentCountRefresh(taskId);
        },
        onTaskChange: ({ id, deleted }) => {
          if (!active) return;
          if (deleted) queueTaskDelete(id);
          else queueTaskUpsert(id);
        },
        onMilestoneChange: ({ id, deleted }) => {
          if (!active) return;
          if (deleted) queueMilestoneDelete(id);
          else queueMilestoneUpsert(id);
        },
        // Absences are few: a change refetches the window.
        onTimeOffChange: () => {
          if (!active) return;
          queueTimeOffRefresh();
        },
        onStatus: (status) => handleChannelStatus(status, epoch),
      });
    };

    let closeChannel = buildChannel();

    // When the tab regains focus or the network comes back, the realtime
    // client's internal reconnect/heartbeat timers may still be on a long
    // (background-throttled) backoff, leaving the "Нет соединения" banner
    // stuck until a manual reload. Tearing the channel down and rebuilding it
    // forces an immediate fresh JOIN — the same recovery a reload would do —
    // after which the SUBSCRIBED handler clears the banner.
    const forceReconnectChannel = async () => {
      if (!active || reconnectInFlight || channelHealthy) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastReconnectAttemptAt < 4000) return;
      lastReconnectAttemptAt = now;
      reconnectInFlight = true;
      const closeStaleChannel = closeChannel;
      channelEpoch += 1;
      try {
        await closeStaleChannel();
      } catch (error) {
        console.error(error);
      } finally {
        reconnectInFlight = false;
      }
      if (!active) return;
      closeChannel = buildChannel();
    };

    const handleVisibilityOrFocus = () => {
      if (!canRunReconcileNow()) return;
      const now = Date.now();
      if (now - lastFocusReconcileAt < FOCUS_RECONCILE_COALESCE_MS) return;
      if (channelHealthy && now - lastReconcileCompletedAt < FOCUS_RECONCILE_MIN_INTERVAL_MS) return;
      lastFocusReconcileAt = now;
      requestReconcile('focus');
      if (!channelHealthy) {
        void forceReconnectChannel();
        scheduleFallbackPoll();
      }
    };

    const handleOnline = () => {
      if (!channelHealthy) {
        void forceReconnectChannel();
      }
      if (canRunReconcileNow()) {
        requestReconcile('focus');
      }
    };

    const stopListeningForTabReturn = listenForTabReturn(handleVisibilityOrFocus);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
    }

    return () => {
      active = false;
      lifecycleEpoch += 1;
      flushTimer.clear();
      fallbackTimer.clear();
      initialReconcileTimer.clear();
      disconnectTimer.clear();
      stopListeningForTabReturn();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
      void closeChannel();
    };
  }, [
    loadedRange,
    removeMilestonesByIds,
    refreshTaskCommentCounts,
    removeTasksByIds,
    upsertMilestones,
    upsertTasks,
    workspaceId,
  ]);
};
