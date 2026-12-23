import assert from 'node:assert/strict';
import {marginGap,percent,profitFormula} from '../src/lib/profit-formula.ts';

const complete=profitFormula({sale:'400000',cost:'240000',revenue:'380000',expenses:'30000'});
assert.deepEqual([complete.gross,complete.actual,complete.gap,complete.net],['160000','140000','20000','110000']);
const missing=profitFormula({sale:'100',cost:null,revenue:'125',expenses:'20'});
assert.deepEqual([missing.gross,missing.actual,missing.gap,missing.net],[null,null,'-25',null]);
const loss=profitFormula({sale:'100',cost:'50',revenue:'40',expenses:'30'});
assert.equal(loss.net,'-40');
assert.deepEqual([percent(complete.gross,complete.sale),percent(complete.actual,complete.sale),percent(complete.gap,complete.sale),
  percent(complete.gap,complete.gross),percent(complete.actual,complete.revenue),percent(complete.net,complete.revenue),percent(complete.net,complete.sale)],
  [40,35,5,12.5,36.84,28.95,27.5]);
assert.equal(percent(loss.net,loss.revenue),-100);
assert.equal(percent('10','0'),null);
assert.equal(percent(null,'100'),null);
console.log('PASS công thức lãi thực tế, chênh lệch có dấu và đầu vào còn thiếu.');

const report=profitFormula({sale:'145165000',cost:'107309000',revenue:'134248000',expenses:null});
assert.equal(report.gap,'10917000');
assert.equal(marginGap(percent(report.gross,report.sale),percent(report.actual,report.revenue)),6.01);
assert.equal(marginGap(20.07,26.08),-6.01);
assert.equal(marginGap(0,0),0);
assert.equal(marginGap(null,10),null);
assert.equal(marginGap(10,percent('100','0')),null);
