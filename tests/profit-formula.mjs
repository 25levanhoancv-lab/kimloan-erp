import assert from 'node:assert/strict';
import {profitFormula} from '../src/lib/profit-formula.ts';

const complete=profitFormula({sale:'400000',cost:'240000',revenue:'380000',expenses:'30000'});
assert.deepEqual([complete.gross,complete.actual,complete.gap,complete.net],['160000','140000','20000','110000']);
const missing=profitFormula({sale:'100',cost:null,revenue:'125',expenses:'20'});
assert.deepEqual([missing.gross,missing.actual,missing.gap,missing.net],[null,null,'-25',null]);
const loss=profitFormula({sale:'100',cost:'50',revenue:'40',expenses:'30'});
assert.equal(loss.net,'-40');
console.log('PASS công thức lãi thực tế, chênh lệch có dấu và đầu vào còn thiếu.');
