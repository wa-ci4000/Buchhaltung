'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {GitHubProvider}=require('electron-updater/out/providers/GitHubProvider');
const {version,build}=require('../package.json');

async function check(){
  const provider=new GitHubProvider(build.publish[0],{allowPrerelease:false,currentVersion:'1.2.10'},{platform:'win32'});
  // Use Node's fetch instead of Electron's network transport on the Linux CI runner.
  provider.executor={request:async({protocol,hostname,path,headers})=>{
    const url=new URL(path,protocol+'//'+hostname);
    const response=await fetch(url,{headers});
    assert.ok(response.ok,url.pathname+' '+response.status);
    return response.text();
  }};
  const info=await provider.getLatestVersion();
  assert.equal(info.version,version);
  assert.equal(info.tag,'v'+version);
  const [file]=provider.resolveFiles(info);
  assert.equal(file.url.pathname,'/wa-ci4000/Buchhaltung/releases/download/v'+version+'/WA-Ci-Buchhaltung-Setup-'+version+'.exe');
  const response=await fetch(file.url);
  assert.ok(response.ok);
  const hash=createHash('sha512');
  let size=0;
  for await(const chunk of response.body){size+=chunk.length;hash.update(chunk)}
  assert.equal(size,file.info.size);
  assert.equal(hash.digest('base64'),file.info.sha512);
  console.log('Windows-Updater OK',info.tag,file.url.href,size);
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
