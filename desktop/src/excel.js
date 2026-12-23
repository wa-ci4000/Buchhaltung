'use strict';
const yauzl = require('yauzl');

function readWorkbook(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(error);
      const parts = {};
      let total = 0;
      const fail = err => { zip.close(); reject(err); };
      zip.on('error', fail);
      zip.on('end', () => resolve(parts));
      zip.on('entry', entry => {
        if (!/^xl\/(workbook|_rels\/workbook\.xml\.rels|sharedStrings|worksheets\/[^/]+\.xml)(\.xml)?$/.test(entry.fileName)) return zip.readEntry();
        total += entry.uncompressedSize;
        if (total > 96 * 1024 * 1024) return fail(new Error('Arbeitsmappe zu groß.'));
        zip.openReadStream(entry, (err, stream) => {
          if (err) return fail(err);
          const chunks = [];
          stream.on('error', fail);
          stream.on('data', chunk => chunks.push(chunk));
          stream.on('end', () => {
            parts[entry.fileName] = Buffer.concat(chunks).toString('utf8');
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}
module.exports = { readWorkbook };
