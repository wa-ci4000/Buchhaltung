'use strict';
const {app,net}=require('electron');
const assert=require('node:assert/strict');
const {NsisUpdater}=require('electron-updater');
setTimeout(()=>app.exit(1),150000);
app.whenReady().then(async()=>{
  const config=require('path').resolve('previous/resources/app-update.yml');
  console.log('Previous installer app-update.yml present:',require('fs').existsSync(config));
  async function check(direct){
    const updater=new NsisUpdater();
    updater.forceDevUpdateConfig=true;
    updater.updateConfigPath=config;
    updater.currentVersion=new updater.currentVersion.constructor(process.env.FROM_VERSION);
    updater.autoDownload=direct;
    updater.autoInstallOnAppQuit=false;
    updater.disableDifferentialDownload=true;
    if(direct)console.log('Selected tag:',await require('../src/update-feed')(updater,net));
    const r=await updater.checkForUpdates();
    console.log(direct?'New feed':'Installed feed',r?.updateInfo?.version,r?.isUpdateAvailable);
    assert.equal(r.updateInfo.version,process.env.EXPECT_VERSION);
    assert.ok(r.isUpdateAvailable);
    if(direct)assert.ok((await r.downloadPromise).length);
  }
  try{await check(false)}catch(e){console.warn('Previous feed:',e.message.slice(0,350))}
  await check(true);
  console.log('Electron download verified');
  app.exit(0);
}).catch(e=>{console.error(e.message.slice(0,600));app.exit(1)});
