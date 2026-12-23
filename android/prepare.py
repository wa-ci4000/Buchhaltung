from pathlib import Path
import shutil
root=Path(__file__).resolve().parent
desktop=root.parent/'desktop'
import subprocess,sys
subprocess.run([sys.executable,str(desktop/'tools/receipt-assets.py'),'--pdf-only'],check=True)
assets=root/'app/src/main/assets'
shutil.copytree(desktop/'renderer',assets,dirs_exist_ok=True)
for f in (root/'mobile').glob('*'):shutil.copy(f,assets)
icon=root/'app/src/main/res/drawable-nodpi/icon.png'
icon.parent.mkdir(parents=True,exist_ok=True)
shutil.copy(desktop/'build/icon.png',icon)
shutil.copy(desktop/'node_modules/sql.js/dist/sql-asm.js',assets/'sql.js')
s=(desktop/'src/store.js').read_text()
a=s.index('const fs = require'); b=s.index('const MAX_FILE',a)
logic=(desktop/'src/business.js').read_text().replace('module.exports=businessOperation;','')
s=s[:a]+"const {fs,path,crypto,Buffer,enc,dec,kdf,uuid}=mobile;\nconst core=businessCore,dot=window.dotRates;\n"+logic+"\n"+s[b:]
a=s.index('const sqlLib =');b=s.index('\n',a)
s=s[:a]+'const sqlLib = async () => SQL ??= await initSqlJs();'+s[b:]
(assets/'store.js').write_text('window.Store=(()=>{\n'+s.replace('module.exports = { Store };','return Store;')+'\n})();')
p=assets/'index.html';s=p.read_text().replace('<script src="app.js">','<script src="sql.js"></script><script src="platform.js"></script><script src="store.js"></script><script src="bridge.js"></script><script src="app.js">')
s=s.replace('   <label>Server oder SSH-Alias','   <label>Hostschlüssel-Fingerabdruck (SHA256, vom Anbieter)<input id="fingerprint"></label><label>SSH-Schlüsseldatei (optional bei Passwort)<input type="file" id="identity"></label>\n   <label>Server')
s=s.replace('Voraussetzung: OpenSSH-Client, gewählte Anmeldeart und geprüfter Servereintrag in known_hosts.','Vergleiche den SHA256-Fingerabdruck mit der Angabe deines Anbieters.')
s=s.replace('<div id="d_old">','<button class="btn" type="button" id="openReceiptCamera">Foto aufnehmen</button><div id="receiptPhotos"></div><div id="d_old">')
s=s.replace('<div id="toast">', """<dialog id="receiptCamera"><h2>Beleg fotografieren</h2><video autoplay muted playsinline aria-label="Kameravorschau"></video>
 <div class="bar"><button type="button" class="btn p" id="takeReceipt" disabled>Foto übernehmen</button><button type="button" class="btn" id="cancelReceipt">Abbrechen</button></div></dialog><div id="toast">""")
s=s.replace("default-src 'none';","default-src 'none'; media-src 'self' blob:;")
s=s.replace('<script src="app.js">','<script src="camera.js"></script><script src="app.js">')
s=s.replace('<script src="theme.js"></script>','<script src="theme.js"></script><script src="system-bars.js"></script>')
p.write_text(s)
p=assets/'app.js'
s=p.read_text().replace("const fs=[...$('#d_files').files];","const fs=[...$('#d_files').files,...receiptCamera.photos];").replace("async function lockNow(){","async function lockNow(){receiptCamera.reset();if($('#dlg').open)$('#dlg').close();")
p.write_text(s)
with (assets/'style.css').open('a') as f:f.write('#receiptCamera video{display:block;width:100%;max-height:65vh;background:#13222b;object-fit:contain}#receiptCamera .bar,#openReceiptCamera{margin-top:10px}')
with (assets/'style.css').open('a') as f:f.write('\n@media(max-width:650px){.top{position:static}.mast,.top,main{padding:10px}.big{gap:4px}.big div{padding:8px 4px}.big b{font-size:16px}.big span{font-size:11px}.appearance{font-size:0}.appearance select{font-size:14px}nav button{padding:8px}.bar{align-items:center}.card{padding:12px}.scroll{max-width:100%}.grid{grid-template-columns:1fr}}')
