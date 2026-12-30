import { spawn } from 'node:child_process';

export function runCommand({ command, args = [], cwd, timeoutMs = 15000 }) {
  return new Promise((resolve) => {
    const limit = 65536;
    let stdout = Buffer.alloc(0), stderr = Buffer.alloc(0), truncated = false, timedOut = false;
    const child = spawn(command, args, { cwd, shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const collect = (which, chunk) => {
      const old = which === 'out' ? stdout : stderr;
      const room = limit - old.length;
      if (chunk.length > room) truncated = true;
      const next = Buffer.concat([old, chunk.subarray(0, room)]);
      if (which === 'out') stdout = next; else stderr = next;
    };
    child.stdout.on('data', b => collect('out', b));
    child.stderr.on('data', b => collect('err', b));
    const kill = () => {
      try { if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch {}
    };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    let error;
    child.on('error', e => { error = e.message; });
    child.on('close', (exitCode, signal) => {
      clearTimeout(timer);
      resolve({ exitCode, signal, timedOut, truncated, stdout: stdout.toString(), stderr: stderr.toString(), ...(error ? { error } : {}) });
    });
  });
}
