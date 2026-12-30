import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { configFile, launcherEnvironment } from '../src/config.js';

test('passes launcher settings without exposing the gateway token', () => {
  assert.deepEqual(launcherEnvironment({ UV_PYTHON: '3.11', npm_config_prefix: '/usr/local', LAN_MCP_TOKEN: 'secret' }),
    { UV_PYTHON: '3.11', npm_config_prefix: '/usr/local' });
});

test('selects bundled platform configurations unless explicitly overridden', async () => {
  for (const [platform, name] of [['darwin','macos'],['win32','windows']]) {
    const file = configFile('', platform);
    assert.ok(file.endsWith('/config/' + name + '.json') || file.endsWith('\\config\\' + name + '.json'));
    const config = JSON.parse(await readFile(file, 'utf8'));
    assert.deepEqual(config.upstreams.map(u => u.name), ['desktop','chrome']);
  }
  assert.equal(configFile('custom.json','linux'),'custom.json');
  assert.throws(() => configFile('','linux'), /LAN_MCP_CONFIG/);
});
