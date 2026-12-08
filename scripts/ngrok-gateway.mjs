import {createServer,request} from 'node:http';
import {isIP} from 'node:net';

export const freeHost=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ngrok-free\.(?:app|dev)$/;
const last=value=>typeof value==='string'?value.split(',').at(-1).trim():'';

export function createGateway(host,upstreamPort=3110) {
  if(!freeHost.test(host))throw new Error('Tên miền miễn phí ngrok không hợp lệ.');
  const attempts=new Map();
  let minute=-1,total=0;
  return createServer((req,res)=>{
    const reject=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end();};
    if(req.headers.host!==host||last(req.headers['x-forwarded-proto'])!=='https')return reject(403);
    if(!req.url?.startsWith('/')||req.url.startsWith('//'))return reject(400);
    let path;
    try {path=decodeURIComponent(new URL(req.url,'http://localhost').pathname).toLowerCase();}
    catch {return reject(400);}
    if(path==='/api/tich-hop'||path.startsWith('/api/tich-hop/'))return reject(404);
    if(req.method==='POST'&&(req.headers['next-action']||/^\/dang-nhap\/?$/.test(path)||/^\/api\/mat-khau\/?$/.test(path))){
      const address=last(req.headers['x-forwarded-for']);
      if(!isIP(address))return reject(403);
      const now=Math.floor(Date.now()/60000);
      if(now!==minute){minute=now;total=0;attempts.clear();}
      const used=attempts.get(address)??0;
      if(used>=8||total>=60)return reject(429);
      attempts.set(address,used+1);total++;
    }
    const headers={...req.headers,host,'x-forwarded-host':host,'x-forwarded-proto':'https','x-forwarded-port':'443'};
    const upstream=request({hostname:'127.0.0.1',port:upstreamPort,method:req.method,path:req.url,headers},reply=>{
      res.writeHead(reply.statusCode??502,{...reply.headers,'Strict-Transport-Security':'max-age=86400','X-Content-Type-Options':'nosniff'});
      reply.pipe(res);
    });
    upstream.on('error',()=>{if(!res.headersSent)reject(502);else res.destroy();});
    res.on('close',()=>upstream.destroy());
    req.pipe(upstream);
  });
}
