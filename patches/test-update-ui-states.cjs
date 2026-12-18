'use strict';
// Oberflächentest der Update-Anzeige: Die echte App erhält Statusmeldungen (wie vom Updater) und die Anzeige wird geprüft.
const os = require('os'), fs = require('fs'), path = require('path');
process.env.PORTABLE_EXECUTABLE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-updui-'));
const { app, BrowserWindow } = require('electron');
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await app.whenReady(); let w; for (let i = 0; i < 60 && !w; i++) { await sleep(200); w = BrowserWindow.getAllWindows()[0]; }
  await sleep(2000);
  const ev = c => w.webContents.executeJavaScript(c), send = d => w.webContents.send('update-status', d);
  const st = () => ev(`(() => { const q = i => document.getElementById(i);
    return { busy: !q('updateBusy').hidden, btnDisabled: q('updateCheck').disabled, status: q('updateStatus').textContent, latest: q('updateLatest').textContent, ver: q('updateVersion').textContent,
      det: q('updateBar').classList.contains('det'), pct: q('updateBar').style.getPropertyValue('--p'),
      spin: getComputedStyle(document.querySelector('.updSpin')).animationName, play: getComputedStyle(document.querySelector('.updSpin')).animationPlayState }; })()`);
  const fails = []; const must = (c, m) => { if (!c) fails.push(m); };
  let s = await st();
  must(/Installierte Version: \d+\.\d+\.\d+/.test(s.ver), 'Installierte Version wird nicht angezeigt: ' + s.ver);
  must(!s.busy && !s.btnDisabled, 'Ausgangszustand: Animation sichtbar oder Knopf gesperrt');
  send({ state: 'checking' }); await sleep(300); s = await st();
  must(s.busy && s.btnDisabled && /Suche/.test(s.status), 'Suche: Animation/Sperre/Text fehlt'); must(s.spin === 'updSpin' && s.play === 'running', 'Suche: Animation läuft nicht (' + s.spin + '/' + s.play + ')');
  await sleep(3500); s = await st(); must(s.busy && /Suche/.test(s.status), 'Suche: Animation bricht ohne Ergebnis ab');
  send({ state: 'current', version: '1.2.5' }); await sleep(300); s = await st();
  must(!s.busy && !s.btnDisabled, 'Ergebnis „aktuell“: Animation läuft weiter oder Knopf gesperrt'); must(/1\.2\.5 \(aktuell\)/.test(s.latest), 'Neueste Version nicht angezeigt: ' + s.latest); must(/aktuelle Version/.test(s.status), 'Ergebnistext fehlt: ' + s.status);
  send({ state: 'checking' }); await sleep(200); send({ state: 'available', version: '9.9.9' }); await sleep(300); s = await st();
  must(s.busy && /9\.9\.9 \(neu\)/.test(s.latest) && /gefunden/.test(s.status), 'Neue Version: Anzeige falsch: ' + s.latest + ' | ' + s.status);
  send({ state: 'downloading', percent: 40 }); await sleep(300); s = await st();
  must(s.busy && s.det && s.pct === '40%' && /40 %/.test(s.status), 'Download: Fortschritt falsch: ' + s.pct + ' ' + s.status);
  send({ state: 'downloaded', version: '9.9.9' }); await sleep(300); s = await st();
  must(!s.busy && !s.btnDisabled && /geladen/.test(s.status), 'Fertig: Animation läuft weiter');
  send({ state: 'checking' }); await sleep(200); send({ state: 'error', message: 'Netzwerk weg' }); await sleep(300); s = await st();
  must(!s.busy && !s.btnDisabled && /Netzwerk weg/.test(s.status), 'Fehler: Animation läuft weiter oder Text fehlt: ' + s.status);
  if (fails.length) { console.error('FEHLER:\n' + fails.join('\n')); app.exit(1); return; }
  console.log('PASS: Update-Anzeige – Animation läuft bis zum Ergebnis, neueste Version wird angezeigt, Fortschritt, Fehlerfall'); app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
