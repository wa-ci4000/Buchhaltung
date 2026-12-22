'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {Store}=require('../src/store');
const {syncSftp,batch}=require('../src/sftp');

(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'waci-sftp-test-'));
  try {
    const folder=path.join(root,'remote'); fs.mkdirSync(folder);
    const config={host:'localhost',user:'test',folder};
    const transport=(cwd,commands)=>batch('/usr/bin/sftp',['-b','-','-D','/usr/lib/openssh/sftp-server'],cwd,commands);
    const a=await Store.open(path.join(root,'a')), b=await Store.open(path.join(root,'b'));
    a.create('Test A','test-passphrase-A');
    b.join(a.invite('einladungstest'),'einladungstest','Test B','test-passphrase-B');
    const row={datum:'2026-04-01',typ:'A',betrag:23,ust:0,konto:'4980',posten:'Geheimer Testposten'};
    const {id}=a.save(row);
    const secret=Buffer.from('Vertraulicher Beleginhalt');
    const file=a.addFile(id,'privater-name.pdf','application/pdf',secret);
    await syncSftp(a,config,transport);
    const remote=path.join(folder,'waci-'+a.vault.tresorId);
    assert.equal(fs.statSync(remote).mode & 0o777,0o700);
    const names=fs.readdirSync(remote);
    assert.equal(names.length,4);
    assert.ok(names.includes(file.id+'.bin.bak'));
    assert.ok(names.some(n=>n.endsWith('.wabak')));
    const archive=path.join(remote,names.find(n=>n.endsWith('.wabak'))),dest=path.join(root,'restore');
    await assert.rejects(Store.restoreBackup(archive,dest,'invalid'));
    await Store.restoreBackup(archive,dest,'test-passphrase-A');
    await assert.rejects(Store.restoreBackup(archive,dest,'test-passphrase-A'));
    const restored=await Store.open(dest);
    restored.unlock('test-passphrase-A');
    assert.deepEqual(restored.list(),a.list());
    assert.deepEqual(restored.getFile(file.id).data,secret);
    restored.lock();
    for(const n of names){
      const p=path.join(remote,n), data=fs.readFileSync(p);
      assert.equal(fs.statSync(p).mode & 0o777,0o600);
      for(const text of [row.posten,secret,'privater-name.pdf']) assert.equal(data.includes(text),false);
    }
    await syncSftp(b,config,transport);
    assert.equal(b.list()[0].posten,row.posten);
    assert.deepEqual(b.getFile(file.id).data,secret);
    b.save({...row,posten:'Zweite Buchung'});
    await syncSftp(b,config,transport);
    await syncSftp(a,config,transport);
    assert.equal(a.list().length,2);
    assert.equal(fs.readdirSync(remote).filter(f=>f.endsWith('.wabak')).length,4);
    console.log('SFTP-Rundlauf mit zwei Tresoren erfolgreich');
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1});
