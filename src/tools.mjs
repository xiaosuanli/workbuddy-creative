import { randomUUID } from 'node:crypto';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { DirectorConnect, ConnectError } from './connect/index.mjs';
import { chapterReferences } from './connect/references.mjs';

const id = z.string().min(1).max(128);
const title = z.string().trim().min(1);
const session = z.uuid().describe('当前聊天由 begin_turn 返回的 session');
const turn = z.uuid().describe('当前消息由 begin_turn 返回的 turn，重试和轮询沿用');
const args = z.record(z.string(), z.unknown());
const invalid = () => new ConnectError('INVALID_CONTEXT', '操作上下文无效，请检查本聊天和本轮的标识，不能借用其他对话。');

export function workbuddy(store, fetcher = fetch) {
  const connect = new DirectorConnect({
    client: { id: 'xiaosuanli-workbuddy', channel: 'workbuddy' },
    apiOrigin: 'https://api.xiaosuanli.com', siteOrigin: 'https://www.xiaosuanli.com', store, fetcher
  });
  const server = new Server({ name: 'xiaosuanli-director', version: '1.0.0' }, {
    capabilities: { tools: { listChanged: true } },
    instructions: '按小算狸导演 Skill 连接账号。新用户创作消息用 begin_turn，沿用本聊天 session。后台继续、重试或轮询禁止新建 turn。'
  });

  async function lookup(key) {
    const ctx = await store.get('session-' + key);
    if (!ctx || ctx.owner !== await connect.authorizationId()) throw invalid();
    return ctx;
  }
  async function current(input) {
    const ctx = await lookup(input.session);
    if (ctx.turn !== input.turn) throw invalid();
    return { conversationId: ctx.conversationId, userTurnId: ctx.userTurnId };
  }

  const tools = new Map();
  function register(name, description, fields, call) {
    const schema = z.strictObject(fields);
    const { $schema, ...inputSchema } = z.toJSONSchema(schema);
    tools.set(name, { definition: { name, description, inputSchema }, schema, call });
  }
  register('status', '查看本机小算狸连接和授权进度', {}, () => connect.status());
  register('auth_start', '发起网页授权，返回链接和 state', {}, () => connect.beginLoginPersisted());
  register('auth_complete', '兑换用户提供的一次性码', { code: id, state: id }, async input => {
    const status = await connect.completeLogin(input);
    await server.sendToolListChanged();
    return status;
  });
  register('logout', '按用户要求撤销当前渠道授权', {}, async () => {
    const result = await connect.disconnect();
    await server.sendToolListChanged();
    return result;
  });
  register('account', '查看账号、会员及积分', {}, () => connect.account());
  register('projects', '列出已授权的导演工程', {}, () => connect.projects());
  register('chapters', '读取所选工程的章节、剧本与版本', { projectId: id }, input => connect.chapters(input.projectId));
  register('begin_turn', '仅收到新用户创作消息时调用一次，首次省略 session，后续必须沿用。查询、重试和后台任务禁止调用。', { session: session.optional() }, async input => {
    const key = input.session ?? randomUUID();
    const ctx = input.session ? await lookup(key) : {
      owner: await connect.authorizationId(), conversationId: 'wb-' + randomUUID()
    };
    ctx.turn = randomUUID();
    ctx.userTurnId = 'wb-' + randomUUID();
    const result = await connect.beginUserTurn(ctx.conversationId, ctx.userTurnId);
    await store.set('session-' + key, ctx);
    return { session: key, turn: ctx.turn, canWrite: result.canWrite, notice: result.notice };
  });
  register('create_project', '创建工程与空白第一章', { session, turn, title, requestId: id }, async input => {
    return connect.create('project', { title: input.title, requestId: input.requestId }, await current(input));
  });
  register('create_chapter', '在所选工程创建空白章节', {
    session, turn, projectId: id, scriptId: id, title, requestId: id, expectedVersion: z.int().nonnegative()
  }, async input => {
    const { session, turn, ...data } = input;
    return connect.create('chapter', data, await current(input));
  });
  register('open_chapter', '固定本对话的工程和章节，返回编辑链接', { session, turn, projectId: id, chapterId: id }, async input => {
    const ctx = await current(input);
    const result = await connect.openChapter(ctx.conversationId, input.chapterId, input.projectId);
    const receipt = await connect.beginUserTurn(ctx.conversationId, ctx.userTurnId);
    return { projectId: result.projectId, chapterId: result.chapterId, editorUrl: result.editorUrl,
      canWrite: receipt.canWrite, notice: receipt.notice };
  });
  register('context', '读取绑定和写权限，不接管', { session }, async input => {
    const ctx = await lookup(input.session);
    const result = await connect.conversation(ctx.conversationId);
    return { projectId: result.projectId, chapterId: result.chapterId, editorUrl: result.editorUrl,
      canWrite: result.canWrite && result.userTurnId === ctx.userTurnId };
  });
  register('references', '按名称或编号查找本章素材、文档、视频节点和幕', { session, query: z.string().optional() }, async (input, signal) => {
    const ctx = await lookup(input.session);
    const result = await chapterReferences(connect, ctx.conversationId, input.query, signal);
    return { ...result, items: result.items.map(({ conversationId, ...item }) => item) };
  });
  register('capabilities', '发现账号授权的导演操作，指定 operation 可获取单项参数', { operation: id.optional() }, async input => {
    const list = (await connect.capabilities()).tools;
    if (input.operation) return find(list, input.operation);
    return list.map(({ operation, description }) => ({ operation, description }));
  });
  function find(list, operation) {
    const tool = list.find(item => item.operation === operation);
    if (!tool) throw new ConnectError('NOT_AVAILABLE', '当前授权未提供此操作，请查询 capabilities。');
    return tool;
  }
  async function execute(input, signal) {
    const ctx = await current(input);
    find((await connect.capabilities()).tools, input.operation);
    return connect.execute(input.operation, input.arguments, { ...ctx, signal });
  }
  register('execute', '调用已授权的导演操作，先查询 capabilities 获取参数', {
    session, turn, operation: id, arguments: args
  }, execute);

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const list = Array.from(tools.values(), item => item.definition);
    // Some hosts cache the initial tool list. Keep execute available across login changes.
    if ((await connect.status()).connected) {
      try {
        for (const tool of (await connect.capabilities()).tools) {
          list.push({ name: 'director_' + tool.operation, description: tool.description || tool.operation,
            inputSchema: { type: 'object', additionalProperties: false, required: ['session', 'turn', 'arguments'],
              properties: { session: { type: 'string' }, turn: { type: 'string' }, arguments: tool.inputSchema } } });
        }
      } catch (error) { if (!(error instanceof ConnectError)) throw error; }
    }
    return { tools: list };
  });

  async function call({ params }, { signal }) {
    const name = params.name;
    const input = params.arguments ?? {};
    const tool = tools.get(name);
    try {
      let data;
      if (tool) data = await tool.call(tool.schema.parse(input), signal);
      else if (name.startsWith('director_')) {
        const parsed = z.strictObject({ session, turn, arguments: args }).parse(input);
        data = await execute({ ...parsed, operation: name.slice('director_'.length) }, signal);
      } else throw new ConnectError('UNKNOWN_TOOL', '未知工具，请刷新工具列表。');
      return { content: [{ type: 'text', text: JSON.stringify(data ?? null) }] };
    } catch (error) {
      const detail = error instanceof ConnectError ? { code: error.code, message: error.message }
        : error instanceof z.ZodError ? { code: 'INVALID_ARGUMENTS', fields: error.issues.map(issue => issue.path) }
        : { code: 'UNAVAILABLE', message: '请检查小算狸连接与本机存储，写入中断请先查询原任务。' };
      return { isError: true, content: [{ type: 'text', text: JSON.stringify(detail) }] };
    }
  }
  // Keep login changes, chapter binding and execution ordered for this stdio connection.
  let pending = Promise.resolve();
  server.setRequestHandler(CallToolRequestSchema, (request, extra) => {
    const next = pending.then(() => call(request, extra));
    pending = next.catch(() => {});
    return next;
  });
  return server;
}
