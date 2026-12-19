'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare, matcher, backup, duration, localDay } = require('../cleaner-core.js');
const path = '/channels/111111111111111111/222222222222222222';
const time = new Date(2026, 8, 3, 23, 59, 59);
const row = prepare({
  id: String((BigInt(time.getTime()) - 1420070400000n) << 22n),
  channel: '222222222222222222', author: '333333333333333333',
  text: '안녕😊 https://example.test', pinned: true, reply: true, edited: null,
  attachments: [{name: 'Sky.JPG', mime: ''}],
});

test('local day is inclusive at both ends', () => {
  assert.equal(row.day, '2026-09-03');
  assert.equal(row.day, localDay(time));
  assert.ok(matcher({from:row.day, to:row.day})(row));
  assert.ok(!matcher({from:'2026-09-04'})(row));
  assert.ok(!matcher({to:'2026-09-02'})(row));
});
test('multiple types, body, filename and exclusions', () => {
  for (const type of ['image','attachment','reply','pinned','link']) {
    assert.ok(matcher({type, query:'sky.jpg'})(row));
  }
  assert.ok(!matcher({type:'video'})(row));
  assert.ok(!matcher({query:'안녕',exclude:'ABC, Sky'})(row));
  assert.ok(matcher({query:'안녕'.normalize('NFD')})(row));
});
test('emoji counts as one Unicode code point', () => {
  assert.ok(matcher({max:'3'})({...row,text:'안녕😊'}));
  assert.ok(!matcher({max:'2'})({...row,text:'안녕😊'}));
  assert.ok(matcher({max:'0'})({...row,text:''}));
  assert.ok(matcher({max:0})({...row,text:''}));
  assert.ok(!matcher({max:0})({...row,text:'a'}));
});
test('HTML renders untrusted content as text', () => {
  const hostile = {...row,text:'<script>alert("x")</script>',attachments:[{name:'<img src=x>'}]};
  const html = backup([hostile], 'html', path, '<svg>');
  assert.doesNotMatch(html, /<(script|img|svg)/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /default-src 'none'/);
});
test('CSV quotes formulas, commas, line breaks and long IDs', () => {
  const csv = backup([{...row,text:'  =a,"b"\nc',attachments:[{name:'@sample'}]}], 'csv', path, '');
  assert.ok(csv.includes('"\'' + row.id + '"'));
  assert.ok(csv.includes('"\'  =a,""b""\nc"'));
  assert.ok(csv.includes('"\'@sample"'));
});
test('JSON and TXT preserve the complete body and file names', () => {
  const long = {...row,text:'테스트\n'.repeat(600)};
  const json = JSON.parse(backup([long], 'json', path, 'demo'));
  assert.equal(json.records[0].text, long.text);
  assert.equal(json.records[0].url, 'https://discord.com' + path + '/' + row.id);
  assert.equal(json.records[0].searchable, undefined);
  assert.ok(backup([long], 'txt', path, 'demo').includes(long.text));
  assert.throws(() => backup([], 'json', path, 'demo'));
});
test('elapsed time does not wrap at 24 hours', () => {
  assert.equal(duration(90061),'25:01:01');
});
