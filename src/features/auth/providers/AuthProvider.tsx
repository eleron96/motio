import React, { useEffect } from 'react';
import {
  type AuthSession,
  checkSessionStillExists,
  readCurrentSession,
  signOutLocally,
  subscribeToSessionChanges,
} from '@/infrastructure/auth/authSession';
import { readStoredWorkspaceId, useAuthStore } from '@/features/auth/store/authStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';
import {
  broadcastAuthSessionSync,
  getAuthSessionStateFromStorageEvent,
  isSupabaseAuthStorageKey,
} from '@/features/auth/lib/authSessionSync';
import { clearRecentSignOut, markRecentSignOut } from '@/features/auth/lib/recentSignOut';

// Screens that show the workspace's data (they all call loadWorkspaceData).
const WORKSPACE_DATA_ROUTE = /^\/app(\/(dashboard|projects|members))?\/?$/;

// How often a return to the tab asks whether the sign-in was ended elsewhere.
// Opening the page needs no such check: whoami makes it.
const SESSION_CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * The workspace list and the workspace data used to load one after the other.
 * The workspace last opened in this browser is almost always the one the list
 * picks, so its data starts loading together with the list; when the list
 * confirms it, loadWorkspaceData joins the request already on its way. A
 * stale id costs one wasted batch and is replaced by the real one.
 */
const prefetchLastWorkspaceData = (userId: string) => {
  if (useAuthStore.getState().workspacesLoaded) return;
  if (typeof window === 'undefined' || !WORKSPACE_DATA_ROUTE.test(window.location.pathname)) return;
  const workspaceId = readStoredWorkspaceId(userId);
  if (workspaceId) void usePlannerStore.getState().loadWorkspaceData(workspaceId);
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const setSession = useAuthStore((state) => state.setSession);
  const setLoading = useAuthStore((state) => state.setLoading);
  const resolveSuperAdmin = useAuthStore((state) => state.resolveSuperAdmin);
  const fetchWorkspaces = useAuthStore((state) => state.fetchWorkspaces);
  const fetchProfile = useAuthStore((state) => state.fetchProfile);
  const resetPlanner = usePlannerStore((state) => state.reset);

  useEffect(() => {
    let active = true;
    let lastSessionKey: string | null = null;
    let lastAuthState: 'signed-in' | 'signed-out' | null = null;
    let hasHydratedSession = false;
    let reconcileInFlight = false;
    let lastReconcileAt = 0;
    let lastSessionCheckAt = Date.now();

    const sessionKey = (session: AuthSession | null) => {
      if (!session?.user) return 'signed-out';
      return session.access_token
        ? `${session.user.id}:${session.access_token}`
        : session.user.id;
    };

    const handleSession = async (
      session: AuthSession | null,
      force = false,
      options: { broadcast?: boolean } = {},
    ) => {
      if (!active) return;
      const nextSessionKey = sessionKey(session);
      if (!force && lastSessionKey === nextSessionKey) {
        return;
      }
      lastSessionKey = nextSessionKey;

      setSession(session);
      const nextAuthState: 'signed-in' | 'signed-out' = session?.user ? 'signed-in' : 'signed-out';
      if (nextAuthState === 'signed-in' && lastAuthState !== 'signed-in') {
        clearRecentSignOut();
      }
      if (!hasHydratedSession) {
        hasHydratedSession = true;
        lastAuthState = nextAuthState;
      } else if (nextAuthState !== lastAuthState) {
        lastAuthState = nextAuthState;
        if (options.broadcast !== false) {
          broadcastAuthSessionSync(nextAuthState);
        }
      }
      if (session?.user) {
        prefetchLastWorkspaceData(session.user.id);
        // Do not block workspace bootstrap on super-admin probe.
        void fetchWorkspaces().catch(() => undefined);
        void fetchProfile().catch(() => undefined);
        void resolveSuperAdmin(session.user).catch(() => undefined);
      } else {
        resetPlanner();
      }
      setLoading(false);
    };

    const reconcileSession = async (reason: string, force = false) => {
      if (!active) return;
      const now = Date.now();
      if (reconcileInFlight) return;
      if (!force && now - lastReconcileAt < 700) return;

      reconcileInFlight = true;
      lastReconcileAt = now;

      try {
        const session = await readCurrentSession();
        await handleSession(session, false, { broadcast: false });
      } catch (_error) {
        // Keep current state on transient session read failures.
      } finally {
        reconcileInFlight = false;
      }
      if (!active) return;
      if (reason === 'mount') {
        setLoading(false);
      }
    };

    setLoading(true);
    const unsubscribe = subscribeToSessionChanges((session) => {
      void handleSession(session);
    });
    void reconcileSession('mount', true);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void reconcileSession('focus');
      const now = Date.now();
      if (lastAuthState === 'signed-in' && now - lastSessionCheckAt >= SESSION_CHECK_INTERVAL_MS) {
        lastSessionCheckAt = now;
        void checkSessionStillExists().catch(() => undefined);
      }
    };

    const handleOnline = () => {
      void reconcileSession('online', true);
    };

    const handleStorage = (event: StorageEvent) => {
      const syncState = getAuthSessionStateFromStorageEvent(event);
      if (syncState === 'signed-out') {
        // A remote tab initiated logout: mark recent sign-out locally to force prompt=login.
        markRecentSignOut();
        void handleSession(null, true, { broadcast: false });
        void signOutLocally().catch(() => undefined);
        return;
      }
      if (syncState === 'signed-in' || isSupabaseAuthStorageKey(event.key)) {
        void reconcileSession('storage', true);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
      window.addEventListener('online', handleOnline);
      window.addEventListener('storage', handleStorage);
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    return () => {
      active = false;
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('storage', handleStorage);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
    };
  }, [fetchProfile, fetchWorkspaces, resetPlanner, resolveSuperAdmin, setLoading, setSession]);

  return <>{children}</>;
};
