#!/usr/bin/env node
'use strict';

// Apply the multi-page invoice print fix to the bundled desktop renderer.
// The app's source tree is stored in builds/v1.2.3/package.b64, so CI applies
// this tracked patch immediately after extracting that source bundle.
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, '..', 'desktop', 'renderer', 'office.js');
let source = fs.readFileSync(file, 'utf8');

const oldPage = '@page{size:A4;margin:0}';
const newPage = '@page{size:A4;margin:0 0 42mm 0}';
if (source.includes(oldPage)) {
  source = source.replace(oldPage, newPage);
} else if (!source.includes(newPage)) {
  throw new Error('Invoice CSS: expected A4 @page rule was not found; refusing to patch an unknown layout.');
}

const oldPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;padding-bottom:112pt}.invFoot{position:absolute;bottom:0;width:100%}}';
const newPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;width:210mm;min-height:0;padding-bottom:0}.invFoot{position:fixed!important;top:auto!important;left:0;bottom:0!important;width:210mm;transform:translateY(42mm)!important;break-inside:avoid}.invItem,.invSum,.invPay{break-inside:avoid;page-break-inside:avoid}.invCols{break-after:avoid;page-break-after:avoid}}';
if (source.includes(oldPrint)) {
  source = source.replace(oldPrint, newPrint);
} else if (!source.includes(newPrint)) {
  throw new Error('Invoice CSS: expected print layout was not found; refusing to patch an unknown layout.');
}

fs.writeFileSync(file, source, 'utf8');
console.log('Invoice print layout patched: footer anchored at the physical bottom of each A4 page (fixed bottom of content area translated through reserved 42mm page margin); invoice rows and totals kept together.');
