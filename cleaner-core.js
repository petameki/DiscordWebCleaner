(() => {
  'use strict';
  const dateFormat = new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const pad = n => String(n).padStart(2, '0');
  const localDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const fileKind = file => {
    if (/^image\//i.test(file.mime) || /\.(png|jpe?g|gif|webp|avif|bmp|heic)$/i.test(file.name)) return 'image';
    if (/^video\//i.test(file.mime) || /\.(mov|webm|mp4|mkv|avi)$/i.test(file.name)) return 'video';
    return 'file';
  };
  const normalize = text => text.normalize('NFC').toLowerCase();

  function prepare(row) {
    const date = new Date(Number(BigInt(row.id) >> 22n) + 1420070400000);
    const types = new Set(row.attachments.map(fileKind));
    if (row.attachments.length) types.add('attachment');
    if (row.reply) types.add('reply');
    if (row.pinned) types.add('pinned');
    if (/https?:\/\/\S+/i.test(row.text)) types.add('link');
    if (!types.has('attachment') && !types.has('link')) types.add('text');
    return { ...row, types, day: localDay(date), time: date.toISOString(), label: dateFormat.format(date),
      searchable: normalize([row.text, ...row.attachments.map(file => file.name)].join('\n')) };
  }

  function matcher({ query = '', exclude = '', from = '', to = '', type = '', max = '' }) {
    const term = normalize(query.trim());
    const omit = exclude.split(',').map(s => normalize(s.trim())).filter(Boolean);
    return row => (!type || row.types.has(type)) &&
      (!from || row.day >= from) && (!to || row.day <= to) &&
      (!term || row.searchable.includes(term)) && !omit.some(s => row.searchable.includes(s)) &&
      (max === '' || max == null || Array.from(row.text).length <= Number(max));
  }

  function duration(seconds) {
    const n = Math.max(0, Math.ceil(seconds));
    return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(pad).join(':');
  }

  const escapeHTML = text => String(text).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Preserve snowflakes as text and prevent spreadsheet formulas in untrusted cells.
  function csvCell(value, forceText = false) {
    let s = String(value);
    if (forceText || /^[\t\r\n]|^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }

  function backup(rows, format, path, account) {
    if (!rows.length) throw Error('백업할 메시지가 없습니다.');
    const records = rows.map(({ id, author, channel, time, text, attachments, reply, pinned, edited }) =>
      ({ id, author, channel, time, text, attachments, reply, pinned, edited, url: 'https://discord.com' + path + '/' + id }));
    const fileList = row => row.attachments.map(f => f.name).join(', ');
    const stamp = row => `${row.time}  ${row.pinned ? '[고정] ' : ''}${row.reply ? '[답글] ' : ''}`;
    const title = `${account} · ${path} · ${rows.length}개`;
    if (format === 'json') return JSON.stringify({ version: 1, account, path, records }, null, 2);
    if (format === 'txt') return title + '\n\n' + records.map(r =>
      [stamp(r), r.text, fileList(r), r.url].filter(Boolean).join('\n')).join('\n\n');
    if (format === 'csv') return '\ufeff메시지ID,작성자ID,채널ID,작성시각(UTC),본문,첨부파일명,답글,고정,수정시각(UTC),원본주소\r\n' +
      records.map(r => [r.id, r.author, r.channel, r.time, r.text, fileList(r), r.reply, r.pinned, r.edited || '', r.url]
        .map((v, i) => csvCell(v, i < 3)).join(',')).join('\r\n');
    if (format !== 'html') throw Error('백업 형식을 확인하세요.');
    const esc = escapeHTML;
    return `<!doctype html><html lang="ko"><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>내 메시지 백업</title><style>
      body{margin:3em auto;max-width:740px;padding:0 1.5em;color:#e8eaf5;background:#171921;font:15px/1.65 system-ui;overflow-wrap:anywhere}
      section{padding:1em 0;border-top:1px solid #383b4a}p{white-space:pre-wrap;margin:.35em 0}
      small,a{color:#b9b5ff}a{float:right}</style>
      <h1>내 메시지 백업</h1><p>${esc(title)}</p><p>시각은 UTC 기준입니다. 첨부파일은 이름만 보관합니다.</p>
      ${records.map(r => `<section><a rel="noreferrer" href="${esc(r.url)}">원본</a><small>${esc(stamp(r))}</small><p>${esc(r.text)}</p><small>${esc(fileList(r))}</small></section>`).join('\n')}</html>`;
  }

  const api = { prepare, matcher, backup, duration, localDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.discordCleanerCore = api;
})();
