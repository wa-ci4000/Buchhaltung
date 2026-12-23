'use strict';
const {Store}=require('../src/store');
const [, ,archive,target]=process.argv;
if(!archive||!target||process.stdin.isTTY)throw Error('Passphrase über stdin übergeben. Argumente: Archiv und neuer Zielordner');
const pass=require('fs').readFileSync(0,'utf8').replace(/\r?\n$/,'');
Store.restoreBackup(archive,target,pass).then(()=>console.log('Tresor in neuem Ordner wiederhergestellt.')).catch(error=>{
  console.error('Wiederherstellung fehlgeschlagen:',error.message);process.exitCode=1;
});
