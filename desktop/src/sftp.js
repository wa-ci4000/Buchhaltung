'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

function settings(input) {
  const host = String(input.host || '').trim();
  const port = Number(input.port || 22);
  const user = String(input.user || '').trim();
  const folder = String(input.folder || '.').trim();
  if (!/^[a-z0-9][a-z0-9.-]*$/i.test(host) || !/^[a-z0-9_][a-z0-9_.-]*$/i.test(user))
    throw new Error('Bitte Servername und SSH-Benutzer prüfen.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Ungültiger Port.');
  if (!/^[a-z0-9_./ -]+$/i.test(folder) || folder.startsWith('-') || folder.split('/').includes('..'))
    throw new Error('Ungültiger Serverordner.');
  const auth=input.auth || 'key';
  if (!['key','password'].includes(auth)) throw new Error('Ungültige Anmeldeart.');
  return {host, port, user, folder, auth};
}

function batch(program, args, cwd, commands, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = execFile(program,args,{cwd,env,windowsHide:true,timeout:300000,maxBuffer:8*1024*1024},
      (err,out,stderr) => {
        if (!err) return resolve(out);
        reject(new Error(err.code==='ENOENT' ? 'OpenSSH-SFTP fehlt. Bitte den OpenSSH-Client installieren.' :
          'SFTP fehlgeschlagen: '+(stderr.trim().slice(-800) || err.message)));
      });
    child.stdin.on('error', () => {});
    child.stdin.end(commands.join('\n')+'\n');
  });
}

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const attachment = new RegExp('^'+uuid+'\\.bin$');
async function syncSftp(store, config, transport, password) {
  store.need();
  const {host,port,user,folder,auth}=settings(config);
  const passMode = auth === 'password';
  let env = process.env;
  if (passMode) {
    if (typeof password !== 'string' || !password || /[\r\n\0]/.test(password)) throw new Error('Gültiges SFTP-Passwort eingeben.');
    const name = process.platform === 'win32' ? 'askpass.exe' : 'askpass';
    const packaged = process.resourcesPath && path.join(process.resourcesPath,'sftp',name);
    const helper = packaged && fs.existsSync(packaged) ? packaged : path.join(__dirname,'..','native',process.platform+'-'+process.arch,name);
    if (!fs.existsSync(helper)) throw new Error('SFTP-Anmeldehilfe fehlt.');
    env = {...env,SSH_ASKPASS:helper,SSH_ASKPASS_REQUIRE:'force',DISPLAY:env.DISPLAY || 'waci',WACI_SFTP_PASSWORD:password};
  }
  const tid=store.vault.tresorId, device=store.me();
  if (![tid,device].every(id=>new RegExp('^'+uuid+'$').test(id))) throw new Error('Ungültige Tresorkennung.');
  const peer=new RegExp('^'+tid+'\\.'+uuid+'\\.wsync$');
  const mine=tid+'.'+device+'.wsync';
  const key=store.key;
  const stage=fs.mkdtempSync(path.join(os.tmpdir(),'waci-sync-'));
  const files=path.join(stage,'files');
  const sub='waci-'+tid;
  const base=['cd "'+folder+'"'];
  const enter=[...base,'cd '+sub];
  const program=process.platform==='win32' ? path.join(process.env.SystemRoot,'System32','OpenSSH','sftp.exe') : '/usr/bin/sftp';
  const login = passMode ? ['-oBatchMode=no','-oPreferredAuthentications=password','-oPasswordAuthentication=yes','-oPubkeyAuthentication=no','-oNumberOfPasswordPrompts=1','-oControlPath=none'] : ['-oBatchMode=yes'];
  const args=[...login,'-b','-','-oStrictHostKeyChecking=yes','-oForwardAgent=no','-oConnectTimeout=15','-P',String(port),user+'@'+host];
  const run=commands=>transport ? transport(stage,commands) : batch(program,args,stage,commands,env);
  try {
    fs.mkdirSync(files);
    const listing=await run([...base,'-mkdir '+sub,'chmod 700 '+sub,'cd '+sub,'ls -1']);
    const names=new Set(listing.split(/\r?\n/).map(s=>s.trim()));
    const downloads=[];
    const fetched=[];
    for (const name of names) {
      if (peer.test(name) && name!==mine) downloads.push('get '+name+' '+name);
      if (attachment.test(name) && !fs.existsSync(path.join(store.dir,'files',name))) {
        downloads.push('get '+name+' files/'+name);
        fetched.push(name);
      }
    }
    if (downloads.length) await run([...enter,...downloads]);
    if (store.key!==key) throw new Error('Tresor wurde gesperrt. Bitte erneut synchronisieren.');
    for (const name of fetched) store.verifyEncrypted(fs.readFileSync(path.join(files,name)));
    const result=store.sync(stage,false);
    const uploads=[];
    function publish(local,name) {
      const temp='.upload-'+crypto.randomUUID();
      uploads.push('put '+local+' '+temp,'chmod 600 '+temp,'rename '+temp+' '+name);
    }
    let sent=0;
    for (const name of fs.readdirSync(files)) {
      if (!attachment.test(name) || names.has(name)) continue;
      store.verifyEncrypted(fs.readFileSync(path.join(files,name)));
      publish('files/'+name,name); sent++;
    }
    for(const name of fs.readdirSync(files)){
      if(attachment.test(name)&&!names.has(name+'.bak'))publish('files/'+name,name+'.bak');
    }
    const archive=store.backup(stage);
    publish(archive,archive);
    publish(mine,mine);
    await run([...enter,...uploads]);
    if (store.key!==key) throw new Error('Tresor wurde während des Abgleichs gesperrt.');
    store.markSynced(true);
    return {...result,dateienHoch:sent,dateienRunter:fetched.length};
  } finally { fs.rmSync(stage,{recursive:true,force:true}); }
}
module.exports={settings,syncSftp,batch};
