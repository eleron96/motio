'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { generateKeyPairSync, verify } = require('node:crypto');
const { createApnsClient } = require('./apns');
const { createIOSPushWorker } = require('./iosPushWorker');

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const encodeKey = (key) => Buffer.from(key.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
const config = {
  APNS_TEAM_ID: 'TEAM000000',
  APNS_KEY_ID: 'KEY0000000',
  APNS_KEY_BASE64: encodeKey(privateKey),
  APNS_BUNDLE_ID: 'org.example.test',
  APNS_ENVIRONMENTS: 'development, production',
};
const row = {
  token: 'ab'.repeat(32),
  environment: 'development',
  kind: 'comment_mention',
  language: 'ru',
  badge: 7,
  notification_id: '11111111-1111-4111-8111-111111111111',
  binding_id: '22222222-2222-4222-8222-222222222222',
  workspace_id: '33333333-3333-4333-8333-333333333333',
  task_id: '44444444-4444-4444-8444-444444444444',
  attempt: 1,
  title: 'Site visit',
  actor_name: 'Анна',
  preview: 'Посмотрите, пожалуйста',
};

function fixture() {
  const log = [], requests = [], sessions = [], claims = [], heartbeats = [], finishes = [];
  const state = { time: 1_800_000_000_123, rows: [row], responses: [] };
  const connect = (origin) => {
    const session = new EventEmitter();
    sessions.push(session);
    session.destroy = () => { session.destroyed = true; session.emit('close'); };
    session.close = session.destroy;
    session.ping = (callback) => queueMicrotask(() => callback(state.pingError));
    session.request = (headers) => {
      const stream = new EventEmitter();
      stream.end = (body) => {
        requests.push({ origin, headers, body: JSON.parse(body) });
        const [status, reason] = state.responses.shift() || [200];
        queueMicrotask(() => {
          if (status === 'hang') return session.once('close', () => stream.emit('close'));
          if (status === 'reset') return stream.emit('error', new Error('private: ' + row.token));
          stream.emit('response', { ':status': status });
          if (reason) stream.emit('data', Buffer.from(JSON.stringify({ reason })));
          stream.emit('end');
          stream.emit('close');
        });
      };
      return stream;
    };
    return session;
  };
  const pool = {
    async query({ text, values, query_timeout }) {
      assert.ok(query_timeout > 0);
      if (text.includes('claim_ios_push')) {
        claims.push(values);
        if (state.failClaim) throw new Error('confidential ' + row.token);
        return { rows: state.rows };
      }
      if (text.includes('ios_push_heartbeat')) return heartbeats.push(values[0]);
      if (text.includes('finish_ios_push')) return finishes.push(values);
      throw new Error('unexpected query');
    },
  };
  const options = {
    env: { ...config }, connect, pool, now: () => state.time, logger: { warn: (item) => log.push(item) },
  };
  return { options, log, requests, sessions, state, claims, heartbeats, finishes };
}

test('empty environments disable APNs without touching the DB or network', () => {
  const f = fixture();
  f.options.env = {};
  assert.equal(createIOSPushWorker(f.options), null);
  f.options.env = { ...config, APNS_ENVIRONMENTS: ' ' };
  assert.equal(createIOSPushWorker(f.options), null);
  assert.deepEqual([f.log, f.claims, f.heartbeats, f.sessions], [[], [], [], []]);
});

test('bad credentials and unknown environments fail closed and cannot expose the key', () => {
  const wrongCurve = generateKeyPairSync('ec', { namedCurve: 'secp384r1' });
  for (const bad of [
    { APNS_ENVIRONMENTS: 'production,sandbox' }, { APNS_ENVIRONMENTS: '__proto__' },
    { APNS_TEAM_ID: '' }, { APNS_KEY_ID: 'x' }, { APNS_BUNDLE_ID: 'a/b/c' },
    { APNS_KEY_BASE64: 'not base64' }, { APNS_KEY_BASE64: encodeKey(wrongCurve.privateKey) },
    { APNS_KEY_BASE64: Buffer.from('-----BEGIN PRIVATE KEY-----\nincorrect').toString('base64') },
  ]) {
    const f = fixture();
    Object.assign(f.options.env, bad);
    assert.equal(createIOSPushWorker(f.options), null);
    assert.deepEqual([f.claims, f.sessions], [[], []]);
    assert.deepEqual(f.heartbeats, [[]]);
    assert.deepEqual(f.log, [{ module: 'ios-push', action: 'configure', result: 'error', errorCode: 'invalid_config' }]);
  }
});

test('a DB error during configuration failure cannot block the backup service startup', async () => {
  const f = fixture();
  f.options.env.APNS_TEAM_ID = '';
  f.options.pool.query = () => { throw new Error('private row ' + row.token); };
  assert.equal(createIOSPushWorker(f.options), null);
  await new Promise(setImmediate);
  assert.deepEqual(f.log.map((event) => event.errorCode), ['invalid_config', 'db_unavailable']);
  assert.ok(!JSON.stringify(f.log).includes(row.token));
});

test('signs ES256 JWTs, reuses until rotation, and names the sender and the subject', async () => {
  const f = fixture();
  const client = createApnsClient(f.options);
  const initialTime = f.state.time;
  assert.deepEqual(await client.send(row), { result: 'sent' });
  const { headers, body, origin } = f.requests[0];
  assert.equal(origin, 'https://api.sandbox.push.apple.com');
  assert.equal(headers[':path'], '/3/device/' + row.token);
  assert.equal(headers[':method'], 'POST');
  assert.equal(headers['apns-topic'], config.APNS_BUNDLE_ID);
  assert.equal(headers['apns-push-type'], 'alert');
  assert.equal(headers['apns-expiration'], String(Math.floor(initialTime / 1000) + 900));
  assert.equal(headers['apns-collapse-id'], row.notification_id);
  assert.deepEqual(body, {
    aps: {
      alert: { title: 'Упоминание в комментарии · Site visit', body: 'Анна: Посмотрите, пожалуйста' },
      sound: 'default',
      badge: 7,
    },
    notificationId: row.notification_id,
    bindingId: row.binding_id,
    type: row.kind,
    taskId: row.task_id,
    workspaceId: row.workspace_id,
    openPanel: true,
  });
  const decode = (value) => JSON.parse(Buffer.from(value, 'base64url'));
  assert.match(headers.authorization, /^bearer /);
  const [header, claims, signature] = headers.authorization.slice(7).split('.');
  assert.deepEqual(decode(header), { alg: 'ES256', kid: config.APNS_KEY_ID });
  assert.deepEqual(decode(claims), { iss: config.APNS_TEAM_ID, iat: Math.floor(initialTime / 1000) });
  assert.ok(verify('sha256', Buffer.from(header + '.' + claims), {
    key: publicKey, dsaEncoding: 'ieee-p1363',
  }, Buffer.from(signature, 'base64url')));
  f.state.time += 49 * 60_000;
  await client.send({ ...row, attempt: 2 });
  assert.equal(f.requests[1].headers.authorization, headers.authorization);
  assert.equal(f.requests[1].headers['apns-collapse-id'], headers['apns-collapse-id']);
  f.state.time += 60_000;
  await client.send(row);
  assert.notEqual(f.requests[2].headers.authorization, headers.authorization);
  assert.equal(f.sessions.length, 1);
});

test('language and kind are selected locally, all other types and unsafe rows stay offline', async () => {
  const f = fixture();
  f.options.env.APNS_ENVIRONMENTS = 'production';
  const client = createApnsClient(f.options);
  const production = { ...row, environment: 'production', token: '10'.repeat(64) };
  for (const kind of ['task_assigned', 'task_reminder', 'task_updated', 'comment_mention']) {
    for (const language of ['en', 'ru', 'de', 'other']) {
      await client.send({ ...production, kind, language });
      const { body, origin } = f.requests.at(-1);
      assert.equal(origin, 'https://api.push.apple.com');
      assert.equal(body.openPanel, kind === 'comment_mention');
      assert.equal(body.type, kind);
      assert.match(body.aps.alert.body, /Site visit|Посмотрите/);
    }
    const texts = f.requests.slice(-4).map((r) => `${r.body.aps.alert.title} ${r.body.aps.alert.body}`);
    assert.equal(new Set(texts).size, 3);
    assert.equal(texts[0], texts[3]);
  }
  assert.equal((await client.send(row)).result, 'drop');
  for (const invalid of [{ kind: 'export_ready' }, { kind: 'constructor' }, { task_id: null }, { workspace_id: 'bad' }]) {
    assert.equal((await client.send({ ...production, ...invalid })).result, 'drop');
  }
  assert.equal((await client.send({ ...production, token: '../not-a-token' })).result, 'invalid');
  assert.equal(f.requests.length, 16);
});

test('a project notice names the project and opens it instead of a task', async () => {
  const f = fixture();
  const client = createApnsClient(f.options);
  const project = {
    ...row, kind: 'project_milestone_added', task_id: null, preview: null,
    project_id: '55555555-5555-4555-8555-555555555555', project_name: 'Север',
    title: 'Сдача АГР', start_date: '2026-12-17',
  };
  await client.send(project);
  const { body } = f.requests.at(-1);
  assert.deepEqual(body.aps.alert, {
    title: 'Новая веха',
    body: 'Анна добавил(а) веху 17 декабря — Сдача АГР в проект «Север»',
  });
  assert.equal(body.projectId, project.project_id);
  assert.equal('taskId' in body, false);
  await client.send({ ...project, kind: 'project_milestone_moved' });
  assert.deepEqual(f.requests.at(-1).body.aps.alert, {
    title: 'Веха перенесена',
    body: 'Анна перенёс(ла) веху «Сдача АГР» на 17 декабря в проекте «Север»',
  });
  await client.send({ ...project, kind: 'project_note_added', actor_name: null, language: 'en' });
  assert.equal(f.requests.at(-1).body.aps.alert.body, 'New note in "Север"');
  await client.send({ ...project, kind: 'project_contacts_changed', language: 'de' });
  assert.equal(f.requests.at(-1).body.aps.alert.body, 'Анна hat die Kontakte von „Север“ geändert');
  assert.equal((await client.send({ ...project, project_id: null })).result, 'drop');
  // A long title must not push the payload past the 4 KB APNs limit.
  await client.send({ ...row, kind: 'task_updated', title: 'x'.repeat(9000) });
  assert.ok(JSON.stringify(f.requests.at(-1).body).length < 1000);
});

test('APNs outcome handling distinguishes revoked devices, provider errors and transient failures', async () => {
  const f = fixture();
  const client = createApnsClient(f.options);
  for (const [status, reason, result] of [
    [200, null, 'sent'], [410, 'Unregistered', 'invalid'], [400, 'BadDeviceToken', 'invalid'],
    [400, 'DeviceTokenNotForTopic', 'invalid'], [403, 'ExpiredProviderToken', 'retry'],
    [403, 'InvalidProviderToken', 'retry'], [403, 'Forbidden', 'drop'], [400, 'BadTopic', 'drop'],
    [413, 'PayloadTooLarge', 'drop'], [429, 'TooManyRequests', 'retry'], [500, null, 'retry'],
    [503, 'Shutdown', 'retry'], ['reset', null, 'retry'],
  ]) {
    f.state.responses.push([status, reason]);
    assert.equal((await client.send(row)).result, result);
  }
  f.sessions[0].emit('goaway');
  await client.send(row);
  assert.equal(f.sessions.length, 2);
});

test('stalled stream times out, retires the session and releases the worker', async () => {
  const f = fixture();
  f.state.responses = [['hang']];
  const worker = createIOSPushWorker({ ...f.options, timeoutMs: 10 });
  await worker.tick();
  assert.deepEqual(f.finishes[0][3], ['retry']);
  assert.ok(f.sessions[0].destroyed);
  await worker.tick();
  assert.equal(f.sessions.length, 2);
  assert.deepEqual(f.finishes[1][3], ['sent']);
});

test('single flight, one finish per lease and readiness isolated per environment', async () => {
  const f = fixture();
  const worker = createIOSPushWorker(f.options);
  f.state.rows = [];
  await Promise.all([worker.tick(), worker.tick()]);
  assert.deepEqual(f.claims, [[['development', 'production'], 24]]);
  assert.deepEqual(f.heartbeats, [['development', 'production']]);
  f.state.time += 12_000;
  await worker.tick();
  assert.equal(f.heartbeats.length, 1);
  f.state.rows = [row, { ...row, environment: 'production', binding_id: row.task_id, attempt: 2 }];
  f.state.responses = [[403, 'InvalidProviderToken'], [200]];
  await worker.tick();
  assert.deepEqual(f.finishes, [[
    [row.notification_id, row.notification_id], [row.binding_id, row.task_id], [1, 2], ['retry', 'sent'],
  ]]);
  assert.deepEqual(f.heartbeats.at(-1), ['production']);
  assert.equal(f.sessions.length, 2);
  f.state.rows = [];
  f.state.time += 60_000;
  await worker.tick();
  assert.deepEqual(f.heartbeats, [['development', 'production'], ['production'], ['production']]);
  f.state.time += 30 * 60_000;
  await worker.tick();
  assert.deepEqual(f.heartbeats.at(-1), ['production']);
  assert.deepEqual(f.claims.at(-1), [['production'], 24]);
  assert.equal(f.sessions.length, 2);
  assert.ok(f.sessions[0].destroyed);
  assert.ok(!f.sessions[1].destroyed);
  f.state.rows = [{ ...row, environment: 'production' }];
  await worker.tick();
  assert.equal(f.requests.at(-1).origin, 'https://api.push.apple.com');
  assert.deepEqual(f.finishes.at(-1)[3], ['sent']);
});

test('retries only use current claims, never a previously cached device or binding', async () => {
  const f = fixture();
  const worker = createIOSPushWorker(f.options);
  f.state.responses = [[503]];
  await worker.tick();
  assert.deepEqual(f.finishes[0][3], ['retry']);
  f.state.time += 60_000;
  f.state.rows = [];
  await worker.tick();
  assert.equal(f.requests.length, 1);
  const replacement = { ...row, binding_id: row.workspace_id, token: '12'.repeat(32), notification_id: row.task_id };
  f.state.rows = [replacement];
  await worker.tick();
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].body.bindingId, replacement.binding_id);
  assert.equal(f.requests[1].headers[':path'], '/3/device/' + replacement.token);
  assert.ok(!JSON.stringify(f.requests[1]).includes(row.binding_id));
});

test('a sustained outage revokes readiness, failed DB poll does not refresh it or leak row data', async () => {
  const f = fixture();
  f.options.env.APNS_ENVIRONMENTS = 'development';
  f.state.rows = [row];
  f.state.responses = [['reset'], [503], [429, 'TooManyRequests']];
  const worker = createIOSPushWorker(f.options);
  await worker.tick();
  await worker.tick();
  assert.deepEqual(f.heartbeats, [['development']]);
  await worker.tick();
  assert.deepEqual(f.heartbeats.at(-1), []);
  f.state.time += 4 * 60_000;
  await worker.tick();
  assert.equal(f.claims.length, 3);
  f.state.pingError = new Error('private ' + row.token);
  f.state.time += 60_000;
  await worker.tick();
  assert.equal(f.sessions.length, 2);
  assert.ok(f.sessions[1].destroyed);
  assert.equal(f.claims.length, 3);
  f.state.pingError = null;
  f.state.time += 5 * 60_000;
  f.state.failClaim = true;
  await worker.tick();
  assert.equal(f.heartbeats.length, 2);
  assert.deepEqual(f.log.map((event) => event.errorCode), ['provider_unavailable', 'db_unavailable']);
  assert.ok(!JSON.stringify(f.log).includes(row.token));
  f.state.failClaim = false;
  f.state.rows = [];
  await worker.tick();
  assert.deepEqual(f.heartbeats.at(-1), ['development']);
  assert.equal(f.requests.length, 3);
});

test('shutdown retires a stalled connection, releases the lease and prevents new claims', async () => {
  const f = fixture();
  f.state.responses = [['hang']];
  const worker = createIOSPushWorker(f.options);
  const pending = worker.tick();
  await new Promise(setImmediate);
  worker.stop();
  await pending;
  await worker.tick();
  assert.equal(f.claims.length, 1);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.finishes[0][3], ['retry']);
  assert.ok(f.sessions[0].destroyed);
  assert.deepEqual(f.heartbeats, []);
});
