'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path');
module.exports=function receiptText(bytes,dir){
  const windows=process.platform==='win32';
  const executable=windows?path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'):path.join(dir,'receipt-ocr');
  const args=windows?['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(dir,'receipt-ocr.ps1')]:[];
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{windowsHide:true});let stdout='';
    const timer=setTimeout(()=>child.kill(),45000);
    child.stdout.setEncoding('utf8');child.stdout.on('data',s=>stdout+=s);
    child.stderr.resume();child.stdin.on('error',()=>{});
    child.on('error',reject);child.on('close',code=>{clearTimeout(timer);if(code===0)resolve(stdout);else reject(Error('Die Texterkennung des Betriebssystems ist nicht verfügbar.'))});
    child.stdin.end(bytes);
  });
};
