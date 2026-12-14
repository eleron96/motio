const { createPrivateKey, sign } = require('node:crypto');
const http2 = require('node:http2');

const origins = {
  development: 'https://api.sandbox.push.apple.com',
  production: 'https://api.push.apple.com',
};
const messages = {
  task_assigned: { en: 'A task was assigned to you.', ru: 'Вам назначили задачу.', de: 'Dir wurde eine Aufgabe zugewiesen.' },
  comment_mention: { en: 'You were mentioned in a comment.', ru: 'Вас упомянули в комментарии.', de: 'Du wurdest in einem Kommentar erwähnt.' },
  task_updated: { en: 'A task was updated.', ru: 'Задача обновлена.', de: 'Eine Aufgabe wurde aktualisiert.' },
  task_reminder: { en: 'Task reminder', ru: 'Напоминание о задаче', de: 'Aufgabenerinnerung' },
};

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

// Apple requires a P-256 signing key and raw R || S signatures, not ASN.1 DER.
// Reuse each JWT for 50 minutes (APNs permits rotation between 20 and 60).
function makeSigner(env) {
  const kid = env.APNS_KEY_ID;
  const iss = env.APNS_TEAM_ID;
  const encoded = (env.APNS_KEY_BASE64 || '').trim();
  if (![kid, iss].every((id) => /^[A-Z0-9]{10}$/.test(id))
    || !encoded || encoded.length > 8192 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error('Invalid APNs credentials');
  }
  const pem = Buffer.from(encoded, 'base64');
  if (pem.toString('base64') !== encoded || !pem.toString().startsWith('-----BEGIN PRIVATE KEY-----')) {
    throw new Error('Invalid APNs signing key');
  }
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails.namedCurve !== 'prime256v1') {
    throw new Error('Expected a P-256 key');
  }
  let token, issued;
  return (now) => {
    const iat = Math.floor(now / 1000);
    if (!token || iat < issued || iat - issued >= 50 * 60) {
      const input = `${encode({ alg: 'ES256', kid })}.${encode({ iss, iat })}`;
      const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
      token = `bearer ${input}.${signature.toString('base64url')}`;
      issued = iat;
    }
    return token;
  };
}

function payload(row) {
  // Keep task content, names and other inbox fields off the lock screen.
  if (!Object.hasOwn(messages, row.kind)
    || ![row.task_id, row.workspace_id, row.notification_id, row.binding_id].every(
      (id) => typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id),
    )) return null;
  const text = messages[row.kind];
  const body = Object.hasOwn(text, row.language) ? text[row.language] : text.en;
  const badge = Number.isSafeInteger(row.badge) && row.badge >= 0 ? row.badge : 0;
  return JSON.stringify({
    aps: { alert: { title: 'Motio', body }, sound: 'default', badge },
    notificationId: row.notification_id,
    bindingId: row.binding_id,
    type: row.kind,
    taskId: row.task_id,
    workspaceId: row.workspace_id,
    openPanel: row.kind === 'comment_mention',
  });
}

const retry = { result: 'retry', transient: true };

function outcome(status, response) {
  if (status === 200) return { result: 'sent' };
  let reason;
  try { reason = JSON.parse(response).reason; } catch { /* reset or empty error body */ }
  if (status === 410 || (status === 400 && ['BadDeviceToken', 'DeviceTokenNotForTopic'].includes(reason))) {
    return { result: 'invalid' };
  }
  if (status === 429 && reason === 'TooManyProviderTokenUpdates') return { result: 'retry', blocked: true };
  if (status === 429 || status >= 500 || !status || reason === 'IdleTimeout') return retry;
  // Provider key/topic errors are never grounds for deleting a device binding.
  if (status === 401 || status === 403) {
    return { result: reason === 'Forbidden' ? 'drop' : 'retry', blocked: true };
  }
  return { result: 'drop', blocked: true };
}

function post(session, headers, body, timeoutMs) {
  return new Promise((resolve) => {
    let stream, status, response = '';
    const finish = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    // An absolute deadline also bounds the TLS handshake and queued streams.
    const timer = setTimeout(() => {
      finish(retry);
      session.destroy();
    }, timeoutMs);
    try {
      stream = session.request(headers);
      stream.on('error', () => finish(retry));
      stream.once('close', () => finish(retry));
      stream.once('aborted', () => finish(retry));
      stream.once('response', (fields) => { status = fields[':status']; });
      stream.on('data', (chunk) => {
        if (response.length < 4096) response += chunk.toString('utf8');
      });
      stream.once('end', () => finish(outcome(status, response)));
      stream.end(body);
    } catch {
      finish(retry);
      stream?.destroy();
    }
  });
}

function createApnsClient({ env, connect = http2.connect, now = Date.now, timeoutMs = 10_000 }) {
  const enabled = (env.APNS_ENVIRONMENTS || '').trim();
  if (!enabled) return null;
  const environments = [...new Set(enabled.split(',').map((value) => value.trim()))];
  const topic = env.APNS_BUNDLE_ID || '';
  if (!environments.every((name) => Object.hasOwn(origins, name))
    || topic.length > 255 || !/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(topic)) {
    throw new Error('Invalid APNs configuration');
  }
  const authorization = makeSigner(env);
  authorization(now()); // Verify signing before a worker can announce readiness.
  const sessions = new Map();

  function sessionFor(environment) {
    const current = sessions.get(environment);
    if (current && !current.closed && !current.destroyed) return current;
    const session = connect(origins[environment]);
    sessions.set(environment, session);
    const forget = () => {
      if (sessions.get(environment) === session) sessions.delete(environment);
    };
    session.once('close', forget);
    session.on('error', () => {
      forget();
      session.destroy();
    });
    session.once('goaway', () => {
      forget();
      session.close();
    });
    return session;
  }

  function disconnect(environment) {
    const session = sessions.get(environment);
    sessions.delete(environment);
    session?.destroy();
  }

  // After a transport outage the last binding may have fallen back to local
  // notifications. A PING can verify connectivity without sending an alert.
  function probe(environment) {
    if (!environments.includes(environment)) return false;
    return new Promise((resolve) => {
      let session, settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        session?.off('close', failed);
        session?.off('connect', connected);
        resolve(ok);
        if (!ok) disconnect(environment);
      };
      const failed = () => finish(false);
      const connected = () => {
        try { session.ping((error) => finish(!error)); }
        catch { failed(); }
      };
      const timer = setTimeout(failed, timeoutMs);
      try {
        session = sessionFor(environment);
        session.once('close', failed);
        if (session.connecting) session.once('connect', connected);
        else connected();
      } catch { failed(); }
    });
  }

  async function send(row) {
    const body = payload(row);
    if (!body || !environments.includes(row.environment)) return { result: 'drop' };
    if (typeof row.token !== 'string' || !/^(?:[a-f0-9]{2}){16,256}$/.test(row.token)) return { result: 'invalid' };
    const time = now();
    const headers = {
      ':method': 'POST',
      ':path': '/3/device/' + row.token,
      authorization: authorization(time),
      'apns-topic': topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(time / 1000) + 15 * 60),
      'apns-collapse-id': row.notification_id,
      'content-type': 'application/json',
      [http2.sensitiveHeaders]: ['authorization', ':path'],
    };
    try {
      return await post(sessionFor(row.environment), headers, body, timeoutMs);
    } catch {
      return retry;
    }
  }

  return { environments, send, probe, disconnect };
}

module.exports = { createApnsClient };
