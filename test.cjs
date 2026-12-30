'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const review = require('./decision.js');
const cases = require('./fixtures.cjs');
const ad = (id,employerId='Town',reference='R',openings=1) => ({
  adId:String(id), employerId, reference, title:'Synthetic', verified:true, openings
});

test('The local decision matches 16 independent targets, without mutations', () => {
  assert.equal(cases.length,16);
  for(const {id,ads,expected} of cases) {
    const copy=structuredClone(ads);
    assert.deepEqual(review(copy).summary,expected,id);
    assert.deepEqual(copy,ads);
    const backwards=ads.slice().reverse();
    assert.deepEqual(review(backwards).summary,{...expected,unresolvedAdIds:[...expected.unresolvedAdIds].reverse()},id);
  }
});
test('Varying repeat counts does not multiply positions', () => {
  for(let repeats=1; repeats<=10; repeats++) {
    for(let posts=1; posts<=10; posts++) {
      const ads=Array.from({length:repeats},(_,i)=>ad(i,'City','E-9',i%2?null:posts));
      assert.deepEqual(review(ads).summary,{confirmedOpenings:posts,totalOpenings:posts,unresolvedAdIds:[]});
    }
  }
});
test('The what-if changes the reference result and leaves the frozen case untouched',()=>{
  const saved=cases.find(item=>item.id==='shift');
  const ads=structuredClone(saved.ads);
  ads[2].reference='L-43';
  assert.deepEqual(review(ads).summary,{confirmedOpenings:2,unresolvedAdIds:[],totalOpenings:2});
  assert.equal(saved.ads[2].reference,null);
});
test('An invalid count disqualifies the group, while a separate confirmed group survives',()=>{
  for (const invalid of [-1,0,0.1,Infinity,NaN,'1']) {
    assert.deepEqual(review([ad('A'),ad('B','Town','R',invalid),ad('C','Town','Other',2)]).summary,
      {confirmedOpenings:2,unresolvedAdIds:['A','B'],totalOpenings:null});
  }
});
test('The local entry point checks ID uniqueness, integer precision and size limits',()=>{
  assert.throws(()=>review([ad(1),ad(1)]),TypeError);
  assert.throws(()=>review([ad('')]),TypeError);
  assert.throws(()=>review(Array(10001)),RangeError);
  assert.throws(()=>review([ad(1,'a','r',Number.MAX_SAFE_INTEGER),ad(2,'b','r',1)]),RangeError);
  assert.equal(review(Array.from({length:10000},(_,i)=>ad(i))).summary.totalOpenings,1);
});
test('The saved report exactly reproduces the measurements of the supplied exports',()=>{
  const output=execFileSync(process.execPath,[path.join(__dirname,'review.cjs'),'--check'],
    {encoding:'utf8',windowsHide:true,timeout:15000});
  assert.match(output,/16\/16/);
  const raw=fs.readFileSync(path.join(__dirname,'report.js'),'utf8');
  const report=JSON.parse(raw.split('const measured = ')[1].trim().slice(0,-1));
  for(const name of ['before','after','retrieved']){
    const slot=report[name];
    if (!slot) {
      assert.match(output,new RegExp(name+': No module supplied'));
      continue;
    }
    const passes=slot.cases.filter(row=>!row.diffs.length).length;
    assert.equal(slot.passed,passes);
    assert.equal(slot.cases.length,cases.length);
  }
});
test('Direct comparison and recovered-rule evidence are separate and reproducible',()=>{
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const report=JSON.parse(read('report.js').split('const measured = ')[1].trim().slice(0,-1));
  assert.deepEqual([report.before.passed,report.after.passed],[6,16]);
  const evidence=JSON.parse(read('meko-evidence.json'));
  const transfer=report.handoff.transfer;
  assert.equal(transfer.sha256,report.adr);
  assert.equal(transfer.bytes,1699);
  assert.deepEqual(evidence.returned,evidence.original);
  assert.deepEqual(transfer.events,evidence.events);
  assert.equal(transfer.events.length,6);
  assert.equal(evidence.memoryWrites,1);
  assert.equal(evidence.memorySearches,1);
  assert.deepEqual(Object.keys(evidence).sort(),['events','followUp','memorySearches','memoryWrites','observation','operatorNotes','original','returned','sameDatapack','sessions']);
  assert.ok(evidence.events.every(e=>Object.keys(e).sort().join(',')==='at,event'));
  assert.deepEqual(Object.keys(JSON.parse(read('handoff.json'))).sort(),['note','retrieved','sameDatapack','source','stored']);
  if(report.retrieved){
    assert.equal(report.retrieved.file,'export-retrieved.cjs');
    assert.equal(report.retrieved.cases.length,16);
  }
});
