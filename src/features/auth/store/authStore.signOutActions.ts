import { forgetPersistedSession, supabase } from '@/shared/lib/supabaseClient';
import { useAccentColorStore } from '@/shared/store/accentColorStore';
import { clearRecentSignOut, markRecentSignOut } from '@/features/auth/lib/recentSignOut';
import { broadcastAuthSessionSync } from '@/features/auth/lib/authSessionSync';
import { endSignInPageSessions } from '@/infrastructure/auth/authSession';
import type { AuthSetState, AuthState } from '@/features/auth/store/authStore.contract';
import { getOauth2ProxySignOutPath } from '@/features/auth/store/authStore.helpers';

type SignOutActions = Pick<AuthState, 'signOut' | 'signOutEverywhere'>;

/** The session is gone: empty the store and leave for the home page. */
const leaveApp = (set: AuthSetState) => {
  set({
    user: null,
    session: null,
    workspaces: [],
    workspacesLoaded: false,
    currentWorkspaceId: null,
    currentWorkspaceRole: null,
    members: [],
    membersWorkspaceId: null,
    membersLoading: false,
    profileDisplayName: null,
    profileLocale: null,
    profilePreferences: null,
    isSuperAdmin: false,
    groupWorkspacesEnabled: false,
    superAdminLoading: false,
    signOutRedirectInProgress: true,
  });

  // Reset the accent to the default so one account's color doesn't linger.
  useAccentColorStore.getState().setAccentFromProfile(null);

  if (typeof window !== 'undefined') {
    const oauth2ProxyEnabled = import.meta.env.VITE_OAUTH2_PROXY_ENABLED === 'true';
    window.location.replace(oauth2ProxyEnabled ? getOauth2ProxySignOutPath() : '/');
    return;
  }
  set({ signOutRedirectInProgress: false });
};

export const createSignOutActions = (set: AuthSetState): SignOutActions => ({
  // This browser only, all its tabs: the phone and other computers stay signed in.
  signOut: async () => {
    set({ signOutRedirectInProgress: true });
    markRecentSignOut();
    broadcastAuthSessionSync('signed-out');
    const { error } = await supabase.auth.signOut({ scope: 'local' })
      .catch((thrown: unknown) => ({ error: thrown }));
    // Offline, or the auth server no longer knows the session: the stored one
    // must still go, or the person stays signed in.
    if (error) forgetPersistedSession();
    leaveApp(set);
  },
  // All or nothing: on a failure the person stays signed in here and can try
  // again. A lost phone must not look signed out when it is not.
  signOutEverywhere: async () => {
    // First the sign-in page: with its sessions alive, another browser would
    // be let back in without a password the moment it is signed out. And only
    // a session that still exists may ask for this.
    const ended = await endSignInPageSessions();
    if (ended.error) return { error: ended.error };

    // Both before the session goes: its end would send this tab to /auth, and
    // the other tabs are there at once and look for the mark.
    set({ signOutRedirectInProgress: true });
    markRecentSignOut();
    const { error } = await supabase.auth.signOut({ scope: 'global' })
      .catch((thrown: unknown) => ({ error: thrown instanceof Error ? thrown : new Error(String(thrown)) }));
    if (error) {
      clearRecentSignOut();
      set({ signOutRedirectInProgress: false });
      return { error: error.message };
    }
    broadcastAuthSessionSync('signed-out');
    leaveApp(set);
    return {};
  },
});
