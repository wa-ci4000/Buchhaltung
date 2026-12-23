'use strict';
// Jahrespreise in Cent, https://schuldot.de/preise.html, 22.12.2026
(function(){
  const rows = [
    {"name": "Klassenbuch", "base": 11610, "per": 0, "requires": "", "description": "Lehrstoff, Anwesenheit, Vermerke und Hausaufgaben je Stunde erfassen, Sitzplan pflegen und offene Einträge prüfen."},
    {"name": "Hausaufgaben", "base": 0, "per": 0, "requires": "Klassenbuch", "description": "Aufgaben nach Zeitraum und Kind anzeigen und erledigte Aufgaben abhaken."},
    {"name": "Klassenübersicht", "base": 0, "per": 0, "requires": "Klassenbuch", "description": "Klasse und Zeitraum wählen, einzelne Schülerinnen und Schüler im Überblick sehen."},
    {"name": "Im Unterricht", "base": 29900, "per": 0, "requires": "", "description": "Kursraum mit Tafel, PDF-Projektion, Heft, Präsentationen und Materialverteilung. Bildschirm teilen, live abstimmen, Ideen sammeln und Fokusmodus nutzen. Schulrechner, 2D-/3D-Geometrie und Stochastik."},
    {"name": "Lernen", "base": 8910, "per": 63, "requires": "", "description": "Material bereitstellen, Aufgaben bearbeiten, abgeben und Rückmeldungen erhalten."},
    {"name": "Games Corner", "base": 20650, "per": 0, "requires": "", "description": "Fachspiele nach Lernstufe, Expeditionen, Escape Room und Duelle mit Sternen, Orden und freiwilliger Rangliste."},
    {"name": "work together", "base": 21510, "per": 0, "requires": "", "description": "Whiteboard, Texte und Tabellen gemeinsam bearbeiten und Office-Dateien nutzen."},
    {"name": "Dokumente", "base": 15210, "per": 0, "requires": "", "description": "Dateien hochladen, finden und zwischen Lehrkräften und Lernenden austauschen."},
    {"name": "GFS", "base": 8910, "per": 0, "requires": "", "description": "Präsentationsleistungen je Klasse planen, nach Jahr und Kursstufe archivieren und als CSV oder PDF ausgeben."},
    {"name": "Klassenarbeiten", "base": 11150, "per": 0, "requires": "", "description": "Termine im Klausurkalender filtern und eintragen, Planungsregeln prüfen und Klausurpläne aus PDF übernehmen."},
    {"name": "Nachteilsausgleiche", "base": 11380, "per": 0, "requires": "", "description": "Maßnahmen geschützt hinterlegen und bei der Planung von Klassenarbeiten auf relevante Ausgleiche hinweisen."},
    {"name": "Noten", "base": 20850, "per": 0, "requires": "", "description": "Leistungen erfassen, gewichten und freigeben. Klassenübersichten und persönliche Schnittberechnung mit Hauptfach- oder Leistungskurswahl."},
    {"name": "Kopfnoten", "base": 0, "per": 0, "requires": "Noten oder Zeugnisse", "description": "Verhalten und Mitarbeit beurteilen und für die Konferenz zusammenführen."},
    {"name": "LEG", "base": 0, "per": 0, "requires": "frei", "description": "Lernentwicklungsgespräche vorbereiten, Ziele und Ergebnisse festhalten."},
    {"name": "Zeugniskonferenz", "base": 11250, "per": 0, "requires": "", "description": "Noten, Verhalten und Mitarbeit beraten und Konventblätter erstellen."},
    {"name": "Zeugnisse", "base": 21510, "per": 0, "requires": "", "description": "Beiträge für Klasse und Zeitraum gemeinsam erfassen, prüfen und ausgeben."},
    {"name": "Stundenplan", "base": 7700, "per": 0, "requires": "", "description": "Mit Untis abgeglichene Wochenpläne für Klassen, Einzelpersonen und Räume samt Aufsichten anzeigen."},
    {"name": "Stundenplanung", "base": 21295, "per": 0, "requires": "", "description": "Unterricht auf einem digitalen Steckbrett verteilen und fertige Zeitraster übernehmen."},
    {"name": "Vertretungsplanung", "base": 21295, "per": 0, "requires": "", "description": "Ausfälle bearbeiten, Vertretungsvorschläge prüfen, Aufsichten zuordnen und Änderungen für die Tagesansicht freigeben."},
    {"name": "Räume & Ressourcen", "base": 11150, "per": 0, "requires": "", "description": "Freie Räume, Beamer und Tabletkoffer finden und buchen sowie Raumwechsel verwalten."},
    {"name": "Kalender", "base": 11500, "per": 0, "requires": "", "description": "Schuljahr mit persönlichen Filtern anzeigen, Termine anlegen und betroffene Gruppen prüfen."},
    {"name": "Infoscreen", "base": 9000, "per": 0, "requires": "", "description": "Vertretungen und Mitteilungen für Anzeigebildschirme freigeben."},
    {"name": "Ganztag", "base": 20650, "per": 0, "requires": "", "description": "Betreuungsangebote organisieren und die Teilnahme erfassen."},
    {"name": "Wahlfächer & AGs", "base": 14900, "per": 0, "requires": "", "description": "Kurse, Projekte und Arbeitsgemeinschaften anbieten, Online-Wahlen und Anmeldungen verwalten."},
    {"name": "Nachrichten", "base": 21080, "per": 0, "requires": "", "description": "Schulpostfach und verschlüsselter Chat mit Anhängen, zeitgesteuertem Versand, Abstimmungen, Ruhezeiten und Audioanrufen."},
    {"name": "Elternbriefe", "base": 11150, "per": 0, "requires": "", "description": "Briefe per App oder E-Mail verteilen und Lesebestätigungen einholen."},
    {"name": "Elternsprechtag", "base": 14750, "per": 0, "requires": "", "description": "Sprechtage einrichten, freie Termine online buchen und Buchungen ändern."},
    {"name": "Sprechstunden", "base": 11150, "per": 0, "requires": "", "description": "Gesprächszeiten anbieten, Termine verwalten und telefonische Erreichbarkeit angeben."},
    {"name": "Videokonferenzen", "base": 8730, "per": 0, "requires": "", "description": "Konferenzlinks für Lehrkräfte, Familien und Lernende bereitstellen und an Treffen teilnehmen."},
    {"name": "Schwarzes Brett", "base": 2000, "per": 0, "requires": "", "description": "Gezielte Aushänge mit Dateien auf der Startseite anzeigen und über Änderungen informieren."},
    {"name": "Tickets", "base": 11150, "per": 0, "requires": "", "description": "Störungen, Arbeitsunfähigkeit und Fortbildungen melden, Anträge bearbeiten und Rückmeldungen verfolgen."},
    {"name": "Krankmeldung", "base": 11250, "per": 0, "requires": "", "description": "Eltern wählen Kind und Zeitraum, melden die Krankheit und reichen Nachweise ein."},
    {"name": "Beurlaubung", "base": 7850, "per": 0, "requires": "", "description": "Freistellung beantragen, entscheiden und den Status verfolgen. Schulinterne Beurlaubungen verwalten."},
    {"name": "Fehlzeiten", "base": 11150, "per": 0, "requires": "", "description": "Abwesenheiten nach Person und Zeitraum prüfen und mit einem Klick entschuldigen."},
    {"name": "Tutoren", "base": 0, "per": 27, "requires": "", "description": "Tutorinnen und Tutoren wählen, Plätze und Anfragen verwalten und Fehlzeiten der Oberstufe betreuen."},
    {"name": "Nacharbeit", "base": 14750, "per": 0, "requires": "", "description": "Nachschreibetermine koordinieren und die Durchführung dokumentieren."},
    {"name": "Mehrarbeit", "base": 15210, "per": 0, "requires": "", "description": "Zusatzstunden übernehmen, nach Zeitraum dokumentieren und abrechnen."},
    {"name": "Schülerakte", "base": 0, "per": 27, "requires": "", "description": "Schulischen Werdegang und vertrauliche Einträge pro Person dokumentieren."},
    {"name": "Schulinformationen", "base": 0, "per": 0, "requires": "Schülerakte", "description": "Personen, Klassen, Unterricht und Kurslisten der Oberstufe nachschlagen."},
    {"name": "Schulanmeldung (beta)", "base": 9000, "per": 27, "requires": "", "description": "Anmeldungen über ein Online-Formular erfassen, Anträge bearbeiten und Daten exportieren."},
    {"name": "Zahlungen", "base": 14900, "per": 0, "requires": "", "description": "Forderungen verwalten, persönliche SEPA-GiroCodes mit Klasse, Name und Zweck bereitstellen und Überweisungen zuordnen."}
  ];
  const mini=['Fehlzeiten','Kalender','Klassenarbeiten','Klassenbuch','Krankmeldung','Nachrichten','Schwarzes Brett','Stundenplan'];
  const school=[...mini,'Beurlaubung','Tutoren','Tickets','Räume & Ressourcen','GFS','Elternbriefe','Infoscreen'];
  const packages={mini,school,all:rows.map(r=>r.name),none:[]};
  const money=cents=>(cents/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
  function tariff(r){
    if(r.requires) return r.requires==='frei'?'kostenlos':'inklusive mit '+r.requires;
    return [r.base && money(r.base),r.per && money(r.per)+' je Schüler'].filter(Boolean).join(' + ');
  }
  function calculate(names,size,design=false){
    if(!Number.isSafeInteger(size)||size<1||size>9999999) throw Error('Bitte eine gültige Schülerzahl eingeben.');
    const selected=new Set(names);
    const items=rows.filter(r=>!r.requires||r.requires==='frei'
      ? selected.has(r.name):r.requires.split(' oder ').some(n=>selected.has(n)));
    const count=items.filter(r=>!r.requires).length;
    const percent=count<10?0:Math.min(count-5,20);
    const gross=items.reduce((sum,r)=>sum+r.base+r.per*size,0);
    const annual=Math.round(gross*(100-percent)/100);
    return {items,count,percent,gross,annual,first:annual+(design?100000:0)};
  }
  if(typeof module==='object' && module.exports){
    module.exports={calculate,rows,packages,tariff};
    return;
  }
  window.dotRates={calculate,rows,packages,tariff};
  const el=id=>document.getElementById(id);
  const size=el('dotSize'),design=el('dotDesign'),pdf=el('dotPdf'),search=el('dotSearch');
  const controls=rows.map(r=>{
    const label=document.createElement('label');
    label.className='dotRow';
    const box=document.createElement('input'),copy=document.createElement('span'),detail=document.createElement('small');
    const price=document.createElement('b');
    box.type='checkbox';
    box.disabled=!!r.requires && r.requires!=='frei';
    copy.textContent=r.name;
    detail.textContent=r.description;
    copy.append(detail);
    label.append(box,copy,price);
    el('dotRows').append(label);
    box.onchange=refresh;
    return {box,label,price,r};
  });
  const selected=()=>controls.filter(c=>c.box.checked).map(c=>c.r.name);
  function filter(){
    const term=search.value.trim().toLowerCase();
    let visible=0;
    for(const {label,r,box} of controls){
      label.hidden=(el('dotOnly').checked&&!box.checked)||!(r.name+' '+r.description).toLowerCase().includes(term);
      if(!label.hidden)visible++;
    }
    el('dotFound').textContent=visible+' von '+rows.length+' Modulen';
  }
  function refresh(){
    let result;
    try{result=calculate(selected(),size.valueAsNumber,design.checked)}
    catch(e){el('dotOptimize').replaceChildren();el('dotTotal').textContent=e.message;el('dotBreakdown').textContent='';pdf.disabled=el('dotQuote').disabled=true;
      for(const {price,r} of controls)price.textContent=tariff(r);
      return}
    const {items,count,percent,gross,annual,first}=result;
    for(const {box,label,price,r} of controls){
      if(box.disabled)box.checked=items.includes(r);
      label.classList.toggle('chosen',box.checked);
      price.textContent=r.requires?tariff(r):money(r.base+r.per*size.valueAsNumber);
      if(r.per){const note=document.createElement('small');note.textContent=tariff(r);price.append(note)}
    }
    el('dotTotal').textContent=money(annual)+' pro Schuljahr';
    el('dotBreakdown').textContent=items.length+' gewählt · '+count+' kostenpflichtig · '+money(gross)+' vor Rabatt · '+percent+' % Rabatt (−'+money(gross-annual)+')'+
      (design.checked?' · Erstes Jahr mit Design '+money(first):'');
    pdf.disabled=el('dotQuote').disabled=!items.length;
    const best=businessCore.optimize(window.dotRates,selected(),size.valueAsNumber);
    const panel=el('dotOptimize');
    panel.textContent=best.saving?'Mit '+best.extra.join(', ')+' sinkt der Jahrespreis um '+money(best.saving)+' auf '+money(best.annual)+'. ':'Paketvergleich · Keine günstigere Erweiterung durch weitere Module.';
    if(best.saving){
      const apply=document.createElement('button');apply.className='btn';apply.textContent='Erweiterung übernehmen';
      apply.onclick=()=>{for(const c of controls)if(best.extra.includes(c.r.name))c.box.checked=true;refresh()};
      panel.append(apply);
    }
    filter();
    return result;
  }
  function select(key){
    for(const {box,r} of controls)box.checked=packages[key].includes(r.name);
    if(key==='none')design.checked=false;
    search.value='';el('dotOnly').checked=false;
    refresh();
  }
  document.querySelectorAll('#dotCatalog [data-package]').forEach(b=>b.onclick=()=>select(b.dataset.package));
  search.oninput=el('dotOnly').onchange=filter;
  size.oninput=design.onchange=refresh;
  function printHtml({items,count,percent,gross,annual,first},students,custom){
    const positions=items.map(r=>({line:{
      label:r.name, cents:r.base+r.per*students, included:!!r.requires,
      annotation:r.per||r.requires&&r.requires!=='frei'?tariff(r):''
    }}));
    const intro='für Ihre SchulDOT-Auswahl mit '+count+' kostenpflichtigen Modulen ergibt sich ein Jahrespreis von '+money(annual)+
      ' nach '+percent+' % Mengenrabatt (−'+money(gross-annual)+' auf '+money(gross)+').'+
      (custom?' Mit einmalig 1.000,00 € für das individuelle Schul-Design beträgt der Preis im ersten Jahr '+money(first)+'.':'');
    return office.schoolCatalog(positions,{students,intro,note:'Modulpreise vor Mengenrabatt · Preisstand 22.12.2026 · schuldot.de/preise.html'});
  }
  el('dotQuote').onclick=()=>{
    const result=refresh();
    if(!result?.items.length)return;
    const students=size.valueAsNumber;
    let gross=0,net=0;
    const lines=result.items.map(r=>{
      const price=r.base+r.per*students;
      // Round the running total so that the quoted cents match the package price.
      gross+=price;
      const next=Math.round(gross*(100-result.percent)/100);
      const cents=next-net;
      net=next;
      const exact=Math.round(price*(100-result.percent)/100)===cents;
      return {label:'SchulDOT · '+r.name,description:r.description,
        annotation:r.requires?tariff(r):(!exact?result.percent+' % Rabatt enthalten, Listenpreis '+money(price):r.per?tariff(r):''),
        qty:1000,cents:exact?price:cents,discount:price&&exact?result.percent:0,tax:0,period:'year'};
    });
    if(design.checked)lines.push({label:'Individuelles Schul-Design',qty:1000,cents:100000,period:'once',tax:0});
    office.dotQuote({lines,intro:'Gerne bieten wir Ihnen die ausgewählten SchulDOT-Module für '+students+' Schüler pro Schuljahr an.'+
      (result.percent?' Der Mengenrabatt von '+result.percent+' % ist in den Modulpreisen berücksichtigt.':'')});
  };
  pdf.onclick=async()=>{
    const result=refresh();
    if(!result?.items.length)return;
    pdf.disabled=true;
    try{await wa.officePrint({name:'SchulDOT-Leistungskatalog',html:printHtml(result,size.valueAsNumber,design.checked)})}
    catch(e){alert(e.message)}finally{refresh()}
  };
  window.dotSelection=()=>({students:size.valueAsNumber,modules:selected(),design:design.checked});
  select('all');
})();
