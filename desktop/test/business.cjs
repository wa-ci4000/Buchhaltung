'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Store}=require('../src/store'),core=require('../renderer/business-core'),dot=require('../renderer/dot');
(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'business-'));
  try{
    const db=await Store.open(root);
    db.create('Test A','test-passphrase-A');
    const day='2026-01-31',line={label:'Hosting',qty:1000,cents:10000,tax:19,period:'month'};
    const issue=(kind,lines)=>{
      const d=db.officeSave({kind,lines,date:day,due:'2026-02-01',seller:'WA-Ci',customer:'Schule'});
      return db.officeSave({...d,action:'issue'});
    };
    const call=(type,args={},today='2026-04-04')=>db.business({type,today,...args});
    const rows=()=>db.businessRows(),docs=()=>db.officeList();
    const q=issue('quote',[line,{...line,optional:true},{...line,period:'once'}]);
    call('accept',{id:q.id,start:day});
    assert.throws(()=>call('accept',{id:q.id,start:day}));
    assert.equal(call('tick'),0);
    const monthly=docs().filter(d=>d.id.startsWith('month-'));
    assert.deepEqual(monthly.map(d=>d.date).sort(),[day,'2026-02-28','2026-03-31']);
    assert(monthly.every(d=>!d.final&&d.lines.length===1));
    assert.equal(docs().length,5);
    call('stop',{id:'series-'+q.id});
    assert.equal(call('tick',{},'2026-06-01'),0);
    const a=issue('invoice',[line]),b=issue('invoice',[line]);
    const payment={parts:[{id:a.id,cents:1900},{id:b.id,cents:11900}],reference:'Bank1',date:'2026-03-01',cents:13800};
    assert.throws(()=>call('payment',{...payment,cents:13801}));
    assert.equal(db.list().length,0);
    call('payment',payment);
    assert.equal(db.list().length,2);
    assert.throws(()=>db.del(db.list()[0].id));
    assert.throws(()=>call('payment',payment));
    assert.equal(core.balance(a,rows()).open,10000);
    assert.equal(core.balance(b,rows()).open,0);
    for(let stage=0;stage<4;stage++){
      const today=core.days('2026-04-04',stage*8),args={stage,id:a.id,due:core.days(today,7)};
      call('notice',args,today);
      assert.throws(()=>call('notice',args,today));
    }
    assert.throws(()=>call('notice',{stage:4,id:a.id,due:'2026-07-01'},'2026-06-01'));
    call('credit',{id:a.id,reason:'Rabatt',cents:400});
    assert.equal(core.balance(a,rows()).open,9600);
    call('cancel',{id:a.id,reason:'Storno'});
    assert.equal(core.balance(a,rows()).open,-1900);
    assert.throws(()=>call('cancel',{id:a.id,reason:'Storno'}));
    const school={name:'Schule',address:'Adresse',seller:'Firma',students:500,modules:dot.packages.mini,discount:10,design:true,
      tax:0,license:'aktiv',status:'aktiv',start:'2025-08-01',end:'2026-07-31',deadline:'2026-05-01'};
    call('school',school);
    const getSchool=()=>rows().find(e=>e.type==='school');
    const bills=()=>docs().filter(d=>d.id.startsWith('school-'));
    assert.equal(bills().length,0);
    call('school',{...getSchool(),confirmed:true});
    assert.equal(core.total(bills()[0]),178696);
    assert.throws(()=>call('school',{...getSchool(),students:501}));
    call('request',{id:getSchool().id,revision:getSchool().revision});
    call('tick',{},'2026-08-01');
    assert.equal(getSchool().confirmed,false);
    assert.equal(getSchool().start,'2026-08-01');
    assert.equal(bills().length,1);
    call('school',{...getSchool(),status:'aktiv',confirmed:true},'2026-08-02');
    assert.equal(bills().length,2);
    assert.equal(call('tick',{},'2026-08-02'),0);
    assert(call('read').audit.every(x=>x.time&&x.user==='Test A'));
    db.lock();
    console.log('Business OS OK');
  }finally{fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
