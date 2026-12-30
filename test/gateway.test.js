import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('HTTP gateway, upstream routing, terminal limits and access controls', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(),'lan-mcp-test-'));
  const config = path.join(dir,'config.json');
  const fixture = fileURLToPath(new URL('./fixture.js',import.meta.url));
  const pidFile = path.join(dir,'failed.pid');
  await writeFile(config, JSON.stringify({startupTimeoutMs:5000,upstreams:[{name:'fixture',command:process.execPath,args:[fixture]},{name:'failed',command:process.execPath,args:[fixture,pidFile]}]}));
  const child = spawn(process.execPath, ['src/server.js'], {env:{...process.env, HOST:'127.0.0.1', PORT:'0', LAN_MCP_CONFIG:config, LAN_MCP_TOKEN:'test-token'},stdio:['ignore','ignore','pipe']});
  let log = '';
  try {
    const port = await new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(new Error('Startup timeout: '+log)),15000);
      child.stderr.on('data', b => {
        log += b;
        const m = log.match(/MCP listening on http:\/\/127\.0\.0\.1:(\d+)\/mcp/);
        if (m) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      child.on('exit', code => { clearTimeout(timer); reject(new Error('Gateway exited '+code+': '+log)); });
    });
    const url = 'http://127.0.0.1:'+port+'/mcp';
    const rpc = (method, params, headers={}) => fetch(url, {method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer test-token',...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    assert.equal((await rpc('tools/list',undefined,{authorization:'Bearer wrong'})).status,401);
    assert.equal((await rpc('tools/list',undefined,{origin:'https://evil.example'})).status,403);
    const badHost = await new Promise((resolve,reject) => {
      const req = http.request(url,{method:'POST',headers:{host:'evil.example',authorization:'Bearer test-token'}},res => { res.resume(); resolve(res.statusCode); });
      req.on('error',reject); req.end();
    });
    assert.equal(badHost,403);
    const init = await (await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'test',version:'1'}})).json();
    assert.equal(init.result.serverInfo.name,'lan-mcp-control');
    const list = await (await rpc('tools/list')).json();
    assert.ok(list.result.tools.some(t => t.name === 'fixture__echo'));
    assert.ok(!list.result.tools.some(t => t.name.startsWith('failed__')));
    const call = async (name,args) => (await (await rpc('tools/call',{name,arguments:args})).json()).result;
    assert.equal((await call('fixture__echo',{value:'ok'})).content[0].text,'ok');
    const status = JSON.parse((await call('gateway_status',{})).content[0].text);
    assert.equal(status.failed,'failed');
    const failedPid = Number(await readFile(pidFile,'utf8'));
    assert.throws(() => process.kill(failedPid,0), {code:'ESRCH'});
    const result = JSON.parse((await call('terminal_run',{command:process.execPath,args:['-e','process.stdout.write("hello")']})).content[0].text);
    assert.equal(result.stdout,'hello');
    assert.equal(result.exitCode,0);
    const timeout = JSON.parse((await call('terminal_run',{command:process.execPath,args:['-e','setTimeout(()=>{},5000)'],timeoutMs:100})).content[0].text);
    assert.equal(timeout.timedOut,true);
    const output = JSON.parse((await call('terminal_run',{command:process.execPath,args:['-e','process.stdout.write("x".repeat(100000))']})).content[0].text);
    assert.equal(output.truncated,true);
    assert.equal(output.stdout.length,65536);
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit',resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
