import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {createGateway} from '../scripts/ngrok-gateway.mjs';

const upstream=createServer((req,res)=>res.end(JSON.stringify(req.headers)));
upstream.listen(0,'127.0.0.1');
await once(upstream,'listening');
const host='kimloan-qa.ngrok-free.app';
const gateway=createGateway(host,upstream.address().port);
gateway.listen(0,'127.0.0.1');
await once(gateway,'listening');
function send(path,method='GET',headers={}){
  return new Promise((resolve,reject)=>{
    const req=request({host:'127.0.0.1',port:gateway.address().port,path,method,headers:{
      host,'x-forwarded-proto':'http, https','x-forwarded-host':'wrong.invalid','x-forwarded-for':'203.0.113.5, 198.51.100.8',...headers,
    }},res=>{
      let body='';res.on('data',chunk=>{body+=chunk;});
      res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
    });
    req.on('error',reject);req.end();
  });
}
try{
  const allowed=await send('/');
  assert.equal(allowed.status,200);
  assert.equal(allowed.headers['strict-transport-security'],'max-age=86400');
  assert.equal(JSON.parse(allowed.body)['x-forwarded-host'],host);
  assert.equal(JSON.parse(allowed.body)['x-forwarded-proto'],'https');
  assert.equal((await send('/api/tich-hop')).status,404);
  assert.equal((await send('/api/%74ich-hop')).status,404);
  assert.equal((await send('/','GET',{host:'wrong.invalid'})).status,403);
  assert.equal((await send('/','GET',{'x-forwarded-proto':'https,http'})).status,403);
  for(let i=0;i<8;i++)assert.equal((await send('/dang-nhap','POST')).status,200);
  assert.equal((await send('/','POST',{'next-action':'test'})).status,429);
  assert.equal((await send('/dang-nhap','POST',{'x-forwarded-for':'198.51.100.9'})).status,200);
  console.log('PASS gateway ngrok: HTTPS, chặn endpoint cục bộ, chuẩn hóa nguồn, giới hạn thử đăng nhập.');
}finally{gateway.close();upstream.close();}
