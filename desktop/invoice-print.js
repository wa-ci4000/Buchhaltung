'use strict';

function prepareInvoicePrintHtml(html) {
  if (typeof html !== 'string' || !html.length) throw new TypeError('Invoice print: expected non-empty HTML.');
  const opening = /<div\b[^>]*class=["'][^"']*\binvFoot\b[^"']*["'][^>]*>/i.exec(html);
  if (!opening) throw new Error('Invoice print: .invFoot element was not found.');
  const tokens = /<\/?div\b[^>]*>/ig;
  tokens.lastIndex = opening.index + opening[0].length;
  let depth = 1, end = -1, token;
  while ((token = tokens.exec(html))) {
    if (/^<\s*\/div\b/i.test(token[0])) depth--;
    else if (!/\/\s*>$/.test(token[0])) depth++;
    if (depth === 0) { end = tokens.lastIndex; break; }
  }
  if (end < 0) throw new Error('Invoice print: .invFoot closing element is missing.');
  const footer = html.slice(opening.index, end);
  let cleanHtml = html.slice(0, opening.index) + html.slice(end);
  // Kopfbild (Logo) als native PDF-Kopfzeile: erscheint auf JEDER Seite, der obere Seitenrand schafft Abstand für den Inhalt
  let headerTemplate = '<span></span>';
  const head = /<img\b[^>]*class=["'][^"']*\binvHead\b[^"']*["'][^>]*>/i.exec(cleanHtml);
  if (head) {
    cleanHtml = cleanHtml.slice(0, head.index) + cleanHtml.slice(head.index + head[0].length);
    headerTemplate = '<style>' +
      'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;}' +
      '.invHeadWrap{display:block!important;position:fixed!important;left:0!important;right:-0.75pt!important;top:-0.75pt!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
      '.invHeadWrap>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;}' +
      '</style><div class="invHeadWrap">' + head[0] + '</div>';
  }
  if (!cleanHtml.includes('</article>')) throw new Error('Invoice print: invoice article is not closed.');
  const footerTemplate = '<style>' +
    'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;}' +
    '.invFoot{display:block!important;position:fixed!important;left:0!important;right:-0.75pt!important;bottom:-1.5pt!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;box-sizing:border-box!important;break-inside:avoid!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.invFoot>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;}' +
    '.invTax{position:absolute!important;left:67.2%!important;top:56%!important;font:7.6pt/12pt Arial,sans-serif!important;color:white!important;}' +
    '</style>' + footer;
  return { html: cleanHtml, headerTemplate, footerTemplate };
}

module.exports = { prepareInvoicePrintHtml };