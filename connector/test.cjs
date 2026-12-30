'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { Readable } = require('node:stream');
const { run, reserve, decision, verifiedText, input, main, fixedFetch } = require('./meko.cjs');

const hash = value => createHash('sha256').update(value).digest('hex');
const structure = structuredContent => ({ structuredContent });
test('One JSON text payload is accepted when the MCP server omits structuredContent', () => {
  const {unwrap} = require('./meko.cjs');
  const msg={type:'text', text:JSON.stringify({results:[]})};
  assert.deepEqual(unwrap({content:[msg]}), {results:[]});
  assert.throws(()=>unwrap({content:[msg,msg]}));
  assert.throws(()=>unwrap({content:[{type:'text',text:'not JSON'}]}));
  assert.throws(()=>unwrap({content:[{type:'text',text:JSON.stringify({error:'bad'})}]}));
});
const tool = (name, keys) => ({
  name,
  inputSchema: { required: [...keys, 'metadata'],
    properties: { ...Object.fromEntries(keys.map(k => [k, {}])),
      metadata: { anyOf: [{ type: 'object' }, { type: 'null' }] } } }
});

function fake({ hits = [[{ text: decision() }]], sameConversation, missing, failed, ack } = {}) {
  const calls = [], flow = [], saves = [], locks = new Set();
  const common = ['agent_id', 'datapack_id'];
  const tools = [
    tool('conversation_create', [...common, 'session_id', 'title']),
    tool('memory_add', [...common, 'conversation_id', 'text']),
    tool('memory_search', [...common, 'conversation_id', 'query', 'limit'])
  ].filter(t => t.name !== missing);
  const oneId = randomUUID();
  return {
    calls, flow, saves,
    lock(id) {
      if (locks.has(id)) throw Error('Duplicate');
      locks.add(id);
      return text => saves.push(text);
    },
    wait: async () => {},
    async open(role) {
      flow.push('open-' + role);
      return { close: async () => flow.push('close-' + role), client: {
        listTools: async options => options ? { tools: tools.slice(1) }
          : { tools: tools.slice(0, 1), nextCursor: 'page' },
        async callTool({ name, arguments: args }) {
          calls.push({ name, args });
          if (failed === name) return { isError: true };
          if (name === 'conversation_create')
            return structure({ id: sameConversation ? oneId : randomUUID() });
          if (name === 'memory_add') return structure(ack || { results: [{ ok: true }] });
          if (name === 'memory_search') return structure({ results: hits.shift() || [] });
          assert.fail('Unexpected operation');
        }
      }};
    }
  };
}

test('two clients, separate conversations, one exact handoff', async () => {
  const stub = fake();
  const pack = randomUUID();
  assert.equal(await run(pack, stub), hash(decision()));
  assert.deepEqual(stub.flow, ['open-writer', 'close-writer', 'open-reader', 'close-reader']);
  assert.deepEqual(stub.calls.map(c => c.name),
    ['conversation_create', 'memory_add', 'conversation_create', 'memory_search']);
  const [w, add, r, search] = stub.calls.map(c => c.args);
  for (const { args } of stub.calls) {
    assert.equal(args.datapack_id, pack);
    assert.equal(args.metadata, null);
  }
  assert.notEqual(w.agent_id, r.agent_id);
  assert.notEqual(w.session_id, r.session_id);
  assert.equal(add.agent_id, w.agent_id);
  assert.equal(search.agent_id, r.agent_id);
  assert.ok(add.conversation_id && search.conversation_id);
  assert.notEqual(add.conversation_id, search.conversation_id);
  assert.equal(add.text, decision());
  assert.equal(search.limit, 3);
  assert.deepEqual(stub.saves, [decision()]);
});

test('exact UTF-8 required, including the last newline', () => {
  const adr = decision();
  assert.ok(adr.endsWith('\n'));
  for (const bad of [adr.trimEnd(), adr + '\n', adr.replaceAll('\n', '\r\n'), 'ADR-001', null])
    assert.throws(() => verifiedText([{ memory: bad }]));
  assert.equal(verifiedText([{ text: 'wrong' }, { memory_text: adr }]), adr);
});

test('empty search can be retried but never the write', async () => {
  for (const hits of [[[], [], [{ content: decision() }]], [[], [], []]]) {
    const stub = fake({ hits });
    if (hits[2].length) await run(randomUUID(), stub);
    else await assert.rejects(run(randomUUID(), stub));
    assert.equal(stub.calls.filter(c => c.name === 'memory_add').length, 1);
    assert.equal(stub.calls.filter(c => c.name === 'memory_search').length, 3);
  }
});

test('missing contract, reused ID, unconfirmed writes and errors fail closed', async () => {
  for (const options of [{ missing: 'memory_add' }, { sameConversation: true },
    { ack: {} }, { ack: { error: true } }, { failed: 'conversation_create' },
    { failed: 'memory_add' }, { failed: 'memory_search' }, { hits: [[{ text: 'wrong' }]] }]) {
    const stub = fake(options);
    const pack = randomUUID();
    await assert.rejects(run(pack, stub));
    assert.deepEqual(stub.saves, []);
    assert.match(stub.flow.at(-1), /^close-/);
    const before = stub.calls.length;
    await assert.rejects(run(pack.toUpperCase(), stub), /Duplicate/);
    assert.equal(stub.calls.length, before);
  }
});

test('exclusive run reservation without disk I/O', () => {
  const reserved = new Set();
  const fileOps = {
    mkdirSync(path, options) {
      if (options.recursive) return;
      if (reserved.has(path)) throw Error('Exists');
      reserved.add(path);
    },
    writeFileSync(path, bytes, options) {
      assert.equal(options.flag, 'wx');
      assert.equal(bytes, decision());
    }
  };
  const fingerprint = hash(randomUUID());
  reserve(fingerprint, fileOps)(decision());
  assert.throws(() => reserve(fingerprint, fileOps), /Exists/);
});

test('refuses extra arguments, interactive input, bad IDs and oversized input', async () => {
  await assert.rejects(main(['--live']));
  await assert.rejects(input({ isTTY: true }));
  await assert.rejects(input(Readable.from(['x'.repeat(2049)])));
  await assert.rejects(input(Readable.from(['anything\ninvalid\n'])));
  const sample = ['mko', 'tkn', randomUUID()].join('_');
  const pack = randomUUID();
  assert.deepEqual(await input(Readable.from([pack + '\r\n' + sample + '\r\n'])), [pack, sample]);
  const stub = fake();
  await assert.rejects(run('../invalid', stub));
  assert.deepEqual(stub.flow, []);
});

test('transport refuses a changed destination and redirects', () => {
  const local = (url, options) => options.redirect;
  assert.throws(() => fixedFetch('https://example.invalid/mcp', {}, local));
  assert.throws(() => fixedFetch('https://mcp.mekodata.ai/mcp?extra=1', {}, local));
  assert.equal(fixedFetch('https://mcp.mekodata.ai/mcp', { redirect: 'follow' }, local), 'error');
});
