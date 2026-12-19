// Injected into MAIN. Keep dependencies inside the function.
async function discordRequest(request) {
  const stopsKey = Symbol.for('discord-cleaner-stops');
  const controller = new AbortController();
  let submitted = false;
  // Stop can cancel preflight. An already submitted deletion needs its actual result.
  const cancel = () => { if (!submitted) controller.abort(); };
  const event = 'discord-cleaner-stop-' + request.operation;
  window.addEventListener(event, cancel, { once: true });
  if (globalThis[stopsKey]?.delete(request.operation)) controller.abort();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    return await perform();
  } finally {
    clearTimeout(timer);
    window.removeEventListener(event, cancel);
    globalThis[stopsKey]?.delete(request.operation);
  }

  async function perform() {
    if (controller.signal.aborted) return { skipped: true, status: 0 };
    const idPattern = /^[1-9]\d{16,19}$/;
    function sameChannel() {
      const target = /^\/channels\/(\d{17,20})\/(\d{17,20})(?:\/\d{17,20})?\/?$/.exec(location.pathname);
      return location.origin === 'https://discord.com' && target?.[1] === request.guild && target?.[2] === request.channel;
    }
    if (!sameChannel()) {
      return { fatal: 'Discord 탭의 서버 또는 채널이 바뀌었습니다.' };
    }

    const captured = new Set();
    const chunks = window.webpackChunkdiscord_app;
    if (Array.isArray(chunks)) {
      // Several Discord webpack loaders can share the same chunk queue.
      const probe = [[Symbol()], {}, value => {
        if (typeof value === 'function' && value.c) captured.add(value);
      }];
      chunks.push(probe);
      if (chunks.at(-1) === probe) chunks.pop();
    }
    const runtimes = [...captured].map(value => ({ value, size: Object.keys(value.c).length }))
      .sort((a, b) => b.size - a.size);
    if (!runtimes.length) {
      return { fatal: 'Discord 웹 코드가 로드되지 않았습니다. 채널 탭을 새로고침하고 다시 시도하세요.' };
    }

    function exportedMember(exported, test) {
      if (!exported || !['object', 'function'].includes(typeof exported)) return null;
      try { if (test(exported)) return exported; } catch { /* An export may be a lazy proxy. */ }
      for (const key of Object.getOwnPropertyNames(exported)) {
        try {
          const value = exported[key];
          if (value && test(value)) return value;
        } catch { /* Ignore unrelated lazy exports. */ }
      }
      return null;
    }

    async function findModule(runtime, hint, markers, test, knownId, { fallback = test, scan = true } = {}) {
      for (const id of new Set([hint, knownId])) {
        if (!/^\d+$/.test(id ?? '')) continue;
        try {
          const value = exportedMember(await runtime.c[id]?.exports, test);
          if (value) return { id, value };
        } catch { /* Continue with other modules. */ }
      }

      if (!scan) return {};
      for (const [id, factory] of Object.entries(runtime.m ?? {})) {
        if (typeof factory !== 'function') continue;
        const code = Function.prototype.toString.call(factory);
        if (!markers.every(marker => code.includes(marker))) continue;
        try {
          const value = exportedMember(await (runtime.c[id]?.exports ?? runtime(id)), test);
          if (value) return { id, value };
        } catch { /* One unavailable factory should not hide other matches. */ }
      }

      // Client builds can wrap their factories or omit debug strings.
      for (const [id, module] of Object.entries(runtime.c)) {
        try {
          const exported = module?.exports;
          const value = exportedMember(exported, fallback) ?? exportedMember(exported?.[runtime.aE], fallback);
          if (value) return { id, value };
        } catch { /* Continue with other initialized exports. */ }
      }
      return {};
    }

    const transportShape = value => typeof value === 'object' && value !== null &&
      ['get', 'del', 'put', 'post', 'patch'].every(key => Object.hasOwn(value, key) && typeof value[key] === 'function');
    const boundTransport = value => transportShape(value) && value.get.name.startsWith('bound ') &&
      ['del', 'put', 'post', 'patch'].every(key => value[key].name === value.get.name);
    let runtime;
    let transport;
    for (const candidate of runtimes) {
      const result = await findModule(candidate.value, request.modules?.transport,
        ['failImmediatelyWhenRateLimited', 'onRequestCreated', 'interceptResponse', 'retry_after'], transportShape, '620632', { fallback: boundTransport });
      if (result.value) { runtime = candidate.value; transport = result; break; }
    }
    const http = transport?.value;
    if (!http) {
      const appBuild = [...document.scripts].map(script => script.src).find(src => /\/assets\/web\.[a-z0-9]+\.js$/i.test(src));
      const marker = appBuild?.match(/web\.([a-z0-9]+)\.js$/i)?.[1] ?? '확인 불가';
      return { fatal: `Discord 요청 기능을 찾지 못했습니다. (웹 빌드 ${marker} · 런타임별 모듈 ${runtimes.map(entry => entry.size).join('/')}개)` };
    }

    // Return seconds only. Do not pass headers or request metadata to the extension.
    function retrySeconds(response) {
      let seconds = 0;
      for (const part of [response, response?.response]) {
        if (!part) continue;
        const bodyWait = Number(part.body?.retry_after);
        if (Number.isFinite(bodyWait)) seconds = Math.max(seconds, bodyWait);
        try {
          const headers = part.headers;
          const raw = headers?.get?.('Retry-After') ?? headers?.['retry-after'] ?? headers?.['Retry-After'];
          if (raw == null) continue;
          const headerWait = Number.isFinite(Number(raw)) ? Number(raw) : (Date.parse(raw) - Date.now()) / 1000;
          if (Number.isFinite(headerWait)) seconds = Math.max(seconds, headerWait);
        } catch { /* Some client wrappers don't expose response headers. */ }
      }
      return seconds;
    }

    // A resolved promise without an HTTP status is not proof of deletion.
    async function call(method, options) {
      if (controller.signal.aborted || Date.now() >= request.deadline || !sameChannel()) {
        return { status: 0, skipped: true };
      }
      try {
        if (method === 'del') submitted = true;
        const response = await http[method]({
          ...options, signal: controller.signal, failImmediatelyWhenRateLimited: true,
        });
        return { status: Number(response?.status) || 0, body: response?.body, retry: retrySeconds(response) };
      } catch (error) {
        const status = Number(error?.response?.status) || Number(error?.status);
        return { status: status >= 400 ? status : 0, body: error?.body ?? error?.response?.body,
          retry: retrySeconds(error) };
      }
    }

    // A transport may ignore AbortSignal. Only race reads, never a submitted deletion.
    async function read(options) {
      let onAbort;
      const aborted = new Promise(resolve => {
        onAbort = () => resolve({ status: 0, skipped: true });
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });
      try {
        return await Promise.race([call('get', options), aborted]);
      } finally {
        controller.signal.removeEventListener('abort', onAbort);
      }
    }

    // Always probe known IDs. Only throttle full scans, never cache account identity.
    const cached = request.modules;
    const recentMiss = cached?.users === null && cached.transport === transport.id &&
      cached.usersRetryAt > Date.now();
    const users = await findModule(runtime, cached?.users, ['"UserStore"', 'getCurrentUser'],
      value => value.constructor?.displayName === 'UserStore' && typeof value.getCurrentUser === 'function',
      '287809', { scan: !recentMiss });
    const modules = { transport: transport.id, users: users.id ?? null };
    if (!users.id) modules.usersRetryAt = recentMiss ? cached.usersRetryAt : Date.now() + 30000;
    let account;
    try { account = users.value?.getCurrentUser(); } catch { /* Resolve the identity through the same session below. */ }
    if (!idPattern.test(account?.id || '')) {
      const identity = await read({ url: '/users/@me' });
      if (!idPattern.test(identity.body?.id || '') || identity.status !== 200) {
        if (!identity.status || identity.status === 429 || identity.status >= 500) {
          return { identityRetry: true, status: identity.status, retry: identity.retry, modules,
            ...(identity.skipped ? { skipped: true } : {}) };
        }
        return { fatal: `Discord에서 로그인한 계정을 확인하지 못했습니다. (계정 응답 HTTP ${identity.status})` };
      }
      account = identity.body;
    }
    if (request.author && request.author !== account.id) return { fatal: '로그인한 계정이 바뀌었습니다. 다시 조회하세요.' };

    if (request.action === 'search' && (!request.before || idPattern.test(request.before))) {
      const query = { author_id: [account.id], channel_id: [request.channel], limit: 25, sort_by: 'timestamp', sort_order: 'desc' };
      if (request.before) query.max_id = request.before;
      const reply = await read({ url: `/guilds/${request.guild}/messages/search`, query });
      if (reply.status !== 200 || !Array.isArray(reply.body?.messages)) {
        if (reply.status === 200) return { fatal: '검색 결과 형식을 확인할 수 없습니다. Discord 웹 버전을 확인하세요.' };
        return { status: reply.status, retry: reply.retry, modules,
          ...(reply.skipped ? { skipped: true } : {}) };
      }

      const records = reply.body.messages.flat().filter(message =>
        idPattern.test(message?.id || '') && message.channel_id === request.channel &&
        message.author?.id === account.id && !message.author.bot && !message.webhook_id && message.hit !== false);
      const older = records.filter(message => !request.before || BigInt(message.id) < BigInt(request.before));
      let next = null;
      for (const message of older) {
        if (!next || BigInt(message.id) < BigInt(next)) next = message.id;
      }
      return {
        status: 200, account: account.id, accountName: String(account.username ?? '').slice(0, 80), next, modules,
        total: Number.isInteger(reply.body.total_results) ? reply.body.total_results : null,
        nonAdvancing: Boolean(reply.body.messages.length && !older.length),
        lookingBack: Boolean(reply.body.doing_deep_historical_index),
        rows: older.filter(message => message.type === 0 || message.type === 19).map(message => ({
          id: message.id, channel: request.channel, author: account.id,
          text: typeof message.content === 'string' ? message.content : '',
          reply: message.type === 19, pinned: message.pinned === true,
          edited: message.edited_timestamp ?? null,
          attachments: Array.isArray(message.attachments) ? message.attachments.map(file => ({
            name: String(file?.filename ?? '첨부파일'), mime: String(file?.content_type ?? ''),
          })) : [],
        })),
      };
    }

    if (request.action === 'delete' && request.author === account.id && Array.isArray(request.rows) &&
        request.rows.length === 1 && request.rows.every(row =>
          idPattern.test(row?.id || '') && row.author === account.id && row.channel === request.channel)) {
      const [row] = request.rows;
      const reply = await call('del', { url: `/channels/${request.channel}/messages/${row.id}` });
      if (reply.skipped) {
        return { skipped: true, status: 0, fatal: '요청 전 중지되었거나 채널이 바뀌었습니다. 다시 조회하세요.' };
      }
      return { id: row.id, status: reply.status, code: Number(reply.body?.code) || 0,
        retry: reply.retry, modules };
    }
    return { fatal: '현재 채널과 내 계정으로 확인된 요청만 처리할 수 있습니다.' };
  }
}
