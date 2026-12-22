'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Store}=require('../src/store');
const catalog=require('../renderer/catalog');

(async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'waci-service-catalog-'));
  let store;
  try{
    store=await Store.open(directory);
    store.create('Katalogtest','Katalogpassphrase-123');

    const first=store.officeSave({kind:'service',title:'Laufende Buchhaltung',description:'Monatliche Erfassung und Abstimmung.',sortOrder:0});
    const second=store.officeSave({kind:'service',title:'Jahresabschluss',description:'Erstellung des Jahresabschlusses <inklusive> Anlagen.',sortOrder:1});

    let ordered=catalog.sortCatalogItems(store.officeList().filter(item=>item.kind==='service'));
    assert.deepEqual(ordered.map(item=>item.title),['Laufende Buchhaltung','Jahresabschluss']);

    store.officeSave({...first,sortOrder:1});
    store.officeSave({...second,sortOrder:0});
    ordered=catalog.sortCatalogItems(store.officeList().filter(item=>item.kind==='service'));
    assert.deepEqual(ordered.map(item=>item.title),['Jahresabschluss','Laufende Buchhaltung']);

    const shortPdf=catalog.buildPdfHtml(ordered,{detailed:false,date:'19.12.2026'});
    assert.match(shortPdf,/Jahresabschluss/);
    assert.match(shortPdf,/Laufende Buchhaltung/);
    assert.doesNotMatch(shortPdf,/Erstellung des Jahresabschlusses/);
    const detailedPdf=catalog.buildPdfHtml(ordered,{detailed:true,date:'19.12.2026'});
    assert.match(detailedPdf,/Erstellung des Jahresabschlusses &lt;inklusive&gt; Anlagen\./);
    assert.match(detailedPdf,/Monatliche Erfassung und Abstimmung\./);

    const latest=store.officeList().find(item=>item.id===second.id);
    store.officeSave({...latest,action:'delete'});
    assert.equal(store.officeList().some(item=>item.id===second.id),false);

    const previous=store.officeList().find(item=>item.id===first.id);
    const line={label:previous.title,description:previous.description,qty:1000,tax:0,cents:1999};
    const converted=store.officeSave({...previous,kind:'catalogItem',action:'convertService',line});
    assert.equal(converted.id,first.id);
    assert.deepEqual(store.officeList()[0].line,line);
    assert.throws(()=>store.officeSave({...previous,action:'delete'}),/geändert/);
    const range={...converted,priceMode:'range',maxCents:5000};
    for(const maxCents of [undefined,1999,0,5000.5])assert.throws(()=>store.officeSave({...range,maxCents}),/Bis-Preis/);
    const saved=store.officeSave(range);
    assert.equal(store.officeList()[0].maxCents,5000);
    const from=store.officeSave({...saved,priceMode:'from'});
    assert.equal(from.maxCents,undefined);
    assert.equal(store.officeList()[0].priceMode,'from');
    store.lock();
    console.log('service catalog tests passed');
  }finally{
    try{store?.lock()}catch{}
    fs.rmSync(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1});
