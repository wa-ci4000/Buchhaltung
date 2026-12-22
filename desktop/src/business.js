'use strict';
function businessOperation(store,a,core,dot,uuid){
  const {check,dateOK,days,month,balance}=core;
  store.need();
  const today=a.today;
  check(dateOK(today),'Ungültiges Tagesdatum.');
  const events=store.businessRows();
  const docs=store.officeList();
  const find=id=>docs.find(d=>d.id===id);
  const event=id=>events.find(e=>e.id===id);
  const text=(x,max=500)=>String(x||'').trim().slice(0,max);
  let changed=0;
  function put(data,label,id=uuid()){
    const k='biz:'+id;
    const prev=event(id);
    const revision=Math.max(Date.now(),(prev?.revision||0)+1);
    const value={...data,id,revision,by:store.vault.user};
    store.run('INSERT OR REPLACE INTO settings(k,v,updated_at,updated_by) VALUES(?,?,?,?)',[k,JSON.stringify(value),revision,store.me()]);
    if(prev)events.splice(events.indexOf(prev),1);
    events.push(value);store.audit(label,data.number||data.name||data.reference||id);changed++;
    return value;
  }
  function draft(id,src,date,lines,service){
    if(find(id))return;
    const d=store.officeSave({kind:'invoice',seller:src.seller,customer:src.customer,customerId:src.customerId||'',
      smallBusiness:src.smallBusiness,taxId:src.taxId,projectId:src.projectId,discount:src.discount||0,
      sourceNumber:src.number||'',notes:src.notes||'',date,due:days(date,14),service,lines,templateVersion:1},id);
    docs.push(d);changed++;
  }
  function runSeries(){
    for(const series of events.filter(e=>e.type==='series')){
      const q=find(series.source);
      if(!q||!q.final)continue;
      const lines=q.lines.filter(l=>!l.optional&&l.period==='month');
      if(!lines.length)continue;
      for(let n=0;;n++){
        const date=month(series.start,n);
        if(date>today||series.stop&&date>=series.stop)break;
        draft('month-'+q.id+'-'+date.slice(0,7),q,date,lines,date+' – '+days(month(series.start,n+1),-1));
      }
    }
    for(const s of events.filter(e=>e.type==='school'&&e.status==='aktiv'&&e.end<today)){
      const start=days(s.end,1),end=days(month(start,12),-1);
      const noticeDays=Math.round((Date.parse(s.end)-Date.parse(s.deadline))/86400000);
      put({...s,type:'term',source:s.id},'Schuljahr archiviert','term-'+s.id+'-'+s.start);
      put({...s,start,end,deadline:days(end,-noticeDays),confirmed:false,status:'Entwurf',license:'ausstehend',design:false},'Folgejahr zur Prüfung vorbereitet',s.id);
    }
    for(const s of events.filter(e=>['school','term'].includes(e.type)&&e.status==='aktiv'&&e.confirmed&&e.start<=today)){
      const schoolId=s.source||s.id;
      if(find('school-'+schoolId+'-'+s.start))continue;
      const quote=dot.calculate(s.modules,s.students,s.design);
      const lines=[{label:'SchulDOT · '+s.students+' Schüler',description:quote.items.map(r=>r.name).join(', ')+' · '+quote.percent+' % Rabatt berücksichtigt',qty:1000,cents:quote.annual,discount:s.discount,tax:s.tax}];
      if(s.design)lines.push({label:'Individuelles Schul-Design',qty:1000,cents:100000,tax:s.tax});
      draft('school-'+schoolId+'-'+s.start,{...s,discount:0,notes:"",customer:s.name+'\n'+s.address,smallBusiness:s.smallBusiness},s.start,lines,s.start+' – '+s.end);
    }
  }
  function invoice(id){
    const d=find(id);check(d?.kind==='invoice'&&d.final,'Bitte eine ausgestellte Rechnung wählen.');
    return d;
  }
  if(a.type==='accept'){
    const q=find(a.id);
    check(q?.kind==='quote'&&q.final&&!event('series-'+q.id),'Angebot ist nicht ausgestellt oder schon angenommen.');
    check(!docs.some(d=>d.kind==='invoice'&&d.sourceNumber===q.number),'Es existiert bereits eine Rechnung zu diesem Angebot.');
    check(dateOK(a.start)&&a.start>=q.date&&a.start>=month(today,-120),'Serienbeginn bitte ab Angebotsdatum wählen.');
    const fixed=q.lines.filter(l=>!l.optional&&l.period!=='month');
    const recurring=q.lines.some(l=>!l.optional&&l.period==='month');
    check(recurring||fixed.length,'Keine verbindlichen Positionen.');
    put({type:'series',source:q.id,number:q.number,start:a.start,recurring},'Angebot angenommen','series-'+q.id);
    if(fixed.length)draft('initial-'+q.id,q,a.start,fixed,a.start);
    runSeries();
  }else if(a.type==='stop'){
    const s=event(a.id);
    check(s?.type==='series'&&!s.stop,'Serie ist bereits beendet.');
    runSeries();put({...s,stop:days(today,1)},'Serie beendet',s.id);
  }else if(a.type==='tick'){
    runSeries();
  }else if(a.type==='payment'){
    check(dateOK(a.date)&&a.date<=today&&Array.isArray(a.parts)&&a.parts.length,'Zahlungsdatum oder Aufteilung fehlt.');
    const parts=[],seen=new Set();
    for(const p of a.parts){
      const d=invoice(p.id),due=balance(d,events).open;
      check(!seen.has(d.id)&&Number.isSafeInteger(p.cents)&&p.cents>0&&p.cents<=due,'Zahlung doppelt oder höher als der offene Betrag.');
      parts.push({id:d.id,number:d.number,cents:p.cents});seen.add(d.id);
    }
    check(Number.isSafeInteger(a.cents)&&parts.reduce((v,p)=>v+p.cents,0)===a.cents,'Summe der Teilbeträge stimmt nicht mit dem Geldeingang überein.');
    let bookingIds=[];
    if(a.bookingId){
      const b=store.list().find(b=>b.id===a.bookingId);
      check(b?.typ==='E'&&Math.round(b.betrag*100)===a.cents&&b.datum===a.date&&!store.linked(b.id),'Eingang bereits zugeordnet oder abweichender Betrag bzw. Tag.');
      bookingIds=[b.id];
    }else{
      const ref=text(a.reference,60);
      check(ref&&!store.list().some(b=>b.typ==='E'&&(b.beleg===ref||parts.some(p=>p.number===b.beleg))),'Eindeutige Referenz angeben oder vorhandenen Eingang auswählen.');
      for(const p of parts){
        const d=invoice(p.id),rates=new Set(d.lines.map(l=>l.tax));
        check(rates.size===1,'Bei gemischten Steuersätzen bitte zuerst den Eingang kontieren und anschließend zuordnen.');
        const ust=[...rates][0],skr04=store.cfgGet().skr==='04';
        const konto=skr04?({0:'4200',7:'4300',19:'4400'})[ust]:({0:d.smallBusiness?'8195':'8200',7:'8300',19:'8400'})[ust];
        bookingIds.push(store._saveRow({datum:a.date,typ:'E',betrag:p.cents/100,ust,konto,beleg:ref,posten:p.number+' · '+d.customer.split('\n')[0]}).id);
      }
    }
    put({type:'payment',parts,bookingIds,cents:a.cents,date:a.date,reference:text(a.reference,60)||parts.map(p=>p.number).join(', ')},'Zahlung zugeordnet');
  }else if(['notice','credit','cancel'].includes(a.type)){
    const d=invoice(a.id),b=balance(d,events);
    const base={type:a.type,date:today,source:d.id,reference:d.number,seller:d.seller,customer:d.customer,taxId:d.taxId};
    if(a.type==='notice'){
      const stage=b.stage+1;
      check(stage===a.stage&&stage<=3&&b.open>0&&dateOK(d.due)&&d.due<today&&(!b.notice||b.notice.due<today),'Noch nicht fällig oder bereits gemahnt.');
      check(dateOK(a.due)&&a.due>today,'Neue Zahlungsfrist muss in der Zukunft liegen.');
      put({...base,stage,due:a.due,cents:b.open,originalDue:d.due},stage?'Mahnung '+stage:'Zahlungserinnerung');
    }else{
      const cancel=a.type==='cancel',available=b.gross-b.credit;
      const cents=cancel?available:a.cents;
      check(!b.cancelled&&Number.isSafeInteger(cents)&&cents>0&&cents<=available&&text(a.reason),'Korrekturbetrag oder Begründung ungültig.');
      const rates=[...new Set(d.lines.map(l=>l.tax))];
      check(rates.length===1||cancel&&!b.credit,'Bei mehreren Steuersätzen nur vollständiges Storno möglich.');
      const number=(cancel?'ST-':'GS-')+d.number+'-'+uuid().slice(0,8).toUpperCase();
      put({...base,cents,number,reason:text(a.reason),rates,lines:d.lines,discount:d.discount||0,smallBusiness:d.smallBusiness},cancel?'Stornorechnung':'Gutschrift');
    }
  }else if(a.type==='school'){
    const prev=event(a.id);
    check(!a.id||prev?.type==='school'&&prev.revision===a.revision,'Schule wurde inzwischen geändert.');
    check(text(a.name)&&text(a.address)&&text(a.seller)&&dateOK(a.start)&&dateOK(a.end)&&a.end>=a.start&&dateOK(a.deadline)&&a.deadline<=a.end,'Schule, Anschriften und Vertragsfristen prüfen.');
    check(['aktiv','gekündigt','Entwurf'].includes(a.status)&&['aktiv','gesperrt','ausstehend'].includes(a.license),'Ungültiger Status.');
    check([0,7,19].includes(a.tax)&&(!a.smallBusiness||a.tax===0),'Steuersatz prüfen.');
    const quote=dot.calculate(a.modules,a.students,a.design);
    check(quote.items.length>0&&Number.isInteger(a.discount)&&a.discount>=0&&a.discount<=100,'Modulauswahl oder Sonderrabatt prüfen.');
    const id=prev?.id||uuid();
    const data={type:'school',students:a.students,modules:quote.items.map(r=>r.name),design:!!a.design,discount:a.discount,
      status:a.status,license:a.license,start:a.start,end:a.end,deadline:a.deadline,confirmed:!!a.confirmed,tax:a.tax,smallBusiness:!!a.smallBusiness};
    for(const key of ['name','address','contact','authority','schoolType','seller','taxId','notes','email'])data[key]=text(a[key],2000);
    if(prev){
      check(a.start===prev.start||a.start>prev.end,'Neues Schuljahr muss nach Vertragsende beginnen.');
      if(a.start!==prev.start)put({...prev,type:'term',source:id},'Schuljahr archiviert','term-'+id+'-'+prev.start);
      else if(find('school-'+id+'-'+a.start))check(['students','modules','discount','tax','design','end','smallBusiness'].every(k=>JSON.stringify(prev[k])===JSON.stringify(data[k])),'Abgerechnete Vertragsdaten sind gesperrt. Bitte neues Schuljahr anlegen.');
    }
    put(data,'Schulvertrag gespeichert',id);runSeries();
  }else if(a.type==='request'){
    const s=event(a.id);
    check(s?.type==='school'&&s.revision===a.revision,'Schule wurde inzwischen geändert.');
    put({type:'request',source:s.id,name:s.name,start:s.confirmed?days(s.end,1):s.start,date:today},'Schülerzahl angefragt');
  }else if(a.type==='support'){
    check(event(a.id)?.type==='school'&&Number.isInteger(a.minutes)&&a.minutes>0&&a.minutes<=1440&&text(a.note),'Supportzeit und Tätigkeit angeben.');
    put({type:'support',source:a.id,minutes:a.minutes,note:text(a.note),date:today},'Support erfasst');
  }else throw Error('Unbekannter Vorgang.');
  return changed;
}
module.exports=businessOperation;
