'use strict';

const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { homedir } = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');

const ENDPOINT = 'https://mcp.mekodata.ai/mcp';
const CONFIRM = '--write-once-to-my-new-empty-private-pack';
const PIN = '3120412ae8a42b6aa57ca5756d8ef729e8ce0fd64c984fe5d4dd10d0eb7bdf05';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function decision() {
  const bytes = fs.readFileSync(path.join(__dirname, '..', 'ADR-001.md'));
  if (sha(bytes) !== PIN) throw Error('Decision changed');
  return bytes.toString('utf8');
}

function unwrap(reply) {
  if (!reply || reply.isError) throw Error('Tool error');
  let value = reply.structuredContent;
  if (value == null && reply.content?.length === 1 && reply.content[0]?.type === 'text') {
    value = JSON.parse(reply.content[0].text);
  }
  if (value && Object.keys(value).length===1 && typeof value.result==='object') value=value.result;
  if (!value || typeof value !== 'object' || value.error || value.detail || value.success === false)
    throw Error('Unexpected response');
  return value;
}

function verifiedText(matches) {
  if (!Array.isArray(matches)) throw Error('Missing results');
  for (const hit of matches) {
    const text = hit?.text ?? hit?.memory ?? hit?.content ?? hit?.memory_text;
    if (typeof text === 'string' && sha(text) === PIN) return text;
  }
  throw Error('No exact match');
}

// MCP may advertise a required nullable field. Supply null only for known extras.
async function contract(client, op) {
  const expected = {
    conversation_create: ['datapack_id', 'agent_id', 'session_id', 'title'],
    [op]: ['datapack_id', 'agent_id', 'conversation_id',
      ...(op === 'memory_add' ? ['text'] : ['query', 'limit'])]
  };
  const tools = [];
  let cursor;
  for (let page = 0; page < 6; page++) {
    const response = await client.listTools(cursor ? { cursor } : undefined);
    tools.push(...response.tools);
    cursor = response.nextCursor;
    if (!cursor) break;
  }
  const defaults = {};
  for (const [name, keys] of Object.entries(expected)) {
    const schema = tools.find(t => t.name === name)?.inputSchema;
    if (!schema || !keys.every(k => Object.hasOwn(schema.properties || {}, k)))
      throw Error('Missing contract');
    defaults[name] = {};
    for (const k of schema.required || []) {
      if (keys.includes(k)) continue;
      if (!['run_id', 'metadata', 'messages'].includes(k) ||
          !schema.properties[k]?.anyOf?.some(t => t.type === 'null'))
        throw Error('Changed contract');
      defaults[name][k] = null;
    }
  }
  return async (name, args) => unwrap(await client.callTool({
    name, arguments: { ...defaults[name], ...args }
  }));
}

function fixedFetch(url, init, send = fetch) {
  if (new URL(url instanceof Request ? url.url : url).href !== ENDPOINT)
    throw Error('Unexpected endpoint');
  return send(url, { ...init, redirect: 'error' });
}

async function connect(key, role) {
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const client = new Client({ name: 'once-decided-' + role, version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(ENDPOINT), {
    requestInit: { headers: { Authorization: 'Bearer ' + key, 'User-Agent': 'OnceDecided/1.1' },
      redirect: 'error' },
    fetch: fixedFetch
  });
  try {
    await client.connect(transport);
  } catch {
    await transport.close().catch(() => {});
    throw Error('Connection failed');
  }
  return {
    client, async close() {
      if (transport.sessionId) await transport.terminateSession().catch(() => {});
      await client.close().catch(() => {});
    }
  };
}

// A directory creation is atomic across processes. Never remove a failed run marker.
function reserve(fingerprint, io = fs) {
  const base = path.join(homedir(), '.once-decided');
  io.mkdirSync(base, { recursive: true, mode: 0o700 });
  const folder = path.join(base, fingerprint);
  io.mkdirSync(folder, { mode: 0o700 });
  return text => io.writeFileSync(path.join(folder, 'retrieved-ADR-001.md'), text,
    { flag: 'wx', mode: 0o600 });
}

async function run(pack, { open, lock, wait }) {
  const text = decision();
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(pack))
    throw Error('Expected a datapack UUID');
  const datapack_id = pack.toLowerCase();
  const save = lock(sha(datapack_id));
  let previous;
  for (const role of ['writer', 'reader']) {
    const write = role === 'writer';
    if (!write) await wait(4000);
    const handle = await open(role);
    try {
      const call = await contract(handle.client, write ? 'memory_add' : 'memory_search');
      const agent_id = 'once-decided-' + role + '-' + randomUUID();
      const conversation = await call('conversation_create', {
        datapack_id, agent_id, session_id: randomUUID(), title: 'Once Decided ADR-001 ' + role
      });
      const id = conversation.id ?? conversation.conversation_id;
      if (typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{3,160}$/.test(id) || id === previous)
        throw Error('Invalid or reused conversation');
      previous = id;
      const scope = { datapack_id, agent_id, conversation_id: id };
      if (write) {
        const ack = await call('memory_add', { ...scope, text });
        if (!Object.hasOwn(ack, 'results') || ack.results == null) throw Error('Missing receipt');
      } else {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const { results } = await call('memory_search', {
            ...scope, query: 'ADR-001 Once Decided vacancy export', limit: 3
          });
          if (Array.isArray(results) && !results.length && attempt < 3) {
            await wait(6500);
            continue;
          }
          const found = verifiedText(results);
          save(found);
          return sha(found);
        }
      }
    } finally {
      await handle.close();
    }
  }
}

async function input(stream) {
  if (stream.isTTY) throw Error('Use protected stdin');
  let raw = '';
  for await (const chunk of stream) {
    raw += chunk.toString('utf8');
    if (raw.length > 2048) throw Error('Oversized input');
  }
  const lines = raw.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  if (lines.length !== 2 || !/^mko_tkn_[!-~]{12,1024}$/.test(lines[1]))
    throw Error('Invalid input');
  return lines;
}

async function main(args) {
  decision();
  if (!args.length) return console.log('Offline only. ADR-001 SHA-256 ' + PIN);
  if (args.length !== 1 || args[0] !== CONFIRM) throw Error('Unknown options');
  require.resolve('@modelcontextprotocol/sdk/client/index.js');
  const [pack, key] = await input(process.stdin);
  const timer = setTimeout(() => process.exit(1), 120000);
  try {
    const hash = await run(pack, { open: role => connect(key, role), lock: reserve, wait: delay });
    console.log('Exact match over two SDK sessions. Retrieved ADR-001 SHA-256 ' + hash);
  } finally {
    clearTimeout(timer);
  }
}

if (require.main === module) main(process.argv.slice(2)).catch(() => {
  console.error('Stopped. Check setup, local marker and portal before any new attempt. No automatic rewrite.');
  process.exitCode = 1;
});

module.exports = { run, decision, reserve, verifiedText, input, main, fixedFetch, unwrap };

