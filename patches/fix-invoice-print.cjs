#!/usr/bin/env node
'use strict';

// The bundled application is extracted from package.b64 in CI. This patch is
// applied to that extracted source before any desktop or Android build.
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
const newPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;width:210mm;min-height:0;padding-bottom:0}.invFoot{position:fixed!important;top:auto!important;left:0;bottom:-42mm!important;width:210mm!important;transform:none!important;break-inside:avoid}.invItem,.invSum,.invPay{break-inside:avoid;page-break-inside:avoid}.invCols{break-after:avoid;page-break-after:avoid}}';
if (office.includes(oldPrint)) {
  office = office.replace(oldPrint, newPrint);
} else if (!office.includes(newPrint)) {
  throw new Error('Invoice CSS: expected print layout was not found; refusing to patch an unknown layout.');
}
fs.writeFileSync(officeFile, office, 'utf8');

// Move the footer into the document root before navigating to the print page.
// Do not use webContents.executeJavaScript here: that API can reject its
// execution in a hidden print window and abort PDF creation before printToPDF.
const helperFile = path.join(root, 'desktop', 'invoice-print.js');
const helperSource = `'use strict';

function prepareInvoicePrintHtml(html) {
  if (typeof html !== 'string' || !html.length) {
    throw new TypeError('Invoice print: expected non-empty HTML.');
  }

  const opening = /<div\\b[^>]*class=["'][^"']*\\binvFoot\\b[^"']*["'][^>]*>/i.exec(html);
  if (!opening) {
    throw new Error('Invoice print: .invFoot element was not found.');
  }

  // Find the matching </div>, including all nested divs inside the footer.
  const tokens = /<\\/?div\\b[^>]*>/ig;
  tokens.lastIndex = opening.index + opening[0].length;
  let depth = 1;
  let end = -1;
  let token;
  while ((token = tokens.exec(html))) {
    if (/^<\\s*\\/div\\b/i.test(token[0])) {
      depth--;
    } else if (!/\\/\\s*>$/.test(token[0])) {
      depth++;
    }
    if (depth === 0) {
      end = tokens.lastIndex;
      break;
    }
  }
  if (end < 0) {
    throw new Error('Invoice print: .invFoot closing element is missing.');
  }

  const footer = html.slice(opening.index, end);
  const withoutFooter = html.slice(0, opening.index) + html.slice(end);
  const articleEnd = withoutFooter.lastIndexOf('</article>');
  if (articleEnd < 0) {
    throw new Error('Invoice print: .invoicePage closing article was not found.');
  }

  // At BODY level, position:fixed is repeated by Chromium on every printed
  // page; inside the long invoice article it is not consistently repeated.
  const insertionPoint = articleEnd + '</article>'.length;
  return withoutFooter.slice(0, insertionPoint) + footer + withoutFooter.slice(insertionPoint);
}

module.exports = { prepareInvoicePrintHtml };
`;
fs.writeFileSync(helperFile, helperSource, 'utf8');

const mainFile = path.join(root, 'desktop', 'main.js');
let main = fs.readFileSync(mainFile, 'utf8');
const oldLoad = "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(a.html));";
const newLoad = [
  '    const printHtml = prepareInvoicePrintHtml(a.html);',
  "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(printHtml));"
].join('\n');

if (main.includes(oldLoad)) {
  const inlineHelper = helperSource
    .replace("'use strict';" + String.fromCharCode(10), '')
    .replace(String.fromCharCode(10) + 'module.exports = { prepareInvoicePrintHtml };' + String.fromCharCode(10), String.fromCharCode(10));
  main = inlineHelper + String.fromCharCode(10) + main.replace(oldLoad, newLoad);
} else if (!main.includes('prepareInvoicePrintHtml')) {
  throw new Error('Invoice print pipeline: expected preview.loadURL call was not found; refusing to patch an unknown print path.');
}
fs.writeFileSync(mainFile, main, 'utf8');

if (!office.includes(newPage) || !office.includes(newPrint) ||
    !main.includes('function prepareInvoicePrintHtml') || main.includes("require('./invoice-print')") || main.includes('executeJavaScript') ||
    !fs.existsSync(helperFile)) {
  throw new Error('Invoice print patch verification failed.');
}
console.log('Invoice print fix applied: footer is moved outside the multi-page invoice container without renderer script execution.');
