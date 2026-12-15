import { supabase } from '@/shared/lib/supabaseClient';
import { parseInvokeError } from '@/shared/lib/parseInvokeError';
import { invokeFunction } from '@/shared/lib/invokeFunction';
import { invokeInviteFunction } from '@/infrastructure/auth/functionsGateway';
import { INVITE_ACTIONS } from '@/shared/contracts/actions';
import type { WorkspaceRole } from '@/features/auth/store/authStore';

export type PendingInvite = {
  token: string;
  workspaceId: string;
  workspaceName: string;
  role: WorkspaceRole;
  inviterDisplayName: string | null;
  inviterEmail: string | null;
};

export type SentInviteSummary = {
  token: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  status: 'pending' | 'accepted' | 'declined' | 'canceled' | 'expired';
  respondedAt: string | null;
};

export type TaskNotification = {
  id: string;
  type:
    | 'task_assigned' | 'comment_mention' | 'task_updated' | 'task_reminder'
    | 'export_ready' | 'export_failed'
    | 'project_milestone_added' | 'project_milestone_moved' | 'project_note_added' | 'project_contacts_changed';
  // Null for account-level notifications (data export lifecycle).
  workspaceId: string | null;
  workspaceName: string;
  actorUserId: string | null;
  actorDisplayName: string | null;
  actorEmail: string | null;
  taskId: string | null;
  taskTitle: string;
  taskStartDate: string | null;
  taskExists: boolean;
  // Notices about a followed project: the project they point at. For a new
  // milestone, taskTitle and taskStartDate carry the milestone's title and date.
  projectId?: string | null;
  projectName?: string | null;
  projectExists?: boolean;
  commentId: string | null;
  commentPreview: string | null;
  createdAt: string;
  readAt: string | null;
};

// 'deadline_approaching' is intentionally absent: deadline reminders were retired,
// and any leftover row of that type is dropped here instead of being rendered.
const NOTIFICATION_TYPES: ReadonlySet<TaskNotification['type']> = new Set([
  'task_assigned',
  'comment_mention',
  'task_updated',
  'task_reminder',
  'export_ready',
  'export_failed',
  'project_milestone_added',
  'project_milestone_moved',
  'project_note_added',
  'project_contacts_changed',
]);

export const isExportNotification = (notification: Pick<TaskNotification, 'type'>) => (
  notification.type === 'export_ready' || notification.type === 'export_failed'
);

export const isProjectNotification = (notification: Pick<TaskNotification, 'type'>) => (
  notification.type === 'project_milestone_added'
  || notification.type === 'project_milestone_moved'
  || notification.type === 'project_note_added'
  || notification.type === 'project_contacts_changed'
);

const isPendingInvite = (value: unknown): value is PendingInvite => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PendingInvite>;
  return (
    typeof candidate.token === 'string'
    && typeof candidate.workspaceId === 'string'
    && typeof candidate.workspaceName === 'string'
    && typeof candidate.role === 'string'
  );
};

const parsePendingInvites = (value: unknown): PendingInvite[] => {
  if (!Array.isArray(value)) return [];
  return value.filter(isPendingInvite);
};

const isSentInviteSummary = (value: unknown): value is SentInviteSummary => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SentInviteSummary>;
  return (
    typeof candidate.token === 'string'
    && typeof candidate.workspaceId === 'string'
    && typeof candidate.workspaceName === 'string'
    && typeof candidate.email === 'string'
    && typeof candidate.status === 'string'
  );
};

const parseSentInvites = (value: unknown): SentInviteSummary[] => {
  if (!Array.isArray(value)) return [];
  return value.filter(isSentInviteSummary);
};

const isTaskNotification = (value: unknown): value is TaskNotification => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<TaskNotification>;
  return (
    typeof candidate.id === 'string'
    && typeof candidate.type === 'string'
    && NOTIFICATION_TYPES.has(candidate.type as TaskNotification['type'])
    // workspaceId is string for workspace-scoped types and null for export_* types.
    && (typeof candidate.workspaceId === 'string' || candidate.workspaceId === null)
    && typeof candidate.workspaceName === 'string'
    && typeof candidate.taskTitle === 'string'
    && typeof candidate.createdAt === 'string'
  );
};

const parseTaskNotifications = (value: unknown): TaskNotification[] => {
  if (!Array.isArray(value)) return [];
  return value.filter(isTaskNotification);
};

export type InboxSnapshot = {
  pendingInvites: PendingInvite[];
  taskNotifications: TaskNotification[];
  sentInvites: SentInviteSummary[];
};

export const fetchInbox = async (options: {
  limit: number;
  pendingInviteLimit: number;
  sentLimit: number;
  includeSentUpdates: boolean;
}): Promise<{ data?: InboxSnapshot; error?: string }> => {
  // One SQL call (migration 0166) instead of the inbox edge function, which
  // made 6–7 internal round-trips per poll. Same lists, same shape.
  const { data, error } = await supabase.rpc('inbox_list', {
    p_limit: options.limit,
    p_pending_invite_limit: options.pendingInviteLimit,
    p_sent_limit: options.sentLimit,
    p_include_sent: options.includeSentUpdates,
  });

  if (error) {
    return { error: error.message };
  }

  const payload = (data as {
    invites?: unknown;
    notifications?: unknown;
    sentInvites?: unknown;
  } | null) ?? null;

  return {
    data: {
      pendingInvites: parsePendingInvites(payload?.invites),
      taskNotifications: parseTaskNotifications(payload?.notifications),
      sentInvites: parseSentInvites(payload?.sentInvites),
    },
  };
};

export const declineInvite = async (token: string): Promise<{ error?: string }> => {
  const result = await invokeInviteFunction({ action: INVITE_ACTIONS.DECLINE, token });
  return result.error ? { error: result.error } : {};
};

export type TaskNotificationAction = 'markRead' | 'markUnread' | 'delete';

export const updateTaskNotificationStatus = async (
  notificationId: string,
  action: TaskNotificationAction,
): Promise<{ error?: string }> => {
  const { error, response } = await invokeFunction('notifications', { action, notificationId });
  if (error) {
    return { error: await parseInvokeError(error, response) };
  }
  return {};
};

export const markAllTaskNotificationsRead = async (): Promise<{ error?: string }> => {
  const { error, response } = await invokeFunction('notifications', { action: 'markAllRead' });
  if (error) {
    return { error: await parseInvokeError(error, response) };
  }
  return {};
};

export const markTaskNotificationsReadForTask = async (taskId: string): Promise<{ error?: string }> => {
  const { error, response } = await invokeFunction('notifications', { action: 'markTaskRead', taskId });
  if (error) {
    return { error: await parseInvokeError(error, response) };
  }
  return {};
};

export const deleteAllTaskNotifications = async (): Promise<{ error?: string }> => {
  const { error, response } = await invokeFunction('notifications', { action: 'deleteAll' });
  if (error) {
    return { error: await parseInvokeError(error, response) };
  }
  return {};
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Subscribes to inbox-affecting changes for the user. `onChange` fires on every
// relevant database event and on channel degradation (error/timeout/closed) so
// the caller can fall back to a refresh. Returns an unsubscribe function.
export const subscribeToInboxChanges = (userId: string, onChange: () => void): (() => void) => {
  // recipient_user_id is a uuid: any other id (the /demo sandbox's
  // "demo-user-…") can only make Realtime reject the filter, so never open it.
  if (!UUID_RE.test(userId)) return () => {};

  const channel = supabase
    .channel(`notifications-inbox-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_notifications',
        filter: `recipient_user_id=eq.${userId}`,
      },
      () => {
        onChange();
      },
    )
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        onChange();
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
};
