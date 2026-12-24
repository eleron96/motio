// Edge Function `sessions` — the signed-in person's own sign-in sessions.
//
//   POST /functions/v1/sessions  { "action": "endAll" }
//   Authorization: Bearer <user JWT>
//
// Ends the caller's sessions on the sign-in page (Keycloak) and nobody else's:
// the account is found by the token, the request names no person. Motio's own
// sessions are ended by the client right after, through the auth server.
import { ensureKeycloakReady, getKeycloakConfig, keycloakRequest, parseKeycloakError } from "../_shared/keycloak.ts";
import { captureException } from "../_shared/sentryCapture.ts";
import { endSignInSessions, type SignInSessionsDeps } from "../_shared/signInSessions.ts";
import { createSupabaseClients, findKeycloakIdentityForUser } from "../_shared/supabaseAuth.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const { supabaseAdmin } = createSupabaseClients(supabaseUrl, serviceRoleKey);
const keycloakConfig = getKeycloakConfig();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// getUser asks the auth server, so a token whose session was already ended is refused.
const getCallerId = async (req: Request) => {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error ? null : data.user?.id ?? null;
};

const deps: SignInSessionsDeps = {
  findAccountId: async (userId) => {
    const result = await findKeycloakIdentityForUser(supabaseAdmin, userId);
    if ("error" in result) return { error: result.error ?? "Failed to read the sign-in account." };
    return { accountId: result.identity?.providerId ?? null };
  },
  logOutAccount: (accountId) => keycloakRequest(
    keycloakConfig,
    `/admin/realms/${encodeURIComponent(keycloakConfig.realm)}/users/${encodeURIComponent(accountId)}/logout`,
    { method: "POST" },
  ),
  describeFailure: parseKeycloakError,
};

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const body = await req.json().catch(() => null) as { action?: unknown } | null;
  if (body?.action !== "endAll") return jsonResponse({ error: "Unknown action" }, 400);

  const userId = await getCallerId(req);
  if (!userId) return jsonResponse({ error: "Unauthorized" }, 401);

  const ready = ensureKeycloakReady(keycloakConfig);
  const result = "error" in ready
    ? { error: ready.error ?? "Keycloak is not configured." }
    : await endSignInSessions(deps, userId);
  if ("error" in result) {
    // The details stay in the log: the person only needs to know it did not work.
    captureException(new Error(`sessions.endAll: ${result.error}`), { tags: { function: "sessions" } });
    console.error(JSON.stringify({ module: "sessions", action: "endAll", entityId: userId, result: "error", message: result.error }));
    return jsonResponse({ error: "The sign-in service did not answer." }, 502);
  }
  return jsonResponse({ success: true });
}
