import { captureException } from "../_shared/sentryCapture.ts";
import { handler as accountPurgeHandler } from "../account-purge/index.ts";
import { handler as adminHandler } from "../admin/index.ts";
import { handler as apiHandler } from "../api/index.ts";
import { handler as dataExportHandler } from "../data-export/index.ts";
import { handler as holidaysHandler } from "../holidays/index.ts";
import { handler as inviteHandler } from "../invite/index.ts";
import { handler as mailerHandler } from "../mailer/index.ts";
import { handler as mcpHandler } from "../mcp/index.ts";
import { handler as notificationsHandler } from "../notifications/index.ts";
import { handler as pushHandler } from "../push/index.ts";
import { handler as sessionsHandler } from "../sessions/index.ts";
import { handler as taskMediaHandler } from "../task-media/index.ts";

const jsonNotFound = () =>
  new Response(JSON.stringify({ error: "Not found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });

const handlers: Record<string, (req: Request) => Promise<Response>> = {
  "account-purge": accountPurgeHandler,
  admin: adminHandler,
  api: apiHandler,
  "data-export": dataExportHandler,
  holidays: holidaysHandler,
  invite: inviteHandler,
  mailer: mailerHandler,
  mcp: mcpHandler,
  notifications: notificationsHandler,
  push: pushHandler,
  sessions: sessionsHandler,
  "task-media": taskMediaHandler,
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/+/, "");
  const [name] = path.split("/");
  // Own keys only: "constructor" or "toString" in the path must not find Object.prototype.
  const handler = name && Object.prototype.hasOwnProperty.call(handlers, name) ? handlers[name] : undefined;
  if (!handler) return jsonNotFound();
  try {
    return await handler(req);
  } catch (err) {
    captureException(err, { tags: { function: name } });
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
