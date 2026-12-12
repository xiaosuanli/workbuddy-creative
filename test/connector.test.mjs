import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { workbuddy } from '../src/tools.mjs';

const identity = { name: 'connector-test', version: '1' };
const json = path => JSON.parse(readFileSync(path, 'utf8'));
test('WorkBuddy metadata, MCP version, Skill and runtime agree', () => {
  const pkg = json('package.json');
  const meta = json('connector-meta.json');
  const { mcpServers } = json('mcp.json');
  assert.deepEqual(Object.keys(mcpServers), [meta.source]);
  const spec = mcpServers[meta.source];
  assert.equal(spec.type, 'streamableHttp');
  assert.equal(meta.auth_mode, 'server-side');
  assert.equal(meta.server_auth.auth_type, 'mcp_oauth');
  assert.equal(spec.url, 'https://api.xiaosuanli.com/api/mcp/workbuddy');
  assert.equal(meta.server_auth.data.mcp_oauth.server_url, spec.url);
  const skill = readFileSync('skills/' + meta.source + '/SKILL.md', 'utf8');
  const setup = readFileSync('skills/' + meta.source + '/references/workbuddy-mcp.md', 'utf8');
  assert.ok(setup.includes(spec.url));
  assert.ok(skill.includes('version: ' + meta.version));
  assert.doesNotMatch(skill + setup, /auth_start|auth_complete|npx/);
  assert.ok(skill.includes('https://api.xiaosuanli.com') && skill.includes('https://www.xiaosuanli.com'));
  for (const key of ['name', 'display_name', 'display_name_en', 'description', 'description_zh', 'description_en', 'version', 'author']) {
    assert.match(skill, new RegExp('^' + key + ': .+', 'm'));
  }
  const icon = readFileSync('icon.png');
  assert.ok(pkg.files.includes('icon.png'));
  assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [512, 512]);
  assert.ok(icon.length <= 500000);
});

test('real stdio handshake and local login state survive restart', async t => {
  const home = mkdtempSync(join(tmpdir(), 'workbuddy-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  async function start() {
    const client = new Client(identity);
    await client.connect(new StdioClientTransport({ command: process.execPath, args: ['src/server.mjs'],
      env: { HOME: home, USERPROFILE: home } }));
    t.after(() => client.close());
    return client;
  }
  const first = await start();
  assert.ok((await first.listTools()).tools.some(item => item.name === 'open_chapter'));
  const auth = JSON.parse((await first.callTool({ name: 'auth_start' })).content[0].text);
  assert.equal(new URL(auth.url).origin, 'https://www.xiaosuanli.com');
  assert.equal(new URL(auth.url).pathname, '/authorize/director');
  assert.equal(new URL(auth.url).searchParams.get('clientId'), 'xiaosuanli-workbuddy');
  await first.close();
  const second = await start();
  const status = JSON.parse((await second.callTool({ name: 'status' })).content[0].text);
  assert.equal(status.reason, 'LOGIN_PENDING');
  assert.equal(status.state, auth.state);
});

async function fixture(t) {
  const calls = [];
  const store = new Map();
  const client = new Client(identity);
  const grant = {
    clientId: 'xiaosuanli-workbuddy', channel: 'workbuddy', authorizationId: 'account',
    accessToken: 'fixture-root', projectId: '', scopes: ['project:select', 'project:read', 'project:write'],
    expiresAt: new Date(Date.now() + 600000).toISOString()
  };
  const tools = ['image_generate_batch', 'future_op', 'project_get', 'workspace_action', '../bad'].map(operation => ({
    operation, inputSchema: { type: 'object', properties: { items: { type: 'array' } } }
  }));
  let child;
  async function fetcher(url, options) {
    assert.equal(new URL(url).origin, 'https://api.xiaosuanli.com');
    const path = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : {};
    calls.push({ path, body, headers: options.headers });
    const ok = data => Response.json({ code: 200, data });
    if (path.endsWith('/token')) return ok(grant);
    if (path.endsWith('/current')) return ok({ revoked: true });
    if (path.endsWith('/projects')) return ok({ projects: [{ id: 'proj' }] });
    if (path.endsWith('/chapters')) return ok({ chapters: [{ id: 'chapter' }] });
    if (path.endsWith('/open')) {
      child = { ...grant, ...body, accessToken: 'fixture-child', authorizationId: 'child' };
      return ok(child);
    }
    if (path.endsWith('/user-turn')) return ok({ canWrite: !!child });
    if (path.endsWith('/capabilities')) {
      const { projectId, chapterId, authorizationId } = options.headers.Authorization === 'Bearer fixture-child' ? child : grant;
      return ok({ projectId, chapterId, sessionId: authorizationId, clientId: grant.clientId, channel: grant.channel, tools });
    }
    if (path.endsWith('/project_get')) return ok({ project: { id: 'proj' }, document: {
      currentChapterId: 'chapter', acts: [{ chapterId: 'chapter', id: 'a', title: '本章' }, { chapterId: 'other', id: 'b' }]
    } });
    if (path.includes('/tools/')) return ok({ taskId: 'task' });
    throw Error('unexpected call');
  }
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = workbuddy(store, fetcher);
  await server.connect(b);
  await client.connect(a);
  t.after(() => client.close());
  async function call(name, input = {}, error = false) {
    const result = await client.callTool({ name, arguments: input });
    const text = result.content[0].text;
    assert.equal(Boolean(result.isError), error, name + ' ' + text);
    assert.doesNotMatch(text, /fixture-root|fixture-child|codeVerifier/);
    return JSON.parse(text);
  }
  const login = await call('auth_start');
  const complete = () => call('auth_complete', { code: 'code', state: login.state });
  await complete();
  const body = calls[0].body;
  assert.equal(body.clientId, grant.clientId);
  assert.equal(createHash('sha256').update(body.codeVerifier).digest('base64url'), new URL(login.url).searchParams.get('codeChallenge'));
  return { client, call, calls, tools };
}

test('dynamic discovery, scoped execution, stale turn and logout', async t => {
  const { client, call, calls, tools } = await fixture(t);
  const list = (await client.listTools()).tools;
  assert.ok(list.some(tool => tool.name === 'director_future_op'));
  assert.equal(list.find(tool => tool.name === 'director_image_generate_batch').inputSchema.properties.arguments.properties.items.type, 'array');
  assert.ok(!list.some(tool => /workspace_action|bad/.test(tool.name)));
  const { projects } = await call('projects');
  const projectId = projects[0].id;
  const { chapters } = await call('chapters', { projectId });
  const { session, turn } = await call('begin_turn');
  const scope = { session, turn };
  const created = await call('open_chapter', { ...scope, projectId, chapterId: chapters[0].id });
  assert.match(created.editorUrl, /project=proj/);
  const request = { ...scope, arguments: { items: [{ id: 'one' }], requestId: 'req' } };
  await call('director_image_generate_batch', request);
  const batch = calls.at(-1);
  assert.equal(batch.headers.Authorization, 'Bearer fixture-child');
  assert.equal(batch.body.projectId, projectId);
  assert.equal(batch.headers['X-Director-User-Turn'], calls.find(c => c.path.endsWith('/user-turn')).body.userTurnId);
  assert.equal((await call('references', { session })).items.length, 1);
  assert.equal(calls.filter(c => c.path.endsWith('/user-turn')).length, 2);
  await call('execute', { ...request, operation: 'future_op' });
  tools.splice(1, 1);
  assert.equal((await call('director_future_op', request, true)).code, 'NOT_AVAILABLE');
  assert.equal((await call('open_chapter', { ...scope, projectId, chapterId: 'other' }, true)).code, 'CHAPTER_ALREADY_BOUND');
  for (const arguments_ of [{ projectId: 'other' }, { chapterId: 'other' }, { userTurnId: 'stolen' }]) {
    assert.equal((await call('director_image_generate_batch', { ...scope, arguments: arguments_ }, true)).code, 'INVALID_ARGUMENTS');
  }
  await call('begin_turn', { session });
  assert.equal((await call('director_image_generate_batch', request, true)).code, 'INVALID_CONTEXT');
  await call('logout');
  assert.equal((await call('status')).connected, false);
  assert.equal((await call('context', { session }, true)).code, 'LOGIN_REQUIRED');
  assert.equal(calls.filter(c => c.path.endsWith('/image_generate_batch')).length, 1);
});
