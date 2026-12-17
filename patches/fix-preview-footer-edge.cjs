'use strict';
// Vorschau von Angebot/Rechnung: Fußzeile schließt rechts und unten pixelgenau mit der Seite ab.
// Ursache: Die Seite wurde mit einem Bruchteil skaliert, der Rahmen aber auf ganze Pixel AUFGERUNDET -> Rest-Streifen.
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const file=path.join(root,'desktop/renderer/office.js');let s=fs.readFileSync(file,'utf8');
const OLD="    if(!viewport.clientWidth)return;\n    const scale=zoom.value==='fit'?viewport.clientWidth/page.offsetWidth:Number(zoom.value);\n    page.style.transform='scale('+scale+')';\n    page.style.transformOrigin='top left';\n    frame.style.width=Math.ceil(page.offsetWidth*scale)+'px';\n    frame.style.height=Math.ceil(page.offsetHeight*scale)+'px';\n    frame.style.overflow='hidden';";
const NEW="    if(!viewport.clientWidth)return;\n    // Die Seite wird auf ganze Pixel (aufgerundet, damit der Inhalt immer hineinpasst) festgelegt und der Rahmen rundet ab: So bleibt rechts und unten\n    // kein Rest-Streifen neben der Fußzeile, egal welcher Zoom oder welche Fensterbreite.\n    page.style.width='';page.style.height='';page.style.transform='';\n    const box=page.getBoundingClientRect(),w=Math.ceil(box.width-1e-3),h=Math.ceil(box.height-1e-3);\n    page.style.width=w+'px';page.style.height=h+'px';\n    const scale=zoom.value==='fit'?viewport.clientWidth/w:Number(zoom.value);\n    page.style.transform='scale('+scale+')';\n    page.style.transformOrigin='top left';\n    frame.style.width=Math.floor(w*scale+1e-6)+'px';\n    frame.style.height=Math.floor(h*scale+1e-6)+'px';\n    frame.style.overflow='hidden';";
if(s.includes(NEW)){console.log('Preview footer edge fix already applied.');}
else{
  if(s.split(OLD).length!==2)throw Error('scalePreview: expected exactly one anchor');
  fs.writeFileSync(file,s.replace(OLD,()=>NEW));
  console.log('Preview footer edge fix applied.');
}
fs.mkdirSync(path.join(root,'desktop/test'),{recursive:true});
fs.copyFileSync(path.join(__dirname,'test-preview-edges.cjs'),path.join(root,'desktop/test/preview-edges.cjs'));
