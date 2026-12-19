(() => {
  'use strict';
  const icons = {
    mark: 'M12 4H6a3 3 0 0 0-3 3v14l5-4h9a3 3 0 0 0 3-3v-2M7 9h5m-5 4h8M19 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z',
    close: 'M6 6l12 12M6 18 18 6', sliders: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
    filter: 'M3 5h18l-7 8v6l-4 2v-8z', save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', stop: 'M5 5h14v14H5z',
    reset: 'M3 4v6h6M4 10a8 8 0 1 1 1 7',
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]}"/></svg>`;
  const options = times => times.map(t => `<option value="${t * 1000}"${t === 2 ? ' selected' : ''}>${t}초</option>`).join('');
  globalThis.discordCleanerView = `
    <style>
      :host { all:initial; position:fixed; z-index:2147483647; top:18px; right:clamp(8px,calc((100vw - 368px) / 2),18px); color-scheme:dark; }
      :host([hidden]),[hidden]{display:none!important}
      *{box-sizing:border-box}
      section{--line:#343746;--muted:#aeb3c8;--accent:#b6acff;display:flex;flex-direction:column;
        width:min(484px,calc(100vw - 36px));height:min(740px,calc(100dvh - 36px));min-width:min(368px,calc(100vw - 16px));
        min-height:min(450px,calc(100dvh - 16px));max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);
        resize:both;overflow:auto;border:1px solid #424656;border-radius:18px;box-shadow:0 22px 65px #0008,0 2px 6px #0004;
        background:#191b24;color:#f1f2fb;font:13px/1.5 system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere;
        overscroll-behavior:contain;scrollbar-width:thin;container-type:inline-size}
      section>*{flex:none}svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
      header,.row,button,.actions,label,.tabs,.icon,summary{display:flex;align-items:center;gap:7px}
      .spread,header{justify-content:space-between}
      header{padding:16px 18px;cursor:move;touch-action:none;user-select:none;border-bottom:1px solid var(--line)}
      .icon{background:#6657ed;border-radius:11px;justify-content:center;width:37px;height:37px;margin-right:4px}
      .icon svg{width:24px;height:24px}
      h2,h3,p{margin:0}h2{font-size:16px;font-weight:720;letter-spacing:-.45px}h3{font-size:15px}
      small,.muted,#pageLabel,.meta{font-size:12px;color:var(--muted)}
      #context{display:block;max-width:52cqw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      button,input,select{font:inherit;color:inherit;border-radius:8px;border:1px solid #414559;background:#272a37;min-width:0}
      button,select,summary,input[type=checkbox]{cursor:pointer}
      button,select,input:not([type=checkbox]){height:34px;padding:0 10px}
      button{font-weight:600;justify-content:center;white-space:nowrap}
      button:hover:not(:disabled),select:hover:not(:disabled){background:#383d50}
      button:disabled,input:disabled,select:disabled{opacity:.44;cursor:default}
      :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
      button.primary,button.danger{color:white;border-color:transparent;background:#6555e6}
      button.primary:hover:not(:disabled){background:#7869f7}
      button.danger{background:#bb405a}button.danger:hover:not(:disabled){background:#cf4964}
      button.ghost{color:#c6cadd;border:0;background:transparent;padding:0 7px;height:30px}
      button[aria-expanded=true],.tabs button[aria-pressed=true]{color:#d5cfff;background:#373358;border-color:#625aa3}
      .tools,footer{padding:13px 17px}
      .tools{display:grid;gap:11px}
      .grow{flex:1;min-width:0}
      input:not([type=checkbox]){background:#12141c;width:100%}
      input::placeholder{color:#9399ae}
      input[type=checkbox]{accent-color:#8473ff;width:16px;height:16px;margin:0;flex:none}
      #settings,#more{padding:11px;background:#222531;border-radius:10px;display:flex;flex-wrap:wrap;gap:9px}
      #settings label,#more label{flex:auto}
      #more label{min-width:42%;flex-direction:column;align-items:stretch;gap:4px;color:#c6cadd;font-size:12px}
      .tabs{gap:5px;flex-wrap:wrap}
      .tabs button{font-size:12px;color:#c0c5dc;border-radius:16px;padding:0 10px;background:transparent;border-color:#393c4e;height:28px}
      #results{border-block:1px solid var(--line);padding:8px 17px;flex-wrap:wrap;background:#20232e}
      #results select{height:28px;font-size:12px;border:0;background:#20232e;padding:0 2px}
      section:has(#welcome:not([hidden])){height:min(440px,calc(100dvh - 36px));min-height:min(340px,calc(100dvh - 16px))}
      #settings{margin:12px 16px 0}
      #welcome{display:flex;flex:1 0 auto;flex-direction:column;align-items:center;justify-content:center;padding:25px 18px;text-align:center}
      #welcome h3{font-size:18px;letter-spacing:-.55px;margin:11px 0 6px}
      #welcome p{color:#b3b9d0;max-width:320px;line-height:1.65}
      #welcome .illustration{width:92px;height:74px;stroke:none}
      #scan{height:48px;min-width:min(246px,90cqw);font-size:15px;padding:0 22px;border-radius:12px;margin:21px 0 10px;gap:9px}
      #scan svg{width:19px;height:19px}
      #scan:disabled{opacity:1;background:#373358;color:#ddd9ff}
      #scan:disabled svg{display:none}
      #scan:disabled:before{content:"";width:14px;height:14px;border:2px solid #726ba8;border-top-color:white;border-radius:50%;animation:spin .9s linear infinite}
      @keyframes spin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){#scan:disabled:before{animation:none}}
      #welcome #loadStatus{font-size:12px;min-height:20px;color:#c3c8df}
      #cancelScan{margin-top:10px}
      @container (max-width:424px){#query{flex-basis:100%}#searchBar{flex-wrap:wrap}#reload,#stop{flex:1}#count{flex-basis:100%}#remove{flex:auto}}
      #items{flex:1 0 86px;overflow:auto;scrollbar-width:thin;scrollbar-color:#464b60 transparent;overscroll-behavior:contain}
      article{padding:12px 16px;display:flex;gap:10px;align-items:flex-start;border-bottom:1px solid #2c2f3b}
      article:hover{background:#202430}
      article:has(input:checked){background:#292745;box-shadow:inset 3px 0 #9287ff}
      article input{margin-top:3px!important}
      .meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;font-variant-numeric:tabular-nums}
      a{margin-left:auto;color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
      .badge{color:#c9c4ff;background:#363453;border-radius:5px;font-size:11px;padding:1px 5px}
      .pin{color:#f6d491;background:#42372b}
      .body{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.55}
      .body.full{-webkit-line-clamp:unset}
      .file{color:#bfc7df;font-size:12px;margin-top:4px;word-break:break-all}
      button.expand{color:var(--accent);font-size:12px;height:22px;padding:0}
      #empty{height:100%;min-height:100px;display:grid;place-content:center;justify-items:center;padding:12px;text-align:center;gap:5px}
      #empty svg{width:30px;height:30px;color:var(--accent);margin-bottom:4px}
      #pages{justify-content:center;padding:4px;gap:13px;border-top:1px solid var(--line)}
      footer{border-top:1px solid var(--line);background:#1e202b;display:grid;gap:10px}
      #count{color:var(--accent);font-size:14px;font-weight:700}
      #status,#notice,#stats,#elapsed{font-size:12px;color:#c1c6db;font-variant-numeric:tabular-nums}
      #notice{color:#ffcf86}#status{overflow-wrap:anywhere}
      #progress{display:grid;gap:5px}progress{width:100%;height:7px;border:0;accent-color:#9789ff}
      progress::-webkit-progress-bar{background:#393c50;border-radius:4px}progress::-webkit-progress-value{background:#9f90ff;border-radius:4px}
      #omitPins{font-size:12px;height:28px;color:#ffda95}
      #confirmation{padding:12px;background:#37232f;border:1px solid #774056;border-radius:12px;display:grid;gap:9px;color:#ffdde4}
      #amount{max-width:110px}#confirmLine{flex-wrap:wrap}
      .actions{flex-wrap:wrap}#format{padding:0 5px;font-size:12px}
      @container (max-width:400px){.tools,footer,header,#results{padding:10px}.actions{gap:5px}button,select{padding:0 7px}.tabs button{padding:0 8px}}
    </style>
    <section role="region" aria-label="내 메시지 정리">
      <header id="drag">
        <div class="row"><span class="icon">${icon('mark')}</span>
          <div><h2>내 메시지 정리</h2><small id="context">Discord Web Cleaner · 3.1.1</small></div>
        </div>
        <div class="row">
          <button class="ghost" id="prefs" title="간격 설정" aria-label="간격 설정" aria-expanded="false">${icon('sliders')}</button>
          <button class="ghost" id="close" title="닫고 목록 지우기" aria-label="닫고 목록 지우기">${icon('close')}</button>
        </div>
      </header>
      <div id="settings" hidden>
          <label>조회 간격<select id="searchSpacing">${options([1,2,3,5,10,15,30])}</select></label>
          <label>삭제 간격<select id="spacing">${options([2,3,5,10])}</select></label>
          <small>간격만 이 브라우저에 저장합니다. 요청 제한 시 대기 후 재개합니다.</small>
        </div>
      <div id="welcome">
        <svg class="illustration" viewBox="0 0 92 74" aria-hidden="true">
          <rect x="12" y="15" width="58" height="40" rx="10" fill="#3d396c" transform="rotate(-11 12 15)"/>
          <path d="M30 16h42q10 0 10 10v21q0 10-10 10H42L27 68V56q-7-2-7-9V26q0-10 10-10Z" fill="#7969f5"/>
          <path d="M33 30h35M33 39h22" stroke="#f2efff" stroke-width="4"/>
          <circle cx="66" cy="51" r="12" fill="#242440" stroke="#cec8ff" stroke-width="4"/>
          <path d="m75 60 9 9" stroke="#cec8ff" stroke-width="5"/>
        </svg>
        <h3>이 채널에 쓴 내 글을 모아보세요</h3>
        <p>내 메시지를 검색하고 필요한 글만 골라<br>백업하거나 삭제할 수 있어요.</p>
        <button id="scan" class="primary">${icon('search')}<span id="loadLabel">내 메시지 불러오기</span></button>
        <p id="loadStatus" role="status">불러오는 동안에는 메시지가 삭제되지 않아요.</p>
        <button id="cancelScan" hidden>${icon('stop')}불러오기 중지</button>
      </div>
      <div id="tools" class="tools" hidden>
        <div class="row" id="searchBar">
          <input id="query" type="search" class="grow" placeholder="불러온 메시지 내 검색" aria-label="불러온 메시지 내 검색" title="본문 또는 첨부파일 이름 검색">
          <button id="filters" aria-expanded="false">${icon('filter')}필터</button>
          <button id="reload" title="이전 선택을 비우고 현재 채널에서 다시 불러옵니다">${icon('reset')}다시 불러오기</button>
          <button id="stop" class="danger" hidden>${icon('stop')}중지</button>
        </div>
        <div id="more" hidden>
          <label>시작일<input type="date" id="from"></label><label>종료일<input type="date" id="to"></label>
          <label>제외할 단어<input id="exclude" placeholder="쉼표로 구분"></label>
          <label>최대 글자 수<input id="max" type="number" min="0" step="1" placeholder="제한 없음"></label>
        </div>
        <div class="tabs" role="group" aria-label="메시지 유형">
          ${[['','전체'],['text','일반'],['image','사진'],['video','영상'],['attachment','첨부'],['link','링크'],['reply','답글'],['pinned','고정']].map(([value, label]) => `<button data-type="${value}" aria-pressed="${!value}">${label}</button>`).join('')}
          <button id="reset" class="ghost" title="필터 초기화" aria-label="필터 초기화">${icon('reset')}</button>
        </div>
      </div>
      <div class="row spread" id="results" hidden>
        <label title="필터와 일치하는 모든 페이지의 글을 선택합니다"><input type="checkbox" id="all" aria-label="전체 선택" aria-description="필터와 일치하는 모든 페이지에 적용됩니다">전체 선택</label>
        <small id="matches">0 / 0개</small>
        <select id="sort" aria-label="정렬"><option value="desc">최신순</option><option value="asc">오래된순</option></select>
      </div>
      <div id="items" hidden role="region" aria-label="메시지 목록" tabindex="0"></div>
      <div id="pages" class="row" hidden>
        <button class="ghost" id="prev" aria-label="이전 페이지">${icon('left')}</button>
        <span id="pageLabel"></span>
        <button class="ghost" id="next" aria-label="다음 페이지">${icon('right')}</button>
      </div>
      <footer id="footer" hidden>
        <div class="row spread" id="alerts" hidden><p id="notice"></p><button id="omitPins" hidden>고정 글 제외</button></div>
        <div id="progress" hidden><div class="row spread"><b id="ratio"></b><span id="elapsed"></span></div>
          <progress id="meter" max="1" value="0"></progress><p id="stats"></p></div>
        <p id="status" role="status"></p>
        <div class="actions" id="actions">
          <span id="count" class="grow">0개 선택</span>
          <select id="format" aria-label="백업 형식"><option>HTML</option><option>JSON</option><option>TXT</option><option>CSV</option></select>
          <button id="export" title="선택한 본문과 첨부파일 이름 저장">${icon('save')}백업</button>
          <button id="remove" class="danger">${icon('trash')}선택한 메시지 삭제</button>
        </div>
        <div id="confirmation" role="group" aria-label="삭제 확인" hidden>
          <strong id="question"></strong>
          <p>삭제한 글은 복구할 수 없습니다. 요청 제한 시 자동으로 재개합니다.</p>
          <label id="confirmLine">선택한 개수를 입력하세요<input type="text" id="amount" inputmode="numeric" autocomplete="off"></label>
          <div class="row"><button id="cancel" class="grow">취소</button><button id="confirm" class="danger grow">삭제 시작</button></div>
        </div>
      </footer>
    </section>`;
})();
