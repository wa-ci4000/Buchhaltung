#!/usr/bin/env node
'use strict';

// The application source is stored in builds/v1.2.3/package.b64. CI extracts
// it, then applies this tracked patch before building desktop and Android.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const officeFile = path.join(root, 'desktop', 'renderer', 'office.js');
let office = fs.readFileSync(officeFile, 'utf8');

const oldPage = '@page{size:A4;margin:0}';
const newPage = '@page{size:A4;margin:0 0 42mm 0}';
if (office.includes(oldPage)) {
  office = office.replace(oldPage, newPage);
} else if (!office.includes(newPage)) {
  throw new Error('Invoice CSS: expected A4 @page rule was not found; refusing to patch an unknown layout.');
}

const oldPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;padding-bottom:112pt}.invFoot{position:absolute;bottom:0;width:100%}}';
const newPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;width:210mm;min-height:0;padding-bottom:0}.invFoot{position:fixed!important;top:auto!important;left:0;bottom:0!important;width:210mm;transform:translateY(42mm)!important;break-inside:avoid}.invItem,.invSum,.invPay{break-inside:avoid;page-break-inside:avoid}.invCols{break-after:avoid;page-break-after:avoid}}';
if (office.includes(oldPrint)) {
  office = office.replace(oldPrint, newPrint);
} else if (!office.includes(newPrint)) {
  throw new Error('Invoice CSS: expected print layout was not found; refusing to patch an unknown layout.');
}
fs.writeFileSync(officeFile, office, 'utf8');

// The old footer is a child of one long .invoicePage element. That element
// fragments across the PDF pages, so an absolute footer is anchored only to
// the end of the entire invoice. Move the footer to BODY before printToPDF:
// Chromium then treats it as a page-fixed element and repeats it per page.
// A real Electron PDF regression test is run by the Windows build workflow.
const mainFile = path.join(root, 'desktop', 'main.js');
let main = fs.readFileSync(mainFile, 'utf8');
const oldLoad = "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(a.html));";
const newLoad = [
  "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(a.html));",
  "    const footerReady = await preview.webContents.executeJavaScript(",
  "      \"(() => { const page = document.querySelector('.invoicePage'); const footer = page && page.querySelector('.invFoot'); if (!page || !footer) return false; footer.classList.add('invPrintFooter'); document.body.appendChild(footer); const style = document.createElement('style'); style.textContent = '@media print { body > .invPrintFooter.invFoot { position:fixed!important; left:0!important; right:auto!important; top:auto!important; bottom:-42mm!important; width:210mm!important; margin:0!important; transform:none!important; z-index:9999!important; break-inside:avoid!important; page-break-inside:avoid!important; } }'; document.head.appendChild(style); return true; })()\"",
  "    );",
  "    if (!footerReady) throw new Error('Invoice print: footer element could not be moved to page root.');"
].join('\n');
const marker = 'invPrintFooter';
if (main.includes(oldLoad)) {
  main = main.replace(oldLoad, newLoad);
} else if (!main.includes(marker)) {
  throw new Error('Invoice print pipeline: expected preview.loadURL call was not found; refusing to patch an unknown print path.');
}
fs.writeFileSync(mainFile, main, 'utf8');

if (!office.includes(newPage) || !office.includes(newPrint) ||
    !main.includes(marker) || !main.includes('bottom:-42mm!important')) {
  throw new Error('Invoice print patch verification failed.');
}
console.log('Invoice print fix applied: footer is moved outside the multi-page invoice container and anchored to the physical bottom of each A4 page.');
