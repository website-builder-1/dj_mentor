import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const rendererUrl = 'http://127.0.0.1:5173';
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function startProcess(command, args, env = {}) {
  return spawn(command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: false,
  });
}

async function waitForServer(url, timeoutMs = 30000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Keep waiting until Vite is ready.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const renderer = startProcess(npmCommand, ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173']);

renderer.on('exit', (code) => {
  if (code !== 0) {
    process.exitCode = code ?? 1;
  }
});

await waitForServer(rendererUrl);

const electron = startProcess(electronPath, ['.'], {
  ELECTRON_START_URL: rendererUrl,
});

const shutdown = () => {
  renderer.kill();
  electron.kill();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

electron.on('exit', (code) => {
  renderer.kill();
  process.exit(code ?? 0);
});
