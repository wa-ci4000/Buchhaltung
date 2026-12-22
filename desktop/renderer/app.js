'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const DEF={firma:'WA-Ci GbR',skr:'03',berater:'',mandant:'',len:4,bank:'1200',klein:'auto',beginn:'',bu:false};
const ACC={
'03':{E:[['8400','Erlöse 19 % USt'],['8300','Erlöse 7 % USt'],['8195','Erlöse Kleinunternehmer § 19 UStG'],['8200','Erlöse (ohne USt)'],['8100','Steuerfreie Umsätze']],
 A:[['4980','Sonstiger Betriebsbedarf'],['4930','Bürobedarf'],['4910','Porto'],['4920','Telefon'],['4210','Miete'],['4360','Versicherungen'],['4530','Kfz-Betriebskosten'],['4610','Werbekosten'],['4670','Reisekosten Unternehmer'],['4806','Wartung Hard-/Software'],['4950','Rechts- und Beratungskosten'],['4955','Buchführungskosten'],['4970','Nebenkosten des Geldverkehrs'],['4900','Sonstige betriebliche Aufwendungen'],['3400','Wareneingang 19 % VSt']]},
'04':{E:[['4400','Erlöse 19 % USt'],['4300','Erlöse 7 % USt'],['4200','Erlöse (ohne USt)'],['4120','Steuerfreie Umsätze']],
 A:[['6300','Sonstige betriebliche Aufwendungen'],['6815','Bürobedarf'],['6800','Porto'],['6805','Telefon'],['6310','Miete'],['6400','Versicherungen'],['6530','Kfz-Betriebskosten'],['6600','Werbekosten'],['6670','Reisekosten Unternehmer'],['6495','Wartung Hard-/Software'],['6825','Rechts- und Beratungskosten'],['6830','Buchführungskosten'],['6855','Nebenkosten des Geldverkehrs'],['5400','Wareneingang 19 % VSt']]}};
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
let ST={},S={cfg:{...DEF},b:[]},jahr=new Date().getFullYear(),idle;
const eur=n=>(n||0).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const net=b=>b.betrag/(1+(b.ust||0)/100);
/* Kleinunternehmerregelung § 19 UStG (ab 2025): Vorjahr <= 25.000 € netto UND laufendes Jahr <= 100.000 € netto;
   im Gründungsjahr gilt 25.000 €. Der Umsatz, der die Grenze überschreitet, ist bereits steuerpflichtig. */
const LIM_V=25000,LIM_L=100000;
const umsatzJahr=(y,ex,bis)=>S.b.filter(b=>b.typ==='E'&&b.datum.startsWith(String(y))&&b.id!=ex&&(!bis||b.datum<=bis)).reduce((s,b)=>s+net(b),0);
function kuInfo(y,datum,ex,add){
 const m=S.cfg.klein||'auto',vor=umsatzJahr(y-1),lauf=umsatzJahr(y,ex,datum)+(add||0),gr=String(S.cfg.beginn)===String(y),lim=gr?LIM_V:LIM_L;
 let ku,grund;
 if(m==='ja'){ku=true;grund='manuell festgelegt'}
 else if(m==='nein'){ku=false;grund='Regelbesteuerung (Verzicht/manuell)'}
 else if(!gr&&vor>LIM_V){ku=false;grund='Vorjahresumsatz '+eur(vor)+' über 25.000 €'}
 else if(lauf>lim){ku=false;grund='Umsatz '+eur(lauf)+' über '+eur(lim)}
 else{ku=true;grund='automatisch'}
 return{ku,grund,vor,lauf,lim,gr,m}}
const dt=s=>s.split('-').reverse().join('.');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const accName=(k,t)=>((ACC[S.cfg.skr][t]||[]).find(a=>a[0]===k)||[,''])[1];
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(tt);tt=setTimeout(()=>t.style.display='none',4000)}

/* ---------- Start / Sperre / Daten (Electron: alles Kryptografische läuft im Hauptprozess) ---------- */
const TE=new TextEncoder();
function screen(html){$('#menuToggle').hidden=true;if($('#sideMenu').open)$('#sideMenu').close();$('#lock').innerHTML=`<div class="card lk">${html}<p><button class="btn" id="vaultLocked">Tresor wechseln / Werkseinstellungen</button></p></div>`;$('#lock').hidden=false;$('#app').hidden=true;$('#vaultLocked').onclick=manageVault}
function showStart(mode){
 const join=mode==='join';
 screen(`<h2 style="margin-top:0">Willkommen</h2><div class="bar" style="margin-bottom:6px"><button class="btn ${join?'':'p'}" id="m1">Neuer Tresor</button><button class="btn ${join?'p':''}" id="m2">Einladung importieren</button></div>`
 +(join?`<p class="note">Wähle gleich die Einladungsdatei (.wainvite) deines Partners und gib das Einladungspasswort ein, das du von ihm erhalten hast.</p><label>Dein Name</label><input id="s_u"><label>Einladungspasswort</label><input id="s_ip" type="password">`
 :`<p class="note">Lege einen neuen verschlüsselten Tresor an. Die Passphrase kann nicht zurückgesetzt werden – geht sie verloren, sind die Daten unlesbar.</p><label>Dein Name</label><input id="s_u">`)
 +`<label>Eigene Passphrase (mind. 12 Zeichen)</label><input id="k1" type="password"><label>Wiederholen</label><input id="k2" type="password"><div class="err" id="ke"></div><button class="btn p" id="kb">${join?'Einladung wählen und beitreten':'Tresor anlegen'}</button>`);
 $('#m1').onclick=()=>showStart('new');$('#m2').onclick=()=>showStart('join');
 $('#kb').onclick=async()=>{const btn=$('#kb'),p=$('#k1').value;btn.disabled=true;
  try{if(p!==$('#k2').value)throw new Error('Die Eingaben stimmen nicht überein.');
   if(join){const r=await wa.join({user:$('#s_u').value,invitePass:$('#s_ip').value,pass:p});if(r&&r.canceled){btn.disabled=false;return}}
   else await wa.create({user:$('#s_u').value,pass:p});
   await begin(join)}catch(e){$('#ke').textContent=e.message;btn.disabled=false}}}
function showUnlock(user){
 screen(`<h2 style="margin-top:0">Tresor entsperren</h2><p class="note">Angemeldet als ${esc(user)}</p><label>Passphrase</label><input id="k1" type="password" autocomplete="off"><div class="err" id="ke"></div><button class="btn p" id="kb">Entsperren</button>`);
 const go=async()=>{$('#kb').disabled=true;try{await wa.unlock({pass:$('#k1').value});await begin(false)}catch(e){$('#ke').textContent=e.message;$('#kb').disabled=false}};
 $('#kb').onclick=go;$('#k1').onkeydown=e=>{if(e.key==='Enter')go()};$('#k1').focus()}
async function loadAll(){
 await businessOS.load();
 const[b,c,st,records]=await Promise.all([wa.list(),wa.cfgGet(),wa.state(),wa.officeList()]);
 office.load(records);
 S.b=b;S.cfg={...DEF,...c};if(typeof S.cfg.klein==='boolean')S.cfg.klein=S.cfg.klein?'ja':'auto';ST=st}
async function begin(first){await loadAll();start();if(first){toast('Wähle den Sync-Ordner und klicke auf „Synchronisieren“, um die Daten deines Partners zu holen.')}}
function start(){$('#lock').hidden=true;$('#app').hidden=false;arm();$('#menuToggle').hidden=false;tab('buch');scheduleSync();businessOS.start()}
async function saveB(b){const{files,...x}=b;const r=await savedChange(wa.save({...x,id:b.id||''}));b.id=r.id;b.serie=r.serie;return b}
async function lockNow(){businessOS.clear();office.clear();if ($('#sfPrompt').open) $('#sfPrompt').close('cancel');clearTimeout(idle);try{await wa.lock()}catch(_){}S.b=[];showUnlock(ST.user)}
function arm(){clearTimeout(idle);idle=setTimeout(lockNow,15*60*1000)}
['click','keydown','mousemove'].forEach(ev=>addEventListener(ev,()=>{if(!$('#app').hidden)arm()},{passive:true}));

/* ---------- Synchronisieren ---------- */
function pendingKey(){return ST.dataDir?.includes('/profiles/') || ST.dataDir?.includes('\\profiles\\') ? 'wa-ci.pending-sync:'+ST.dataDir : 'wa-ci.pending-sync'}
let autoTimer,changeVersion=0,retryDelay=5000;
function scheduleSync(delay=700){
 clearTimeout(autoTimer);
 if(localStorage.getItem(pendingKey()) && !$('#app').hidden && (ST.sftp||ST.syncDir))
   autoTimer=setTimeout(()=>doSync(true),delay);
}
async function savedChange(operation){
 const result=await operation;
 changeVersion++;
 localStorage.setItem(pendingKey(),'1');
 retryDelay=5000;scheduleSync();
 return result;
}
window.addEventListener('online',()=>scheduleSync());
async function doSync(automatic=false){
 const btns=[$('#syncb'),$('#syncb2')];
 if(btns[0].disabled || (automatic===true && ($('#app').hidden||!localStorage.getItem(pendingKey())||!(ST.sftp||ST.syncDir))))return;
 clearTimeout(autoTimer);
 const version=changeVersion;
 let retry=false,completed=false;
 const labels=btns.map(b=>b.textContent);
 btns.forEach(b=>{b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='Synchronisiere …'});
 try{
  if(!ST.sftp && !ST.syncDir){ST=await wa.chooseSyncDir();if(!ST.syncDir){render();return}}

  let request={};
  if(ST.sftp?.auth==='password' && !ST.hasSftpPassword){
    const dlg=$('#sfPrompt'), input=$('#sfPassword');
    $('#sfTarget').textContent=ST.sftp.user+'@'+ST.sftp.host+':'+ST.sftp.port;
    input.value=''; $('#sfRemember').checked=false; dlg.returnValue='';
    const closed=new Promise(resolve=>dlg.addEventListener('close',resolve,{once:true}));
    dlg.showModal(); await closed;
    if(dlg.returnValue!=='ok'){input.value='';return}
    request.remember=$('#sfRemember').checked;request.password=input.value;input.value='';
  }
  const pending=wa.sync(request);delete request.password;
  const r=await pending;
  if(!r.fehler.length && version===changeVersion)localStorage.removeItem(pendingKey());
  completed=true;
  if($('#app').hidden)return;
  await loadAll();render();
  let m=`Abgleich ${new Date().toLocaleString('de-DE')}: `+(r.quellen.length?`Daten von ${r.quellen.join(', ')} verarbeitet – ${r.neu} neue, ${r.geaendert} geänderte, ${r.geloescht} gelöschte Buchung(en); Anhänge: ${r.dateienRunter} geholt, ${r.dateienHoch} bereitgestellt.`:`Im Ordner liegen noch keine Daten eines anderen Benutzers. Deine Daten wurden bereitgestellt (${r.dateienHoch} Anhänge).`);
  if(r.fehler.length)m+=' Nicht lesbar: '+r.fehler.join(', ')+' (anderer Tresor oder beschädigt).';
  $('#syncres').textContent=m;toast(r.quellen.length?`Synchronisiert: ${r.neu} neu, ${r.geaendert} geändert, ${r.geloescht} gelöscht`:'Deine Daten wurden bereitgestellt');
 }catch(e){retry=true;$('#syncres').textContent='Abgleich fehlgeschlagen: '+e.message;toast(e.message)}
 finally{
  if(version!==changeVersion)scheduleSync();
  else if(retry && !(ST.sftp?.auth==='password'&&!ST.hasSftpPassword)){scheduleSync(retryDelay);retryDelay=Math.min(300000,retryDelay*2)}
  else if(completed)retryDelay=5000;
  btns.forEach((b,i)=>{b.disabled=false;b.removeAttribute('aria-busy');b.textContent=labels[i]})}}
$('#syncb').onclick=doSync;$('#syncb2').onclick=doSync;
$('#chdir').onclick=async()=>{try{ST=await wa.chooseSyncDir();render();scheduleSync()}catch(e){toast(e.message)}};
$('#invb').onclick=async()=>{try{if(await wa.invite({invitePass:$('#invpw').value}))toast('Einladung gespeichert. Gib das Passwort getrennt weiter.')}catch(e){toast(e.message)}};
$('#opendir').onclick=()=>wa.openDataDir();
// Cross-platform updater UI (v2: Fortschrittsanimation, neueste Version, Zeitüberwachung)
(function(){
const b=$('#updateCheck'),s=$('#updateStatus'),v=$('#updateVersion'),L=$('#updateLatest'),busy=$('#updateBusy'),bar=$('#updateBar');if(!b||!s||!v)return;
let watch=0,installed='';
const setBusy=(on,pct)=>{if(busy){busy.hidden=!on;busy.setAttribute('aria-hidden',on?'false':'true');}b.disabled=on;b.classList.toggle('busy',on);if(bar){const det=typeof pct==='number';bar.classList.toggle('det',det);bar.style.setProperty('--p',(det?pct:0)+'%');}};
const latest=(ver,tag)=>{if(L)L.textContent='Neueste verfügbare Version: '+(ver||'unbekannt')+(tag?' ('+tag+')':'');};
const finish=(text,cls)=>{clearTimeout(watch);setBusy(false);s.textContent=text;s.dataset.state=cls||'';};
const show=i=>{if(!i)return;const ver=i.version?' '+i.version:'';
 switch(i.state){
  case 'checking':
   setBusy(true);s.dataset.state='busy';s.textContent='Suche nach einer neuen Version …';clearTimeout(watch);
   watch=setTimeout(()=>finish('Keine Antwort vom Update-Server. Bitte Internetverbindung prüfen und erneut versuchen.','error'),60000);return;
  case 'available':
   clearTimeout(watch);setBusy(true);s.dataset.state='busy';latest(i.version,'neu');s.textContent='Version'+ver+' gefunden. Download startet …';return;
  case 'downloading':
   clearTimeout(watch);setBusy(true,i.percent||0);s.dataset.state='busy';s.textContent='Update wird geladen: '+(i.percent||0)+' %';return;
  case 'downloaded':
   latest(i.version,'neu');finish('Update'+ver+' geladen. Bitte die Installationsabfrage bestätigen.','ok');return;
  case 'ready':
   latest(i.version,'neu');finish('Update'+ver+' wird beim nächsten Beenden installiert.','ok');return;
  case 'current':
   latest(i.version,'aktuell');finish('Du verwendest bereits die aktuelle Version'+(installed?' '+installed:ver)+'.','ok');return;
  case 'development':finish('Updateprüfung im Entwicklungsmodus nicht verfügbar.');return;
  case 'mac-signing-required':finish('macOS benötigt eine Apple-Developer-ID-Signatur, bevor automatische Updates installiert werden können.');return;
  case 'portable':finish('Portable Windows-Version: bitte den Installer verwenden.');return;
  case 'error':finish('Update fehlgeschlagen: '+(i.message||'Unbekannter Fehler.'),'error');return;
  default:finish(i.message||('Update: '+i.state));
 }};
if(typeof wa.onUpdateStatus==='function')wa.onUpdateStatus(show);
wa.getAppVersion().then(x=>{installed=x;v.textContent='Installierte Version: '+x;}).catch(()=>{});
b.addEventListener('click',async()=>{show({state:'checking'});try{const r=await wa.checkForUpdates();if(r&&r.state&&r.state!=='checking')show(r);}catch(e){show({state:'error',message:e&&e.message});}});
})();

/* ---------- Navigation / Render ---------- */
function tab(t){if(t!=='clients' && $('#clients > #masterEditor[open]'))$('#masterEditor').close();$$('section').forEach(s=>s.classList.toggle('on',s.id===t));$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));render()}
$('#menuToggle').onclick=()=>$('#sideMenu').showModal();
$('#menuClose').onclick=()=>$('#sideMenu').close();
$('#sideMenu').onclick=e=>{if(e.target===$('#sideMenu') && e.clientX>$('#sideMenu').getBoundingClientRect().right)$('#sideMenu').close()};
$('#nav').onclick=e=>{if(e.target.dataset.t){tab(e.target.dataset.t);$('#sideMenu').close()}};
const years=()=>{const y=new Set([new Date().getFullYear(),jahr]);S.b.forEach(b=>y.add(+b.datum.slice(0,4)));return [...y].sort()};
function render(){
 if($('#app').hidden)return;
 $('#ttl').textContent=S.cfg.firma;
 $('#jahr').innerHTML=years().map(y=>`<option ${y===jahr?'selected':''}>${y}</option>`).join('');
 let E=0,A=0;S.b.forEach(b=>{if(b.datum.startsWith(String(jahr)))b.typ==='E'?E+=net(b):A+=net(b)});
 $('#lU').textContent='Umsatz '+jahr;$('#lA').textContent='Ausgaben '+jahr;$('#lG').textContent='Gewinn '+jahr;
 $('#hU').textContent=eur(E);$('#hA').textContent=eur(A);$('#hG').textContent=eur(E-A);$('#hG').className=E-A<0?'aus':'';
 office.render();listR();ausR();
 if($('#von').dataset.j!=jahr){$('#von').value=jahr+'-01-01';$('#bis').value=jahr+'-12-31';$('#von').dataset.j=jahr}
 $$('[data-k]').forEach(i=>{const v=S.cfg[i.dataset.k];if(i.type==='checkbox')i.checked=!!v;else i.value=v});
 $('#stat').innerHTML=`<p>Datenbank: <b class="ok">verschlüsselt</b> (SQLite in AES-256-GCM-Datei, Schlüssel per scrypt geschützt)</p><p>Angemeldet als: <b>${esc(ST.user)}</b></p><p class="note">Datenordner: ${esc(ST.dataDir)}</p>`;
 $('#sfForget').hidden=!ST.hasSftpPassword;$('#syncdir').textContent=ST.sftp ? ST.sftp.user+'@'+ST.sftp.host+':'+ST.sftp.port+' / '+ST.sftp.folder : ST.syncDir||'noch nicht gewählt';$('#chdir').hidden=!!ST.sftp;$('#lastsync').textContent=ST.lastSync?new Date(ST.lastSync).toLocaleString('de-DE'):'noch nie';
 $('#syncb').title=ST.lastSync?'Letzter Abgleich: '+new Date(ST.lastSync).toLocaleString('de-DE'):'Noch nie synchronisiert'}
$('#jahr').onchange=e=>{jahr=+e.target.value;render()};
$('#sperr').onclick=lockNow;

/* ---------- Buchungsliste ---------- */
function filt(){const q=$('#q').value.toLowerCase(),t=$('#ft').value;return S.b.filter(b=>b.datum.startsWith(String(jahr))&&(!t||b.typ===t)&&(!q||(b.posten+' '+b.beleg+' '+b.nachweis).toLowerCase().includes(q))).sort((a,b)=>a.datum<b.datum?1:-1)}
function listR(){
 const L=filt();let e=0,a=0;
 $('#tb').innerHTML=L.length?L.map(b=>{b.typ==='E'?e+=b.betrag:a+=b.betrag;
  return `<tr><td class="nw">${dt(b.datum)}</td><td>${esc(b.posten)}${b.auto?' <span class="tag">auto</span>':''}${b.beleg?`<div class="note">Beleg ${esc(b.beleg)}</div>`:''}</td><td class="mu" title="${esc(accName(b.konto,b.typ))}">${esc(b.konto)}</td><td class="r ein">${b.typ==='E'?eur(b.betrag):''}</td><td class="r aus">${b.typ==='A'?eur(b.betrag):''}</td><td>${esc(b.wdh)}</td><td>${esc(b.nachweis)}<div class="files">${b.files.map(f=>`<a href="#" data-f="${f.id}">📎 ${esc(f.name)}</a>`).join('')}</div></td><td class="nw"><button class="btn" data-e="${b.id}">Bearbeiten</button><button class="btn" data-d="${b.id}">Löschen</button></td></tr>`}).join('')
  :`<tr><td colspan="8" class="empty">Noch keine Buchungen für ${jahr}.</td></tr>`;
 $('#tf').innerHTML=L.length?`<tr><th colspan="3">Summe (brutto)</th><th class="r ein">${eur(e)}</th><th class="r aus">${eur(a)}</th><th colspan="3"></th></tr>`:''}
['q','ft'].forEach(i=>$('#'+i).oninput=listR);
async function getFile(id){try{await wa.exportFile({id})}catch(e){toast(e.message)}}
$('#tb').onclick=async e=>{const t=e.target;
 if(t.dataset.f){e.preventDefault();getFile(t.dataset.f)}
 if(t.dataset.e)openD(S.b.find(b=>b.id==t.dataset.e));
 if(t.dataset.d&&confirm('Buchung inklusive Anhängen löschen?')){try{await savedChange(wa.del({id:t.dataset.d}));S.b=S.b.filter(b=>b.id!=t.dataset.d);render()}catch(x){toast(x.message)}}};

/* ---------- Dialog ---------- */
function defKonto(typ,ust,ku){const s=S.cfg.skr==='04';
 if(typ==='A')return s?'6300':'4980';
 if(ku)return s?'4200':'8195';
 return ust===19?(s?'4400':'8400'):ust===7?(s?'4300':'8300'):(s?'4200':'8200')}
function oldFiles(b){$('#d_old').innerHTML=b&&b.files.length?`<label style="margin-top:10px">Vorhandene Anhänge</label>`+b.files.map(f=>`<div class="fl"><a href="#" data-f="${f.id}">📎 ${esc(f.name)}</a><button class="btn" data-fd="${f.id}">Entfernen</button></div>`).join(''):''}
$('#d_old').onclick=async e=>{const t=e.target;
 if(t.dataset.f){e.preventDefault();getFile(t.dataset.f)}
 if(t.dataset.fd&&confirm('Anhang löschen?')){const b=S.b.find(x=>x.id==$('#d_id').value);try{await savedChange(wa.delFile({id:t.dataset.fd}));b.files=b.files.filter(f=>f.id!=t.dataset.fd);oldFiles(b);listR()}catch(x){toast(x.message)}}};
function openD(b){
 receiptReader.reset();
 $('#dt').textContent=b?'Buchung bearbeiten':'Neue Buchung';$('#d_err').textContent='';$('#d_files').value='';
 const x=b||{id:'',datum:booking.localDate(),typ:'E',betrag:'',ust:19,konto:'',posten:'',beleg:'',wdh:'',nachweis:''};
 $('#d_id').value=x.id;$('#d_datum').value=x.datum;$('#d_typ').value=x.typ;$('#d_betrag').value=x.betrag;$('#d_ust').value=x.ust;$('#d_posten').value=x.posten;$('#d_beleg').value=x.beleg||'';$('#d_wdh').value=x.wdh||'';$('#d_nachweis').value=x.nachweis||'';
 oldFiles(b);ustUpdate();$('#dlg').showModal()}
function ustUpdate(){const d=$('#d_datum').value;if(!d)return;const t=$('#d_typ').value,bt=booking.amount($('#d_betrag').value)||0;
 const k=kuInfo(+d.slice(0,4),d,$('#d_id').value,t==='E'?bt:0),sel=$('#d_ust');
 if(k.ku){sel.value='0';sel.disabled=true}else{if(sel.disabled&&sel.value==='0')sel.value='19';sel.disabled=false}
 $('#d_hint').textContent=k.ku?`Kleinunternehmer: keine Umsatzsteuer (${k.grund}). Umsatz ${d.slice(0,4)} inkl. dieser Buchung: ${eur(k.lauf)} von ${eur(k.lim)}.`:`Regelbesteuert: ${k.grund}.`}
['d_datum','d_typ','d_betrag'].forEach(i=>$('#'+i).oninput=ustUpdate);
$('#neu').onclick=()=>openD();$('#d_c').onclick=()=>$('#dlg').close();
$('#d_s').onclick=async()=>{
 const old=S.b.find(b=>b.id==$('#d_id').value)||{files:[]};
 const b={...old,datum:$('#d_datum').value,typ:$('#d_typ').value,betrag:booking.amount($('#d_betrag').value),ust:0,posten:$('#d_posten').value.trim(),beleg:$('#d_beleg').value.trim(),wdh:$('#d_wdh').value,nachweis:$('#d_nachweis').value.trim()};
 const fs=[...$('#d_files').files];
 const er=!b.datum?'Bitte ein Datum angeben.':!(b.betrag>0)?'Bitte einen Betrag größer 0 angeben.':!b.posten?'Bitte einen Posten angeben.':fs.some(f=>f.size>25e6-100)?'Eine Datei ist größer als 25 MB.':'';
 if(er){$('#d_err').textContent=er;return}
 const ki=kuInfo(+b.datum.slice(0,4),b.datum,$('#d_id').value,b.typ==='E'?b.betrag:0);
 b.ust=ki.ku?0:+$('#d_ust').value;
 b.konto=old.konto&&old.typ===b.typ&&old.ust===b.ust?old.konto:defKonto(b.typ,b.ust,ki.ku);
 if(!b.wdh)b.serie=null;
 const btn=$('#d_s');btn.disabled=true;
 try{
  await saveB(b);
  $('#d_id').value=b.id;
  b.files=[...(b.files||[])];
  S.b=S.b.filter(x=>x.id!==b.id);S.b.push(b);
  $('#d_files').value='';
  if(typeof receiptCamera!=='undefined')receiptCamera.reset();
  for(const [i,f] of fs.entries()){btn.textContent=`Anhang ${i+1}/${fs.length} …`;
   b.files.push(await savedChange(wa.addFile({buchungId:b.id,name:f.name,mime:f.type||'',data:new Uint8Array(await f.arrayBuffer())})))}
  jahr=+b.datum.slice(0,4);$('#dlg').close();render();
 }catch(e){if(S.b.includes(b)){oldFiles(b);render();$('#d_err').textContent='Buchung gespeichert. Fehlende Anhänge bitte erneut auswählen. '+e.message}else $('#d_err').textContent=e.message}
 finally{btn.disabled=false;btn.textContent='Speichern'}};

/* ---------- Wiederkehrende Buchungen ---------- */
$('#fort').onclick=async()=>{
 if($('#fort').disabled)return;$('#fort').disabled=true;
 const today=booking.localDate(),last={};let n=0;
 S.b.forEach(b=>{if(b.wdh&&b.serie&&(!last[b.serie]||b.datum>last[b.serie].datum))last[b.serie]=b});
 try{for(const b of Object.values(last))for(let k=1;k<500;k++){const d=booking.nextDate(S.b.find(x=>x.id===b.serie)?.datum||b.datum,b.datum,b.wdh,k);if(d>today)break;if(S.b.some(x=>x.id===b.serie+'_'+d))continue;
   const c={...b,id:b.serie+'_'+d,datum:d,auto:true,beleg:'',nachweis:'',files:[]};const ki=kuInfo(+d.slice(0,4),d,'',b.typ==='E'?b.betrag:0);c.ust=ki.ku?0:(b.ust??19);c.konto=c.ust===b.ust&&b.konto?b.konto:defKonto(c.typ,c.ust,ki.ku);await saveB(c);S.b.push(c);n++}}
 catch(e){render();toast(e.message);return}
 finally{$('#fort').disabled=false}
 render();toast(n?`${n} wiederkehrende Buchung(en) erzeugt`:'Keine fälligen wiederkehrenden Buchungen')};

/* ---------- Auswertung ---------- */
function ausR(){
 const L=S.b.filter(b=>b.datum.startsWith(String(jahr)));
 const m=MON.map(()=>({e:0,a:0})),K2={};let ue=0,va=0;
 L.forEach(b=>{const n=net(b),i=+b.datum.slice(5,7)-1;m[i][b.typ==='E'?'e':'a']+=n;const k=b.typ+b.konto;K2[k]=K2[k]||{t:b.typ,k:b.konto,s:0};K2[k].s+=n;if(b.typ==='E')ue+=b.betrag-n;else va+=b.betrag-n});
 const E=m.reduce((s,x)=>s+x.e,0),A=m.reduce((s,x)=>s+x.a,0),mx=Math.max(1,...m.map(x=>Math.max(x.e,x.a)));
 $('#kpis').innerHTML=`<div class="card kpi"><span>Umsatz ${jahr}</span><b class="ein">${eur(E)}</b></div><div class="card kpi"><span>Ausgaben ${jahr}</span><b class="aus">${eur(A)}</b></div><div class="card kpi"><span>Gewinn ${jahr}</span><b>${eur(E-A)}</b></div><div class="card kpi"><span>Buchungen</span><b>${L.length}</b></div>`;
 $('#mon').innerHTML=m.map((x,i)=>`<tr><td>${MON[i]}</td><td class="r ein">${eur(x.e)}</td><td class="r aus">${eur(x.a)}</td><td class="r">${eur(x.e-x.a)}</td><td><div class="mb" style="width:${Math.round(Math.abs(x.e-x.a)/mx*100)}%;${x.e-x.a<0?'background:var(--aus)':''}"></div></td></tr>`).join('');
 const ks=Object.values(K2).sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:a.k<b.k?-1:1);
 $('#kto').innerHTML=ks.length?ks.map(x=>`<tr><td>${esc(x.k)}</td><td>${esc(accName(x.k,x.t))}</td><td>${x.t==='E'?'Einnahme':'Ausgabe'}</td><td class="r">${eur(x.s)}</td></tr>`).join(''):'<tr><td colspan="4" class="empty">Keine Daten</td></tr>';
 const ki=kuInfo(jahr,jahr+'-12-31','',0);
 const warn=ki.ku&&ki.lauf>ki.lim*0.8?' ⚠ Die Grenze ist fast erreicht – mit dem Umsatz, der sie überschreitet, wird Umsatzsteuer fällig.':'';
 $('#ustn').textContent=(ki.ku?`Kleinunternehmerregelung ${jahr} (${ki.grund}): keine Umsatzsteuer. Umsatz ${eur(ki.lauf)} von ${eur(ki.lim)}${ki.gr?' (Gründungsjahr)':''}; Vorjahr ${eur(ki.vor)} von 25.000 €.${warn}`:`Regelbesteuerung ${jahr} (${ki.grund}).`)+(ue||va?` Umsatzsteuer ${eur(ue)} · Vorsteuer ${eur(va)} · voraussichtliche Zahllast ${eur(ue-va)} (nur Orientierung).`:'')}

/* ---------- DATEV ---------- */
function cp1252(s){const o=new Uint8Array(s.length);let i=0;for(const ch of s){const c=ch.codePointAt(0);o[i++]=c<256?c:ch==='€'?128:63}return o.slice(0,i)}
const n8=d=>d.replace(/-/g,'');
function datev(von,bis){
 const c=S.cfg,L=S.b.filter(b=>b.datum>=von&&b.datum<=bis).sort((a,b)=>a.datum<b.datum?-1:a.datum>b.datum?1:0);
 const q=s=>'"'+String(s||'').replace(/"/g,'""').replace(/[\r\n]+/g,' ')+'"',p=x=>String(x).padStart(2,'0'),now=new Date();
 const ts=''+now.getFullYear()+p(now.getMonth()+1)+p(now.getDate())+p(now.getHours())+p(now.getMinutes())+p(now.getSeconds())+'000';
 const head=['"EXTF"',700,21,q('Buchungsstapel'),12,ts,'',q('RE'),q(''),q(''),c.berater||0,c.mandant||0,n8(von.slice(0,4)+'-01-01'),c.len,n8(von),n8(bis),q(String(c.firma).slice(0,30)),q(''),1,0,0,q('EUR'),'',q(''),'','',q(c.skr),'','',q(''),q('')].join(';');
 const cols='Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext';
 const rows=L.map(b=>{const E=b.typ==='E',konto=E?c.bank:b.konto,gk=E?b.konto:c.bank;
  const bu=c.bu&&b.ust>0?(E?(b.ust===19?'3':'2'):(b.ust===19?'9':'8')):'';
  return [b.betrag.toFixed(2).replace('.',','),q('S'),q('EUR'),'','','',konto,gk,q(bu),b.datum.slice(8,10)+b.datum.slice(5,7),q((b.beleg||'').slice(0,36)),'','',q((b.posten||'').slice(0,60))].join(';')});
 return {text:[head,cols,...rows].join('\r\n')+'\r\n',count:L.length,sum:L.reduce((s,b)=>s+b.betrag,0)}}
const info=r=>{const w=[];if(!S.cfg.berater||!S.cfg.mandant)w.push('Berater-/Mandantennummer fehlt (Einstellungen).');if(!r.count)w.push('Im Zeitraum gibt es keine Buchungen.');return `${r.count} Buchungssätze, Summe ${eur(r.sum)}. ${w.join(' ')}`};
async function dl(name,data){try{if(await wa.saveAs({name,data:typeof data==='string'?TE.encode(data):data}))toast('Gespeichert: '+name)}catch(e){toast(e.message)}}
$('#prev').onclick=()=>{const r=datev($('#von').value,$('#bis').value);$('#dinfo').textContent=info(r);const pr=$('#dpre');pr.hidden=false;pr.textContent=r.text.split('\r\n').slice(0,8).join('\n')};
$('#dlx').onclick=()=>{const v=$('#von').value,b=$('#bis').value;if(!v||!b||v>b){toast('Bitte einen gültigen Zeitraum wählen');return}
 const r=datev(v,b);$('#dinfo').textContent=info(r);if(!r.count)return;dl(`EXTF_Buchungsstapel_${n8(v)}_${n8(b)}.csv`,cp1252(r.text),'text/csv')};

/* ---------- Einstellungen ---------- */
let cfgT;$$('[data-k]').forEach(i=>i.onchange=()=>{const k=i.dataset.k;S.cfg[k]=i.type==='checkbox'?i.checked:k==='len'?+i.value:i.value.trim();
 if(k==='skr'){S.cfg.bank=i.value==='03'?'1200':'1800';toast('Kontenrahmen geändert – bitte Sachkonten prüfen')}
 const config={...S.cfg};clearTimeout(cfgT);cfgT=setTimeout(()=>savedChange(wa.cfgSet(config)).catch(e=>toast(e.message)),400);render()});
$('#bc').onclick=()=>{const f=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const L=[...S.b].sort((a,b)=>a.datum<b.datum?-1:1).map(b=>[dt(b.datum),b.typ==='E'?b.betrag.toFixed(2).replace('.',','):'',b.typ==='A'?b.betrag.toFixed(2).replace('.',','):'',f(b.posten),b.wdh,f(b.nachweis),b.konto,b.ust,f(b.beleg),f(b.files.map(x=>x.name).join(', '))].join(';'));
 dl('buchungen.csv','\ufeff'+['Datum;Eingang;Ausgang;Posten;wiederkehrend?;Zahlungsnachweis;Konto;USt %;Beleg;Anhänge',...L].join('\r\n'),'text/csv')};

/* ---------- Start ---------- */
(async()=>{try{ST=await wa.state();if(!ST.hasVault)showStart('new');else if(ST.unlocked){await loadAll();start()}else showUnlock(ST.user)}catch(e){screen(`<p class="err">${esc(e.message)}</p>`)}})();

$('#excelImport').onclick = async function () {
  this.disabled = true;
  try {
    const parts = await wa.excelOpen();
    if (!parts) return;
    const {bookings,skippedSheets} = excelBookings(parts);
    const rows = bookings.map(b => ({...b,ust:0,konto:defKonto(b.typ,0,false)}));
    const total = typ => eur(rows.filter(b => b.typ===typ).reduce((sum,b)=>sum+Math.round(b.betrag*100),0)/100);
    const info = [rows.length+' Buchungen gefunden.', 'Eingang: '+total('E')+' · Ausgang: '+total('A'),
      'Die Tabelle enthält keine Steuersätze oder Konten. Übernahme mit 0 % USt. und Standardkonto. Bitte anschließend prüfen.',
      'Bereits aus Excel übernommene identische Einträge werden übersprungen.'];
    if (skippedSheets.length) info.push('Blätter ohne Buchungstabelle: '+skippedSheets.join(', '));
    if (!confirm(info.join('\n')+'\n\nBuchungen jetzt übernehmen?')) return;
    const added = await savedChange(wa.excelImport(rows));
    await loadAll(); render();
    alert(added+' Buchungen übernommen, '+(rows.length-added)+' bereits importiert.');
  } catch (error) { alert('Excel-Import: '+error.message); }
  finally { this.disabled=false; }
};

$('#sftpOpts').ontoggle = () => {
 if (!$('#sftpOpts').open) return;
 for (const [id,k,defaultValue] of [['sfAuth','auth','key'],['sfHost','host',''],['sfUser','user',''],['sfPort','port',22],['sfFolder','folder','.']])
   $('#'+id).value=ST.sftp?.[k] ?? defaultValue;
};
async function configureSftp(enabled) {
 try {
   ST=await wa.setSftp({enabled,auth:$('#sfAuth').value,host:$('#sfHost').value,user:$('#sfUser').value,port:$('#sfPort').value,folder:$('#sfFolder').value});
   $('#sftpOpts').open=false;render();scheduleSync();toast(enabled?'SFTP gespeichert':'Ordnerabgleich aktiviert');
 } catch(e){toast(e.message)}
}
$('#sfSave').onclick=()=>configureSftp(true);
$('#sfForget').onclick=async()=>{try{ST=await wa.forgetSftpPassword();render();toast('Gespeichertes Passwort gelöscht')}catch(e){toast(e.message)}};
$('#sfOff').onclick=()=>configureSftp(false);

async function manageVault(){
 if(!$('#app').hidden)await lockNow();
 const p=await wa.profiles();
 $('#vaultChoices').replaceChildren(...p.items.map(v=>new Option(v.name,v.id,false,v.id===p.active)));
 for(const id of ['vaultName','resetWord'])$('#'+id).value='';
 $('#vaultError').textContent='';$('#vaultDialog').showModal();
}
$('#vaultManage').onclick=manageVault;
async function changeVault(action){
 const buttons=['vaultSelect','vaultCreate','vaultReset','vaultJoin'].map(id=>$('#'+id));
 buttons.forEach(button=>button.disabled=true);
 try{
  const mode=await action();
  businessOS.clear();ST=await wa.state();
  clearTimeout(idle);
  office.clear();
  S={cfg:{...DEF},b:[]};
  $('#vaultDialog').close();
  if(ST.hasVault)showUnlock(ST.user);
  else showStart(mode==='join'?'join':'new');
 }catch(e){$('#vaultError').textContent=e.message}
 finally{buttons.forEach(button=>button.disabled=false)}
}
$('#vaultSelect').onclick=()=>changeVault(()=>wa.switchProfile({id:$('#vaultChoices').value}));
$('#vaultCreate').onclick=()=>changeVault(()=>wa.switchProfile({name:$('#vaultName').value.trim()}));
$('#vaultJoin').onclick=()=>changeVault(async()=>{
 const name=$('#vaultName').value.trim();
 if(!name)throw Error('Bitte einen Namen für den neuen Tresor eingeben.');
 await wa.switchProfile({name});
 return 'join';
});
$('#vaultReset').onclick=()=>changeVault(async()=>{await wa.factoryReset({confirm:$('#resetWord').value});localStorage.clear()});
