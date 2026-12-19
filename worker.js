importScripts('discord-client.js');

const jobs = new Map();
let deleting = false;
let nextSearchAt = 0;
const searchIntervals = new Set([1000, 2000, 3000, 5000, 10000, 15000, 30000]);
const idPattern = /^[1-9]\d{16,19}$/;

async function preserveTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.autoDiscardable !== true) return;
  await chrome.tabs.update(tabId, { autoDiscardable: false });
  return true;
}

function stop(job) {
  if (!job || job.stopped) return;
  job.stopped = true;
  job.wake?.();
  if (!job.operation) return;
  void chrome.scripting.executeScript({
    target: job.target, world: 'MAIN',
    func: operation => {
      const stopsKey = Symbol.for('discord-cleaner-stops');
      const stops = globalThis[stopsKey] || (globalThis[stopsKey] = new Map());
      const now = Date.now();
      for (const [id, at] of stops) if (now - at > 120000) stops.delete(id);
      stops.set(operation, now);
      window.dispatchEvent(new Event('discord-cleaner-stop-' + operation));
    },
    args: [job.operation],
  }).catch(() => {});
}

async function remote(job, request) {
  let timer;
  job.operation = crypto.randomUUID();
  const deadline = Date.now() + 35000;
  try {
    const [injection] = await Promise.race([
      chrome.scripting.executeScript({
        target: job.target, world: 'MAIN', func: discordRequest,
        args: [{ ...request, guild: job.guild, channel: job.channel, modules: job.modules,
          operation: job.operation, deadline }],
      }).catch(() => []),
      new Promise(resolve => { timer = setTimeout(() => resolve([]), 45000); }),
    ]);
    const result = injection?.result;
    if (!result) {
      if (request.action === 'delete') return { status: 0 };
      throw Error('Discord 탭에서 응답을 받지 못했습니다. 탭을 새로고침하고 다시 조회하세요.');
    }
    if (result.skipped && job.stopped) return null;
    if (result.fatal) throw Error(result.fatal);
    if (result.modules) job.modules = result.modules;
    if (result.identityRetry && request.action === 'delete' && result.status !== 429) {
      throw Error('로그인 계정을 확인하지 못해 삭제 요청을 보내지 않았습니다. 다시 조회하세요.');
    }
    return result;
  } finally {
    job.operation = null;
    clearTimeout(timer);
  }
}

function retryDelay(seconds, fallback) {
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) + 200 : fallback;
}

async function waitOnce(job, milliseconds) {
  if (job.stopped || milliseconds <= 0) return;
  await new Promise(resolve => {
    const timer = setTimeout(resolve, Math.min(milliseconds, 15000));
    job.wake = () => { clearTimeout(timer); resolve(); };
  });
  job.wake = null;
}

async function pause(job, milliseconds) {
  const until = Date.now() + milliseconds;
  while (!job.stopped && Date.now() < until) await waitOnce(job, until - Date.now());
}

// Live intervals use the original response time. A change never shortens a server
// deadline, another tab's interval or the outstanding wait of a stopped preview.
function searchDeadline(job) {
  let until = Math.max(nextSearchAt, job.retryAt || 0);
  for (const other of jobs.values()) {
    if (other.lastSearchAt != null) until = Math.max(until, other.lastSearchAt + other.spacing);
  }
  return until;
}

async function fetchSearchPage(job, request) {
  let shownDeadline = null;
  while (!job.stopped) {
    const until = searchDeadline(job);
    const wait = until - Date.now();
    if (wait <= 0) break;
    if (until !== shownDeadline && (job.retryLabel || job.lastSearchAt == null)) {
      shownDeadline = until;
      const resume = new Date(until).toLocaleTimeString('ko-KR', { hour12: false });
      job.send({ type: 'status', spacing: job.spacing,
        text: `${job.retryLabel || '이전 조회 후 대기 중'} · ${resume} 자동 재개` });
    }
    await waitOnce(job, wait);
  }
  if (job.stopped) return null;
  if (job.retryLabel) job.send({ type: 'status', text: '자동 재개 중…' });
  job.retryLabel = '';
  job.retryAt = 0;
  job.lastSearchAt = Date.now();
  const result = await remote(job, request);
  job.lastSearchAt = Date.now();
  return result;
}

// A 429 explicitly rejects the request. It does not consume the retry budget for
// other failures. Wait before resubmitting the same item, with no catch-up bursts.
async function requestWithCooldown(job, request, progress) {
  let consecutiveDeleteLimits = 0;
  const deletingRow = request.action === 'delete';
  while (!job.stopped) {
    const reply = deletingRow ? await remote(job, request) : await fetchSearchPage(job, request);
    if (!reply || reply.status !== 429) return reply;
    if (deletingRow && !reply.identityRetry && reply.id !== request.rows[0].id) return reply;
    if (!deletingRow) {
      nextSearchAt = Math.max(nextSearchAt, Date.now() + retryDelay(reply.retry, 60000));
      job.retryLabel = `요청 제한 · ${progress}`;
      continue;
    }
    const base = reply.retry > 0 ? 5000 : 60000;
    const backoff = Math.min(base * 2 ** Math.min(consecutiveDeleteLimits++, 8), 900000);
    job.spacing = Math.min(30000, job.spacing + 2000);
    const delay = Math.max(backoff, retryDelay(reply.retry, 0), job.spacing);
    if (job.stopped) break;
    const resume = new Date(Date.now() + delay).toLocaleTimeString('ko-KR', { hour12: false });
    job.send({ type: 'status', spacing: job.spacing, text: `요청 제한 · ${Math.ceil(delay / 1000)}초 대기 후 ${resume} 자동 재개 · ${progress}` });
    await pause(job, delay);
    if (!job.stopped) job.send({ type: 'status', text: `자동 재개 중 · ${progress}` });
  }
  return null;
}

const transient = status => !status || status >= 500;
const accessLost = status => status === 401 || status === 403;

async function search(job) {
  let before = null;
  let author = null;
  let pages = 0;
  let retries = 0;
  let incomplete = false;
  const found = new Set();
  while (!job.stopped) {
    const result = await requestWithCooldown(job, { action: 'search', author, before }, `검색 ${found.size}개`);
    if (!result || job.stopped) break;
    const delayedPage = !result.next && (result.lookingBack || result.total > 0);
    if (result.status !== 200 || result.nonAdvancing || delayedPage) {
      if (accessLost(result.status)) throw Error('Discord에서 이 채널을 검색할 수 없습니다. 로그인과 채널 접근 상태를 확인하세요.');
      const recoverable = transient(result.status) || result.status === 202 || result.nonAdvancing || delayedPage;
      if (!recoverable || retries >= 4) {
        if ((delayedPage || result.nonAdvancing) && result.status === 200) { incomplete = true; break; }
        throw Error(`이전 검색 페이지를 끝까지 받지 못했습니다${result.status !== 200 ? ` (HTTP ${result.status})` : ''}.`);
      }
      job.retryAt = Date.now() + retryDelay(result.retry, 5000);
      retries++;
      job.retryLabel = `검색 대기 (${retries}/4) · 내 글 ${found.size.toLocaleString()}개`;
      continue;
    }
    retries = 0;
    author = result.account;
    if (!result.next) break;
    before = result.next;
    pages++;
    const rows = result.rows.filter(row => !found.has(row.id) && found.add(row.id));
    job.send({ type: 'page', rows, accountName: result.accountName, pages, spacing: job.spacing });
  }
  job.send({ type: 'scan-finished', count: found.size, stopped: job.stopped, incomplete });
}

async function remove(job, rows) {
  const author = rows[0]?.author;
  if (!idPattern.test(author || '') || rows.some(row =>
    !idPattern.test(row?.id || '') || row.author !== author || row.channel !== job.channel)) {
    throw Error('삭제할 메시지의 계정과 채널을 확인하지 못했습니다. 다시 조회하세요.');
  }
  const unique = [...new Map(rows.map(row => [row.id, row])).values()];
  const counts = { total: 0, absent: 0, failed: 0, unknown: 0, requested: unique.length };
  let reason = '';
  for (const row of unique) {
    if (job.stopped) break;
    const reply = await requestWithCooldown(job, { action: 'delete', author, rows: [row] },
      `처리 ${counts.total + counts.absent}/${counts.requested}개`);
    if (!reply) break;
    const settled = [];
    const rejected = reply.status >= 400 && reply.status < 500 && reply.status !== 408;
    if (reply.id !== row.id || (reply.status !== 204 && !rejected)) {
      counts.unknown++;
      reason = '삭제 결과 미확인' + (reply.status ? ' (HTTP ' + reply.status + ')' : '') +
        ' · 자동 재시도 없이 중단했습니다. 메시지를 다시 불러오세요.';
    } else if (reply.status === 204) {
      counts.total++;
      settled.push(row.id);
    } else if (reply.status === 404 && reply.code === 10008) {
      counts.absent++;
      settled.push(row.id);
    } else {
      counts.failed++;
      reason = '삭제 거부 (HTTP ' + reply.status + (reply.code ? ' · 코드 ' + reply.code : '') +
        ') · 로그인과 채널 권한을 확인하세요.';
    }
    job.send({ type: 'delete-progress', ...counts, settled, spacing: job.spacing, uncertain: counts.unknown ? row.id : null });
    if (reason || job.stopped) break;
    if (counts.total + counts.absent < unique.length) await pause(job, job.spacing);
  }
  job.send({ type: 'delete-finished', ...counts, stopped: job.stopped, reason });
}

chrome.runtime.onConnect.addListener(port => {
  const tabId = port.sender?.tab?.id;
  const source = /^https:\/\/discord\.com\/channels\/(\d{17,20})\/(\d{17,20})(?:\/\d{17,20})?\/?(?:[?#]|$)/.exec(port.sender?.url ?? '');
  if (port.name !== 'discord-web-cleaner-job' || !Number.isInteger(tabId) || !source || port.sender.frameId !== 0) return;
  let connected = true;
  let job;
  const send = message => {
    if (!connected) return;
    try { port.postMessage(message); }
    catch { connected = false; stop(job); }
  };
  port.onDisconnect.addListener(() => {
    connected = false;
    stop(job);
  });
  port.onMessage.addListener(async request => {
    if (request?.action === 'stop') {
      stop(job);
      return;
    }
    if (request?.action === 'set-search-spacing') {
      if (job?.action !== 'search' || job.stopped || jobs.get(tabId) !== job ||
          !searchIntervals.has(request.searchSpacing)) return;
      job.spacing = request.searchSpacing;
      send({ type: 'spacing', spacing: job.spacing });
      for (const pending of jobs.values()) {
        if (pending.action === 'search') pending.wake?.();
      }
      return;
    }
    if (job) return;
    if (jobs.has(tabId)) {
      send({ type: 'error', text: '이 탭에서 진행 중인 작업이 있습니다.' });
      send({ type: 'done' });
      return;
    }
    if (!['search', 'delete'].includes(request?.action)) return;
    const target = /^\/channels\/(\d{17,20})\/(\d{17,20})$/.exec(request.path ?? '');
    if (!target) { send({ type: 'error', text: '서버 채널 주소를 확인할 수 없습니다.' }); send({ type: 'done' }); return; }
    const isDelete = request.action === 'delete';
    if (isDelete && deleting) {
      send({ type: 'error', text: '다른 탭에서 삭제 중입니다. 완료 후 다시 시도하세요.' });
      send({ type: 'done' });
      return;
    }
    if (isDelete) deleting = true;
    const documentId = port.sender.documentId;
    job = { tabId, target: documentId ? { tabId, documentIds: [documentId] } : { tabId }, guild: target[1], channel: target[2], send, stopped: false };
    job.action = request.action;
    job.spacing = isDelete
      ? ([2000, 3000, 5000, 10000].includes(request.spacing) ? request.spacing : 2000)
      : (searchIntervals.has(request.searchSpacing) ? request.searchSpacing : 2000);
    jobs.set(tabId, job);
    let restoreTab = false;
    // Pending requests or Discord rate-limit waits can exceed Chrome's normal worker idle time.
    const heartbeat = setInterval(() => { void chrome.runtime.getPlatformInfo().catch(() => {}); }, 20000);
    try {
      restoreTab = await preserveTab(tabId).catch(() => false);
      if (request.action === 'search') await search(job);
      else if (Array.isArray(request.rows) && request.rows.length) await remove(job, request.rows);
      else throw Error('선택한 메시지가 없습니다.');
    } catch (error) {
      send({ type: 'error', text: job.stopped ? '작업을 중지했습니다.' : error?.message ?? 'Discord 요청을 완료하지 못했습니다.' });
    } finally {
      clearInterval(heartbeat);
      if (restoreTab) await chrome.tabs.update(tabId, { autoDiscardable: true }).catch(() => {});
      if (isDelete) deleting = false;
      if (job.lastSearchAt != null) nextSearchAt = Math.max(nextSearchAt, job.lastSearchAt + job.spacing);
      jobs.delete(tabId);
      send({ type: 'done' });
    }
  });
});
