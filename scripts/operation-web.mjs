import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createGateway} from './ngrok-gateway.mjs';

const run=process.argv[2];
if(!/^[a-f0-9]{32}$/.test(run??''))throw new Error('Mã phiên vận hành không hợp lệ.');
const stopSignal='private-data/operation-stop-'+run+'.request';
const {NGROK_AUTHTOKEN:ngrokToken,...webEnv}=process.env;
delete process.env.NGROK_AUTHTOKEN;
const {KIMLOAN_DB_PASSWORD:_,...helperEnv}=webEnv;
let stopping=false;
let stopAt=0,watch,gateway,tunnelTask,dbRecovery;
const control=createServer((req,res)=>{
  if(req.method!=='GET'||req.url!=='/run'){res.writeHead(404).end();return;}
  res.end(run);
});

function supervise(label,exe,args,env,stdio='inherit'){
  let child,timer,stopped=false,delay=1000;
  const launch=()=>{
    if(stopped)return;
    const started=Date.now();
    child=spawn(exe,args,{stdio,windowsHide:true,env});
    const done=code=>{
      child=undefined;
      if(stopped)return;
      if(Date.now()-started>60000)delay=1000;
      console.error(new Date().toISOString(),label,'đã dừng ('+code+'), thử lại sau '+delay/1000+' giây.');
      timer=setTimeout(launch,delay);
      delay=Math.min(delay*2,30000);
    };
    child.once('error',()=>{});
    child.once('close',(code,signal)=>done(code??signal??'không khởi động được'));
  };
  launch();
  return {stop(){stopped=true;clearTimeout(timer);child?.kill();},active(){return Boolean(child);}};
}

const pg=resolve('tools/postgresql-18/pgsql/bin');
function checkDatabase(){
  if(stopping||dbRecovery)return;
  dbRecovery=spawn(resolve(pg,'pg_isready.exe'),['-q','-h','127.0.0.1','-p','55435'],{windowsHide:true,stdio:'ignore',env:helperEnv});
  dbRecovery.once('error',()=>{});
  dbRecovery.once('close',code=>{
    dbRecovery=undefined;
    if(stopping||code===0)return;
    console.error(new Date().toISOString(),'PostgreSQL chưa sẵn sàng. Đang thử khởi động cụm cục bộ.');
    dbRecovery=spawn(resolve(pg,'pg_ctl.exe'),['-D',resolve('private-data/postgresql'),'-l',resolve('private-data/postgresql.log'),
      '-o','-h 127.0.0.1 -p 55435','-w','start'],{windowsHide:true,stdio:'ignore',env:helperEnv});
    dbRecovery.once('error',()=>{});
    dbRecovery.once('close',()=>{dbRecovery=undefined;});
  });
}
let webTask;
function stop(){
  if(stopping)return;
  stopping=true;stopAt=Date.now();
  tunnelTask?.stop();webTask?.stop();
  gateway?.close();gateway?.closeAllConnections();
}
control.once('error',error=>{
  console.error(error.code==='EADDRINUSE'?'Đã có bộ giám sát ERP.':'Không mở được cổng quản lý ERP.');
  process.exitCode=1;
});
control.listen(3119,'127.0.0.1',()=>{
  webTask=supervise('ERP',process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3110'],webEnv);
  const host=webEnv.KIMLOAN_NGROK_HOST;
  if(host){
    gateway=createGateway(host);
    gateway.on('error',()=>console.error('Cổng nội bộ cho ngrok không dùng được. ERP cục bộ vẫn hoạt động.'));
    gateway.listen(3111,'127.0.0.1',()=>{
      if(stopping)return;
      tunnelTask=supervise('Ngrok','tools/ngrok/ngrok.exe',['http','--url=https://'+host,'--inspect=false','127.0.0.1:3111'],
        {...helperEnv,NGROK_AUTHTOKEN:ngrokToken},'ignore');
    });
  }
  let nextDbCheck=0;
  watch=setInterval(()=>{
    if(existsSync(stopSignal))stop();
    if(stopping&&(!webTask.active()&&!tunnelTask?.active()||Date.now()-stopAt>12000)){
      clearInterval(watch);control.close();
    }
    if(Date.now()>=nextDbCheck){nextDbCheck=Date.now()+15000;checkDatabase();}
  },300);
});
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
