'use strict';
const businessOS=(()=>{
  const el=id=>document.getElementById(id),core=businessCore,today=()=>booking.localDate();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
  const date=d=>d?d.split('-').reverse().join('.'):'–';
  const button=(label,action,id='')=>`<button type="button" class="btn" data-os="${action}" data-key="${esc(id)}">${esc(label)}</button>`;
  const row=(title,desc,buttons='')=>`<div class="osrow"><div><strong>${esc(title)}</strong><small>${esc(desc)}</small></div><div class="actions">${buttons}</div></div>`;
  const tiles=values=>'<div class="tiles">'+Object.entries(values).map(([label,v])=>`<div class="tile">${esc(label)}<strong>${esc(v)}</strong></div>`).join('')+'</div>';
  const list=(items,empty='Keine Einträge')=>items.join('')||'<p class="note">'+empty+'</p>';
  const field=(label,key,value='',type='text',extra='')=>`<label>${esc(label)}<input name="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const tick=(label,key,value=false)=>`<label class="tick"><input name="${key}" type="checkbox" ${value?'checked':''}>${esc(label)}</label>`;
  const choice=(label,key,opts,value)=>`<label>${esc(label)}<select name="${key}">${opts.map(([id,text])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
  const area=(label,key,v='')=>`<label>${esc(label)}<textarea name="${key}" rows="3" maxlength="2000">${esc(v)}</textarea></label>`;
  const pair=html=>'<div class="pair">'+html+'</div>';
  const dialog=el('osDialog'),form=el('osForm');
  let events=[],docs=[],audit=[],timer,epoch=0;
  const of=type=>events.filter(e=>e.type===type);
  const invoices=()=>docs.filter(d=>d.kind==='invoice'&&d.final);
  const balance=d=>core.balance(d,events);
  const accepted=id=>events.some(e=>e.type==='series'&&e.source===id);
  const name=d=>d.number+' · '+d.customer.split('\n')[0];
  const sum=(arr,fn)=>arr.reduce((v,r)=>v+fn(r),0);
  const due=d=>balance(d).notice?.due||d.due;
  const status=d=>{
    const v=balance(d);
    if(v.open<0)return 'Guthaben '+money(-v.open);
    return v.cancelled?'Storniert':!v.open?'Ausgeglichen':(v.paid?'Teilzahlung · ':'')+'Offen '+money(v.open);
  };
  const names=['Zahlungserinnerung','1. Mahnung','2. Mahnung','3. Mahnung'];
  function invoiceActions(d){
    const v=balance(d);
    let links='';
    if(v.open>0)links+=button('Zahlung','pay',d.id);
    if(v.open>0&&due(d)&&due(d)<today()&&v.stage<3)links+=button(names[v.stage+1],'notice',d.id);
    if(v.gross>v.credit)links+=button('Gutschrift','credit',d.id)+button('Stornieren','cancel',d.id);
    if(!v.credit&&!v.paid)links+=`<button class="btn" data-office="paid" data-id="${esc(d.id)}">Als bezahlt markieren</button>`;
    if(d.paid&&!v.credit)links+=`<button class="btn" data-office="paid" data-id="${esc(d.id)}">Als offen markieren</button>`;
    if(!v.credit&&(!v.paid||d.paid))links+=`<button class="btn" data-office="bookInvoice" data-id="${esc(d.id)}">In Buchhaltung übernehmen</button>`;
    return links;
  }
  const schoolPrice=s=>Math.round(dotRates.calculate(s.modules,s.students).annual*(100-s.discount)/100);
  const active=()=>events.filter(s=>['school','term'].includes(s.type)).map(s=>s.type==='term'?{...s,id:s.source}:s).filter(s=>s.start<=today()&&s.end>=today()&&s.status!=='Entwurf');
  const requestFor=s=>of('request').find(e=>e.source===s.id&&e.start===(s.confirmed?core.days(s.end,1):s.start));
  const monthly=s=>{
    const q=docs.find(d=>d.id===s.source);
    return q?core.total({...q,lines:q.lines.filter(l=>l.period==='month'&&!l.optional).map(l=>({...l,tax:0}))}):0;
  };
  const support=s=>sum(of('support').filter(x=>x.source===s.id),x=>x.minutes);
  function alerts(){
    const items=[];
    const add=(when,label,target)=>{if(when&&when<=core.days(today(),30))items.push({when,label,target})};
    for(const d of invoices())if(balance(d).open>0)add(due(d),name(d)+' · '+status(d),'receivables');
    for(const d of docs){
      if(d.kind==='quote'&&d.final&&!d.followDone&&!accepted(d.id)&&!docs.some(i=>i.kind==='invoice'&&i.sourceNumber===d.number))add(d.follow||d.due,'Angebot nachfassen · '+name(d),'quotes');
      if(d.kind==='task'&&!d.done)add(d.due,d.title,'tasks');
      if(d.kind==='invoice'&&!d.final)add(d.date,'Entwurf prüfen · '+name(d),'invoices');
    }
    for(const s of of('school')){
      if(s.status==='aktiv')add(s.deadline,s.name+' · Kündigungsfrist','schools');
      if(s.status!=='Entwurf')add(s.end,s.name+' · Vertragsende','schools');
      if(s.status!=='gekündigt'){
        const request=requestFor(s);
        if(request)add(core.days(request.date,14),s.name+' · Rückmeldung zur Schülerzahl prüfen','schools');
        else add(core.days(s.confirmed?s.end:s.start,-90),s.name+' · Schülerzahl anfragen','schools');
        if(s.status==='Entwurf')add(s.start,s.name+' · Vertragsentwurf prüfen','schools');
      }
    }
    return items.sort((a,b)=>a.when.localeCompare(b.when));
  }
  function render(records){
    docs=records;
    const schools=active(),annual=sum(schools,schoolPrice),open=invoices().filter(d=>balance(d).open>0),tasks=alerts();
    const recurring=sum(of('series').filter(s=>s.recurring&&s.start<=today()&&!s.stop),monthly);
    const overdue=tasks.filter(x=>x.when<today()).length;
    el('nav').querySelector('[data-t="cockpit"]').textContent='Business OS'+(overdue?' · '+overdue+' überfällig':' · Übersicht');
    el('cockpit').innerHTML='<h2>Subscription Cockpit</h2>'+tiles({
      'Laufende Schulverträge':schools.length,'Schüler':sum(schools,s=>s.students),'Jahreswert ohne Design':money(annual),'Serien monatlich':money(recurring),'Monatswert gesamt Ø':money(recurring+Math.round(annual/12)),'Hochrechnung 12 Monate':money(annual+12*recurring),
      'Ø je Schule':money(schools.length?Math.round(annual/schools.length):0),'Ende in 90 Tagen':schools.filter(s=>s.end<=core.days(today(),90)).length,
      'Offene Rechnungen':money(sum(open,d=>balance(d).open)),'Überfällige Fristen':overdue})+
      '<p class="note">Vertragswerte vor ggf. anfallender Umsatzsteuer. Einmalige Leistungen zählen nicht zum Jahreswert.</p>'+
      '<h3>Fristen · überfällig und nächste 30 Tage</h3>'+list(tasks.map(t=>row(date(t.when)+(t.when<today()?' · überfällig':''),t.label,button('Öffnen','tab',t.target))))+
      '<h3>Monatliche Serien</h3>'+list(of('series').filter(s=>s.recurring).map(s=>row(s.number+' · '+(docs.find(d=>d.id===s.source)?.customer||'').split('\n')[0],
        money(monthly(s))+' · ab '+date(s.start)+(s.stop?' · beendet':' · monatlicher Entwurf'),s.stop?'':button('Serie beenden','stop',s.id))));
    el('receivables').innerHTML='<h2>Zahlungen & Mahnwesen</h2>'+button('Geldeingang aufteilen','pay')+
      '<p class="note">Nach Ablauf der Zahlungsfrist steht die nächste Stufe bereit. Schreiben selbst versenden und die Frist prüfen.</p>'+
      list(invoices().map(d=>row(name(d),status(d)+' · '+(due(d)?'Frist '+date(due(d)):'ohne Frist')+(balance(d).stage>=0?' · '+names[balance(d).stage]:''),invoiceActions(d))))+
      '<h3>Schreiben und Korrekturen</h3>'+list(events.filter(e=>['credit','cancel','notice'].includes(e.type)).map(e=>row(e.number||names[e.stage],e.reference+' · '+date(e.date)+' · '+money(e.cents),button('PDF','print',e.id))))+
      '<h3>Zahlungsverlauf</h3>'+list(of('payment').map(p=>row(date(p.date)+' · '+money(p.cents)+' · '+p.reference,p.parts.map(x=>x.number+' '+money(x.cents)).join(' / '))));
    el('schools').innerHTML='<h2>Schulen & Lizenzen</h2><div class="bar">'+button('Schule anlegen','school')+button('Aus DOT-Auswahl','fromDot')+button('Schuljahreswechsel','renewals')+'</div>'+
      list(of('school').map(s=>row(s.name+' · '+money(schoolPrice(s))+' jährlich',s.students+' Schüler · '+s.status+' · Lizenz '+s.license+' · bis '+date(s.end)+' · '+support(s)+' Min. Support',
        button('Akte','file',s.id)+button('Bearbeiten','school',s.id)+button('Support','support',s.id)+button('Folgejahr','renew',s.id))));
    el('journal').innerHTML='<h2>Protokoll & Backup</h2><div class="card">'+(ST.sftp?
      'SFTP · Sicherung bei jedem Abgleich · '+(ST.lastBackup?'zuletzt '+new Date(ST.lastBackup).toLocaleString('de-DE'):'noch keine Sicherung bestätigt')+' '+button('Jetzt sichern','backup'):
      'Für automatische Sicherungen SFTP einrichten. '+button('Einstellungen','tab','set'))+'</div>'+
      '<h3>Änderungsverlauf</h3>'+list(audit.map(e=>row(e.action+' · '+e.user,new Date(e.time).toLocaleString('de-DE')+' · '+e.subject)));
  }
  function modal(title,body,save,caption='Speichern'){
    form.oninput=null;
    form.innerHTML='<h2>'+esc(title)+'</h2>'+body+'<p class="err" role="alert"></p><div class="bar">'+
      (save?'<button type="submit" class="btn p">'+esc(caption)+'</button>':'')+button('Schließen','close')+'</div>';
    form.onsubmit=async e=>{
      e.preventDefault();if(!save)return;
      const btn=form.querySelector('[type=submit]');if(btn.disabled)return;
      btn.disabled=true;
      try{
        const data=await save(Object.fromEntries(new FormData(form)));
        if(!data)return;
        await savedChange(wa.business({...data,today:today()}));
        dialog.close();await loadAll();windowRender();toast('Gespeichert');
      }catch(error){form.querySelector('.err').textContent=error.message}
      finally{btn.disabled=false}
    };
    if(!dialog.open)dialog.showModal();
  }
  const windowRender=()=>window.render();
  const cents=s=>Math.round(booking.amount(s)*100);
  const price=n=>(n/100).toFixed(2).replace('.',',');
  function payment(id){
    const open=invoices().filter(d=>balance(d).open>0);
    if(!open.length)return toast('Keine offenen Rechnungen.');
    const chosen=open.find(d=>d.id===id);
    const entries=S.b.filter(b=>b.typ==='E'&&!of('payment').some(p=>p.bookingIds.includes(b.id)));
    modal('Zahlung zuordnen',choice('Eingang','bookingId',[['','Neue Einnahme buchen'],...entries.map(b=>[b.id,date(b.datum)+' · '+b.posten+' · '+money(Math.round(b.betrag*100))])])+
      pair(field('Zahlungsdatum','date',today(),'date','required')+field('Gesamtbetrag (€)','amount',chosen?price(balance(chosen).open):'','text','required inputmode="decimal"'))+
      field('Eindeutige Referenz bei neuer Einnahme','reference','','text','maxlength="60"')+
      '<h3>Aufteilung</h3>'+open.map((d,i)=>field(name(d)+' · offen '+money(balance(d).open),'p'+i,chosen===d?price(balance(d).open):'','text','inputmode="decimal"')).join('')+
      '<p id="osRemainder" aria-live="polite"></p>',data=>({type:'payment',reference:data.reference,bookingId:data.bookingId,date:data.date,cents:cents(data.amount),
        parts:open.flatMap((d,i)=>data['p'+i]?[{id:d.id,cents:cents(data['p'+i])}]:[])}),'Zahlung buchen');
    const f=form.elements;
    const update=()=>{el('osRemainder').textContent='Noch zu verteilen '+money((cents(f.amount.value)||0)-sum(open,d=>cents(f['p'+open.indexOf(d)].value)||0))};
    f.bookingId.onchange=()=>{
      const b=entries.find(x=>x.id===f.bookingId.value);
      if(b){f.amount.value=price(Math.round(b.betrag*100));f.date.value=b.datum;f.reference.value=b.beleg}
      f.amount.readOnly=f.date.readOnly=!!b;update();
    };
    form.oninput=update;update();
  }
  function school(s={},renew=false){
    const start=renew?core.days(s.end,1):s.start||today();
    const end=renew||!s.end?core.days(core.month(start,12),-1):s.end;
    const noticeDays=renew?Math.round((Date.parse(s.end)-Date.parse(s.deadline))/86400000):90;
    const source=docs.find(d=>d.seller)||{};
    const options=arr=>arr.map(x=>[x,x]);
    const moduleRows=dotRates.rows.map((r,i)=>r.requires&&r.requires!=='frei'?'':tick(r.name+' · '+dotRates.tariff(r),'mod'+i,s.modules?.includes(r.name))).join('');
    modal(renew?'Neues Schuljahr':'Schulvertrag',
      pair(field('Schulname','name',s.name,'text','required')+field('Schulart','schoolType',s.schoolType)+field('Ansprechpartner','contact',s.contact)+field('E-Mail','email',s.email,'email')+
        field('Schulträger','authority',s.authority)+field('Schülerzahl','students',s.students||500,'number','min="1" max="9999999" required')+
        area('Rechnungsanschrift','address',s.address)+area('Absender','seller',s.seller||source.seller||S.cfg.firma)+
        field('Vertragsbeginn','start',start,'date','required')+field('Vertragsende','end',end,'date','required')+
        field('Kündigungsfrist bis','deadline',renew||!s.deadline?core.days(end,-noticeDays):s.deadline,'date','required')+
        choice('Vertrag','status',options(['Entwurf','aktiv','gekündigt']),renew?'Entwurf':s.status)+
        choice('Lizenz','license',options(['ausstehend','aktiv','gesperrt']),renew?'ausstehend':s.license)+
        field('Sonderrabatt nach Mengenrabatt (%)','discount',s.discount||0,'number','min="0" max="100" step="1" required')+
        field('Steuernummer','taxId',s.taxId||source.taxId)+choice('Umsatzsteuer (%)','tax',options(['0','7','19']),String(s.tax||0)))+
      tick('Kleinunternehmerregelung','smallBusiness',s.smallBusiness??source.smallBusiness)+
      '<details><summary>DOT-Module auswählen</summary>'+moduleRows+'</details>'+
      tick('Einmaliges Schul-Design · 1.000 €','design',!renew&&s.design)+
      '<div class="card" id="osPrice"></div>'+area('Vertragsnotizen','notes',s.notes)+
      tick('Schülerzahl bestätigt · ab Vertragsbeginn bei aktivem Vertrag einen Rechnungsentwurf erzeugen','confirmed',!renew&&s.confirmed)+
      '<small>Der Sonderrabatt gilt für die Lizenz. Nach Entwurfserstellung bleiben die abgerechneten Konditionen gesperrt.</small>',
      data=>({...values(),type:'school',id:s.id,revision:s.revision}));
    function values(){
      const data=Object.fromEntries(new FormData(form));
      return {...data,modules:dotRates.rows.filter((r,i)=>data['mod'+i]).map(r=>r.name),students:+data.students,
        design:!!data.design,discount:+data.discount,tax:+data.tax,smallBusiness:!!data.smallBusiness,confirmed:!!data.confirmed};
    }
    form.oninput=()=>{
      try{
        const v=values(),quote=dotRates.calculate(v.modules,v.students),best=core.optimize(dotRates,v.modules,v.students);
        el('osPrice').textContent=quote.items.length+' Module · '+quote.percent+' % Mengenrabatt · '+money(schoolPrice(v))+' je Schuljahr vor Steuern'+
          (best.saving?' · Günstigere Auswahl mit '+best.extra.join(', '):'');
      }catch(e){el('osPrice').textContent=e.message}
    };
    form.oninput();
  }
  function file(s){
    const history=of('term').filter(e=>e.source===s.id);
    const bills=docs.filter(d=>d.kind==='invoice'&&d.id.startsWith('school-'+s.id+'-'));
    const payments=of('payment').filter(p=>p.parts.some(x=>bills.some(d=>d.id===x.id)));
    modal(s.name,row(s.schoolType+' · '+s.authority,s.contact+' · '+s.email+' · '+s.address)+
      row('Jahreswert '+money(schoolPrice(s))+' vor Steuern','Zahlungseingänge im Kalenderjahr '+money(sum(payments.filter(p=>p.date.slice(0,4)===today().slice(0,4)),p=>sum(p.parts.filter(x=>bills.some(d=>d.id===x.id)),x=>x.cents))))+
      row('Lizenz '+s.license+' · '+s.status,date(s.start)+' – '+date(s.end)+' · Kündigungsfrist '+date(s.deadline))+
      row(s.students+' Schüler · '+s.discount+' % Sonderrabatt',s.modules.join(', '))+
      row('Notizen',s.notes)+button('Schülerzahl anfragen','request',s.id)+
      '<h3>Rechnungen und Zahlungen</h3>'+list(bills.map(d=>row(d.number,d.final?status(d):'Entwurf · '+money(core.total(d)))))+
      payments.map(p=>row(date(p.date)+' · '+p.reference,p.parts.filter(x=>bills.some(d=>d.id===x.id)).map(x=>x.number+' '+money(x.cents)).join(', '))).join('')+
      '<h3>Support · '+support(s)+' Minuten</h3>'+list(of('support').filter(x=>x.source===s.id).map(x=>row(x.minutes+' Min. · '+date(x.date),x.by+' · '+x.note)))+
      '<h3>Vertragshistorie</h3>'+list(history.map(x=>row(date(x.start)+' – '+date(x.end),x.students+' Schüler · '+x.modules.join(', ')))));
  }
  function renewals(){
    const items=of('school').filter(s=>s.status!=='gekündigt').sort((a,b)=>a.end.localeCompare(b.end));
    const estimate=sum(items,schoolPrice);
    modal('Schuljahreswechsel',tiles({'Jahreswert ohne Design':money(estimate),'Bestätigungen offen':items.filter(s=>!s.confirmed||requestFor(s)||s.end<=core.days(today(),90)).length})+
      '<p>Prognose bei unveränderten Schülerzahlen und Konditionen. Kündigungen sind ausgenommen. Die Schülerzahl wird für jedes neue Schuljahr erneut bestätigt.</p>'+
      list(items.map(s=>row(s.name+' · '+date(s.end),s.students+' Schüler · '+money(schoolPrice(s))+(requestFor(s)?' · angefragt am '+date(requestFor(s).date):s.confirmed?' · laufendes Jahr bestätigt':' · Rückmeldung fehlt'),
      button('Anfrage','request',s.id)+button(s.confirmed?'Folgejahr':'Prüfen',s.confirmed?'renew':'school',s.id)))));
  }
  function print(e){
    const notice=e.type==='notice';
    const title=notice?names[e.stage]:e.type==='credit'?'Gutschrift · Rechnungskorrektur':'Stornorechnung';
    const heading=title+(e.number?' '+e.number:'');
    const text=notice?`<p>Für die Rechnung vom ${date(docs.find(d=>d.id===e.source)?.date)} war der Zahlungstermin am ${date(e.originalDue)}. Bitte überweisen Sie den noch offenen Betrag bis zum ${date(e.due)} unter Angabe der Rechnungsnummer.</p><p>Falls Sie inzwischen gezahlt haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.</p>`:
      `<p>${esc(e.reason)}</p><p>Die Rechnung wird um den unten ausgewiesenen Betrag korrigiert.</p>${e.rates.map(rate=>{
        const lines=e.lines.filter(l=>l.tax===rate);
        const gross=e.rates.length===1?e.cents:core.total({lines,discount:e.discount});
        const net=Math.round(gross*100/(100+rate));
        return '<p>'+lines.map(l=>esc(l.label)).join(', ')+'<br>Netto −'+money(net)+' · '+rate+' % USt. −'+money(gross-net)+'</p>';
      }).join('')}`;
    const html=`<!doctype html><html lang="de"><head><meta charset="utf-8"><style>@page{size:A4;margin:22mm}body{font:11pt/1.6 Arial;color:#153148}h1{border-top:4px solid #006c83;padding-top:10pt;font-size:19pt}address{white-space:pre-line;font-style:normal;margin-bottom:26pt}strong{font-size:16pt}</style></head>
      <body><article><address>${esc(e.seller)}<br>${esc(e.taxId)}</address><address>${esc(e.customer)}</address>
      <h1>${esc(heading)}</h1>${date(e.date)} · Bezug ${esc(e.reference)}${text}
      <strong>${notice?'Offener Betrag ':'Korrekturbetrag −'}${money(e.cents)}</strong></article>
      <div class="invFoot" style="text-align:center;font:9pt Arial;padding:12pt">${esc(e.reference)}</div></body></html>`;
    return wa.officePrint({name:heading.replace(/[^a-zA-Z0-9äöüÄÖÜß -]/g,'-')+'-'+e.reference,html});
  }
  document.addEventListener('click',async ev=>{
    const btn=ev.target.closest('[data-os]');if(!btn)return;
    const action=btn.dataset.os,id=btn.dataset.key,d=docs.find(x=>x.id===id),s=events.find(x=>x.id===id);
    try{
      switch(action){
        case 'close':dialog.close();break;
        case 'tab':tab(id);break;
        case 'backup':await doSync(false);break;
        case 'pay':payment(id);break;
        case 'print':await print(s);break;
        case 'accept':modal('Angebot annehmen',row(name(d),'Verbindliche monatliche Positionen werden ab dem Start monatlich als Entwurf angelegt. Andere Pflichtpositionen kommen separat in den ersten Entwurf. Optionale Positionen sind ausgenommen.')+
          field('Beginn der Abrechnung','start',today(),'date','required'),v=>({type:'accept',id,start:v.start}),'Annehmen und einrichten');break;
        case 'stop':modal('Serie beenden',row(s.number,'Ab morgen entstehen keine weiteren Entwürfe. Bisherige Rechnungen bleiben bestehen.'),()=>({type:'stop',id}),'Beenden');break;
        case 'notice':{
          const b=balance(d);
          modal(names[b.stage+1],row(name(d),'Offen '+money(b.open)+' · Bitte vor Erstellung Zahlungseingänge prüfen.')+
            field('Neue Zahlungsfrist','due',core.days(today(),7),'date','required'),v=>({type:'notice',id,due:v.due,stage:b.stage+1}),'Schreiben erstellen');
          break;
        }
        case 'credit':case 'cancel':{
          const b=balance(d),remaining=b.gross-b.credit;
          modal(action==='credit'?'Gutschrift erstellen':'Stornorechnung ausstellen',
            row(name(d),'Noch korrigierbar '+money(remaining)+' · Bereits eingegangene Zahlungen werden nicht automatisch zurücküberwiesen.')+
            (action==='credit'?field('Bruttobetrag (€)','amount',price(remaining),'text','required inputmode="decimal"'):'')+area('Begründung','reason'),
            v=>({type:action,id,cents:cents(v.amount||'0'),reason:v.reason}),'Verbindlich erstellen');
          break;
        }
        case 'school':school(s);break;
        case 'fromDot':school(window.dotSelection());break;
        case 'renew':school(s,true);break;
        case 'support':modal('Support · '+s.name,field('Minuten','minutes','15','number','min="1" max="1440" required')+area('Tätigkeit','note'),v=>({type:'support',id,minutes:+v.minutes,note:v.note}));break;
        case 'file':file(s);break;
        case 'renewals':renewals();break;
        case 'request':modal('Anfrage zum Kopieren',field('Empfänger','to',s.email)+area('Textentwurf','message','Guten Tag '+s.contact+',\n\nbitte bestätigen Sie uns für '+s.name+' die aktuelle Schülerzahl für das kommende Schuljahr. Zuletzt waren '+s.students+' Schüler hinterlegt.\n\nVielen Dank und freundliche Grüße\n'+s.seller),()=>({type:'request',id,revision:s.revision}),'Als angefragt markieren');break;
        case 'ask':el('osAsk').elements.question.value=id;answer(id);break;
      }
    }catch(error){toast(error.message)}
  });
  function answer(query){
    const q=query.toLowerCase(),schools=active();
    let result=[];
    if(/support|aufwand/.test(q))result=schools.sort((a,b)=>support(b)-support(a)).map(s=>s.name+' · '+support(s)+' Minuten · Jahreswert '+money(schoolPrice(s)));
    else if(/rechnung|zahlung|schuldet|mahnu|offen/.test(q)){
      const rows=invoices().filter(d=>balance(d).open>0&&(!/überfällig|verzug/.test(q)||due(d)&&due(d)<today()));
      result=[rows.length+' Rechnungen · '+money(sum(rows,d=>balance(d).open)),...rows.map(d=>name(d)+' · '+status(d)+' · Frist '+date(due(d)))];
    }else if(/frist|fällig|termin|erinner/.test(q))result=alerts().map(x=>date(x.when)+' · '+x.label);
    else if(/vertrieb|optim|spar|modul/.test(q)){
      for(const s of schools){
        const best=core.optimize(dotRates,s.modules,s.students);
        if(best.saving)result.push(s.name+' · '+best.extra.join(', ')+' ergänzen. Ersparnis vor Sonderrabatt '+money(best.saving)+' jährlich.');
      }
      if(!result.length)result=['Keine günstigere Modulergänzung bei aktiven Schulen gefunden.'];
    }else if(/angebot|nachfass/.test(q))result=alerts().filter(x=>x.target==='quotes').map(x=>date(x.when)+' · '+x.label);
    else if(/umsatz|prognose|schule|vertrag|verträge|lizenz/.test(q))result=['Aktive Schulen · Jahreswert ohne Design und Steuer '+money(sum(schools,schoolPrice)),...schools.map(s=>s.name+' · '+money(schoolPrice(s))+' · bis '+date(s.end))];
    else result=['Ich kann offene und überfällige Rechnungen, Fristen, Angebote, Schulverträge, Modulrabatte und Supportzeiten auswerten.'];
    el('osAnswer').textContent=result.join('\n')||'Keine passenden Einträge im geöffneten Tresor.';
  }
  el('osAsk').onsubmit=e=>{e.preventDefault();answer(e.target.elements.question.value)};
  el('osQuestions').innerHTML=['Überfällige Rechnungen','Nächste Fristen','Angebote nachfassen','Umsatzprognose Schulen','Module optimieren','Supportaufwand'].map(q=>button(q,'ask',q)).join('');
  async function load(){
    if(!wa.business)return;
    const token=epoch;
    const changed=await wa.business({type:'tick',today:today()});
    if(token!==epoch)return;
    if(changed)await savedChange(Promise.resolve(changed));
    const data=await wa.business({type:'read'});
    if(token===epoch){events=data.events;audit=data.audit}
  }
  function start(){
    clearInterval(timer);
    if(!wa.business)return;
    let lastDay=today(),attempt='';
    const check=async()=>{
      if(el('app').hidden)return;
      try{
        if(lastDay!==today()){await loadAll();lastDay=today();if(el('app').hidden)return;windowRender()}
        if(ST.sftp&&attempt!==today()&&Date.now()-(ST.lastBackup||0)>=86400000){
          attempt=today();localStorage.setItem(pendingKey(),'1');scheduleSync();
        }
      }catch(e){toast(e.message)}
    };
    timer=setInterval(check,60000);check();
  }
  function clear(){
    epoch++;clearInterval(timer);events=[];docs=[];audit=[];
    if(dialog.open)dialog.close();
    form.onsubmit=form.oninput=null;
    for(const id of ['cockpit','receivables','journal','schools','osAnswer','osForm'])el(id).replaceChildren();
    el('osAsk').reset();
  }
  document.addEventListener('click',async e=>{
    if(!e.target.closest('[data-t="journal"]')||!wa.business)return;
    const token=epoch;
    try{const data=await wa.business({type:'read'});if(epoch===token){audit=data.audit;render(docs)}}catch(e){toast(e.message)}
  });
  return {load,render,start,clear,button,accepted,balance,status,invoiceActions,due};
})();
