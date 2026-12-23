import { toast } from 'sonner';
import { t } from '@lingui/macro';
import { useAuthStore } from '@/features/auth/store/authStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';

// Row-level security answers a person who is no longer in the workspace with
// empty lists and no error, which looks exactly like a workspace without tasks.

/** Whether the planner shows anything a sync could clear. */
export const hasPlannerRows = () => {
  const { tasks, milestones } = usePlannerStore.getState();
  return tasks.length > 0 || milestones.length > 0;
};

/** Whether nothing stays on screen once these tasks and milestones are gone. */
export const wouldEmptyPlanner = (removedIds: string[]) => {
  const { tasks, milestones } = usePlannerStore.getState();
  const isRemoved = (row: { id: string }) => removedIds.includes(row.id);
  return hasPlannerRows() && tasks.every(isRemoved) && milestones.every(isRemoved);
};

/**
 * Asks whether the person is still in the workspace. If not, another one opens,
 * and they are told which one they lost.
 */
const checkMembership = async (workspaceId: string) => {
  const access = await useAuthStore.getState().confirmWorkspaceAccess(workspaceId);
  if (access.status === 'removed' && access.lostWorkspaceName) {
    const { lostWorkspaceName } = access;
    toast(t`You are no longer in the workspace "${lostWorkspaceName}"`, {
      // One message even if two syncs waited for the same answer.
      id: `workspace-lost-${workspaceId}`,
      duration: 10_000,
    });
  }
  return access.status;
};

/**
 * What empty lists mean:
 * - 'removed': the person is not in the workspace any more, another one is open;
 * - 'unknown': there was no definite answer;
 * - 'reread': they are a member, but the screen shows rows. The lists came before
 *   that answer, perhaps while the session was away, so read them once more;
 * - 'empty': the workspace really has nothing here.
 */
export const judgeEmptyLists = async (workspaceId: string, askedAlready: boolean) => {
  if (askedAlready) return 'empty';
  const access = await checkMembership(workspaceId);
  if (access !== 'member') return access;
  return hasPlannerRows() ? 'reread' : 'empty';
};
