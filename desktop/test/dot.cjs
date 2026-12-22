const assert=require('node:assert/strict');
const {rows,packages,calculate,tariff}=require('../renderer/dot');
assert.equal(new Set(rows.map(r=>r.name)).size,41);
for(const [key,annual] of Object.entries({mini:87440,school:144135,all:437160,none:0}))
  assert.equal(calculate(packages[key],500).annual,annual);
const paid=rows.filter(r=>!r.requires).map(r=>r.name);
assert.equal(paid.length,36);
for(const count of [9,10,11,15,20,25,36])
  assert.equal(calculate(paid.slice(0,count),1).percent,count<10?0:Math.min(count-5,20));
assert.equal(calculate(['Noten','Zeugnisse'],10).items.length,3);
assert.equal(calculate(['Klassenbuch'],10).items.length,3);
assert.equal(calculate(['Schülerakte'],10).items.length,2);
assert.equal(calculate(packages.all,500,true).first,537160);
assert.equal(calculate(packages.all,501).gross-calculate(packages.all,500).gross,144);
assert.equal(calculate(['LEG'],1).annual,0);
assert.throws(()=>calculate([],0));
assert.ok(rows.every(r=>tariff(r)&&r.description));
