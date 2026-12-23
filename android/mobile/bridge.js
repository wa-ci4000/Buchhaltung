'use strict';
const wa=(()=>{
 let catalog=Store.profiles('vault');let ready=catalog.then(p=>p.current);const {call,b64,bin}=mobile;
 let complete=null;
 window.finishDocument=(ok,value)=>{if(complete)complete(ok,value)};
 function documentAction(kind,name='',data=''){
   if(complete)throw Error('Dateiauswahl läuft bereits.');
   return new Promise((resolve,reject)=>{
     complete=(ok,v)=>{complete=null;ok?resolve(v):reject(Error(v))};
     try{call('document',kind,name,data)}catch(e){complete=null;reject(e)}
   });
 }
 async function state(){const s=await ready;return s.state()}
 let completeTransfer=null;
 window.finishTransfer=(ok,message)=>{if(completeTransfer)completeTransfer(ok,message)};
 function transfer(op,...args){
   return new Promise((resolve,reject)=>{
     completeTransfer=(ok,message)=>{completeTransfer=null;ok?resolve():reject(Error(message))};
     try{Native.transfer(op,JSON.stringify(args))}catch(e){completeTransfer=null;reject(e)}
   });
 }
 let busy=false;
 async function sync({password,remember=false}={}){
   const s=await ready;s.need();if(busy)throw Error('Abgleich läuft bereits.');
   busy=true;
   try{
     const cfg=s.local.sftp;
     let pw='',key='';
     if(cfg?.auth==='password'){
       if(password===undefined && !s.state().hasSftpPassword)throw Error('Bitte SFTP-Passwort eingeben.');
       pw=password??s.savedSftpPassword();
     }
     if(cfg?.auth==='key'){
       const f=document.querySelector('#identity').files[0];
       if(!f)throw Error('Bitte unter SFTP die private SSH-Schlüsseldatei auswählen.');
       key=b64(new Uint8Array(await f.arrayBuffer()));
     }
     const stage=call('stage');
     try{
       await transfer('download',stage,cfg||null,pw,key,s.vault.tresorId,s.me(),s.local.syncDir||'');
       for(const n of mobile.fs.readdirSync(stage+'/files'))s.verifyEncrypted(mobile.fs.readFileSync(stage+'/files/'+n));
       const result=s.sync(stage,false);
       if(cfg)s.backup(stage);
       await transfer('upload',stage,cfg||null,pw,key,s.vault.tresorId,s.me(),s.local.syncDir||'');
       s.markSynced(!!cfg);if(cfg?.auth==='password'&&remember)s.rememberSftpPassword(pw);
       return result;
     } finally{call('clean',stage)}
   } finally{busy=false}
 }
 return {state,sync,checkForUpdates:async()=>call('checkForUpdates'),installUpdate:async a=>call('installUpdate',a.url),getAppVersion:async()=>call('getAppVersion'),profiles:async()=>(await catalog).list(),
  switchProfile:async a=>{if(busy)throw Error('Abgleich läuft.');const p=await catalog;ready=Promise.resolve(p.select(a.id,a.name));return true},
  factoryReset:async a=>{if(busy||(await ready).key||a.confirm!=='ZURÜCKSETZEN')throw Error('Zurücksetzen nicht bestätigt oder Tresor noch geöffnet.');call('resetVault');catalog=Store.profiles('vault');ready=catalog.then(p=>p.current);await ready;return true},
  business:async a=>(await ready).business(a),
  officeList:async()=>(await ready).officeList(),officeSave:async a=>(await ready).officeSave(a),
  officePrint:async a=>{(await ready).need();return call('printOffice',a.name,a.html)},
  create:async a=>{const s=await ready;s.create(a.user,a.pass);return state()},
  join:async a=>{const file=await documentAction('open');if(!file)return {canceled:true};(await ready).join(bin(file),a.invitePass,a.user,a.pass);return state()},
  invite:async a=>!!(await documentAction('save','Einladung.wainvite',b64((await ready).invite(a.invitePass)))),
  unlock:async a=>{(await ready).unlock(a.pass);return state()},lock:async()=>{(await ready).lock();return state()},
  list:async()=>(await ready).list(),save:async a=>(await ready).save(a),del:async a=>(await ready).del(a.id),
  addFile:async a=>(await ready).addFile(a.buchungId,a.name,a.mime,a.data),delFile:async a=>(await ready).delFile(a.id),
  cfgGet:async()=>(await ready).cfgGet(),cfgSet:async a=>(await ready).cfgSet(a),
  saveAs:async a=>!!(await documentAction('save',a.name,b64(a.data))),
  exportFile:async a=>{const f=(await ready).getFile(a.id);return !!(await documentAction('save',f.name,b64(f.data)))},
  excelOpen:async()=>{const f=await documentAction('open');return f?call('xlsx',f):null},
  excelImport:async rows=>(await ready).importRows(rows),
  chooseSyncDir:async()=>{const tree=await documentAction('tree');if(tree)(await ready).setSyncDir(tree);return state()},
  setSftp:async a=>{const s=await ready;
   if(a.enabled){
    const box=document.querySelector('#fingerprint');const pin=box.value.trim()||((s.local.sftp?.host===a.host && Number(s.local.sftp?.port)===Number(a.port))?s.local.sftp.pin:'');
    if(!/^SHA256:[A-Za-z0-9+/]{43}=?$/.test(pin))throw Error('Bitte geprüften SHA256-Hostschlüssel-Fingerabdruck eingeben.');
    if(!a.host.trim()||!a.user.trim()||!Number.isInteger(+a.port)||+a.port<1||+a.port>65535)throw Error('Server, Benutzer und Port prüfen.');
    if(s.local.sftp?.pin!==pin && s.state().hasSftpPassword)s.forgetSftpPassword();
    s.setSftp({host:a.host.trim(),port:+a.port,user:a.user.trim(),folder:a.folder.trim()||'.',auth:a.auth,pin});
   }else s.setSftp(null);
   return state();
  },
  forgetSftpPassword:async()=>{(await ready).forgetSftpPassword();return state()},
  openDataDir:async()=>alert('Der Tresor liegt im privaten App-Speicher. Verwende den verschlüsselten Abgleich zur Übertragung auf ein zweites Gerät.')
 };
})();
