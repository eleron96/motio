const { createApnsClient } = require('./apns');

const POLL_MS = 12_000;
const HEARTBEAT_MS = 60_000;
const RECOVERY_MS = 5 * 60_000;
const BATCH_SIZE = 24;
const CLAIM = 'select * from public.claim_ios_push($1::text[], $2::integer)';
const HEARTBEAT = 'select public.ios_push_heartbeat($1::text[])';
// One round trip, one pool connection. The attempt number protects a newer
// lease even if the database connection went away after an APNs response.
const FINISH = `
  select public.finish_ios_push(n, b, a, r)
  from unnest($1::uuid[], $2::uuid[], $3::integer[], $4::text[]) as done(n,b,a,r)`;

function createIOSPushWorker({ pool, env = process.env, logger = console, now = Date.now, connect, timeoutMs }) {
  // Don't forward raw errors: HTTP/2 can include the device path, and database
  // errors may contain the notification row.
  const warn = (action, errorCode) => logger.warn({ module: 'ios-push', action, result: 'error', errorCode });
  const query = async (text, values) => pool.query({ text, values, query_timeout: 10_000 });
  let client;
  try {
    client = createApnsClient({ env, now, connect, timeoutMs });
  } catch {
    warn('configure', 'invalid_config');
    void query(HEARTBEAT, [[]]).catch(() => warn('heartbeat', 'db_unavailable'));
    return null;
  }
  if (!client) return null;

  const failures = new Map();
  const blockedUntil = new Map();
  const active = () => client.environments.filter((env) => !blockedUntil.has(env));
  let running = false;
  let stopped = false;
  let lastHeartbeat = -Infinity;
  let lastReady;

  // One environment can remain available when the other has a key/topic
  // problem. Empty polls must not turn a rejected credential back on.
  async function heartbeat() {
    const ready = active();
    if (stopped || (!ready.length && lastReady === '')) return;
    const state = ready.join(',');
    const time = now();
    if (lastReady === state && time - lastHeartbeat < HEARTBEAT_MS) return;
    await query(HEARTBEAT, [ready]);
    lastHeartbeat = time;
    lastReady = state;
  }

  function updateHealth(rows, outcomes) {
    for (const environment of active()) {
      const batch = outcomes.filter((_, i) => rows[i].environment === environment);
      const previous = failures.get(environment) || 0;
      const permanent = batch.some((item) => item.blocked);
      if (batch.some((item) => item.result === 'sent')) failures.delete(environment);
      else if (batch.some((item) => item.transient)) failures.set(environment, previous + 1);
      if (permanent || failures.get(environment) >= 3) {
        warn('deliver', permanent ? 'provider_rejected' : 'provider_unavailable');
        blockedUntil.set(environment, permanent ? Infinity : now() + RECOVERY_MS);
        client.disconnect(environment);
      }
    }
  }

  async function recover() {
    await Promise.all([...blockedUntil].map(async ([env, deadline]) => {
      if (now() < deadline) return;
      if (await client.probe(env)) {
        blockedUntil.delete(env);
        failures.delete(env);
      } else {
        blockedUntil.set(env, now() + RECOVERY_MS);
      }
    }));
  }

  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      await recover();
      if (stopped) return;
      const enabled = active();
      const { rows } = enabled.length ? await query(CLAIM, [enabled, BATCH_SIZE]) : { rows: [] };
      if (rows.length) {
        const outcomes = await Promise.all(rows.map(async (row) => {
          if (stopped || !enabled.includes(row.environment)) return { result: 'retry' };
          try { return await client.send(row); }
          catch { return { result: 'retry', blocked: true }; }
        }));
        updateHealth(rows, outcomes);
        await query(FINISH, [
          rows.map((row) => row.notification_id),
          rows.map((row) => row.binding_id),
          rows.map((row) => row.attempt),
          outcomes.map((item) => item.result),
        ]);
      }
      await heartbeat();
    } catch {
      warn('poll', 'db_unavailable');
      // Let the readiness lease expire if the queue cannot be processed.
    } finally {
      running = false;
    }
  }

  function stop() {
    stopped = true;
    client.environments.forEach(client.disconnect);
  }

  return { tick, stop };
}

function startIOSPushWorker(options) {
  const worker = createIOSPushWorker(options);
  if (!worker) return () => {};
  void worker.tick();
  const timer = setInterval(worker.tick, POLL_MS).unref();
  return () => {
    clearInterval(timer);
    worker.stop();
  };
}

module.exports = { createIOSPushWorker, startIOSPushWorker };
