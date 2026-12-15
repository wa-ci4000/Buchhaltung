#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

const officeFile = path.join(root, 'desktop', 'renderer', 'office.js');
let office = fs.readFileSync(officeFile, 'utf8');

const oldPage = '@page{size:A4;margin:0}';
const newPage = '@page{size:A4;margin:0 0 1.7in 0}';
if (office.includes(oldPage)) {
  office = office.replace(oldPage, newPage);
} else if (!office.includes(newPage)) {
  throw new Error('Invoice CSS: expected A4 @page rule was not found; refusing to patch an unknown layout.');
}

const oldPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;padding-bottom:112pt}.invFoot{position:absolute;bottom:0;width:100%}}';
const newPrint = '@media print{html,body{margin:0;padding:0}.invoicePage{display:block;position:relative;width:210mm;min-height:0;padding-bottom:0}.invItem,.invSum,.invPay{break-inside:avoid;page-break-inside:avoid}.invCols{break-after:avoid;page-break-after:avoid}}';
if (office.includes(oldPrint)) {
  office = office.replace(oldPrint, newPrint);
} else if (!office.includes(newPrint)) {
  throw new Error('Invoice CSS: expected print layout was not found; refusing to patch an unknown layout.');
}
const oldLineNet = /  function lineNet\(line\)\{\r?\n    return afterDiscount\(Math\.round\(line\.qty\*line\.cents\/1000\),line\.discount\);\r?\n  \}/;
const newLineNet = [
  '  function lineNet(line){',
  '    return afterDiscount(Math.round(line.qty*line.cents/1000),line.discount);',
  '  }',
  '  const linePriceMarkup=line=>line.discount',
  '    ? \'<del>\'+money(Math.round(line.qty*line.cents/1000))+\'</del><span class="discountedAmount">\'+money(lineNet(line))+\'</span>\'',
  '    : money(lineNet(line));'
].join('\n');
if (oldLineNet.test(office)) {
  office = office.replace(oldLineNet, newLineNet);
} else if (!office.includes('const linePriceMarkup=')) {
  throw new Error('Invoice pricing: lineNet helper was not found; refusing to patch an unknown price calculation.');
}

const oldAmountCss = '.invAmount{text-align:right;white-space:nowrap}';
const newAmountCss = oldAmountCss + '.invAmount del{display:block;color:#8b9298;font-size:8.6pt;font-weight:normal;text-decoration:line-through;margin:0 0 2pt}.invAmount .discountedAmount{display:block;font-size:11.4pt;font-weight:bold;color:#12242b}';
if (office.includes(oldAmountCss)) {
  office = office.replace(oldAmountCss, newAmountCss);
} else if (!office.includes('.invAmount .discountedAmount')) {
  throw new Error('Invoice CSS: expected amount column styling was not found.');
}

const oldLineAmount = '<strong class="invAmount">${money(lineNet(l))}</strong></div>';
const newLineAmount = '<strong class="invAmount">${linePriceMarkup(l)}</strong></div>';
if (office.includes(oldLineAmount)) {
  office = office.replace(oldLineAmount, newLineAmount);
} else if (!office.includes('${linePriceMarkup(l)}')) {
  throw new Error('Invoice renderer: expected line amount markup was not found.');
}

fs.writeFileSync(officeFile, office, 'utf8');

// Chromium's native footerTemplate is rendered in the page margin area and
// repeated by the PDF print pipeline on every page. This avoids CSS fixed
// positioning inside a fragmented invoice and avoids renderer JS execution.
const helperFile = path.join(root, 'desktop', 'invoice-print.js');
const helperSource = [
  "'use strict';",
  "",
  "function prepareInvoicePrintHtml(html) {",
  "  if (typeof html !== 'string' || !html.length) throw new TypeError('Invoice print: expected non-empty HTML.');",
  "  const opening = /<div\\b[^>]*class=[\"'][^\"']*\\binvFoot\\b[^\"']*[\"'][^>]*>/i.exec(html);",
  "  if (!opening) throw new Error('Invoice print: .invFoot element was not found.');",
  "  const tokens = /<\\/?div\\b[^>]*>/ig;",
  "  tokens.lastIndex = opening.index + opening[0].length;",
  "  let depth = 1, end = -1, token;",
  "  while ((token = tokens.exec(html))) {",
  "    if (/^<\\s*\\/div\\b/i.test(token[0])) depth--;",
  "    else if (!/\\/\\s*>$/.test(token[0])) depth++;",
  "    if (depth === 0) { end = tokens.lastIndex; break; }",
  "  }",
  "  if (end < 0) throw new Error('Invoice print: .invFoot closing element is missing.');",
  "  const footer = html.slice(opening.index, end);",
  "  const cleanHtml = html.slice(0, opening.index) + html.slice(end);",
  "  if (!cleanHtml.includes('</article>')) throw new Error('Invoice print: invoice article is not closed.');",
  "  const footerTemplate = '<style>' +",
  "    'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;}' +",
  "    '.invoiceFooterFrame{position:absolute!important;left:0!important;right:0!important;bottom:0!important;width:auto!important;height:42mm!important;margin:0px!important;padding:0!important;overflow:hidden;box-sizing:border-box!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +",
  "    '.invoiceFooterFrame .invFoot{display:block!important;position:absolute!important;left:0!important;right:0!important;bottom:0px!important;width:auto!important;margin:0px 0px 0px 0px!important;padding:0!important;transform:none!important;box-sizing:border-box!important;break-inside:avoid!important;}' +",
  "    '.invoiceFooterFrame .invFoot>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;}' +",
  "    '.invoiceFooterFrame .invTax{position:absolute!important;left:67.2%!important;top:56%!important;font:7.6pt/12pt Arial,sans-serif!important;color:white!important;}' +",
  "    '</style><div class=\"invoiceFooterFrame\">' + footer + '</div>';",
  "  return { html: cleanHtml, footerTemplate };",
  "}",
  "",
  "module.exports = { prepareInvoicePrintHtml };"
].join('\n');
fs.writeFileSync(helperFile, helperSource, 'utf8');

const mainFile = path.join(root, 'desktop', 'main.js');
let main = fs.readFileSync(mainFile, 'utf8');
const oldLoad = "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(a.html));";
const newLoad = [
  '    const printData = prepareInvoicePrintHtml(a.html);',
  "    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(printData.html));"
].join('\n');
if (main.includes(oldLoad)) {
  const inlineHelper = helperSource
    .replace("'use strict';" + String.fromCharCode(10), '')
    .replace(String.fromCharCode(10) + 'module.exports = { prepareInvoicePrintHtml };', '');
  main = inlineHelper + String.fromCharCode(10) + main.replace(oldLoad, newLoad);
} else if (!main.includes('prepareInvoicePrintHtml')) {
  throw new Error('Invoice print pipeline: expected preview.loadURL call was not found.');
}

const oldPdf = "    const pdf=await preview.webContents.printToPDF({pageSize:'A4',printBackground:true,preferCSSPageSize:true});";
const newPdf = "    const pdf=await preview.webContents.printToPDF({pageSize:'A4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,footerTemplate:printData.footerTemplate,margins:{top:0,bottom:1.7,left:0,right:0}});";
if (main.includes(oldPdf)) {
  main = main.replace(oldPdf, newPdf);
} else if (!main.includes('footerTemplate:printData.footerTemplate')) {
  throw new Error('Invoice print pipeline: expected printToPDF call was not found.');
}
fs.writeFileSync(mainFile, main, 'utf8');

if (!office.includes(newPage) || !office.includes(newPrint) ||
    !office.includes('const linePriceMarkup=') ||
    !office.includes('${linePriceMarkup(l)}') ||
    !office.includes('.invAmount .discountedAmount') ||
    !helperSource.includes('bottom:0px!important') ||
    !helperSource.includes('margin:0px 0px 0px 0px!important') ||
    !helperSource.includes('bottom:0!important;width:auto!important') ||
    helperSource.includes('bottom:' + '-1px') ||
    helperSource.includes('width:210mm!important;height:42mm') ||
    !main.includes('function prepareInvoicePrintHtml') ||
    !main.includes('displayHeaderFooter:true') ||
    !main.includes('footerTemplate:printData.footerTemplate') ||
    main.includes('executeJavaScript') ||
    !fs.existsSync(helperFile)) {
  throw new Error('Invoice print patch verification failed.');
}
console.log('Invoice print fix applied: native PDF footerTemplate repeats the invoice footer on every A4 page.');
