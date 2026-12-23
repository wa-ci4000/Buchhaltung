'use strict';
const businessCore=(()=>{
  function check(condition,message){if(!condition)throw Error(message)}
  function dateOK(value){
    const d=new Date(value+'T12:00:00Z');
    return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===value;
  }
  function days(date,n){return new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)}
  function month(start,n){
    const [y,m,d]=start.split('-').map(Number);
    return new Date(Date.UTC(y,m-1+n,Math.min(d,new Date(Date.UTC(y,m+n,0)).getUTCDate()))).toISOString().slice(0,10);
  }
  function total(doc){
    const rates=new Map(),cut=(value,percent=0)=>Math.round(value*(10000-Math.round(percent*100))/10000);
    for(const l of doc.lines){
      rates.set(l.tax,(rates.get(l.tax)||0)+cut(Math.round(l.qty*l.cents/1000),l.discount));
    }
    return [...rates].reduce((sum,[rate,value])=>{
      const base=cut(value,doc.discount);return sum+base+Math.round(base*rate/100);
    },0);
  }
  function balance(doc,events){
    const gross=total(doc);
    let paid=doc.paid?gross:0,credit=0,stage=-1,notice=null,cancelled=false;
    for(const e of events){
      if(e.type==='payment')paid+=e.parts.find(p=>p.id===doc.id)?.cents||0;
      if(e.source!==doc.id)continue;
      if(e.type==='credit'||e.type==='cancel'){credit+=e.cents;if(e.type==='cancel')cancelled=true}
      if(e.type==='notice'&&e.stage>stage){stage=e.stage;notice=e}
    }
    return {gross,paid,credit,open:gross-paid-credit,cancelled,stage,notice};
  }
  function optimize(dot,names,size){
    const current=dot.calculate(names,size);
    const remaining=dot.rows.filter(r=>!r.requires&&!names.includes(r.name))
      .sort((a,b)=>a.base+a.per*size-b.base-b.per*size);
    let best=current,extra=[];
    // For each possible discount tier, the cheapest additional modules minimize cost.
    for(let n=1;n<=Math.min(remaining.length,25-current.count);n++){
      const additions=remaining.slice(0,n).map(r=>r.name);
      const next=dot.calculate([...names,...additions],size);
      if(next.annual<best.annual){extra=additions;best=next}
    }
    return {extra,saving:current.annual-best.annual,annual:best.annual};
  }
  return {check,dateOK,days,month,total,balance,optimize};
})();
if(typeof module==='object')module.exports=businessCore;
