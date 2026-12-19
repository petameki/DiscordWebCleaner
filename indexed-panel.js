(() => {
  'use strict';
  const id = 'local-discord-message-cleaner';
  const previous = document.getElementById(id);
  if (previous && previous === globalThis.discordCleanerHost) {
    previous.hidden = false;
    globalThis.discordCleanerReopen();
    return;
  }
  previous?.remove();
  const core = globalThis.discordCleanerCore;
  const host = document.createElement('div');
  host.id = id;
  const panel = host.attachShadow({ mode: 'closed' });
  panel.innerHTML = globalThis.discordCleanerView;
  document.body.append(host);
  globalThis.discordCleanerHost = host;
  const ui = Object.fromEntries([...panel.querySelectorAll('[id]')].map(el => [el.id, el]));
  const box = panel.querySelector('section');
  const tabs = [...panel.querySelectorAll('[data-type]')];
  const filters = [ui.query, ui.from, ui.to, ui.exclude, ui.max];
  const path = () => /^(\/channels\/\d{17,20}\/\d{17,20})(?:\/\d{17,20})?\/?$/.exec(location.pathname)?.[1] ?? '';
  const n = value => value.toLocaleString('ko-KR');
  const initialNote = ui.loadStatus.textContent;
  const status = message => {
    ui.status.textContent = message;
    ui.loadStatus.textContent = message;
  };
  const pageSize = 30;
  const found = new Map();
  const selected = new Set();
  let matches = [], page = 0, anchor = null, type = '', preview = '', account = '';
  let running = null, stale = false, partial = false, invalid = '', scanned = false;
  let predicate = core.matcher({});
  const current = () => Boolean(preview && preview === path() && !stale);
  const locked = () => Boolean(running || !ui.confirmation.hidden);
  const display = i => matches[ui.sort.value === 'asc' ? matches.length - 1 - i : i];
  const limit = () => Math.ceil(matches.length / pageSize);
  const context = () => {
    ui.context.textContent = preview ? [account, '#' + preview.split('/').at(-1)].filter(Boolean).join('  ·  ') : 'Discord Web Cleaner · 3.1.2';
    ui.context.title = ui.context.textContent;
  };

  function selectedPinCount() {
    let total = 0;
    for (const key of selected) if (found.get(key)?.pinned) total++;
    return total;
  }

  function sync() {
    const busy = locked();
    const canSelect = current() && !busy && !invalid;
    const count = selected.size;
    const pinned = canSelect ? selectedPinCount() : 0;
    for (const el of [...filters, ...tabs, ui.sort, ui.reset, ui.filters]) el.disabled = busy;
    const loading = running?.action === 'search';
    const showResults = !loading && (scanned || found.size > 0);
    ui.welcome.hidden = showResults;
    for (const area of [ui.tools, ui.items, ui.results, ui.footer]) area.hidden = !showResults;
    ui.scan.disabled = busy;
    ui.loadLabel.textContent = loading
      ? `${running.stopping ? '중지 중' : '불러오는 중'} (${n(found.size)}개)` : '내 메시지 불러오기';
    ui.cancelScan.hidden = !loading;
    ui.cancelScan.disabled = !loading || running.stopping;
    ui.reload.hidden = Boolean(running);
    ui.reload.disabled = busy;
    ui.stop.hidden = running?.action !== 'delete';
    ui.stop.disabled = !running || running.stopping;
    ui.searchSpacing.disabled = busy && (running?.action !== 'search' || running.stopping);
    ui.spacing.disabled = busy;
    ui.close.title = running ? '작업 중지' : '닫고 목록 지우기';
    ui.close.setAttribute('aria-label', ui.close.title);
    ui.all.disabled = !canSelect || !matches.length;
    ui.all.indeterminate = count > 0 && count < matches.length;
    ui.all.checked = count > 0 && count === matches.length;
    for (const field of ui.items.querySelectorAll('input')) {
      field.checked = selected.has(field.value);
      field.disabled = !canSelect;
    }
    ui.matches.textContent = `${n(matches.length)} / ${n(found.size)}개`;
    ui.count.textContent = `${n(count)}개 선택`;
    ui.export.disabled = !canSelect || !count;
    ui.remove.disabled = !canSelect || !count;
    ui.actions.hidden = !ui.confirmation.hidden;
    ui.confirm.disabled = ui.confirmation.hidden || !count || !current() ||
      (!ui.confirmLine.hidden && ui.amount.value !== String(count));
    ui.notice.textContent = [invalid, partial && '일부 결과만 가져왔습니다.',
      pinned && `고정 글 ${n(pinned)}개가 선택돼 있어요.`,
      stale && '메시지를 다시 불러오세요.'].filter(Boolean).join(' ');
    ui.alerts.hidden = !ui.notice.textContent;
    ui.omitPins.hidden = !pinned || !canSelect;
    ui.pages.hidden = !showResults || limit() <= 1;
    ui.prev.disabled = page === 0;
    ui.next.disabled = page + 1 >= limit();
    ui.pageLabel.textContent = `${page + 1} / ${limit()}`;
  }

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function item(row, index) {
    const article = element('article');
    const field = element('input');
    field.type = 'checkbox';
    field.value = row.id;
    field.setAttribute('aria-label', row.label + ' 메시지 선택');
    field.onclick = e => {
      if (locked() || !current()) return;
      const start = e.shiftKey && anchor !== null ? anchor : index;
      for (let i = Math.min(start, index); i <= Math.max(start, index); i++) {
        const key = display(i).id;
        if (field.checked) selected.add(key);
        else selected.delete(key);
      }
      anchor = index;
      sync();
    };
    const content = element('div', 'grow');
    const meta = element('div', 'meta');
    const date = element('time', '', row.label);
    date.dateTime = row.time;
    meta.append(date);
    if (row.pinned) meta.append(element('span', 'badge pin', '고정'));
    if (row.reply) meta.append(element('span', 'badge', '답글'));
    if (row.edited) meta.append(element('span', 'badge', '수정됨'));
    const link = element('a', '', '원본 ↗');
    link.href = 'https://discord.com' + preview + '/' + row.id;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    meta.append(link);
    const body = element('div', 'body', row.text || (row.attachments.length ? '' : '본문 없는 메시지'));
    body.dir = 'auto';
    content.append(meta, body);
    if (row.text) {
      const expand = element('button', 'ghost expand', '펼치기');
      expand.hidden = true;
      expand.onclick = () => {
        const full = body.classList.toggle('full');
        expand.textContent = full ? '접기' : '펼치기';
        expand.setAttribute('aria-expanded', String(full));
      };
      content.append(expand);
    }
    for (const file of row.attachments) content.append(element('div', 'file', '첨부 · ' + file.name));
    article.append(field, content);
    return article;
  }

  function measure() {
    for (const control of ui.items.querySelectorAll('.expand')) {
      const body = control.previousElementSibling;
      control.hidden = !body.classList.contains('full') && body.scrollHeight <= body.clientHeight + 1;
    }
  }

  function render() {
    if (running?.action === 'search' || (!scanned && !found.size)) {
      ui.items.replaceChildren();
      sync();
      return;
    }
    page = Math.max(0, Math.min(page, limit() - 1));
    const fragment = document.createDocumentFragment();
    for (let i = page * pageSize; i < Math.min(matches.length, (page + 1) * pageSize); i++) {
      fragment.append(item(display(i), i));
    }
    if (!matches.length) {
      const empty = element('div');
      empty.id = 'empty';
      empty.append(ui.scan.querySelector('svg').cloneNode(true));
      const title = found.size ? '조건에 맞는 글이 없어요' : '표시할 메시지가 없어요';
      empty.append(element('h3', '', title), element('small', '', found.size ?
        '검색어나 필터를 바꿔 보세요.' : '새 글이 있다면 다시 불러오기를 눌러 주세요.'));
      fragment.append(empty);
    }
    ui.items.replaceChildren(fragment);
    sync();
    requestAnimationFrame(measure);
  }

  function newestFirst(a, b) {
    return b.id.length - a.id.length || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
  }

  function applyFilters() {
    if (locked()) return;
    const hadSelection = selected.size > 0;
    selected.clear();
    anchor = null;
    page = 0;
    ui.items.scrollTop = 0;
    invalid = ui.from.value && ui.to.value && ui.from.value > ui.to.value ? '종료일이 시작일보다 빠릅니다.' :
      !ui.max.validity.valid ? '최대 글자 수는 0 이상의 정수여야 합니다.' : '';
    predicate = invalid ? () => false : core.matcher({ type, ...Object.fromEntries(filters.map(el => [el.id, el.value])) });
    matches = Array.from(found.values()).filter(predicate).sort(newestFirst);
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.type === type)));
    ui.filters.lastChild.textContent = filters.slice(1).some(el => el.value) ? '필터 •' : '필터';
    if (hadSelection) status('조건이 바뀌어 선택을 해제했습니다.');
    render();
  }

  function resetFilters() {
    filters.forEach(el => { el.value = ''; });
    type = '';
    ui.sort.value = 'desc';
    applyFilters();
  }

  function clearPreview() {
    preview = account = '';
    scanned = stale = partial = false;
    ui.confirmation.hidden = ui.progress.hidden = true;
    ui.amount.value = '';
    found.clear();
    selected.clear();
    matches = [];
    page = 0;
    anchor = null;
    ui.items.scrollTop = 0;
    context();
  }

  function progress(data) {
    const done = data.total + data.absent + data.failed + data.unknown;
    const left = data.requested - done;
    const job = running;
    job.left = left;
    if (data.spacing) job.spacing = data.spacing;
    ui.progress.hidden = false;
    ui.meter.max = data.requested;
    ui.meter.value = done;
    ui.ratio.textContent = `${n(done)} / ${n(data.requested)} · ${Math.floor(100 * done / data.requested)}%`;
    ui.stats.textContent = `삭제 ${n(data.total)} · 이미 없음 ${n(data.absent)} · 실패 ${n(data.failed)} · 미확인 ${n(data.unknown)} · 미처리 ${n(left)}`;
    tick();
  }

  function tick() {
    if (running?.action !== 'delete' || !preview) return;
    const elapsed = (Date.now() - running.started) / 1000;
    const remaining = running.left * running.spacing / 1000;
    ui.elapsed.textContent = '경과 ' + core.duration(elapsed) +
      (running.left && !running.stopping && !running.waiting ? ' · 예상 잔여 ' + core.duration(remaining) : '');
  }

  function receive(message) {
    if (running.stopping && ['page', 'status'].includes(message.type)) return;
    if (message.spacing) running.spacing = message.spacing;
    switch (message.type) {
      case 'status':
        running.waiting = true;
        status(message.text);
        break;
      case 'spacing':
        status(`조회 간격을 ${message.spacing / 1000}초로 바꿨습니다.`);
        break;
      case 'page': {
        account = message.accountName;
        context();
        for (const data of message.rows) {
          if (found.has(data.id)) continue;
          const row = core.prepare(data);
          found.set(row.id, row);
          if (predicate(row)) matches.push(row);
        }
        ui.loadLabel.textContent = `불러오는 중 (${n(found.size)}개)`;
        status(`${n(message.pages)}페이지 확인 · ${message.spacing / 1000}초 간격`);
        break;
      }
      case 'scan-finished':
        partial = Boolean(message.incomplete || message.stopped || running.stopping);
        scanned = !partial || found.size > 0;
        status(scanned ? `${n(found.size)}개 불러옴 · 전체 선택은 모든 결과 페이지에 적용됩니다.` :
          message.incomplete ? '결과를 가져오지 못했어요. 메시지를 다시 불러오세요.' : '불러오기를 중지했어요. 다시 시도할 수 있어요.');
        break;
      case 'delete-progress':
        running.waiting = false;
        for (const key of message.settled) {
          selected.delete(key);
          found.delete(key);
          const index = matches.findIndex(row => row.id === key);
          if (index >= 0) matches.splice(index, 1);
        }
        if (message.uncertain) { stale = true; selected.clear(); }
        progress(message);
        if (message.settled.length) render();
        else sync();
        status(running.stopping ? '중지 중…' : `삭제 진행 중 · ${message.spacing / 1000}초 간격`);
        break;
      case 'delete-finished':
        running.waiting = true;
        progress(message);
        status(message.reason || (message.stopped ? '작업을 중지했습니다.' : '선택한 메시지 처리가 끝났습니다.'));
        break;
      case 'error':
        if (running.action === 'delete') stale = true;
        else partial = found.size > 0;
        status(message.text);
        break;
    }
  }

  function start(request) {
    if (running) return;
    let port;
    try { port = chrome.runtime.connect({ name: 'discord-web-cleaner-job' }); }
    catch { stale = true; sync(); status('확장 프로그램이 끊겼습니다. Discord 탭을 새로고침하세요.'); return; }
    running = { port, action: request.action, stopping: false, started: Date.now(), spacing: request.spacing };
    if (request.action === 'delete') {
      anchor = null;
      progress({ requested: request.rows.length, total: 0, absent: 0, failed: 0, unknown: 0 });
      running.clock = setInterval(tick, 1000);
    }
    render();
    function finish(disconnected = false) {
      if (running?.port !== port) return;
      clearInterval(running.clock);
      if (running.action === 'delete') {
        ui.elapsed.textContent = '경과 ' + core.duration((Date.now() - running.started) / 1000);
      }
      if (running.action === 'search') matches.sort(newestFirst);
      if (disconnected) {
        stale = true;
        status('연결이 끊겼습니다. 보낸 요청의 결과를 확인하고 다시 조회하세요.');
      }
      running = null;
      render();
      try { port.disconnect(); } catch { /* context closed */ }
    }
    port.onMessage.addListener(message => {
      if (running?.port !== port) return;
      if (message.type === 'done') finish();
      else if (preview && preview === path()) {
        try { receive(message); }
        catch {
          finish(true);
          status('결과를 표시하지 못해 중단했습니다. 메시지를 다시 불러오세요.');
        }
      }
      else checkChannel();
    });
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; finish(true); });
    running.disconnect = () => finish(true);
    try { port.postMessage(request); } catch { finish(true); }
  }

  ui.reload.onclick = ui.scan.onclick = () => {
    if (locked()) return;
    clearPreview();
    preview = path();
    context();
    if (!preview) { render(); status('Discord 서버 채널을 먼저 열어 주세요.'); return; }
    status('이 채널의 내 메시지를 확인하고 있어요.');
    box.scrollTop = 0;
    start({ action: 'search', path: preview, searchSpacing: Number(ui.searchSpacing.value) });
  };
  ui.omitPins.onclick = () => {
    if (locked() || !current()) return;
    for (const key of selected) if (found.get(key)?.pinned) selected.delete(key);
    anchor = null;
    sync();
    status('선택에서 고정 글을 제외했습니다.');
  };
  ui.all.onchange = () => {
    selected.clear();
    anchor = null;
    if (ui.all.checked) for (const row of matches) selected.add(row.id);
    sync();
  };
  ui.prev.onclick = () => { page--; render(); ui.items.scrollTop = 0; };
  ui.next.onclick = () => { page++; render(); ui.items.scrollTop = 0; };
  ui.sort.onchange = () => { page = 0; anchor = null; render(); ui.items.scrollTop = 0; };
  filters.forEach(el => { el.oninput = applyFilters; });
  tabs.forEach(tab => { tab.onclick = () => { type = tab.dataset.type; applyFilters(); }; });
  ui.reset.onclick = resetFilters;
  for (const [button, area] of [[ui.filters, ui.more], [ui.prefs, ui.settings]]) {
    button.onclick = () => {
      area.hidden = !area.hidden;
      button.setAttribute('aria-expanded', String(!area.hidden));
    };
  }

  const selection = () => matches.filter(row => selected.has(row.id));
  ui.export.onclick = event => {
    if (!event.isTrusted || locked() || !current() || !selected.size) return;
    const format = ui.format.value.toLowerCase();
    const mime = { html: 'text/html', json: 'application/json', txt: 'text/plain', csv: 'text/csv' }[format];
    try {
      const data = core.backup(selection(), format, preview, account);
      const url = URL.createObjectURL(new Blob([data], { type: mime + ';charset=utf-8' }));
      const link = element('a');
      link.href = url;
      link.download = `discord-backup-${preview.split('/').at(-1)}-${Date.now()}.${format}`;
      panel.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status(`${n(selected.size)}개 다운로드 요청 · 첨부는 이름만 포함됩니다. 저장한 파일을 확인하세요.`);
    } catch { status('백업 파일을 만들지 못했습니다. 선택한 개수를 줄여 다시 시도하세요.'); }
  };
  ui.remove.onclick = () => {
    if (locked() || !current() || !selected.size) return;
    const pinned = selectedPinCount();
    const detail = pinned ? ` (고정 글 ${n(pinned)}개 포함)` : '';
    ui.question.textContent = `${account || '내 계정'} · 이 채널에서 선택한 메시지 ${n(selected.size)}개를 삭제할까요?${detail}`;
    ui.amount.value = '';
    ui.confirmLine.hidden = selected.size < 10 && !partial;
    ui.confirmation.hidden = false;
    sync();
    (ui.confirmLine.hidden ? ui.cancel : ui.amount).focus();
    box.scrollTop = box.scrollHeight;
  };
  ui.amount.oninput = sync;
  ui.cancel.onclick = () => { ui.confirmation.hidden = true; sync(); ui.remove.focus(); };
  ui.confirm.onclick = event => {
    if (!event.isTrusted || running || ui.confirmation.hidden || ui.confirm.disabled || !current()) return;
    const rows = selection();
    if (!ui.confirmLine.hidden && ui.amount.value !== String(rows.length)) return;
    if (!rows.length || rows.length !== selected.size) return;
    ui.confirmation.hidden = true;
    status('선택한 메시지를 처리하는 중…');
    start({ action: 'delete', path: preview, spacing: Number(ui.spacing.value),
      rows: rows.map(({ id, author, channel }) => ({ id, author, channel })) });
  };
  function stopJob() {
    if (!running || running.stopping) return;
    running.stopping = true;
    sync();
    status(running.action === 'search' ? '불러오기를 멈추고 있어요.' : '이미 보낸 요청의 결과를 기다리는 중입니다.');
    try { running.port.postMessage({ action: 'stop' }); }
    catch { running?.disconnect(); }
  }
  ui.cancelScan.onclick = ui.stop.onclick = stopJob;
  ui.close.onclick = () => {
    if (running) { stopJob(); return; }
    clearPreview();
    resetFilters();
    host.hidden = true;
    status(initialNote);
    ui.settings.hidden = ui.more.hidden = true;
    ui.filters.setAttribute('aria-expanded', 'false');
    ui.prefs.setAttribute('aria-expanded', 'false');
  };
  function checkChannel() {
    if (!preview || preview === path()) return;
    if (running) stopJob();
    clearPreview();
    filters.forEach(el => { el.value = ''; });
    type = '';
    invalid = '';
    predicate = core.matcher({});
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(!tab.dataset.type)));
    ui.filters.lastChild.textContent = '필터';
    render();
    status('채널이 바뀌어 목록을 비웠습니다. 이미 전송된 요청은 처리될 수 있습니다.');
  }
  window.navigation?.addEventListener('currententrychange', checkChannel);
  window.addEventListener('popstate', checkChannel);
  window.addEventListener('pageshow', checkChannel);
  panel.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' && !ui.confirmation.hidden) ui.cancel.onclick();
  });

  let settingsChanged = false;
  const fields = [ui.searchSpacing, ui.spacing];
  for (const el of fields) el.onchange = () => {
    settingsChanged = true;
    if (el === ui.searchSpacing && running?.action === 'search' && !running.stopping) {
      try { running.port.postMessage({ action: 'set-search-spacing', searchSpacing: Number(el.value) }); }
      catch { running.disconnect(); }
    }
    try {
      void chrome.storage.local.set(Object.fromEntries(fields.map(f => [f.id, f.value])))
        .catch(() => status('간격 설정을 저장하지 못했습니다.'));
    } catch { status('간격 설정은 이번 탭에만 적용됩니다.'); }
  };
  if (chrome.storage?.local) {
    void chrome.storage.local.get(fields.map(f => f.id)).then(data => {
      if (settingsChanged || running) return;
      for (const el of fields) if ([...el.options].some(o => o.value === data[el.id])) el.value = data[el.id];
    }).catch(() => {});
  }

  let drag;
  function position(x, y) {
    host.style.right = 'auto';
    host.style.left = Math.max(8, Math.min(x, innerWidth - box.offsetWidth - 8)) + 'px';
    host.style.top = Math.max(8, Math.min(y, innerHeight - box.offsetHeight - 8)) + 'px';
  }
  ui.drag.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    drag = [e.clientX - host.offsetLeft, e.clientY - host.offsetTop];
    ui.drag.setPointerCapture(e.pointerId);
  };
  ui.drag.onpointermove = e => { if (drag) position(e.clientX - drag[0], e.clientY - drag[1]); };
  ui.drag.onlostpointercapture = () => { drag = null; };
  function fit() {
    if (host.hidden) return;
    if (host.style.left || host.offsetLeft < 8 || host.offsetTop + box.offsetHeight > innerHeight - 8) position(host.offsetLeft, host.offsetTop);
    measure();
  }
  window.addEventListener('resize', fit);
  new ResizeObserver(fit).observe(box);
  globalThis.discordCleanerReopen = () => {
    checkChannel();
    fit();
    if (running) (running.action === 'search' ? ui.cancelScan : ui.stop).focus();
    else if (!ui.confirmation.hidden) ui.cancel.focus();
    else (ui.welcome.hidden ? ui.query : ui.scan).focus();
  };
  render();
  ui.scan.focus();
})();
