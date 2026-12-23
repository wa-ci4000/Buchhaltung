'use strict';
module.exports=async function selectFeed(updater,net){
  try{
    const response=await net.fetch('https://api.github.com/repos/wa-ci4000/Buchhaltung/releases/latest',{
      cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Accept:'application/vnd.github+json'}
    });
    if(!response.ok)throw Error('GitHub HTTP '+response.status);
    const r=await response.json();
    if(r.draft||r.prerelease||!/^v\d+\.\d+\.\d+$/.test(r.tag_name)||!r.assets.some(a=>a.name==='latest.yml'))throw Error('Kein stabiler Updateindex');
    updater.setFeedURL({provider:'generic',url:'https://github.com/wa-ci4000/Buchhaltung/releases/download/'+r.tag_name+'/',useMultipleRangeRequest:false});
    return r.tag_name;
  }catch(e){
    console.warn('Verwende normalen Release-Feed:',e.message);
    updater.setFeedURL({provider:'github',owner:'wa-ci4000',repo:'Buchhaltung'});
  }
};
