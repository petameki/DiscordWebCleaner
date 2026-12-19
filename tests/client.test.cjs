'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../discord-client.js'), 'utf8');

const guild = '111111111111111111';
const channel = '222222222222222222';
const accountId = '333333333333333333';
const otherId = '444444444444444444';
const msgA = '555555555555555555';
const msgB = '555555555555555550';
const msgC = '555555555555555540';

function createClientEnv({
  origin = 'https://discord.com',
  pathname = `/channels/${guild}/${channel}`,
  http,
  userStore = { constructor: { displayName: 'UserStore' }, getCurrentUser: () => ({ id: accountId, username: 'tester' }) },
  includeUserStore = true,
  transportId = '620632',
  userStoreId = '287809',
  preStops = [],
  clock = Date,
} = {}) {
  const listeners = new Map();
  let factoryStringifyCount = 0;
  const cache = {
    [transportId]: { exports: http },
  };
  if (includeUserStore) cache[userStoreId] = { exports: userStore };
  const factories = new Proxy({
    '999999': function dummyFactory() { return 'unrelated'; },
  }, {
    ownKeys(target) {
      factoryStringifyCount++;
      return Reflect.ownKeys(target);
    },
  });
  const runtime = Object.assign(id => cache[id]?.exports, { c: cache, m: factories });
  const chunks = [];
  chunks.push = function (...items) {
    for (const item of items) {
      if (typeof item?.[2] === 'function') item[2](runtime);
    }
    return Array.prototype.push.apply(this, items);
  };

  const context = {
    location: { origin, pathname },
    document: { scripts: [{ src: 'https://discord.com/assets/web.abc123.js' }] },
    AbortController,
    Date: clock,
    Event: class Event { constructor(type) { this.type = type; } },
    Map,
    Set,
    Symbol,
    setTimeout,
    clearTimeout,
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      listeners.set(type, list.filter(item => item !== fn));
    },
    dispatchEvent(ev) {
      for (const fn of [...(listeners.get(ev.type) ?? [])]) fn(ev);
    },
    webpackChunkdiscord_app: chunks,
  };
  context.window = context;
  context.globalThis = context;
  if (preStops.length) {
    const stopsKey = Symbol.for('discord-cleaner-stops');
    context[stopsKey] = new Map(preStops.map(op => [op, Date.now()]));
  }
  const run = vm.runInNewContext(`${source}\ndiscordRequest;`, context);
  return {
    run: request => run({
      guild, channel, operation: 'op-1', deadline: Date.now() + 30000, ...request,
    }),
    dispatchStop: (op = 'op-1') => context.dispatchEvent(new context.Event('discord-cleaner-stop-' + op)),
    stops: () => context[Symbol.for('discord-cleaner-stops')],
    factoryScans: () => factoryStringifyCount,
    loadUserStore: () => { cache[userStoreId] = { exports: userStore }; },
    chunks,
  };
}

function makeTransport(overrides = {}) {
  const noop = async () => ({ status: 204 });
  return { get: noop, del: noop, put: noop, post: noop, patch: noop, ...overrides };
}

test('reject wrong origin or channel before touching webpack', async () => {
  const env = createClientEnv({
    origin: 'https://ptb.discord.com',
    http: makeTransport(),
  });
  const result = await env.run({ action: 'search' });
  assert.match(result.fatal, /서버 또는 채널이 바뀌었습니다/);
});

test('skip immediately when pre-stopped and clean up stop marker', async () => {
  let called = false;
  const env = createClientEnv({
    http: makeTransport({ del: async () => { called = true; return { status: 204 }; } }),
    preStops: ['op-1'],
  });
  const result = await env.run({
    action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel }],
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { skipped: true, status: 0 });
  assert.equal(called, false);
  assert.equal(env.stops().has('op-1'), false);
  assert.equal(env.factoryScans(), 0);
});

test('cache missing UserStore so subsequent calls skip webpack factory scans', async () => {
  let meCalls = 0;
  const http = makeTransport({
    get: async ({ url }) => {
      if (url === '/users/@me') {
        meCalls++;
        return { status: 200, body: { id: accountId, username: 'me' } };
      }
      return { status: 200, body: { messages: [], total_results: 0 } };
    },
  });
  const env = createClientEnv({ http, includeUserStore: false });
  const first = await env.run({ action: 'search' });
  const scansAfterFirst = env.factoryScans();
  assert.equal(first.status, 200);
  assert.equal(first.modules.users, null);
  assert.ok(scansAfterFirst > 0);
  const second = await env.run({ action: 'search', modules: first.modules });
  assert.equal(second.status, 200);
  assert.equal(meCalls, 2);
  assert.equal(env.factoryScans(), scansAfterFirst);
});

test('pick up a late UserStore immediately without a second factory scan', async () => {
  let lookups = 0;
  const env = createClientEnv({
    includeUserStore: false,
    http: makeTransport({ get: async ({ url }) => {
      if (url !== '/users/@me') return { status: 200, body: { messages: [] } };
      if (++lookups > 1) return { status: 429 };
      return { status: 200, body: { id: accountId } };
    } }),
  });
  const first = await env.run({ action: 'search' });
  const scans = env.factoryScans();
  env.loadUserStore();
  const next = await env.run({ action: 'search', modules: first.modules, author: accountId });
  assert.equal(next.status, 200);
  assert.equal(next.modules.users, '287809');
  assert.equal(lookups, 1);
  assert.equal(env.factoryScans(), scans);
});

test('retry discovery at a different ID after a bounded miss, without sliding the deadline', async () => {
  let now = Date.now();
  let lookups = 0;
  const env = createClientEnv({
    includeUserStore: false, userStoreId: '123456', clock: { now: () => now },
    http: makeTransport({ get: async ({ url }) => {
      if (url !== '/users/@me') return { status: 200, body: { messages: [] } };
      lookups++;
      return { status: 200, body: { id: accountId } };
    } }),
  });
  const first = await env.run({ action: 'search' });
  const scans = env.factoryScans();
  now += 20000;
  const second = await env.run({ action: 'search', modules: first.modules });
  assert.equal(env.factoryScans(), scans);
  env.loadUserStore();
  now += 10001;
  const third = await env.run({ action: 'search', modules: second.modules, deadline: now + 30000 });
  assert.equal(third.modules.users, '123456');
  assert.equal(lookups, 2);
  assert.equal(env.factoryScans(), scans + 1);
});

test('a newly available store must still match the account selected for deletion', async () => {
  let deletes = 0;
  const env = createClientEnv({
    includeUserStore: false,
    userStore: { constructor: { displayName: 'UserStore' }, getCurrentUser: () => ({ id: otherId }) },
    http: makeTransport({
      get: async ({ url }) => ({ status: 200, body: url === '/users/@me' ? { id: accountId } : { messages: [] } }),
      del: async () => { deletes++; return { status: 204 }; },
    }),
  });
  const first = await env.run({ action: 'search' });
  env.loadUserStore();
  const result = await env.run({ action: 'delete', modules: first.modules, author: accountId,
    rows: [{ id: msgA, author: accountId, channel }] });
  assert.equal(deletes, 0);
  assert.match(result.fatal, /계정이 바뀌었습니다/);
});

test('return identityRetry with cached modules when /users/@me hits 429', async () => {
  const http = makeTransport({
    get: async () => ({
      status: 429,
      body: { retry_after: 2.5 },
      headers: { get: name => (name === 'Retry-After' ? '4' : null) },
    }),
  });
  const env = createClientEnv({ http, includeUserStore: false });
  const result = await env.run({ action: 'search' });
  assert.equal(result.identityRetry, true);
  assert.equal(result.status, 429);
  assert.equal(result.retry, 4);
  assert.equal(result.modules.transport, '620632');
  assert.equal(result.modules.users, null);
  assert.equal('headers' in result, false);
});

test('search filters out bots, webhooks, non-hits, other channels and non-content types while advancing next', async () => {
  const http = makeTransport({
    get: async () => ({
      status: 200,
      body: {
        total_results: 6,
        doing_deep_historical_index: false,
        messages: [[
          { id: msgA, channel_id: channel, author: { id: accountId }, type: 0, content: 'keep' },
          { id: '555555555555555554', channel_id: channel, author: { id: accountId, bot: true }, type: 0, content: 'bot' },
          { id: '555555555555555553', channel_id: channel, author: { id: accountId }, webhook_id: '123', type: 0, content: 'hook' },
          { id: '555555555555555552', channel_id: channel, author: { id: accountId }, hit: false, type: 0, content: 'context' },
          { id: msgB, channel_id: channel, author: { id: accountId }, type: 19, pinned: true, content: 'reply',
            attachments: [{ filename: 'a.png', content_type: 'image/png' }] },
          { id: msgC, channel_id: channel, author: { id: accountId }, type: 6, content: '' },
          { id: '555555555555555530', channel_id: otherId, author: { id: accountId }, type: 0, content: 'wrong channel' },
        ]],
      },
    }),
  });
  const env = createClientEnv({ http });
  const result = await env.run({ action: 'search' });
  assert.equal(result.status, 200);
  assert.equal(result.next, msgC);
  assert.equal(result.nonAdvancing, false);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].text, 'keep');
  assert.equal(result.rows[1].reply, true);
  assert.equal(result.rows[1].pinned, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.rows[1].attachments)), [{ name: 'a.png', mime: 'image/png' }]);
});

test('delete rejects invalid targets before calling http.del', async () => {
  let deleteCalls = 0;
  const env = createClientEnv({
    http: makeTransport({ del: async () => { deleteCalls++; return { status: 204 }; } }),
  });
  for (const request of [
    { action: 'delete', author: otherId, rows: [{ id: msgA, author: otherId, channel }] },
    { action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel: otherId }] },
    { action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel }, { id: msgB, author: accountId, channel }] },
    { action: 'delete', author: accountId, rows: [{ id: 'bad-id', author: accountId, channel }] },
  ]) {
    const result = await env.run(request);
    assert.ok(result.fatal);
  }
  assert.equal(deleteCalls, 0);
});

test('delete maps network errors to status 0 and ignores stop after submission', async () => {
  const errorEnv = createClientEnv({
    http: makeTransport({
      del: async () => { throw new Error('network down'); },
    }),
  });
  const errResult = await errorEnv.run({
    action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel }],
  });
  assert.equal(errResult.status, 0);
  assert.equal(errResult.id, msgA);

  let abortedAfterSubmit = null;
  const submitEnv = createClientEnv({
    http: makeTransport({
      del: async ({ signal }) => {
        submitEnv.dispatchStop('op-1');
        abortedAfterSubmit = signal.aborted;
        return { status: 204 };
      },
    }),
  });
  const okResult = await submitEnv.run({
    action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel }],
  });
  assert.equal(abortedAfterSubmit, false);
  assert.equal(okResult.status, 204);
});

test('parse HTTP-date Retry-After headers and API error codes', async () => {
  const future = new Date(Date.now() + 5000).toUTCString();
  const env = createClientEnv({
    http: makeTransport({
      del: async () => {
        const error = new Error('forbidden');
        error.response = {
          status: 403,
          body: { code: 50001 },
          headers: { 'retry-after': future },
        };
        throw error;
      },
    }),
  });
  const result = await env.run({
    action: 'delete', author: accountId, rows: [{ id: msgA, author: accountId, channel }],
  });
  assert.equal(result.status, 403);
  assert.equal(result.code, 50001);
  assert.ok(result.retry > 2 && result.retry <= 6);
});

test('stop during search returns skipped immediately even if transport ignores abort', async () => {
  let started, finishSearch;
  const searchStarted = new Promise(resolve => { started = resolve; });
  const env = createClientEnv({
    http: makeTransport({
      get: () => new Promise(resolve => {
        finishSearch = () => resolve({ status: 200, body: { messages: [], total_results: 0 } });
        started();
      }),
    }),
  });
  const pending = env.run({ action: 'search' });
  await searchStarted;
  env.dispatchStop('op-1');
  let timeout;
  try {
    const result = await Promise.race([pending, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('stopped search waited for late response')), 2000);
    })]);
    assert.equal(result.skipped, true);
    assert.equal(result.status, 0);
    assert.equal(result.modules.transport, '620632');
  } finally {
    clearTimeout(timeout);
    finishSearch();
    await pending;
  }
});

test('read removes its abort listener once the request settles', async () => {
  let removed = 0;
  let capturedSignal;
  const origAdd = AbortSignal.prototype.addEventListener;
  const origRemove = AbortSignal.prototype.removeEventListener;
  AbortSignal.prototype.addEventListener = function (...args) {
    capturedSignal = this;
    return origAdd.apply(this, args);
  };
  AbortSignal.prototype.removeEventListener = function (...args) {
    if (this === capturedSignal && args[0] === 'abort') removed++;
    return origRemove.apply(this, args);
  };
  try {
    const env = createClientEnv({
      includeUserStore: false,
      http: makeTransport({
        get: async ({ url }) => url === '/users/@me'
          ? { status: 200, body: { id: accountId, username: 'me' } }
          : { status: 200, body: { messages: [], total_results: 0 } },
      }),
    });
    const result = await env.run({ action: 'search' });
    assert.equal(result.status, 200);
    assert.equal(removed, 2);
  } finally {
    AbortSignal.prototype.addEventListener = origAdd;
    AbortSignal.prototype.removeEventListener = origRemove;
  }
});
