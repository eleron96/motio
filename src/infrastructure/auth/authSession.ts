import type { Session } from '@supabase/supabase-js';
import { invokeFunction } from '@/shared/lib/invokeFunction';
import { parseInvokeError } from '@/shared/lib/parseInvokeError';
import { supabase } from '@/shared/lib/supabaseClient';

export type AuthSession = Session;

/** The session this browser holds right now, or null when signed out. */
export const readCurrentSession = async (): Promise<AuthSession | null> => {
  const { data } = await supabase.auth.getSession();
  return data.session;
};

/**
 * Calls `listener` on every sign-in and sign-out. Token refreshes are left
 * out: the person and their data stay the same. Returns the unsubscribe.
 */
export const subscribeToSessionChanges = (
  listener: (session: AuthSession | null) => void,
): (() => void) => {
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED') return;
    listener(session);
  });
  return () => subscription.unsubscribe();
};

/** Drops the session in this browser only; other devices stay signed in. */
export const signOutLocally = async (): Promise<void> => {
  await supabase.auth.signOut({ scope: 'local' });
};

/**
 * Asks the auth server whether this sign-in still exists. The access token alone
 * is accepted for a day, so a device signed out from elsewhere would stay open
 * that long. When the session is gone, supabase-js drops the stored one and
 * reports a sign-out; any other failure (offline, a restart) changes nothing.
 */
export const checkSessionStillExists = async (): Promise<void> => {
  await supabase.auth.getUser();
};

/**
 * Ends the person's sessions on the sign-in page (Keycloak), in every browser.
 * Motio's own sessions are separate and end with the auth server's sign-out.
 */
export const endSignInPageSessions = async (): Promise<{ error?: string }> => {
  const { error, response } = await invokeFunction('sessions', { action: 'endAll' });
  if (!error) return {};
  return { error: await parseInvokeError(error, response) };
};
