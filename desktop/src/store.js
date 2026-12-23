'use strict';
/**
 * Datenhaltung ohne Electron-Abhängigkeit (testbar):
 *  - SQLite (sql.js) im Arbeitsspeicher, auf Platte nur als AES-256-GCM-verschlüsselte Datei
 *  - zufälliger Tresorschlüssel, per Passphrase (scrypt) gesichert
 *  - Anhänge als einzeln verschlüsselte Dateien
 *  - Abgleich zweier Geräte über einen gemeinsamen Ordner (verschlüsselte Snapshots, Zeilen-Merge)
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const initSqlJs = require('sql.js');

const uuid = () => crypto.randomUUID();
const enc = (key, buf) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]); };
const dec = (key, buf) => { const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28)); return Buffer.concat([d.update(buf.subarray(28)), d.final()]); };
const kdf = (pass, salt) => crypto.scryptSync(String(pass), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
const businessOperation=require('./business');
const core=require('../renderer/business-core');
const dot=require('../renderer/dot');
const MAX_FILE = 25 * 1024 * 1024;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS buchungen(id TEXT PRIMARY KEY, datum TEXT NOT NULL, typ TEXT NOT NULL, betrag REAL NOT NULL, ust INTEGER NOT NULL DEFAULT 0,
  konto TEXT NOT NULL, posten TEXT NOT NULL, beleg TEXT DEFAULT '', wdh TEXT DEFAULT '', serie TEXT, autogen INTEGER DEFAULT 0, nachweis TEXT DEFAULT '',
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS anhaenge(id TEXT PRIMARY KEY, buchung_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT DEFAULT '', groesse INTEGER DEFAULT 0,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL);`;
const COLS = {
  buchungen: ['id', 'datum', 'typ', 'betrag', 'ust', 'konto', 'posten', 'beleg', 'wdh', 'serie', 'autogen', 'nachweis', 'updated_at', 'updated_by', 'deleted'],
  anhaenge: ['id', 'buchung_id', 'filename', 'mime', 'groesse', 'updated_at', 'updated_by', 'deleted'],
  settings: ['k', 'v', 'updated_at', 'updated_by'] };
const PK = { buchungen: 'id', anhaenge: 'id', settings: 'k' };

let SQL;
const sqlLib = async () => SQL ??= await initSqlJs({ locateFile: f => path.join(path.dirname(require.resolve('sql.js')), f) });

const validDiscount=value=>value==null || (Number.isFinite(value) && value>=0 && value<=100 && Math.round(value*100)/100===value);
function validatePositions(source) {
  if(!validDiscount(source.discount))throw new Error('Gesamtrabatt muss zwischen 0 und 100 Prozent liegen.');
  if(!Array.isArray(source.lines) || !source.lines.length)throw Error('Mindestens eine Position ist erforderlich.');
  for (const line of source.lines) {
    if (!line || !validDiscount(line.discount) || (line.annotation!=null && (typeof line.annotation!=='string' || line.annotation.length>200)) || (line.period!=null&&!['once','month','year'].includes(line.period)) || !(typeof line.label==='string' && line.label.trim() && line.label.length<=500) || !Number.isSafeInteger(line.qty) || line.qty<=0 ||
        !Number.isSafeInteger(line.cents) || line.cents<0 || ![0,7,19].includes(line.tax) ||
        !Number.isSafeInteger(line.qty*line.cents) || line.qty*line.cents>1e14)
      throw new Error('Ungültige Rechnungsposition.');
  }
}
class Store {
  constructor(dir, SQL) {
    this.dir = dir; this.SQL = SQL; this.key = null; this.db = null;
    fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
    this.vault = this._rj('vault.json'); this.local = this._rj('local.json') || {};
  }
  static async open(dir) { return new Store(dir, await sqlLib()); }
  static async restoreBackup(archive,dest,pass){
    const bundle=JSON.parse(fs.readFileSync(archive,'utf8'));
    if(bundle.v!==1)throw Error('Unbekanntes Backupformat.');
    const bytes=value=>Buffer.from(value,'base64');
    const key=dec(kdf(pass,bytes(bundle.salt)),bytes(bundle.wrapped));
    const vault=JSON.parse(dec(key,bytes(bundle.meta)).toString('utf8'));
    if(vault.salt!==bundle.salt||vault.wrapped!==bundle.wrapped)throw Error('Ungültige Tresordaten.');
    const SQL=await sqlLib(),database=bytes(bundle.database),db=new SQL.Database(dec(key,database));
    try{
      if(db.exec('PRAGMA integrity_check')[0].values[0][0]!=='ok')throw Error('Datenbank beschädigt.');
      const ids=db.exec('SELECT id FROM anhaenge WHERE deleted=0')[0]?.values||[];
      fs.mkdirSync(dest,{mode:0o700});
      try{
        const save=(file,data)=>fs.writeFileSync(path.join(dest,file),data,{mode:0o600,flag:'wx'});
        fs.mkdirSync(path.join(dest,'files'),{mode:0o700});
        for(const [id] of ids){
          if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Ungültige Anhang-ID.');
          const data=fs.readFileSync(path.join(path.dirname(archive),id+'.bin.bak'));
          dec(key,data);save('files/'+id+'.bin',data);
        }
        save('data.db.enc',database);
        save('vault.json',JSON.stringify({...vault,deviceId:uuid()}));
      }catch(e){fs.rmSync(dest,{recursive:true,force:true});throw e}
    }finally{db.close();key.fill(0)}
  }
  static async profiles(root) {
    const base=await Store.open(root);
    const catalog=base._rj('profiles.json') || {active:'default', items:[{id:'default',name:'Standardtresor'}]};
    const directory=id=>id==='default'?root:path.join(root,'profiles',id);
    const open=id=>new Store(directory(id),base.SQL);
    return {
      current:open(catalog.active),
      list:()=>({active:catalog.active,items:catalog.items}),
      select(id,name){
        if(this.current.key)throw Error('Bitte zuerst den Tresor sperren.');
        const items=catalog.items.slice();
        if(name){
          name=String(name).trim();
          if(!name||name.length>60||items.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw Error('Bitte einen eindeutigen Tresornamen eingeben.');
          id=uuid();items.push({id,name});
        }
        if(!items.some(x=>x.id===id))throw Error('Unbekannter Tresor.');
        const next=open(id);
        base._wj('profiles.json',{active:id,items});catalog.active=id;catalog.items=items;this.current=next;
        return next;
      }
    };
  }
  _rj(f) { try { return JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8')); } catch (error) { if (error.code === 'ENOENT') return null; throw new Error('Datei kann nicht gelesen werden: ' + f, { cause: error }); } }
  _atomic(p, data) { const t = p + '.tmp'; fs.writeFileSync(t, data); fs.renameSync(t, p); }
  _wj(f, o) { this._atomic(path.join(this.dir, f), JSON.stringify(o, null, 1)); }
  state() { return { hasVault: !!this.vault, unlocked: !!this.key, user: this.vault?.user || '', hasSftpPassword: !!(this.key && this.local.sftpPassword), sftp: this.local.sftp || null, syncDir: this.local.syncDir || '', lastBackup:this.local.lastBackup||0,lastSync: this.local.lastSync || 0, dataDir: this.dir }; }
  need() { if (!this.key) throw new Error('Gesperrt'); }

  /* ---- Tresor ---- */
  _init(tresorId, user, master, pass) {
    if (this.vault || fs.existsSync(path.join(this.dir, 'data.db.enc'))) throw new Error('Es existiert bereits ein Tresor in diesem Datenordner.');
    if (!String(user || '').trim()) throw new Error('Bitte einen Namen angeben.');
    if (String(pass).length < 12) throw new Error('Die Passphrase braucht mindestens 12 Zeichen.');
    const salt = crypto.randomBytes(16);
    this.vault = { v: 1, tresorId, deviceId: uuid(), user: String(user).trim(), salt: salt.toString('base64'), wrapped: enc(kdf(pass, salt), master).toString('base64') };
    this._wj('vault.json', this.vault);
    this.key = master; this.db = new this.SQL.Database(); this.db.run(SCHEMA); this.persist();
  }
  create(user, pass) { this._init(uuid(), user, crypto.randomBytes(32), pass); }
  invite(invitePass) {
    this.need(); if (typeof invitePass !== 'string' || invitePass.length < 8) throw new Error('Das Einladungspasswort braucht mindestens 8 Zeichen.');
    const salt = crypto.randomBytes(16);
    return Buffer.from(JSON.stringify({ v: 1, type: 'wa-invite', tresorId: this.vault.tresorId, salt: salt.toString('base64'), wrapped: enc(kdf(invitePass, salt), this.key).toString('base64') }));
  }
  join(pkg, invitePass, user, pass) {
    let p; try { p = JSON.parse(pkg.toString('utf8')); if (p.type !== 'wa-invite') throw 0; } catch { throw new Error('Das ist keine gültige Einladungsdatei.'); }
    let master; try { master = dec(kdf(invitePass, Buffer.from(p.salt, 'base64')), Buffer.from(p.wrapped, 'base64')); } catch { throw new Error('Falsches Einladungspasswort.'); }
    this._init(p.tresorId, user, master, pass);
  }
  unlock(pass) {
    if (!this.vault) throw new Error('Kein Tresor vorhanden.');
    let master; try { master = dec(kdf(pass, Buffer.from(this.vault.salt, 'base64')), Buffer.from(this.vault.wrapped, 'base64')); } catch { throw new Error('Falsche Passphrase.'); }
    const f = path.join(this.dir, 'data.db.enc');
    if (!fs.existsSync(f)) throw new Error('Die verschlüsselte Datenbank fehlt. Bitte die Datensicherung prüfen.');
    this.db = new this.SQL.Database(dec(master, fs.readFileSync(f)));
    this.db.run(SCHEMA); this.key = master;
  }
  lock() { try { this.db?.close(); } catch {} this.db = null; this.key = null; }
  persist() { this._atomic(path.join(this.dir, 'data.db.enc'), enc(this.key, Buffer.from(this.db.export()))); }
  all(sql, p = []) { const st = this.db.prepare(sql); st.bind(p); const r = []; while (st.step()) r.push(st.getAsObject()); st.free(); return r; }
  run(sql, p = []) { this.db.run(sql, p); }
  me() { return this.vault.deviceId; }

  /* ---- Buchungen ---- */
  list() {
    this.need(); const f = {};
    for (const a of this.all('SELECT * FROM anhaenge WHERE deleted=0 ORDER BY updated_at')) (f[a.buchung_id] ??= []).push({ id: a.id, name: a.filename, mime: a.mime, size: a.groesse });
    return this.all('SELECT * FROM buchungen WHERE deleted=0 ORDER BY datum,updated_at').map(r => ({ id: r.id, datum: r.datum, typ: r.typ, betrag: r.betrag, ust: r.ust, konto: r.konto, posten: r.posten, beleg: r.beleg, wdh: r.wdh, serie: r.serie, auto: !!r.autogen, nachweis: r.nachweis, files: f[r.id] || [] }));
  }
  save(b) {
    const result = this._saveRow(b);
    this.persist();
    return result;
  }
  importRows(rows) {
    this.need();
    const original = this.db;
    this.db = new this.SQL.Database(original.export());
    const occurrences = new Map();
    let added = 0;
    try {
      for (const row of rows) {
        const key = JSON.stringify([row.datum,row.typ,row.betrag,row.posten,row.wdh,row.nachweis]);
        const count = (occurrences.get(key) || 0) + 1;
        occurrences.set(key, count);
        const id = 'excel-' + crypto.createHash('sha256').update(JSON.stringify([key,count])).digest('hex');
        if (this.all('SELECT id FROM buchungen WHERE id=?',[id]).length) continue;
        this._saveRow({...row, id});
        added++;
      }
      if (added) this.persist();
    } catch (error) {
      this.db.close();
      this.db = original;
      throw error;
    }
    original.close();
    return added;
  }
  _saveRow(b) {
    this.need();
    const betrag = Math.round(Number(b.betrag) * 100) / 100, ust = Number(b.ust);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.datum) || !Number.isFinite(Date.parse(b.datum + 'T00:00:00Z')) || new Date(b.datum + 'T00:00:00Z').toISOString().slice(0, 10) !== b.datum || !['E', 'A'].includes(b.typ) || !Number.isFinite(betrag) || !(betrag > 0) || ![0, 7, 19].includes(ust) || !/^\d{3,8}$/.test(String(b.konto)) || !String(b.posten || '').trim() || !['', 'monatlich', 'jährlich'].includes(b.wdh || ''))
      throw new Error('Ungültige Buchungsdaten.');
    if(b.id&&this.linked(b.id))throw Error('Zugeordnete Zahlung kann nicht überschrieben werden.');
    const id = b.id || uuid(), serie = b.wdh ? (b.serie || id) : null;
    this.run(`INSERT OR REPLACE INTO buchungen(${COLS.buchungen.join(',')}) VALUES(${COLS.buchungen.map(() => '?').join(',')})`,
      [id, b.datum, b.typ, betrag, ust, String(b.konto), String(b.posten).trim().slice(0, 120), String(b.beleg || '').slice(0, 60), b.wdh || '', serie, b.auto ? 1 : 0, String(b.nachweis || '').slice(0, 255), Date.now(), this.me(), 0]);
    this.audit('Buchung gespeichert',id+' · '+b.posten+' · '+betrag.toFixed(2)+' €');
    return { id, serie };
  }
  del(id) {
    this.need(); const t = Date.now();
    if(this.linked(id))throw Error('Zugeordnete Zahlung kann nicht gelöscht werden.');
    this.audit('Buchung gelöscht',id);
    this.run('UPDATE buchungen SET deleted=1,updated_at=?,updated_by=? WHERE id=?', [t, this.me(), id]);
    this.run('UPDATE anhaenge SET deleted=1,updated_at=?,updated_by=? WHERE buchung_id=?', [t, this.me(), id]);
    this.persist();
  }
  /* ---- Anhänge ---- */
  addFile(buchungId, name, mime, data) {
    this.need(); const buf = Buffer.from(data);
    if (!buf.length || buf.length > MAX_FILE) throw new Error('Datei leer oder größer als 25 MB.');
    if (!this.all('SELECT 1 FROM buchungen WHERE id=? AND deleted=0', [buchungId]).length) throw new Error('Buchung nicht gefunden.');
    const id = uuid(), nm = path.basename(String(name || 'datei')).replace(/[\x00-\x1f\\/]/g, '_').slice(0, 255) || 'datei';
    fs.writeFileSync(path.join(this.dir, 'files', id + '.bin'), enc(this.key, buf));
    this.run(`INSERT INTO anhaenge(${COLS.anhaenge.join(',')}) VALUES(?,?,?,?,?,?,?,0)`, [id, buchungId, nm, String(mime || '').slice(0, 100), buf.length, Date.now(), this.me()]);
    this.audit('Anhang hinzugefügt',nm);this.persist(); return { id, name: nm, mime: mime || '', size: buf.length };
  }
  getFile(id) {
    this.need(); const r = this.all('SELECT * FROM anhaenge WHERE id=? AND deleted=0', [id])[0]; if (!r) throw new Error('Anhang nicht gefunden.');
    const f = path.join(this.dir, 'files', id + '.bin');
    if (!fs.existsSync(f)) throw new Error('Die Datei ist auf diesem Gerät noch nicht vorhanden – bitte zuerst synchronisieren.');
    return { name: r.filename, mime: r.mime, data: dec(this.key, fs.readFileSync(f)) };
  }
  delFile(id) { this.need(); this.audit('Anhang gelöscht',id); this.run('UPDATE anhaenge SET deleted=1,updated_at=?,updated_by=? WHERE id=?', [Date.now(), this.me(), id]); this.persist(); }
  officeList(includeDeleted=false) {
    this.need();
    return this.all("SELECT k,v,updated_at FROM settings WHERE k LIKE 'office:%'").map(r=>({
      ...JSON.parse(r.v),id:r.k.slice(7),revision:r.updated_at
    })).filter(r=>includeDeleted||!r.deleted);
  }
  audit(action,subject) {
    const time=Date.now();
    this.run('INSERT INTO settings(k,v,updated_at,updated_by) VALUES(?,?,?,?)',
      ['audit:'+uuid(),JSON.stringify({time,user:this.vault.user,action,subject:String(subject||'')}),time,this.me()]);
  }
  businessRows(){
    this.need();
    return this.all("SELECT v FROM settings WHERE k LIKE 'biz:%' ORDER BY updated_at DESC").map(r=>JSON.parse(r.v));
  }
  linked(id){return this.businessRows().some(e=>e.type==='payment'&&e.bookingIds.includes(id))}
  business(a){
    this.need();
    if(a.type==='read')return {events:this.businessRows(),audit:this.all("SELECT v FROM settings WHERE k LIKE 'audit:%' ORDER BY updated_at DESC").map(r=>JSON.parse(r.v))};
    const original=this.db.export();
    try{
      const changed=businessOperation(this,a,core,dot,uuid);
      if(changed)this.persist();
      return changed;
    }catch(error){
      this.db.close();this.db=new this.SQL.Database(original);throw error;
    }
  }
  officeSave(a,generatedId) {
    this.need();
    const kind=a.kind;
    if (!['task','quote','invoice','customer','project','idea','service','catalogItem','invoiceTemplate'].includes(kind)) throw new Error('Unbekannter Eintrag.');
    const id=generatedId || a.id || uuid(), k='office:'+id;
    const prev=this.all('SELECT v,updated_at FROM settings WHERE k=?',[k])[0];
    if (a.id && (!prev || prev.updated_at!==a.revision)) throw new Error('Eintrag wurde geändert. Bitte schließen und erneut öffnen.');
    const old=prev && JSON.parse(prev.v);
    if (old && old.kind!==kind && !(old.kind==='service' && kind==='catalogItem' && a.action==='convertService')) throw new Error('Eintragstyp geändert.');
    let data;
    if(old?.deleted)throw new Error('Angebot wurde bereits gelöscht.');
    if(kind==='quote'&&a.action==='delete'&&this.businessRows().some(e=>e.type==='series'&&e.source===id))throw Error('Angenommene Angebote bleiben für die Abrechnung erhalten.');
    if(kind==='invoice'&&a.action==='paid'&&this.businessRows().some(e=>(e.type!=="notice"&&e.source===id)||e.parts?.some(p=>p.id===id)))throw Error('Bitte die Zahlungsübersicht verwenden.');
    if(a.action==='delete'){
      if(!['quote','service','catalogItem','invoiceTemplate'].includes(kind)||!old)throw new Error('Dieser Eintrag kann nicht gelöscht werden.');
      data={kind,number:old.number,deleted:true,...(kind==='catalogItem'?{sortOrder:Number.isSafeInteger(old.sortOrder)?old.sortOrder:0}:{})};
    } else if (['catalogItem','invoiceTemplate'].includes(kind)) {
      const title=String(a.title||'').trim();
      if(!title||title.length>500)throw Error('Bitte einen Namen mit höchstens 500 Zeichen eingeben.');
      if(kind==='catalogItem'){
        validatePositions({lines:[a.line]});
        const priceMode=a.priceMode??'fixed';
        if(!['fixed','from','range'].includes(priceMode)) throw Error('Ungültige Preisangabe.');
        if(priceMode==='range' && (!Number.isSafeInteger(a.maxCents) || a.maxCents<=a.line.cents || a.maxCents>9999999900))
          throw Error('Der Bis-Preis muss größer als der Von-Preis sein und darf 99.999.999 € nicht überschreiten.');
        data={kind,title,line:a.line,priceMode,...(priceMode==='range'?{maxCents:a.maxCents}:{}),sortOrder:Number.isSafeInteger(a.sortOrder)&&a.sortOrder>=0?a.sortOrder:0};
      }else{
        const invoice=this.officeList().find(record=>record.id===a.invoiceId&&record.kind==='invoice'&&record.final);
        if(!invoice)throw Error('Die ausgestellte Rechnung wurde nicht gefunden.');
        const {lines,discount,seller,taxId,smallBusiness}=invoice;
        validatePositions(invoice);
        data={kind,title,lines,discount,seller,taxId,smallBusiness};
      }
    } else if(kind==='service'){
      const title=String(a.title||'').trim();
      if(!title)throw new Error('Bitte eine Überschrift angeben.');
      const description=String(a.description||'').trim();
      if(title.length>180||description.length>4000)throw new Error('Überschrift oder Beschreibung ist zu lang.');
      const sortOrder=Number.isSafeInteger(a.sortOrder)&&a.sortOrder>=0?a.sortOrder:0;
      data={kind,title,description,sortOrder};
    } else if (kind==='customer' || kind==='project') {
      if (!String(a.title||'').trim()) throw new Error('Name fehlt.');
      data={kind,title:a.title.trim(),address:a.address||'',contact:a.contact||'',customerId:a.customerId||'',
        links:Array.isArray(a.links)?[...new Set(a.links.map(String))]:[]};
    } else if (kind==='idea'){
      if(!String(a.title||'').trim())throw Error('Ideentitel fehlt.');
      data={kind,title:a.title.trim(),cluster:String(a.cluster||'').trim(),notes:String(a.notes||'')};
    } else if (kind==='task') {
      if (!String(a.title||'').trim()) throw new Error('Aufgabentitel fehlt.');
      data={kind,projectId:a.projectId||'',title:a.title.trim(),owner:a.owner||'',notes:a.notes||'',due:a.due||'',done:!!a.done};
    } else if (old?.final) {
      if (kind==='quote' && a.action==='follow') data={...old,follow:a.follow||'',followDone:!!a.followDone};
      else if (a.action!=='paid' || kind!=='invoice') throw new Error('Dokument ist bereits ausgestellt.');
      else data={...old,paid:!!a.paid};
    } else {
      const source=a.action==='issue' ? old : a;
      if (!source || !source.seller?.trim() || !source.customer?.trim() || !source.date || !source.lines?.length)
        throw new Error('Absender, Kunde, Datum und mindestens eine Position sind erforderlich.');
      validatePositions(source);
      let number=old?.number;
      if (!number) {
        const prefix=(kind==='quote'?'AN':'RE')+'-'+source.date.slice(0,4)+'-'+this.me().split('-')[0].toUpperCase()+'-';
        const last=this.officeList(true).filter(x=>x.number?.startsWith(prefix)).reduce((n,x)=>Math.max(n,Number(x.number.slice(prefix.length))),0);
        number=prefix+String(last+1).padStart(4,'0');
      }
      data={kind,number,intro:source.intro||'',templateVersion:source.templateVersion||0,smallBusiness:!!source.smallBusiness,follow:source.follow||'',customerId:source.customerId||'',projectId:source.projectId||'',seller:source.seller,customer:source.customer,taxId:source.taxId||'',date:source.date,
        due:source.due||'',service:source.service||'',discount:source.discount||0,lines:source.lines,notes:source.notes||'',sourceNumber:source.sourceNumber||'',
        final:a.action==='issue',paid:false};
    }
    const revision=Math.max(Date.now(),(prev?.updated_at||0)+1);
    this.run('INSERT OR REPLACE INTO settings(k,v,updated_at,updated_by) VALUES(?,?,?,?)',[k,JSON.stringify(data),revision,this.me()]);
    this.audit((generatedId?'Automatisch erstellt':a.action|| (old?'Bearbeitet':'Erstellt'))+' · '+kind,data.number||data.title||id);
    if(!generatedId)this.persist();
    return {...data,id,revision};
  }
  /* ---- Einstellungen (gemeinsam) ---- */
  cfgGet() { this.need(); const r = this.all("SELECT v FROM settings WHERE k='cfg'")[0]; try { return r ? JSON.parse(r.v) : {}; } catch { return {}; } }
  cfgSet(o) { this.need();this.audit('Einstellungen geändert',Object.keys(o).join(', ')); this.run("INSERT OR REPLACE INTO settings(k,v,updated_at,updated_by) VALUES('cfg',?,?,?)", [JSON.stringify(o), Date.now(), this.me()]); this.persist(); }

  /* ---- Abgleich über gemeinsamen Ordner ---- */
  setSyncDir(d) { this.local.syncDir = d; this._wj('local.json', this.local); }
  _merge(t, rows, st) {
    const pk = PK[t], cols = COLS[t];
    for (const r of rows || []) {
      if (!r || r[pk] == null) continue;
      const l = this.all(`SELECT * FROM ${t} WHERE ${pk}=?`, [r[pk]])[0];
      let newer = !l || r.updated_at > l.updated_at || (r.updated_at === l.updated_at && String(r.updated_by) > String(l.updated_by));
      // Zwei Geräte können denselben Monats- oder Schulentwurf offline erzeugen.
      if(l&&t==='settings'&&/^office:(month|school|initial)-/.test(r.k)){
        const current=JSON.parse(l.v),incoming=JSON.parse(r.v);
        if(!!current.final!==!!incoming.final)newer=!!incoming.final;
        else if(current.final&&incoming.final&&current.number!==incoming.number){
          st.fehler.push('Doppelt ausgestellt: '+current.number+' / '+incoming.number+' – bitte manuell prüfen.');
          continue;
        }
      }
      if (!newer) continue;
      this.run(`INSERT OR REPLACE INTO ${t}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, cols.map(c => r[c] ?? null));
      if (t === 'buchungen') { if (!l && !r.deleted) st.neu++; else if (l && r.deleted && !l.deleted) st.geloescht++; else if (l && !r.deleted) st.geaendert++; }
    }
  }
  verifyEncrypted(bytes) { this.need(); dec(this.key, bytes); }
  backup(stage){
    this.need();
    const name='backup-'+Date.now()+'-'+uuid()+'.wabak';
    // The existing passphrase-wrapped key is needed to recover a lost device.
    const {salt,wrapped}=this.vault;
    const bundle={v:1,salt,wrapped,meta:enc(this.key,Buffer.from(JSON.stringify(this.vault))).toString('base64'),
      database:fs.readFileSync(path.join(this.dir,'data.db.enc')).toString('base64')};
    for(const {id} of this.all('SELECT id FROM anhaenge WHERE deleted=0')){
      if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Ungültige Anhang-ID.');
      const file=path.join(this.dir,'files',id+'.bin');
      if(!fs.existsSync(file))throw Error('Sicherung unvollständig. Anhang fehlt.');
      this.verifyEncrypted(fs.readFileSync(file));
    }
    fs.writeFileSync(path.join(stage,name),Buffer.from(JSON.stringify(bundle)));
    return name;
  }
  markSynced(backup=false) { if(backup)this.local.lastBackup=Date.now(); this.local.lastSync = Date.now(); this._wj('local.json',this.local); }
  _credentialScope(config) {
    return JSON.stringify(['sftp-password-v1',this.me(),config?.host,config?.port,config?.user,config?.auth]);
  }
  _saveLocal(next) { this._wj('local.json',next); this.local=next; }
  setSftp(config) {
    this.need();
    const next={...this.local,sftp:config};
    if (this._credentialScope(config)!==this._credentialScope(this.local.sftp)) delete next.sftpPassword;
    this._saveLocal(next);
  }
  forgetSftpPassword() {
    this.need();
    const next={...this.local};
    delete next.sftpPassword;
    this._saveLocal(next);
  }
  _credentialKey() {
    this.need();
    if (this.local.sftp?.auth!=='password') throw new Error('Passwortanmeldung ist nicht aktiv.');
    return crypto.createHmac('sha256',this.key).update(this._credentialScope(this.local.sftp)).digest();
  }
  rememberSftpPassword(password) {
    const encrypted=enc(this._credentialKey(),Buffer.from(password,'utf8')).toString('base64');
    this._saveLocal({...this.local,sftpPassword:encrypted});
  }
  savedSftpPassword() {
    const key=this._credentialKey();
    try { return dec(key,Buffer.from(this.local.sftpPassword,'base64')).toString('utf8'); }
    catch { throw new Error('Gespeichertes Passwort unlesbar. In den SFTP-Einstellungen löschen und erneut eingeben.'); }
  }
  sync(dir = this.local.syncDir, record = true) {
    this.need();
    if (!dir || !fs.existsSync(dir)) throw new Error('Der Sync-Ordner ist nicht erreichbar. Bitte in den Einstellungen wählen.');
    const fdir = path.join(dir, 'files'); fs.mkdirSync(fdir, { recursive: true });
    const tid = this.vault.tresorId, mine = `${tid}.${this.me()}.wsync`;
    const st = { neu: 0, geaendert: 0, geloescht: 0, dateienHoch: 0, dateienRunter: 0, quellen: [], fehler: [] };
    for (const f of fs.readdirSync(dir)) {
      if (!f.startsWith(tid + '.') || !f.endsWith('.wsync') || f === mine) continue;
      let snap; try { snap = JSON.parse(dec(this.key, fs.readFileSync(path.join(dir, f))).toString('utf8')); } catch { st.fehler.push(f + ' (nicht lesbar)'); continue; }
      this._merge('buchungen', snap.buchungen, st); this._merge('anhaenge', snap.anhaenge, st); this._merge('settings', snap.settings, st);
      st.quellen.push(snap.user || f);
    }
    for (const a of this.all('SELECT id FROM anhaenge WHERE deleted=0')) {
      const l = path.join(this.dir, 'files', a.id + '.bin'), r = path.join(fdir, a.id + '.bin');
      if (fs.existsSync(l) && !fs.existsSync(r)) { fs.copyFileSync(l, r); st.dateienHoch++; }
      else if (!fs.existsSync(l) && fs.existsSync(r)) { fs.copyFileSync(r, l); st.dateienRunter++; }
    }
    const snap = { v: 1, tresorId: tid, deviceId: this.me(), user: this.vault.user, created: Date.now(),
      buchungen: this.all('SELECT * FROM buchungen'), anhaenge: this.all('SELECT * FROM anhaenge'), settings: this.all('SELECT * FROM settings') };
    this._atomic(path.join(dir, mine), enc(this.key, Buffer.from(JSON.stringify(snap))));
    this.persist(); if (record) this.markSynced();
    return st;
  }
}
module.exports = { Store };
