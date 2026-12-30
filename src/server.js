import express from 'express';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import { timingSafeEqual } from 'node:crypto';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { runCommand } from './terminal.js';
import { configFile, launcherEnvironment } from './config.js';

const configPath = configFile();
const config = JSON.parse(await readFile(configPath, 'utf8'));
const port = Number(process.env.PORT || config.port || 8765);
const bind = process.env.HOST || config.host || '0.0.0.0';
const token = process.env.LAN_MCP_TOKEN || '';
const hosts = new Set(['localhost', '127.0.0.1', '[::1]', os.hostname().toLowerCase(), ...(config.allowedHosts || []).map(s => s.toLowerCase())]);
for (const group of Object.values(os.networkInterfaces())) for (const net of group || []) {
  if (net.family === 'IPv4' || net.family === 4) hosts.add(net.address);
}
const origins = new Set(config.allowedOrigins || []);
const upstreams = new Map();
const routes = new Map();
const tools = [
  { name: 'terminal_run', description: 'Run an executable as the current local user. Arguments are literal; no shell expansion.', inputSchema: {
    type: 'object', properties: { command: {type:'string'}, args: {type:'array', items:{type:'string'}}, cwd: {type:'string'}, timeoutMs: {type:'integer', minimum:100, maximum:60000} }, required:['command'], additionalProperties:false
  }},
  { name: 'gateway_status', description: 'List configured upstream connection states.', inputSchema: {type:'object', properties:{}, additionalProperties:false} }
];
const status = {};
for (const item of config.upstreams || []) {
  if (!/^[a-z][a-z0-9_]*$/.test(item.name) || upstreams.has(item.name)) throw new Error('Invalid or duplicate upstream name');
  status[item.name] = 'connecting';
  upstreams.set(item.name, null);
  const timeout = item.startupTimeoutMs ?? config.startupTimeoutMs ?? 120000;
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 600000) throw new Error('Invalid startupTimeoutMs');
  const client = new Client({name:'lan-mcp-gateway', version:'1.0.0'});
  const transport = new StdioClientTransport({command:item.command, args:item.args || [], env:{...getDefaultEnvironment(), ...launcherEnvironment(), ...item.env}, cwd:item.cwd, stderr:'inherit'});
  try {
    await client.connect(transport, {timeout});
    const pending = [];
    let cursor;
    do {
      const page = await client.listTools(cursor ? {cursor} : undefined, {timeout});
      for (const tool of page.tools) {
        const name = item.name + '__' + tool.name;
        if (routes.has(name) || pending.some(entry => entry.name === name)) throw new Error('Duplicate tool: ' + name);
        pending.push({name, tool});
      }
      cursor = page.nextCursor;
    } while (cursor);
    for (const {name, tool} of pending) {
      routes.set(name, {client, name:tool.name});
      tools.push({...tool, name});
    }
    upstreams.set(item.name, client);
    status[item.name] = 'connected';
  } catch (e) {
    await Promise.allSettled([client.close()]);
    status[item.name] = 'failed';
    console.error('Upstream ' + item.name + ' failed: ' + e.message);
  }
}
const textResult = obj => ({content:[{type:'text', text:JSON.stringify(obj)}]});
function server() {
  const s = new Server({name:'lan-mcp-control', version:'1.0.0'}, {capabilities:{tools:{}}});
  s.setRequestHandler(ListToolsRequestSchema, async () => ({tools}));
  s.setRequestHandler(CallToolRequestSchema, async (req) => {
    const {name, arguments: args = {}} = req.params;
    if (name === 'gateway_status') return textResult(status);
    if (name === 'terminal_run') {
      if (typeof args.command !== 'string' || !args.command || (args.args !== undefined && (!Array.isArray(args.args) || args.args.some(x => typeof x !== 'string'))) || (args.cwd !== undefined && typeof args.cwd !== 'string') || (args.timeoutMs !== undefined && (!Number.isInteger(args.timeoutMs) || args.timeoutMs < 100 || args.timeoutMs > 60000))) throw new Error('Invalid terminal arguments');
      return textResult(await runCommand(args));
    }
    const route = routes.get(name);
    if (!route) throw new Error('Unknown tool');
    return await route.client.callTool({name:route.name, arguments:args});
  });
  return s;
}
const app = express();
app.disable('x-powered-by');
app.use((req,res,next) => {
  let hostname;
  try { hostname = new URL('http://' + req.headers.host).hostname.toLowerCase(); } catch { return res.sendStatus(400); }
  if (!hosts.has(hostname)) return res.sendStatus(403);
  if (req.headers.origin && !origins.has(req.headers.origin)) return res.sendStatus(403);
  if (token) {
    const given = Buffer.from(req.headers.authorization || '');
    const expected = Buffer.from('Bearer ' + token);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return res.sendStatus(401);
  }
  next();
});
app.use(express.json({limit:'1mb'}));
app.post('/mcp', async (req,res) => {
  const s = server();
  const t = new StreamableHTTPServerTransport({sessionIdGenerator:undefined, enableJsonResponse:true});
  res.on('close', () => { void s.close(); });
  try { await s.connect(t); await t.handleRequest(req,res,req.body); }
  catch (e) { if (!res.headersSent) res.status(500).json({error:e.message}); }
});
app.all('/mcp', (_req,res) => res.sendStatus(405));
const listener = app.listen(port, bind, () => console.error('MCP listening on http://' + bind + ':' + listener.address().port + '/mcp'));
async function shutdown() {
  listener.close();
  await Promise.allSettled([...upstreams.values()].filter(Boolean).map(c => c.close()));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
