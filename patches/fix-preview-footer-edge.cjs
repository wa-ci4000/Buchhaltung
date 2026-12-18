'use strict';
// Vorschau von Angebot/Rechnung: Fußzeile schließt rechts und unten pixelgenau ab – bei jeder Bildschirmskalierung (100–200 %).
// Ursache: Rahmen wurde auf ganze CSS-Pixel AUFGERUNDET; bei 125 %/150 % sind das keine ganzen Gerätepixel -> heller Randstrich.
// Jetzt: Rahmen rundet auf ganze Gerätepixel AB, die Fußzeile ragt 4 px über den Seitenrand und wird vom Rahmen pixelgenau beschnitten.
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const file=path.join(root,'desktop/renderer/office.js');let s=fs.readFileSync(file,'utf8');
const OLD="    if(!viewport.clientWidth)return;\n    const scale=zoom.value==='fit'?viewport.clientWidth/page.offsetWidth:Number(zoom.value);\n    page.style.transform='scale('+scale+')';\n    page.style.transformOrigin='top left';\n    frame.style.width=Math.ceil(page.offsetWidth*scale)+'px';\n    frame.style.height=Math.ceil(page.offsetHeight*scale)+'px';\n    frame.style.overflow='hidden';";
const NEW="    if(!viewport.clientWidth)return;\n    // Die Seite wird auf ganze Pixel (aufgerundet, damit der Inhalt immer hineinpasst) festgelegt und der Rahmen rundet ab: So bleibt rechts und unten\n    // kein Rest-Streifen neben der Fußzeile, egal welcher Zoom oder welche Fensterbreite.\n    page.style.width='';page.style.height='';page.style.transform='';\n    const box=page.getBoundingClientRect(),w=Math.ceil(box.width-1e-3),h=Math.ceil(box.height-1e-3);\n    page.style.width=w+'px';page.style.height=h+'px';\n    const scale=zoom.value==='fit'?viewport.clientWidth/w:Number(zoom.value);\n    page.style.transform='scale('+scale+')';\n    page.style.transformOrigin='top left';\n    // Rahmen auf GANZE BILDSCHIRMPIXEL abrunden (bei Skalierung 125 %/150 % sind CSS-Pixel keine ganzen Gerätepixel) und die\n    // Fußzeile 4 px über den Seitenrand hinausragen lassen: Der Rahmen beschneidet sie pixelgenau, ein heller Randstrich ist unmöglich.\n    const dpr=window.devicePixelRatio||1;\n    frame.style.width=Math.floor(w*scale*dpr+1e-6)/dpr+'px';\n    frame.style.height=Math.floor(h*scale*dpr+1e-6)/dpr+'px';\n    frame.style.overflow='hidden';\n    const fi=page.querySelector('.invFoot img');\n    if(fi){fi.style.maxWidth='none';fi.style.width='calc(100% + 4px)';fi.style.marginBottom='-4px';}";
if(s.includes(NEW)){console.log('Preview footer edge fix (device pixels) already applied.');}
else{
  if(s.split(OLD).length!==2)throw Error('scalePreview: expected exactly one anchor');
  fs.writeFileSync(file,s.replace(OLD,()=>NEW));
  console.log('Preview footer edge fix (device pixels) applied.');
}
fs.mkdirSync(path.join(root,'desktop/test'),{recursive:true});
for(const t of ['preview-pixels.cjs','update-ui-states.cjs'])fs.copyFileSync(path.join(__dirname,'test-'+t),path.join(root,'desktop/test',t));
