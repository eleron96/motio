const RECENT_SIGN_OUT_KEY = 'motio_recent_sign_out_at';

const getLocalStorage = (): Storage | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch (_error) {
    return null;
  }
};

/**
 * "The person signed out in this browser and has not signed in since".
 *
 * Signing out of Motio leaves the sign-in page's own session alive for up to a
 * day, and that page lets the browser back in without a word. While the mark is
 * there, /auth asks for the password. It is kept for the whole browser and until
 * the next sign-in: a new tab an hour later must not bring the person back.
 */
export const markRecentSignOut = (): void => {
  try {
    getLocalStorage()?.setItem(RECENT_SIGN_OUT_KEY, String(Date.now()));
  } catch (_error) {
    // Storage is full or blocked: the sign-out itself still has to go on.
  }
};

export const hasRecentSignOut = (): boolean => (
  Boolean(getLocalStorage()?.getItem(RECENT_SIGN_OUT_KEY))
);

export const clearRecentSignOut = (): void => {
  getLocalStorage()?.removeItem(RECENT_SIGN_OUT_KEY);
};
