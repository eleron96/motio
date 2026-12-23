import { supabase } from '@/shared/lib/supabaseClient';
import { readCurrentSession } from '@/infrastructure/auth/authSession';

/**
 * Whether the person is in the workspace. A member always sees their own
 * membership row, and someone who was removed gets an empty list rather than
 * an error. A request without a session looks the same (it goes out under the
 * anonymous key), so the session comes first: without it there is no answer.
 */
export const fetchIsWorkspaceMember = async (
  workspaceId: string,
  userId: string,
): Promise<{ data: boolean } | { error: string }> => {
  const session = await readCurrentSession();
  if (session?.user.id !== userId) return { error: 'No session.' };

  const { data, error } = await supabase
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId);
  if (error) return { error: error.message };
  if (!data) return { error: 'Empty response.' };
  return { data: data.length > 0 };
};
