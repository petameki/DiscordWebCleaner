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
