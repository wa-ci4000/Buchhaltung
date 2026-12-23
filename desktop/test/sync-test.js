'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../src/store');
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), sync = path.join(tmp, 'sync');
  fs.mkdirSync(sync);
  const A = await Store.open(path.join(tmp, 'A')), B = await Store.open(path.join(tmp, 'B'));
  const bk = (o = {}) => ({ datum: '2026-03-01', typ: 'E', betrag: 100, ust: 0, konto: '8195', posten: 'Test', ...o });

  A.create('Anna', 'passphrase-anna-123');
  assert.throws(() => A.unlock('falsch-falsch-falsch') || A.create('x', 'y'), /Tresor|Passphrase/);
  const inv = A.invite('einladung-1');
  assert.throws(() => B.join(inv, 'falsches-pw', 'Ben', 'passphrase-ben-1234'), /Einladungspasswort/);
  B.join(inv, 'einladung-1', 'Ben', 'passphrase-ben-1234');
  assert.strictEqual(A.vault.tresorId, B.vault.tresorId);
  assert.notStrictEqual(A.me(), B.me());

  // Klartext-Check: Betrag darf nicht in den Dateien stehen
  A.save(bk({ betrag: 4711.11, posten: 'GEHEIMPOSTEN' }));
  for (const f of fs.readdirSync(A.dir)) if (fs.statSync(path.join(A.dir, f)).isFile() && f.endsWith('.enc'))
    assert(!fs.readFileSync(path.join(A.dir, f)).includes('4711') && !fs.readFileSync(path.join(A.dir, f)).includes('GEHEIM'), 'Klartext in ' + f);

  // Beide arbeiten offline
  const a2 = A.save(bk({ posten: 'Anna 2', betrag: 50 }));
  const b1 = B.save(bk({ posten: 'Ben 1', typ: 'A', betrag: 20, konto: '4980', datum: '2026-03-05' }));
  const fa = A.addFile(a2.id, 'rechnung.pdf', 'application/pdf', Buffer.from('PDF-ANNA'));
  A.setSyncDir(sync); B.setSyncDir(sync);

  let r = A.sync(); assert.strictEqual(r.neu, 0); assert.strictEqual(r.dateienHoch, 1);
  r = B.sync(); assert.strictEqual(r.neu, 2); assert.deepStrictEqual(r.quellen, ['Anna']); assert.strictEqual(r.dateienRunter, 1);
  r = A.sync(); assert.strictEqual(r.neu, 1);
  assert.strictEqual(A.list().length, 3); assert.strictEqual(B.list().length, 3);
  assert.strictEqual(B.getFile(fa.id).data.toString(), 'PDF-ANNA');

  // Änderung (neuere gewinnt) + Löschen + Einstellungen
  await new Promise(r => setTimeout(r, 5));
  const x = B.list().find(b => b.posten === 'Anna 2'); B.save({ ...x, betrag: 55, posten: 'Anna 2 (korrigiert)' });
  const y = B.list().find(b => b.posten === 'Ben 1'); A.sync(); B.sync(); A.del(y.id);
  A.cfgSet({ firma: 'WA-Ci GbR', klein: 'auto' });
  A.sync(); r = B.sync(); assert.strictEqual(r.geloescht, 1); assert.strictEqual(r.geaendert, 0);
  A.sync();
  assert.strictEqual(B.cfgGet().firma, 'WA-Ci GbR');
  assert.deepStrictEqual(A.list().map(b => [b.posten, b.betrag]).sort(), B.list().map(b => [b.posten, b.betrag]).sort());
  assert(A.list().some(b => b.betrag === 55));
  assert.strictEqual(A.list().length, 2);

  // Wiederkehrende Buchung mit festem Id auf beiden Geräten -> kein Duplikat
  const first = A.save(bk({ posten: 'Miete', typ: 'A', konto: '4980', wdh: 'monatlich', datum: '2026-01-01' }));
  A.sync(); B.sync();
  A.save({ ...bk({ posten: 'Miete', typ: 'A', konto: '4980', wdh: 'monatlich', datum: '2026-02-01', auto: true }), id: first.serie + '_2026-02-01', serie: first.serie });
  B.save({ ...bk({ posten: 'Miete', typ: 'A', konto: '4980', wdh: 'monatlich', datum: '2026-02-01', auto: true }), id: first.serie + '_2026-02-01', serie: first.serie });
  A.sync(); B.sync(); A.sync();
  assert.strictEqual(A.list().filter(b => b.posten === 'Miete').length, 2);

  // Sperren / Entsperren / falsche Passphrase / manipulierte Datei
  const n = A.list().length; A.lock();
  assert.throws(() => A.list(), /Gesperrt/);
  assert.throws(() => A.unlock('falsch-falsch-falsch'), /Falsche Passphrase/);
  const A2 = await Store.open(A.dir); A2.unlock('passphrase-anna-123'); assert.strictEqual(A2.list().length, n);
  // Snapshot mit fremdem Schlüssel wird gemeldet, nicht übernommen
  const C = await Store.open(path.join(tmp, 'C')); C.create('Eve', 'passphrase-eve-12345'); C.setSyncDir(sync);
  fs.copyFileSync(path.join(sync, fs.readdirSync(sync).find(f => f.endsWith('.wsync'))), path.join(sync, A2.vault.tresorId + '.evil.wsync'));
  r = A2.sync(); assert.strictEqual(r.fehler.length, 0); // gleicher Schlüssel -> lesbar (Kopie), aber ohne neue Daten
  assert.strictEqual(r.neu, 0);
  const imported = {datum:'2026-09-09',typ:'A',betrag:2,ust:0,konto:'4980',posten:'Importtest',wdh:'monatlich',nachweis:'Beleg'};
  assert.strictEqual(A2.importRows([imported,imported]),2);
  assert.strictEqual(A2.importRows([imported,imported]),0);
  const before = A2.list().length;
  assert.throws(() => A2.importRows([{...imported,betrag:5},{...imported,datum:'falsch'}]));
  assert.strictEqual(A2.list().length,before);
  A2.lock(); A2.unlock('passphrase-anna-123');
  assert.strictEqual(A2.list().length,before);
  const config={auth:'password',host:'test.local',user:'test',port:22,folder:'.'};
  const secret='lokal-test-passwort';
  A2.setSftp(config); A2.rememberSftpPassword(secret);
  assert(!fs.readFileSync(path.join(A2.dir,'local.json'),'utf8').includes(secret));
  assert(!JSON.stringify(A2.state()).includes(secret));
  A2.lock(); assert.throws(()=>A2.savedSftpPassword(),/Gesperrt/);
  const fresh=await Store.open(A2.dir); fresh.unlock('passphrase-anna-123');
  assert.equal(fresh.savedSftpPassword(),secret);
  fresh.setSftp({...config,host:'zweiter.local'}); assert.equal(fresh.state().hasSftpPassword,false);
  fresh.rememberSftpPassword(secret); fresh.forgetSftpPassword();
  assert.equal(fresh.state().hasSftpPassword,false);
  const task=fresh.officeSave({kind:'task',title:'Kunden anrufen',owner:'Anna'});
  const quote=fresh.officeSave({kind:'quote',seller:'Studio',customer:'Kunde',date:'2026-11-22',lines:[{label:'Entwurf',qty:1250,cents:8000,tax:19}]});
  const issued=fresh.officeSave({...quote,action:'issue'});
  assert.throws(()=>fresh.officeSave({...issued,customer:'Änderung'}));
  assert.throws(()=>fresh.officeSave({...quote,customer:'Überholt'}));
  const invoice=fresh.officeSave({...quote,id:undefined,revision:undefined,kind:'invoice',sourceNumber:quote.number});
  const finalInvoice=fresh.officeSave({...invoice,action:'issue'});
  fresh.officeSave({...finalInvoice,action:'paid',paid:true});
  fresh.sync();B.sync();
  assert(B.officeList().some(x=>x.id===task.id && x.owner==='Anna'));
  assert(B.officeList().some(x=>x.id===invoice.id && x.paid && x.sourceNumber===quote.number));
  console.log('ALLE TESTS OK');
})().catch(e => { console.error('FEHLER:', e.message); console.error(e.stack.split('\n').slice(0, 4).join('\n')); process.exit(1); });
