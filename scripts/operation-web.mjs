import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const run = process.argv[2];
if (!/^[a-f0-9]{32}$/.test(run ?? '')) throw new Error('Mã phiên vận hành không hợp lệ.');
const stopSignal = 'private-data/operation-stop-' + run + '.request';
const web = spawn(process.execPath, [
  'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3110',
], { stdio: 'inherit', windowsHide: true });
const timer = setInterval(() => {
  if (existsSync(stopSignal)) {
    clearInterval(timer);
    web.kill();
  }
}, 300);
web.on('error', error => {
  clearInterval(timer);
  console.error(error.message);
  process.exitCode = 1;
});
web.on('exit', (code,signal) => {
  clearInterval(timer);
  process.exitCode = signal && existsSync(stopSignal) ? 0 : code ?? 1;
});
