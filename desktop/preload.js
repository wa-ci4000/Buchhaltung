'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = n => a => ipcRenderer.invoke(n, a).then(r => { if (!r.ok) throw new Error(r.error); return r.data; });
const names = ['profiles','switchProfile','factoryReset','receiptText','officeList','officeSave','business','officePrint','excelOpen', 'excelImport', 'state', 'create', 'join', 'unlock', 'lock', 'list', 'save', 'del', 'addFile', 'delFile', 'cfgGet', 'cfgSet', 'exportFile', 'saveAs', 'chooseSyncDir', 'sync', 'setSftp', 'forgetSftpPassword', 'invite', 'openDataDir', 'checkForUpdates', 'getAppVersion'];
contextBridge.exposeInMainWorld('wa',{...Object.fromEntries(names.map(n=>[n,call(n)])),onUpdateStatus(fn){const l=(_e,d)=>fn(d);ipcRenderer.on('update-status',l);return ()=>ipcRenderer.removeListener('update-status',l);}});
