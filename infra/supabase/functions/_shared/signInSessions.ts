// "Sign out on all devices": the sign-in page (Keycloak) keeps sessions of its
// own, for up to a day. While one is alive, a browser that was signed out of
// Motio is let back in without a password, so a lost laptop would come back.

export interface SignInSessionsDeps {
  /** The person's account on the sign-in page, null when there is none. */
  findAccountId: (userId: string) => Promise<{ accountId: string | null } | { error: string }>;
  /** Ends every session of that account. */
  logOutAccount: (accountId: string) => Promise<Response>;
  describeFailure: (response: Response) => Promise<string>;
}

export const endSignInSessions = async (
  deps: SignInSessionsDeps,
  userId: string,
): Promise<{ ok: true } | { error: string }> => {
  const found = await deps.findAccountId(userId);
  if ("error" in found) return { error: found.error };
  // Nothing to end: the account signs in some other way.
  if (!found.accountId) return { ok: true };

  const response = await deps.logOutAccount(found.accountId);
  // 404: the account is gone from the sign-in page, and its sessions with it.
  if (response.ok || response.status === 404) return { ok: true };
  return { error: await deps.describeFailure(response) };
};
