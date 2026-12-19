'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../worker.js'),'utf8');
const channel = '222222222222222222';
const author = '333333333333333333';
const path = '/channels/111111111111111111/' + channel;
const rows = ['444444444444444444','555555555555555555'].map(id=>({id,channel,author}));

// Simulated extension port and clock. No Discord client or network is used.
async function simulate(replies, selection = rows, action = 'delete') {
  let connect, receive, now = 0;
  const requests = [], messages = [];
  const chrome = {
    runtime: {onConnect:{addListener(cb){connect=cb}}},
    tabs: {get:async()=>({})},
    scripting: {executeScript:async({args:[request]})=>{
      requests.push({request,now});
      return [{result:{id:request.rows?.[0]?.id,...replies.shift()}}];
    }},
  };
  vm.runInNewContext(source,{
    chrome, importScripts(){}, discordRequest(){}, crypto,
    Date:class extends Date { static now(){return now} },
    setInterval(){}, clearInterval(){}, clearTimeout(){},
    setTimeout(cb,ms){
      if (ms!==45000) queueMicrotask(()=>{now+=ms;cb()});
    },
  });
  connect({
    name:'discord-web-cleaner-job',sender:{tab:{id:1},frameId:0,url:'https://discord.com'+path},
    onMessage:{addListener(cb){receive=cb}},onDisconnect:{addListener(){}},
    postMessage(msg){messages.push(msg)},
  });
  await receive({action,path,rows:selection});
  assert.equal(messages.at(-1).type,'done');
  return {requests, result:messages.at(-2)};
}

test('stop on ambiguous deletion responses', async()=>{
  for (const status of [0,200,408,500,502]) {
    const {requests,result}=await simulate([{status}]);
    assert.equal(result.unknown,1);
    assert.equal(requests.length,1);
  }
});
test('deduplicate and distinguish already absent messages',async()=>{
  const {result,requests}=await simulate([{status:204},{status:404,code:10008}],[...rows,rows[0]]);
  assert.equal(result.total,1);
  assert.equal(result.absent,1);
  assert.equal(requests.length,2);
});
test('reject a mixed selection before sending anything',async()=>{
  for(const change of [{channel:'666666666666666666'},{author:'777777777777777777'}]){
    const {result,requests}=await simulate([], [rows[0],{...rows[1],...change}]);
    assert.equal(result.type,'error');
    assert.equal(requests.length,0);
  }
});
test('stop after rejection',async()=>{
  const {result,requests}=await simulate([{status:403}]);
  assert.equal(result.failed,1);
  assert.equal(requests.length,1);
});
test('honor retry duration for rate-limited responses',async()=>{
  const {result,requests}=await simulate([{status:429,retry:12},{status:204}],[rows[0]]);
  assert.equal(result.total,1);
  assert.ok(requests[1].now-requests[0].now>=12000);
});
test('flag a partial preview when the cursor stops advancing',async()=>{
  const {result}=await simulate([{status:200,account:author,next:rows[0].id,rows},
    ...Array(5).fill({status:200,nonAdvancing:true})],[],'search');
  assert.equal(result.incomplete,true);
  assert.equal(result.count,2);
});

function createWorker(executeScript) {
  let connect, now = 0;
  const timers = new Set();
  const chrome = {
    runtime: {onConnect:{addListener(cb){connect=cb}}},
    tabs: {get:async()=>({})},
    scripting: {executeScript},
  };
  vm.runInNewContext(source,{
    chrome, importScripts(){}, discordRequest(){}, crypto,
    Date:class extends Date { static now(){return now} },
    setInterval(){return 1}, clearInterval(){},
    clearTimeout(id){timers.delete(id)},
    setTimeout(cb,ms){
      const id = {};
      if (ms !== 45000) {
        timers.add(id);
        queueMicrotask(()=>{if(timers.delete(id)){now+=ms;cb()}});
      }
      return id;
    },
  });
  return {
    now: () => now,
    open(tabId) {
      let receive;
      const messages = [];
      connect({
        name:'discord-web-cleaner-job',sender:{tab:{id:tabId},frameId:0,url:'https://discord.com'+path},
        onMessage:{addListener(cb){receive=cb}},onDisconnect:{addListener(){}},
        postMessage(msg){messages.push(msg)},
      });
      return { receive: msg => receive(msg), messages };
    },
  };
}

test('retry delayed search page while deep indexing and recover', async()=>{
  const replies = [
    {status:200,account:author,next:rows[0].id,rows:[rows[0]],total:2},
    {status:200,account:author,next:null,rows:[],total:1,lookingBack:true},
    {status:200,account:author,next:rows[1].id,rows:[rows[1]],total:1},
    {status:200,account:author,next:null,rows:[],total:0},
  ];
  const {result,requests} = await simulate(replies,[],'search');
  assert.equal(result.incomplete,false);
  assert.equal(result.count,2);
  assert.equal(requests.length,4);
});

test('flag incomplete search when total remains positive without a next cursor', async()=>{
  const replies = [
    {status:200,account:author,next:rows[0].id,rows:[rows[0]],total:2},
    ...Array(5).fill({status:200,account:author,next:null,rows:[],total:1}),
  ];
  const {result,requests} = await simulate(replies,[],'search');
  assert.equal(result.incomplete,true);
  assert.equal(result.count,1);
  assert.equal(requests.length,6);
});

test('honor retry duration for rate-limited search responses', async()=>{
  const times = [];
  const replies = [
    {status:429,retry:15},
    {status:200,account:author,next:rows[0].id,rows:[rows[0]],total:1},
    {status:200,account:author,next:null,rows:[],total:0},
  ];
  const worker = createWorker(async()=>{
    times.push(worker.now());
    return [{result:replies.shift()}];
  });
  const tab = worker.open(1);
  await tab.receive({action:'search',path});
  assert.equal(tab.messages.at(-1).type,'done');
  assert.equal(tab.messages.at(-2).count,1);
  assert.ok(times[1]-times[0]>=15000);
});

test('block concurrent delete jobs across tabs', async()=>{
  let notifyStarted, finishDelete;
  const started = new Promise(resolve=>{notifyStarted=resolve});
  const gate = new Promise(resolve=>{finishDelete=resolve});
  const worker = createWorker(async({args:[request]})=>{
    notifyStarted();
    await gate;
    return [{result:{id:request.rows[0].id,status:204}}];
  });
  const tab1 = worker.open(1);
  const tab2 = worker.open(2);
  const run1 = tab1.receive({action:'delete',path,rows:[rows[0]]});
  await started;
  await tab2.receive({action:'delete',path,rows:[rows[1]]});
  assert.equal(tab2.messages[0].type,'error');
  assert.equal(tab2.messages[1].type,'done');
  finishDelete();
  await run1;
  assert.equal(tab1.messages.at(-2).total,1);
  assert.equal(tab1.messages.at(-1).type,'done');
});

test('update search spacing only for allowed intervals', async()=>{
  let notifyStarted, finishSearch;
  const started = new Promise(resolve=>{notifyStarted=resolve});
  const gate = new Promise(resolve=>{finishSearch=resolve});
  const worker = createWorker(async()=>{
    notifyStarted();
    await gate;
    return [{result:{status:200,account:author,next:null,rows:[],total:0}}];
  });
  const tab = worker.open(1);
  const run = tab.receive({action:'search',path,searchSpacing:2000});
  await started;
  await tab.receive({action:'set-search-spacing',searchSpacing:1234});
  await tab.receive({action:'set-search-spacing',searchSpacing:5000});
  finishSearch();
  await run;
  assert.deepEqual(JSON.parse(JSON.stringify(tab.messages.filter(m=>m.type==='spacing'))),[{type:'spacing',spacing:5000}]);
});

test('record stop marker and finish cleanly when request is skipped', async()=>{
  let notifyStarted, finishDelete;
  const started = new Promise(resolve=>{notifyStarted=resolve});
  const gate = new Promise(resolve=>{finishDelete=resolve});
  const stopsKey = Symbol.for('discord-cleaner-stops');
  const stopGlobal = {Date,Symbol,Map,Event:class Event{constructor(type){this.type=type}}};
  const stopWindow = {dispatched:[],dispatchEvent(ev){this.dispatched.push(ev.type)}};
  let capturedOp = null;
  const worker = createWorker(async({func,args:[arg]})=>{
    if (typeof arg === 'string') {
      vm.runInNewContext(`(${func.toString()})(${JSON.stringify(arg)})`,{
        globalThis:stopGlobal,window:stopWindow,Date,Symbol,Map,Event:stopGlobal.Event,
      });
      return [{}];
    }
    capturedOp = arg.operation;
    notifyStarted();
    await gate;
    return [{result:{skipped:true,status:0}}];
  });
  const tab = worker.open(1);
  const run = tab.receive({action:'delete',path,rows:[rows[0]]});
  await started;
  await tab.receive({action:'stop'});
  assert.ok(stopGlobal[stopsKey]?.has(capturedOp));
  assert.deepEqual(stopWindow.dispatched,['discord-cleaner-stop-'+capturedOp]);
  finishDelete();
  await run;
  assert.equal(tab.messages.at(-2).type,'delete-finished');
  assert.equal(tab.messages.at(-2).stopped,true);
  assert.equal(tab.messages.at(-2).unknown,0);
  assert.equal(tab.messages.at(-1).type,'done');
});

for (const honorsAbort of [true, false]) {
  test('stop during identity lookup keeps the selection usable (honors abort: ' + honorsAbort + ')', async () => {
    let started, finishIdentity, deletes = 0;
    const pending = new Promise(resolve => { started = resolve; });
    const get = ({ signal }) => new Promise((resolve, reject) => {
      finishIdentity = () => resolve({ status: 200, body: { id: author } });
      if (honorsAbort) signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      started();
    });
    const del = async () => { deletes++; return { status: 204 }; };
    const runtime = Object.assign(() => {}, { c: {
      620632: { exports: { get, del, post: get, put: get, patch: get } },
    } });
    const chunks = [];
    chunks.push = entry => entry[2](runtime);
    const context = vm.createContext({
      location: { origin: 'https://discord.com', pathname: path },
      window: Object.assign(new EventTarget(), { webpackChunkdiscord_app: chunks }),
      Event, AbortController, setTimeout, clearTimeout, Date: { now: () => worker.now() },
    });
    const client = vm.runInContext(fs.readFileSync(require.resolve('../discord-client.js'), 'utf8') +
      '\ndiscordRequest', context);
    const worker = createWorker(async ({ func, args: [arg] }) => {
      const run = typeof arg === 'string' ? vm.runInContext('(' + func.toString() + ')', context) : client;
      return [{ result: await run(arg) }];
    });
    const tab = worker.open(1);
    const job = tab.receive({ action: 'delete', path, rows });
    await Promise.race([pending, job.then(() => assert.fail('identity was never requested'))]);
    await tab.receive({ action: 'stop' });
    // A late identity response must not be needed to complete a stopped job.
    let timeout;
    try {
      await Promise.race([job, new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('stopped job waited for late identity response')), 2000);
      })]);
      const result = tab.messages.at(-2);
      assert.equal(result?.type, 'delete-finished');
      assert.equal(result.stopped, true);
      assert.equal(result.requested, 2);
      assert.equal(result.total + result.absent + result.failed + result.unknown, 0);
      assert.equal(tab.messages.at(-1).type, 'done');
      assert.ok(!tab.messages.some(message => message.type === 'error'));
    } finally {
      clearTimeout(timeout);
      finishIdentity();
      await job;
    }
    assert.equal(deletes, 0);
  });
}

test('identity lookup failure without a user stop remains an error', async () => {
  const { result, requests } = await simulate([{ identityRetry: true, status: 0 }]);
  assert.equal(result.type, 'error');
  assert.equal(requests.length, 1);
});

test('repeated rate limits honor retry duration without doubling or raising spacing', async () => {
  const { result, requests } = await simulate(
    [{ status: 429, retry: 3 }, { status: 429, retry: 3 }, { status: 429, retry: 0 }, { status: 204 }],
    [rows[0]],
  );
  assert.equal(result.total, 1);
  assert.equal(requests[1].now - requests[0].now, 3200);
  assert.equal(requests[2].now - requests[1].now, 3200);
  assert.equal(requests[3].now - requests[2].now, 60000);
});
