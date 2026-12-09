import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {freeHost} from './ngrok-gateway.mjs';

const explanations={
  10:'Mã sai định dạng. Hãy sao chép riêng Authtoken, không sao chép cả dòng lệnh.',
  11:'Windows không thể ghi tệp tạm.',
  12:'Windows không thể xác minh bản mã hóa.',
  13:'Windows không thể lưu tệp cấu hình đích.',
  14:'Windows không thể mã hóa mã bằng DPAPI.',
};
function setupServer({host,saveToken,provider}){
  const isZrok=provider==='zrok';
  if(isZrok?!/^[a-z0-9.-]+$/.test(host):!freeHost.test(host))throw new Error('Tên đã lưu không hợp lệ.');
  const tokenLabel=isZrok?'Account token':'Authtoken';
  const tokenFormat=isZrok?/^[a-zA-Z0-9_-]{8,256}$/:/^[a-zA-Z0-9_-]{20,256}$/;
  const nonce=randomBytes(24).toString('hex');
  let busy=false,saved=false;
  const render=(heading,content)=>`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cài đặt ${provider} – KIM LOAN ERP</title><style>body{font:18px system-ui;max-width:32rem;margin:4rem auto;padding:1rem;color:#12352a}label,input{display:block}input{box-sizing:border-box;width:100%;padding:.7rem;margin:.5rem 0 1rem}button{padding:.7rem 1rem;background:#145938;color:#fff;border:0;border-radius:7px}</style><h1>${heading}</h1>${content}</html>`;
  const form=message=>render('Cài đặt '+provider,`<p>Tên đề nghị: ${host}</p>${message?'<p role="alert">'+message+'</p>':''}<form action="/" method="post"><input type="hidden" name="nonce" value="${nonce}"><label>${tokenLabel} <input type="password" name="token" required autocomplete="off" maxlength="256"></label><button type="submit">Lưu cấu hình</button></form>`);
  const success=render('Đã lưu cấu hình','<p>Windows đã mã hóa và xác minh mã. Quay lại Codex để tiếp tục khởi động ERP.</p>');
  const server=createServer(async(req,res)=>{
    const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});res.end(body);};
    const authority='127.0.0.1:'+server.address().port;
    if(req.headers.host!==authority||req.url!=='/')return reply(404,'');
    if(req.method==='GET')return reply(200,saved?success:form());
    if(req.method!=='POST')return reply(405,'');
    const origin=req.headers.origin;
    // Some embedded browsers omit the Origin or report "null". Every submission still needs the page nonce.
    if(origin&&origin!=='null'&&origin!=='http://'+authority)return reply(403,form('Hãy mở và gửi biểu mẫu trực tiếp từ địa chỉ cục bộ.'));
    if(saved||busy)return reply(409,saved?success:form('Đang lưu. Hãy thử lại sau.'));
    if(req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return reply(415,form('Yêu cầu không đúng định dạng biểu mẫu.'));
    try{
      let raw='';
      for await(const chunk of req){raw+=chunk;if(raw.length>2048)return reply(413,form('Mã nhập vượt quá độ dài cho phép.'));}
      const fields=new URLSearchParams(raw);
      if(fields.get('nonce')!==nonce)return reply(403,form('Biểu mẫu đã hết phiên. Hãy nhập lại trên trang này.'));
      const token=fields.get('token')?.trim()??'';
      if(!tokenFormat.test(token))return reply(400,form("Hãy dán riêng mã "+tokenLabel+", không dán cả dòng lệnh."));
      if(saved||busy)return reply(409,saved?success:form('Đang lưu. Hãy thử lại sau.'));
      busy=true;
      try{
        const code=await saveToken(token);
        if(code!==0)return reply(500,form(explanations[code]??'Không khởi động được công cụ mã hóa Windows.'));
        saved=true;
        reply(200,success);
        const timer=setTimeout(()=>server.close(),120000);
        timer.unref();
      }finally{busy=false;}
    }catch{if(!res.headersSent&&!res.destroyed)reply(500,form('Không đọc được dữ liệu từ biểu mẫu.'));}
  });
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.env.KIMLOAN_SETUP_PIPE!=='1'||process.stdout.isTTY){
    throw new Error('Hãy khởi động biểu mẫu bằng công cụ lưu mã Windows.');
  }
  const port=Number(process.argv[2]??3112);
  const host=process.argv[3],provider=process.argv[4]??'ngrok';
  const channel=createInterface({input:process.stdin});
  const responses=channel[Symbol.asyncIterator]();
  const server=setupServer({host,provider,saveToken:async token=>{
    // Standard output is a private pipe read by the Windows credential writer.
    process.stdout.write('SAVE '+token+'\n');
    return Number((await responses.next()).value??-1);
  }});
  server.on('close',()=>{channel.close();process.stdin.pause();});
  channel.on('close',()=>server.close());
  server.listen(port,'127.0.0.1',()=>process.stdout.write('READY\n'));
}
