'use strict';
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

function build(platform, arch) {
  const root = path.join(__dirname, '..');
  const dir = path.join(root, 'native', platform + '-' + arch);
  fs.mkdirSync(dir, {recursive:true});
  const name = platform === 'win32' ? 'askpass.exe' : 'askpass';
  execFileSync('go', ['build','-trimpath','-ldflags=-s -w','-o',path.join(dir,name),'./tools/askpass.go'], {
    cwd:root, stdio:'inherit', env:{...process.env,CGO_ENABLED:'0',GOOS:platform==='win32'?'windows':platform,GOARCH:arch==='x64'?'amd64':arch}
  });
}

module.exports = async context => {
  execFileSync(process.platform==='win32'?'python':'python3',[path.join(__dirname,'receipt-assets.py')], {stdio:'inherit'});
  const arch = {1:'x64',3:'arm64'}[context.arch];
  if (!arch) throw new Error('Unbekannte Architektur: '+context.arch);
  build(context.electronPlatformName, arch);
  const dir=path.join(__dirname,'..','native',context.electronPlatformName+'-'+arch);
  if(context.electronPlatformName==='darwin'){
    // Test the same Vision helper on the CI host and on the target architecture.
    const output=path.join(dir,'receipt-ocr');
    const parts=['x86_64','arm64'].map(cpu=>{
      const part=output+'-'+cpu;
      execFileSync('swiftc',['-target',cpu+'-apple-macos12.0',path.join(__dirname,'receipt-ocr.swift'),'-o',part],{stdio:'inherit'});
      return part;
    });
    execFileSync('lipo',['-create',...parts,'-output',output],{stdio:'inherit'});
    for(const part of parts)fs.unlinkSync(part);
    execFileSync('codesign',['--force','--sign','-',output],{stdio:'inherit'});
  }else fs.copyFileSync(path.join(__dirname,'receipt-ocr.ps1'),path.join(dir,'receipt-ocr.ps1'));
  if(process.env.CI && process.platform==='win32')execFileSync(require('electron'),[path.join(__dirname,'../test/customer-electron.js')],{stdio:'inherit',timeout:60000});
  if(process.env.CI)execFileSync(require('electron'),[path.join(__dirname,'../test/receipt-electron.js')],{stdio:'inherit',timeout:120000,env:{...process.env,RECEIPT_BIN:dir}});
};
if (require.main===module) build(process.platform,process.arch);
