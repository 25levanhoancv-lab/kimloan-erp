import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createGateway } from './ngrok-gateway.mjs';

const run = process.argv[2];
if (!/^[a-f0-9]{32}$/.test(run ?? '')) throw new Error('Mã phiên vận hành không hợp lệ.');
const stopSignal = 'private-data/operation-stop-' + run + '.request';
const {NGROK_AUTHTOKEN:ngrokToken,...webEnv}=process.env;
delete process.env.NGROK_AUTHTOKEN;
const web = spawn(process.execPath, [
  'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3110',
], { stdio: 'inherit', windowsHide: true,env:webEnv });
const host=process.env.KIMLOAN_NGROK_HOST;
let gateway,tunnel;
if(host){
  gateway=createGateway(host);
  gateway.on('error',()=>console.error('Cổng nội bộ cho ngrok không dùng được. ERP cục bộ vẫn hoạt động.'));
  gateway.listen(3111,'127.0.0.1',()=>{
    const {KIMLOAN_DB_PASSWORD:_,...tunnelEnv}=webEnv;
    tunnel=spawn('tools/ngrok/ngrok.exe',['http','--url=https://'+host,'--inspect=false','127.0.0.1:3111'],
      {stdio:'ignore',windowsHide:true,env:{...tunnelEnv,NGROK_AUTHTOKEN:ngrokToken}});
    tunnel.on('error',()=>console.error('Không thể chạy ngrok. ERP cục bộ vẫn hoạt động.'));
    tunnel.on('exit',()=>console.error('Ngrok đã dừng. ERP cục bộ vẫn hoạt động.'));
  });
}
function closeRemote(){
  tunnel?.kill();
  gateway?.close();
  gateway?.closeAllConnections();
}
const timer = setInterval(() => {
  if (existsSync(stopSignal)) {
    clearInterval(timer);
    closeRemote();
    web.kill();
  }
}, 300);
web.on('error', error => {
  clearInterval(timer);
  closeRemote();
  console.error(error.message);
  process.exitCode = 1;
});
web.on('exit', (code,signal) => {
  clearInterval(timer);
  closeRemote();
  process.exitCode = signal && existsSync(stopSignal) ? 0 : code ?? 1;
});
