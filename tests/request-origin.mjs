import assert from 'node:assert/strict';
import {hasSameOrigin,requestOrigin} from '../src/lib/request-origin.ts';

const hostname='erp.example.test';
process.env.KIMLOAN_HTTPS_HOST=hostname;
const tls=new Headers({host:hostname,origin:'https://'+hostname,'x-forwarded-proto':'https'});
assert.equal(requestOrigin(tls),'https://'+hostname);
assert.equal(hasSameOrigin(tls),true);
for(const change of [
  {origin:'https://another.example.test'},
  {origin:'http://'+hostname},
  {'x-forwarded-proto':'http'},
  {'x-forwarded-proto':'https,http'},
  {host:'another.example.test'},
]){
  const spoofed=new Headers(tls);
  for(const [key,value] of Object.entries(change))spoofed.set(key,value);
  assert.equal(hasSameOrigin(spoofed),false);
}
assert.equal(hasSameOrigin(new Headers({host:'127.0.0.1:3110',origin:'http://127.0.0.1:3110'})),true);
assert.equal(hasSameOrigin(new Headers({host:'127.0.0.1:3110',origin:'https://'+hostname})),false);
console.log('PASS HTTPS đúng tên miền, từ chối sai nguồn, giữ truy cập cục bộ.');
