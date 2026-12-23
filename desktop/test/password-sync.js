'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {Store}=require('../src/store');
const {syncSftp,settings}=require('../src/sftp');
(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'password-test-'));
  try {
    const a=await Store.open(path.join(root,'a')), b=await Store.open(path.join(root,'b'));
    a.create('A','test-passphrase-a');
    b.join(a.invite('einladungstest'),'einladungstest','B','test-passphrase-b');
    const config=settings({host:'127.0.0.1',port:22824,user:'wacisftptest',folder:'.',auth:'password'});
    const sync=(store,secret)=>syncSftp(store,config,undefined,secret);
    await assert.rejects(sync(a,'wrong-password'),/Permission denied/i);
    const row={datum:'2026-04-01',typ:'A',betrag:42,ust:0,konto:'4980',posten:'Passwort-Test'};
    const {id}=a.save(row);
    const f=a.addFile(id,'beleg.txt','text/plain',Buffer.from('Beleginhalt'));
    await sync(a,process.env.TEST_SFTP_SECRET);
    await sync(b,process.env.TEST_SFTP_SECRET);
    assert.equal(b.list()[0].posten,row.posten);
    assert.equal(b.getFile(f.id).data.toString(),'Beleginhalt');
    console.log('Passwortanmeldung und Ablehnung eines falschen Passworts geprüft.');
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
