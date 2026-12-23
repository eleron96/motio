/**
 * Calls back when the person returns to the tab. One return fires several of
 * these events together, so the listener has to cope with repeated calls.
 */
export const listenForTabReturn = (onReturn: () => void) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  window.addEventListener('focus', onReturn);
  window.addEventListener('pageshow', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  return () => {
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('pageshow', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
  };
};
