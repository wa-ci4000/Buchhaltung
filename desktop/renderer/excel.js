'use strict';
function excelBookings(parts) {
  const xml = key => {
    if (!parts[key]) throw new Error('Excel-Datei unvollständig: ' + key);
    const doc = new DOMParser().parseFromString(parts[key], 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Ungültiges XML: ' + key);
    return doc;
  };
  const strings = parts['xl/sharedStrings.xml'] ? [...xml('xl/sharedStrings.xml').querySelectorAll('si')].map(richText) : [];
  function richText(node) { return [...node.querySelectorAll('t')].map(t => t.textContent).join(''); }
  const book = xml('xl/workbook.xml');
  const epoch = ['1','true'].includes(book.querySelector('workbookPr')?.getAttribute('date1904')) ? '1904-01-01' : '1899-12-30';
  const relations = [...xml('xl/_rels/workbook.xml.rels').querySelectorAll('Relationship')];
  const bookings = [], skippedSheets = [];
  for (const sheet of book.querySelectorAll('sheet')) {
    const rel = relations.find(r => r.getAttribute('Id') === sheet.getAttribute('r:id'));
    const key = new URL(rel.getAttribute('Target'), 'https://local/xl/workbook.xml').pathname.slice(1);
    const name = sheet.getAttribute('name');
    if (!key.startsWith('xl/worksheets/')) { skippedSheets.push(name); continue; }
    let cols;
    for (const row of xml(key).querySelectorAll('sheetData > row')) {
      const values = {};
      for (const c of row.querySelectorAll('c')) {
        let v = c.querySelector('v')?.textContent ?? '';
        if (c.getAttribute('t') === 's') v = strings[Number(v)];
        if (c.getAttribute('t') === 'inlineStr') v = richText(c);
        if (c.querySelector('f') && !v) v = '#FORMEL!';
        values[c.getAttribute('r').replace(/[0-9]/g,'')] = String(v).trim();
      }
      if (!cols) {
        const headers = Object.fromEntries(Object.entries(values).map(([k,v]) => [v.toLowerCase().split(/\s*\(/)[0].trim(), k]));
        if (['datum','eingang','ausgang','posten'].every(k => headers[k])) cols = headers;
        continue;
      }
      const get = k => values[cols[k]] || '';
      const rawDate = get('datum'), posten = get('posten'), nachweis = get('zahlungsnachweis');
      let wdh = get('wiederkehrend?').toLowerCase();
      if (![rawDate,posten,nachweis,wdh,get('eingang'),get('ausgang')].some(Boolean)) continue;
      const fail = msg => { throw new Error(name + ', Zeile ' + row.getAttribute('r') + ': ' + msg); };
      let datum = rawDate;
      if (/^\d+(\.\d+)?$/.test(datum)) {
        const d = new Date(Date.parse(epoch) + Math.floor(Number(datum))*86400000);
        if (!Number.isFinite(+d)) fail('Ungültiges Datum.');
        datum = d.toISOString().slice(0,10);
      } else {
        const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(datum);
        if (de) datum = de[3]+'-'+de[2].padStart(2,'0')+'-'+de[1].padStart(2,'0');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !Number.isFinite(Date.parse(datum)) || new Date(datum).toISOString().slice(0,10)!==datum) fail('Ungültiges Datum.');
      if (!posten || posten.length>120 || nachweis.length>255) fail('Posten fehlt oder Text ist zu lang.');
      if (wdh==='nein') wdh='';
      if (!['','monatlich','jährlich'].includes(wdh)) fail('Unbekannte Wiederholung: '+wdh);
      let count=0;
      for (const [field,typ] of [['eingang','E'],['ausgang','A']]) {
        let raw=get(field).replace(/\s|€/g,'');
        if (!raw) continue;
        if (raw.includes(',')) raw=String(booking.amount(raw));
        if (!/^\d+(\.\d{1,2}0*)?$/.test(raw) || !Number.isFinite(Number(raw))) fail('Ungültiger Betrag in '+field+'.');
        if (Number(raw)===0) continue;
        bookings.push({datum,posten,nachweis,wdh,typ,betrag:Number(raw)});
        count++;
      }
      if (!count) fail('Eingang und Ausgang sind leer oder null.');
    }
    if (!cols) skippedSheets.push(name);
  }
  if (!bookings.length) throw new Error('Keine Buchungszeilen mit Datum, Eingang, Ausgang und Posten gefunden.');
  return {bookings,skippedSheets};
}
