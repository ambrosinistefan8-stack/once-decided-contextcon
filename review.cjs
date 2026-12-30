'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const review = require('./decision.js');
const scenarios = require('./fixtures.cjs');
const at = name => path.join(__dirname,name);
const digest = name => crypto.createHash('sha256').update(fs.readFileSync(at(name))).digest('hex');
const slots = ['before','after','retrieved'];
const inputs = scenarios.map(item => item.ads);
const expected = scenarios.map(item => item.expected);
for (const item of scenarios) {
  const copy = structuredClone(item.ads);
  assert.deepEqual(review(copy).summary,item.expected,item.id);
  assert.deepEqual(copy,item.ads,'Reference mutated input');
}
assert.equal(new Set(scenarios.map(s=>s.id)).size,scenarios.length);

// Trusted, reviewed project modules only. The child process bounds hangs and
// isolates each run. Only run modules you have inspected and trust.
const run = String.raw`
  const assert = require('node:assert/strict');
  const inputs = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  const fn = require(process.argv[1]);
  if (typeof fn !== 'function') throw Error('No function');
  const results = inputs.map(ads => {
    const original = structuredClone(ads);
    try {
      const value = fn(ads);
      try { assert.deepEqual(ads, original); }
      catch { return {error:'Mutated the input'}; }
      if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype
        || Object.keys(value).sort().join(',') !== 'confirmedOpenings,totalOpenings,unresolvedAdIds'
        || !Number.isFinite(value.confirmedOpenings)
        || !(value.totalOpenings === null || Number.isFinite(value.totalOpenings))
        || !Array.isArray(value.unresolvedAdIds)
        || value.unresolvedAdIds.length > 50
        || value.unresolvedAdIds.some(id => !original.some(ad=>ad.adId===id))) {
        return {error:'Invalid return shape'};
      }
      return {actual:{confirmedOpenings:value.confirmedOpenings,
        unresolvedAdIds:[...value.unresolvedAdIds],totalOpenings:value.totalOpenings}};
    } catch {return {error:'Export threw an exception'};}
  });
  process.stdout.write(JSON.stringify(results));
`;
function measure(slot) {
  const file = 'export-' + slot + '.cjs';
  if (!fs.existsSync(at(file))) return null;
  const child = spawnSync(process.execPath,[
    '--permission','--allow-fs-read='+at(file),'--input-type=commonjs','--eval',run,at(file)
  ], {cwd:__dirname, windowsHide:true, timeout:5000, encoding:'utf8', input:JSON.stringify(inputs),
    env:{},maxBuffer:1024*256});
  if (child.error || child.status !== 0) {
    throw new Error(file+' could not complete within the worker. Check module syntax, dependencies and timeout.');
  }
  let results;
  try {results = JSON.parse(child.stdout);}
  catch {throw new Error(file+' printed unexpected output. It must only return the summary.');}
  assert.equal(results.length,expected.length);
  let passed = 0;
  const cases = results.map((result,index) => {
    const diffs = result.error ? ['interface'] :
      Object.keys(expected[index]).filter(field => !require('node:util').isDeepStrictEqual(result.actual[field],expected[index][field]));
    if (!diffs.length) passed++;
    return {...result,diffs};
  });
  return {file,sha256:digest(file),passed,cases};
}

function proof() {
  if (!fs.existsSync(at('handoff.json'))) return null;
  const {stored,retrieved,sameDatapack,source,note} = JSON.parse(fs.readFileSync(at('handoff.json'),'utf8'));
  assert.ok([stored,retrieved,sameDatapack].every(flag=>typeof flag === 'boolean'),'Use explicit booleans for handoff claims.');
  assert.ok(typeof note === 'string' && note.length <= 600, 'Use a short public note.');
  assert.ok(typeof source === 'string' && (!source || /^[A-Za-z0-9][A-Za-z0-9._-]*\.(md|json|txt|png|pdf)$/.test(source)),'Use a single safe local filename.');
  if (stored || retrieved || sameDatapack) assert.ok(source,'Any positive claim requires supporting evidence.');
  if (source) assert.ok(fs.existsSync(at(source)),'Missing evidence file.');
  let transfer=null;
  if (stored && retrieved && sameDatapack) {
    assert.equal(source,'meko-evidence.json');
    const trace=JSON.parse(fs.readFileSync(at(source),'utf8'));
    assert.deepEqual(trace.original,{bytes:fs.statSync(at('ADR-001.md')).size,sha256:digest('ADR-001.md')});
    assert.deepEqual(trace.returned,trace.original);
    assert.deepEqual([trace.sessions,trace.memoryWrites,trace.memorySearches,trace.sameDatapack],[2,1,1,true]);
    assert.deepEqual(trace.events.map(row=>row.event),[
      'isolated-datapack-verified-in-portal','writing-session-acknowledged',
      'memory-add-started','memory-add-acknowledged','reading-session-acknowledged',
      'second-client-memory-search-text-verified'
    ]);
    const times=trace.events.map(row=>Date.parse(row.at));
    assert.ok(times.every((t,i)=>Number.isFinite(t) && (!i || t>=times[i-1])));
    const trial=trace.followUp;
    assert.equal(trial.decisionSha256,trace.original.sha256);
    assert.equal(trial.exportSha256,digest('export-retrieved.cjs'));
    const prompt=trial.instructions+'\n'+fs.readFileSync(at('CONTRACT.md'),'utf8').replace(/\r\n/g,'\n')+'\n'+fs.readFileSync(at('ADR-001.md'),'utf8');
    assert.equal(crypto.createHash('sha256').update(prompt).digest('hex'),trial.promptSha256);
    assert.ok(Date.parse(trial.utc)>times.at(-1));
    transfer={bytes:trace.returned.bytes,sha256:trace.returned.sha256,events:trace.events.map(({at,event})=>({at,event})),trialAt:trial.utc,client:trial.version};
  }
  return {stored,retrieved,sameDatapack,source,note,sha256:source ? digest(source) : null,transfer};
}
const report = {
  version:2, adr:digest('ADR-001.md'), suite:digest('fixtures.cjs'),
  engine:digest('decision.js'), scenarios, handoff:proof(),
  before:measure('before'), after:measure('after'), retrieved:measure('retrieved')
};
if(report.retrieved) assert.ok(report.handoff?.transfer,'A retrieved-rule export needs a matching transfer record.');
const script = '// Generated by node review.cjs. Rebuild after each change.\n' +
  'const measured = ' + JSON.stringify(report,null,2).replace(/</g,'\\u003c') + ';\n';
if (process.argv.includes('--check')) {
  assert.equal(fs.readFileSync(at('report.js'),'utf8').replace(/\r\n/g,'\n'),script,
    'Stale report. Rebuild with node review.cjs.');
} else {
  fs.writeFileSync(at('report.js'),script,'utf8');
}
console.log('ADR-001 reference:',scenarios.length+'/'+scenarios.length,'hand-scored synthetic cases.');
for (const slot of slots) {
  const r=report[slot];
  console.log(slot+':',r ? r.passed+'/'+scenarios.length+' passed. '+(scenarios.length-r.passed)+' failed.' : 'No module supplied. Not measured.');
  if (r) r.cases.forEach((result,i) => {
    if (result.diffs.length) console.log('  '+scenarios[i].id+' — '+result.diffs.join(', '));
  });
}
if (report.before && report.after) console.log('Change in passing cases:',report.after.passed-report.before.passed);
if (process.argv.includes('--require-both') && (!report.before || !report.after)) process.exitCode = 1;
console.log('Meko handoff evidence:',report.handoff?.source || 'None supplied.');
