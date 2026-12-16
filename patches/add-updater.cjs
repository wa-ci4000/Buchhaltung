'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const R=p=>fs.readFileSync(path.join(root,p),'utf8'),W=(p,s)=>fs.writeFileSync(path.join(root,p),s);
function rep(s,a,b,n){const c=s.split(a).length-1;if(c!==1)throw Error(n+': expected one anchor; got '+c);return s.replace(a,b);}
let pkg=JSON.parse(R('desktop/package.json'));pkg.version='1.2.4';pkg.repository={type:'git',url:'https://github.com/wa-ci4000/Buchhaltung.git'};pkg.dependencies=pkg.dependencies||{};pkg.dependencies['electron-updater']='6.8.12';pkg.build=pkg.build||{};pkg.build.publish=[{provider:'github',owner:'wa-ci4000',repo:'Buchhaltung',releaseType:'release'}];const macUpdaterEnabled=Boolean(pkg.build.mac&&pkg.build.mac.identity&&pkg.build.mac.identity!=='-');W('desktop/package.json',JSON.stringify(pkg,null,2)+'\n');
let m=R('desktop/main.js');
if(!m.includes("require('electron-updater')"))m=rep(m,"const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');","const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');\nconst { autoUpdater } = require('electron-updater');",'import');
const core=[
"autoUpdater.autoDownload=true; autoUpdater.autoInstallOnAppQuit=true; autoUpdater.allowPrerelease=false;",
"let updaterBusy=false;",
"function updaterStatus(state,extra={}){if(win&&!win.isDestroyed())win.webContents.send('update-status',{state,...extra});}",
"autoUpdater.on('checking-for-update',()=>updaterStatus('checking'));",
"autoUpdater.on('update-available',i=>updaterStatus('available',{version:i.version}));",
"autoUpdater.on('update-not-available',i=>{updaterBusy=false;updaterStatus('current',{version:i.version||app.getVersion()});});",
"autoUpdater.on('download-progress',p=>updaterStatus('downloading',{percent:Math.round(p.percent||0)}));",
"autoUpdater.on('update-downloaded',async i=>{updaterBusy=false;updaterStatus('downloaded',{version:i.version});const r=await dialog.showMessageBox(win,{type:'info',title:'Update bereit',message:'WA-Ci Buchhaltung '+i.version+' wurde geladen.',detail:'Die Installation startet nach deiner Bestätigung. Deine Tresordaten bleiben erhalten.',buttons:['Jetzt neu starten und installieren','Später'],defaultId:0,cancelId:1});if(r.response===0)autoUpdater.quitAndInstall(false,true);});",
"autoUpdater.on('error',e=>{updaterBusy=false;updaterStatus('error',{message:e.message||String(e)});});"
].join('\n');
if(!m.includes('let updaterBusy=false;'))m=rep(m,'let win, store, profiles;','let win, store, profiles;\n'+core,'updater core');
const anchor="const buf = d => Buffer.from(d.buffer ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : d);";
if(!m.includes("handle('getAppVersion'"))m=rep(m,anchor,anchor+"\nhandle('getAppVersion',()=>app.getVersion());",'version IPC');
if(!m.includes("handle('checkForUpdates'"))m=rep(m,anchor,anchor+"\nhandle('checkForUpdates',async()=>{if(!app.isPackaged)return {state:'development'};if(process.platform==='darwin'&&!'+String(macUpdaterEnabled)+')return {state:'mac-signing-required'};if(process.platform==='win32'&&process.env.PORTABLE_EXECUTABLE_DIR)return {state:'portable'};if(updaterBusy)return {state:'checking'};updaterBusy=true;try{await autoUpdater.checkForUpdates();return {state:'checking'};}catch(e){updaterBusy=false;throw e;}});",'check IPC');
W('desktop/main.js',m);
let pre=R('desktop/preload.js');
if(!pre.includes("'checkForUpdates'"))pre=pre.replace("'invite', 'openDataDir'];","'invite', 'openDataDir', 'checkForUpdates', 'getAppVersion'];");
if(!pre.includes('onUpdateStatus'))pre=rep(pre,"contextBridge.exposeInMainWorld('wa', Object.fromEntries(names.map(n => [n, call(n)])));","contextBridge.exposeInMainWorld('wa',{...Object.fromEntries(names.map(n=>[n,call(n)])),onUpdateStatus(fn){const l=(_e,d)=>fn(d);ipcRenderer.on('update-status',l);return ()=>ipcRenderer.removeListener('update-status',l);}});",'preload event');
W('desktop/preload.js',pre);
let html=R('desktop/renderer/index.html');
const card='<div class="card" style="margin-bottom:12px"><h2>Programmaktualisierung</h2><p class="note">Prüft die neueste freigegebene Version. Updates werden heruntergeladen; vor der Installation fragt die App nach. Deine Tresordaten bleiben erhalten.</p><div class="bar"><button class="btn p" type="button" id="updateCheck">Auf Updates prüfen</button><span id="updateVersion" class="note">Installierte Version wird geprüft …</span></div><p id="updateStatus" class="note" role="status" aria-live="polite">Noch keine Updateprüfung durchgeführt.</p></div>';
if(!html.includes('id="updateCheck"'))html=rep(html,' <section id="set"><button class="btn" id="vaultManage">Tresor wechseln / Werkseinstellungen</button>',' <section id="set"><button class="btn" id="vaultManage">Tresor wechseln / Werkseinstellungen</button>'+card,'settings UI');
W('desktop/renderer/index.html',html);
let ui=R('desktop/renderer/app.js');
const uiCode=[
"(function(){",
"const b=$('#updateCheck'),s=$('#updateStatus'),v=$('#updateVersion');if(!b||!s||!v)return;",
"const show=i=>{if(!i)return;const ver=i.version?' '+i.version:'';const msg={checking:'Suche nach einer neuen Version …',available:'Version'+ver+' gefunden. Download startet.',current:'Du verwendest bereits die aktuelle Version'+ver+'.',downloading:'Update wird geladen: '+(i.percent||0)+' %',downloaded:'Update'+ver+' geladen. Bitte Installationsabfrage bestätigen.',ready:'Update'+ver+' wird beim nächsten Beenden installiert.',development:'Updateprüfung im Entwicklungsmodus nicht verfügbar.','mac-signing-required':'macOS benötigt eine Apple-Developer-ID-Signatur, bevor automatische Updates installiert werden können.',portable:'Portable Windows-Version: bitte den Installer verwenden.',error:'Update fehlgeschlagen: '+(i.message||'Unbekannter Fehler.')};s.textContent=i.message||msg[i.state]||('Update: '+i.state);if(i.state==='current'&&i.version)v.textContent='Installierte Version: '+i.version;};",
"if(typeof wa.onUpdateStatus==='function')wa.onUpdateStatus(show);wa.getAppVersion().then(x=>v.textContent='Installierte Version: '+x).catch(()=>{});",
"b.addEventListener('click',async()=>{b.disabled=true;s.textContent='Suche nach einer neuen Version …';try{const r=await wa.checkForUpdates();if(r&&['development','portable'].includes(r.state))show(r);else if(r&&r.platform==='android'){if(!r.available)show({state:'current',version:r.version,message:r.message});else{ s.textContent='Version '+r.version+' gefunden. APK wird geladen …';const done=await wa.installUpdate({url:r.url});s.textContent=done==='permission'?'APK geladen. Erlaube „Unbekannte Apps installieren“ für WA-Ci und tippe danach erneut auf „Auf Updates prüfen“.':'APK geladen. Bestätige jetzt die Installation im Android-Systemdialog.';}}else show({state:'checking'});}catch(e){show({state:'error',message:e.message||String(e)});}finally{b.disabled=false;}});",
"})();"
].join('\n');
if(!ui.includes('Cross-platform updater UI'))ui=rep(ui,"$('#opendir').onclick=()=>wa.openDataDir();","$('#opendir').onclick=()=>wa.openDataDir();\n// Cross-platform updater UI\n"+uiCode,'renderer UI');
W('desktop/renderer/app.js',ui);
let grad=R('android/app/build.gradle').replace("versionCode 120300 + Integer.parseInt(System.getenv('GITHUB_RUN_NUMBER') ?: '1')","versionCode 120400 + Integer.parseInt(System.getenv('GITHUB_RUN_NUMBER') ?: '1')").replace("versionName '1.2.3'","versionName '1.2.4'");
if(!grad.includes('androidx.core:core:'))grad=grad.replace('dependencies {',"dependencies {\n implementation('androidx.core:core:1.15.0') { exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk7'; exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk8' }");
if(!grad.includes('configurations.configureEach'))grad=grad.replace('dependencies {',"configurations.configureEach { exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk7'; exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk8' }\ndependencies {");
W('android/app/build.gradle',grad);
let bridge=R('android/mobile/bridge.js');
if(!bridge.includes('checkForUpdates:'))bridge=rep(bridge,' return {state,sync,profiles:async()=>(await catalog).list(),'," return {state,sync,checkForUpdates:async()=>call('checkForUpdates'),installUpdate:async a=>call('installUpdate',a.url),getAppVersion:async()=>call('getAppVersion'),profiles:async()=>(await catalog).list(),",'Android JS bridge');
W('android/mobile/bridge.js',bridge);
let java=R('android/app/src/main/java/de/waci/buchhaltung/Main.java');
if(!java.includes('case "checkForUpdates":')){
 java=rep(java,'import java.util.zip.*;','import java.util.zip.*;\nimport java.net.HttpURLConnection;\nimport java.net.URL;\nimport androidx.core.content.FileProvider;','Android imports');
 java=rep(java,'  switch(op){','  switch(op){\n   case "getAppVersion":return appVersion();\n   case "checkForUpdates":return checkForUpdates();\n   case "installUpdate":return installUpdate(x);','Android dispatch');
 const methods=[
" JSONObject checkForUpdates()throws Exception{HttpURLConnection c=(HttpURLConnection)new URL(\"https://api.github.com/repos/wa-ci4000/Buchhaltung/releases/latest\").openConnection();c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty(\"Accept\",\"application/vnd.github+json\");c.setRequestProperty(\"User-Agent\",\"WA-Ci-Buchhaltung-Android\");try{if(c.getResponseCode()!=200)throw new IOException(\"GitHub-Updateprüfung fehlgeschlagen (HTTP \"+c.getResponseCode()+\").\");JSONObject r=new JSONObject(new String(limited(c.getInputStream(),2097152),StandardCharsets.UTF_8));String tag=r.optString(\"tag_name\",\"\").replaceFirst(\"^[vV]\",\"\");JSONObject o=new JSONObject();o.put(\"platform\",\"android\");o.put(\"version\",appVersion());if(tag.isEmpty()||compareVersions(tag,appVersion())<=0){o.put(\"available\",false);return o;}JSONArray as=r.optJSONArray(\"assets\");String url=null;if(as!=null)for(int i=0;i<as.length();i++){JSONObject a=as.getJSONObject(i);if(\"WA-Ci-Buchhaltung.apk\".equals(a.optString(\"name\"))){url=a.optString(\"browser_download_url\",null);break;}}if(url==null){o.put(\"available\",false);o.put(\"message\",\"Für Android ist noch keine signierte APK im neuesten Release hinterlegt.\");return o;}o.put(\"available\",true);o.put(\"version\",tag);o.put(\"url\",url);return o;}finally{c.disconnect();}}",
" String appVersion()throws Exception{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}",
" int compareVersions(String a,String b){String[] x=a.split(\"\\.\"),y=b.split(\"\\.\");for(int i=0;i<Math.max(x.length,y.length);i++){int p=i<x.length?versionPart(x[i]):0,q=i<y.length?versionPart(y[i]):0;if(p!=q)return Integer.compare(p,q);}return 0;}",
" int versionPart(String s){try{return Integer.parseInt(s.replaceAll(\"[^0-9].*$\",\"\"));}catch(Exception e){return 0;}}",
" String installUpdate(String url)throws Exception{if(url==null||!url.startsWith(\"https://github.com/wa-ci4000/Buchhaltung/releases/download/\"))throw new IOException(\"Ungültige Updateadresse.\");File dir=new File(getCacheDir(),\"updates\");if(!dir.exists()&&!dir.mkdirs())throw new IOException(\"Updateordner konnte nicht angelegt werden.\");File apk=new File(dir,\"WA-Ci-Buchhaltung.apk\");HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(true);try(InputStream in=c.getInputStream();FileOutputStream o=new FileOutputStream(apk)){byte[] b=new byte[32768];int n;long size=0;while((n=in.read(b))!=-1){size+=n;if(size>262144000L)throw new IOException(\"APK ist größer als 250 MB.\");o.write(b,0,n);}if(size<1048576)throw new IOException(\"APK ist unvollständig.\");}finally{c.disconnect();}if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){runOnUiThread(()->{Intent i=new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse(\"package:\"+getPackageName()));i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);});return \"permission\";}Uri uri=FileProvider.getUriForFile(this,getPackageName()+\".fileprovider\",apk);runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,\"application/vnd.android.package-archive\");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);});return \"installer\";}"
 ];
 java=rep(java,' Object dispatch(String op,JSONArray a)throws Exception{',methods.join('\n')+'\n Object dispatch(String op,JSONArray a)throws Exception{','Android methods');
}
W('android/app/src/main/java/de/waci/buchhaltung/Main.java',java);
let manifest=R('android/app/src/main/AndroidManifest.xml');
if(!manifest.includes('REQUEST_INSTALL_PACKAGES')){
 manifest=rep(manifest,' <uses-permission android:name="android.permission.CAMERA"/>',' <uses-permission android:name="android.permission.CAMERA"/>\n <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>','APK permission');
 manifest=rep(manifest,'</application>','<provider android:name="androidx.core.content.FileProvider" android:authorities="\u0024{applicationId}.fileprovider" android:exported="false" android:grantUriPermissions="true"><meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths"/></provider>\n </application>','FileProvider');
}
W('android/app/src/main/AndroidManifest.xml',manifest);
const xd=path.join(root,'android/app/src/main/res/xml');fs.mkdirSync(xd,{recursive:true});
W('android/app/src/main/res/xml/file_paths.xml','<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android"><cache-path name="updates" path="updates/"/></paths>\n');
console.log('Updater 1.2.4 integrated for Windows/Android; macOS feed configured (requires trusted Developer ID signing for seamless install).');
