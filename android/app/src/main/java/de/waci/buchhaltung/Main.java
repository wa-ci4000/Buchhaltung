package de.waci.buchhaltung;

import android.app.*;
import android.os.*;
import android.content.*;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.view.*;
import android.webkit.*;
import android.util.Base64;
import org.json.*;
import org.bouncycastle.crypto.generators.SCrypt;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.zip.*;
import java.net.HttpURLConnection;
import java.net.URL;
import androidx.core.content.FileProvider;

public class Main extends Activity {
 WebView web; String action; byte[] output; ValueCallback<Uri[]> chooser;
 static final int STATUS_BACKGROUND=0xff192831;
 boolean darkMode;
 android.widget.FrameLayout content;
 PermissionRequest cameraRequest;
 final SecureRandom rng=new SecureRandom();
 static byte[] decode(String s){return Base64.decode(s,Base64.DEFAULT);}
 static String enc(byte[] b){return Base64.encodeToString(b,Base64.NO_WRAP);}
 static byte[] limited(InputStream in,int max)throws IOException {
  try(InputStream source=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buf=new byte[32768];int n;while((n=source.read(buf))!=-1){if(out.size()+n>max)throw new IOException("Datei zu groß.");out.write(buf,0,n);}return out.toByteArray();
  }
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state); getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0);
  web=new WebView(this);
  content=new android.widget.FrameLayout(this);
  content.addView(web);
  android.widget.FrameLayout screen=new android.widget.FrameLayout(this);
  screen.addView(content);
  if(Build.VERSION.SDK_INT>=30){
   View statusBackdrop=new View(this);
   statusBackdrop.setBackgroundColor(STATUS_BACKGROUND);
   statusBackdrop.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
   screen.addView(statusBackdrop,new android.widget.FrameLayout.LayoutParams(-1,0,Gravity.TOP));
   getWindow().setDecorFitsSystemWindows(false);
   content.setOnApplyWindowInsetsListener((view,insets)->{
    int types=WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
    android.graphics.Insets safe=insets.getInsets(types);
    view.setPadding(safe.left,safe.top,safe.right,safe.bottom);
    int height=insets.getInsets(WindowInsets.Type.statusBars()).top;
    ViewGroup.LayoutParams lp=statusBackdrop.getLayoutParams();
    if(lp.height!=height){lp.height=height;statusBackdrop.setLayoutParams(lp);}
    return WindowInsets.CONSUMED;
   });
  }
  setContentView(screen);
  applyBarColors((getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
    ==android.content.res.Configuration.UI_MODE_NIGHT_YES);
  content.requestApplyInsets();
  web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);
  web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();String p=u.getPath();
    if("https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getHost())&&p!=null&&p.matches("/[A-Za-z0-9_.-]+")){
     try{return new WebResourceResponse(p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".svg")?"image/svg+xml":"text/html","utf-8",getAssets().open(p.substring(1)));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onPermissionRequest(PermissionRequest r){
    if(!"https://appassets.androidplatform.net".equals(r.getOrigin().toString().replaceFirst("/$","")) ||
       !Arrays.equals(r.getResources(),new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}) || cameraRequest!=null){
     r.deny();return;
    }
    if(checkSelfPermission(android.Manifest.permission.CAMERA)==android.content.pm.PackageManager.PERMISSION_GRANTED){
     r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});return;
    }
    cameraRequest=r;
    requestPermissions(new String[]{android.Manifest.permission.CAMERA},31);
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest r){if(cameraRequest==r)cameraRequest=null;}
   public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
    try{startActivityForResult(p.createIntent(),2);}catch(Exception e){chooser=null;cb.onReceiveValue(null);}return true;
   }
  });
  web.addJavascriptInterface(new Api(),"Native");web.loadUrl("https://appassets.androidplatform.net/index.html");
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
  super.onRequestPermissionsResult(code,permissions,results);
  if(code!=31 || cameraRequest==null)return;
  PermissionRequest request=cameraRequest;cameraRequest=null;
  if(results.length==1 && results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)
   request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
  else request.deny();
 }
 @Override protected void onStop(){
  super.onStop();
  if(web!=null)web.evaluateJavascript("if(typeof receiptCamera!=='undefined')receiptCamera.stop()",null);
 }
 File file(String path)throws IOException{
  File root=getFilesDir(),f=new File(root,path).getCanonicalFile();
  if(!f.getPath().startsWith(root.getCanonicalPath()+"/")||!(path.startsWith("vault/")||path.equals("vault")||path.matches("stage-[a-zA-Z0-9-]+(/.*)?"))||path.contains(".."))throw new IOException("Ungültiger Datenpfad.");
  return f;
 }
 @Override public void onWindowFocusChanged(boolean focused){
  super.onWindowFocusChanged(focused);
  if(focused && content!=null)applyBarColors(darkMode);
 }
 void applyBarColors(boolean dark){
  darkMode=dark;
  Window window=getWindow();
  int background=dark?0xff192831:0xffedf2f5;
  content.setBackgroundColor(background);
  if(Build.VERSION.SDK_INT>=29){
   window.setStatusBarContrastEnforced(false);
   window.setNavigationBarContrastEnforced(false);
  }
  if(Build.VERSION.SDK_INT>=30){
   window.setStatusBarColor(android.graphics.Color.TRANSPARENT);
   window.setNavigationBarColor(android.graphics.Color.TRANSPARENT);
   WindowInsetsController controller=window.getInsetsController();
   int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
   if(controller!=null){
    controller.show(WindowInsets.Type.statusBars());
    controller.setSystemBarsAppearance(dark?0:WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,mask);
   }
  }else{
   window.setStatusBarColor(STATUS_BACKGROUND);
   window.setNavigationBarColor(background);
   View decor=window.getDecorView();
   int mask=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
   decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~mask) | (dark?0:View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR));
  }
 }
 class Api {
  @JavascriptInterface public void transfer(String op,String raw){
   new Thread(()->{
    String error=null;
    try{
     if(!"download".equals(op)&&!"upload".equals(op))throw new IOException("Unbekannter Transfer.");
     new Transfer(Main.this).run(op,new JSONArray(raw));
    }catch(Exception e){error=e.getMessage()==null?"Übertragung fehlgeschlagen.":e.getMessage();}
    final String callback="window.finishTransfer("+(error==null)+","+JSONObject.quote(error==null?"":error)+")";
    runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript(callback,null);});
   }).start();
  }
  @JavascriptInterface public void darkSystemBars(boolean dark){runOnUiThread(()->applyBarColors(dark));}
  @JavascriptInterface public String invoke(String op,String raw){
   JSONObject res=new JSONObject();
   try{res.put("data",dispatch(op,new JSONArray(raw)));}catch(Exception e){try{res.put("error",e.getMessage()==null?e.getClass().getSimpleName():e.getMessage());if(e instanceof NoSuchFileException)res.put("code","ENOENT");}catch(JSONException ignored){}}
   return res.toString();
  }
 }
 JSONObject checkForUpdates()throws Exception{HttpURLConnection c=(HttpURLConnection)new URL("https://api.github.com/repos/wa-ci4000/Buchhaltung/releases/latest").openConnection();c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","WA-Ci-Buchhaltung-Android");try{if(c.getResponseCode()!=200)throw new IOException("GitHub-Updateprüfung fehlgeschlagen (HTTP "+c.getResponseCode()+").");JSONObject r=new JSONObject(new String(limited(c.getInputStream(),2097152),StandardCharsets.UTF_8));String tag=r.optString("tag_name","").replaceFirst("^[vV]","");JSONObject o=new JSONObject();o.put("platform","android");o.put("version",appVersion());if(tag.isEmpty()||compareVersions(tag,appVersion())<=0){o.put("available",false);return o;}JSONArray as=r.optJSONArray("assets");String url=null;if(as!=null)for(int i=0;i<as.length();i++){JSONObject a=as.getJSONObject(i);if("WA-Ci-Buchhaltung.apk".equals(a.optString("name"))){url=a.optString("browser_download_url",null);break;}}if(url==null){o.put("available",false);o.put("message","Für Android ist noch keine signierte APK im neuesten Release hinterlegt.");return o;}o.put("available",true);o.put("version",tag);o.put("url",url);return o;}finally{c.disconnect();}}
 String appVersion()throws Exception{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}
 int compareVersions(String a,String b){String[] x=a.split("[.]"),y=b.split("[.]");for(int i=0;i<Math.max(x.length,y.length);i++){int p=i<x.length?versionPart(x[i]):0,q=i<y.length?versionPart(y[i]):0;if(p!=q)return Integer.compare(p,q);}return 0;}
 int versionPart(String s){try{return Integer.parseInt(s.replaceAll("[^0-9].*$",""));}catch(Exception e){return 0;}}
 String installUpdate(String url)throws Exception{if(url==null||!url.startsWith("https://github.com/wa-ci4000/Buchhaltung/releases/download/"))throw new IOException("Ungültige Updateadresse.");File dir=new File(getCacheDir(),"updates");if(!dir.exists()&&!dir.mkdirs())throw new IOException("Updateordner konnte nicht angelegt werden.");File apk=new File(dir,"WA-Ci-Buchhaltung.apk");HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(true);try(InputStream in=c.getInputStream();FileOutputStream o=new FileOutputStream(apk)){byte[] b=new byte[32768];int n;long size=0;while((n=in.read(b))!=-1){size+=n;if(size>262144000L)throw new IOException("APK ist größer als 250 MB.");o.write(b,0,n);}if(size<1048576)throw new IOException("APK ist unvollständig.");}finally{c.disconnect();}if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){runOnUiThread(()->{Intent i=new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName()));i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);});return "permission";}Uri uri=FileProvider.getUriForFile(this,getPackageName()+".fileprovider",apk);runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,"application/vnd.android.package-archive");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);});return "installer";}
 Object dispatch(String op,JSONArray a)throws Exception{
  String x=a.optString(0),y=a.optString(1);
  switch(op){
   case "getAppVersion":return appVersion();
   case "checkForUpdates":return checkForUpdates();
   case "installUpdate":return installUpdate(x);
   case "receiptText":{
    byte[] encoded=decode(x);
    android.graphics.Bitmap image=android.graphics.BitmapFactory.decodeByteArray(encoded,0,encoded.length);
    if(image==null)throw new IOException("Bild konnte nicht geöffnet werden.");
    com.google.mlkit.vision.text.TextRecognizer reader=com.google.mlkit.vision.text.TextRecognition.getClient(
      com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS);
    try {
     com.google.mlkit.vision.common.InputImage frame=com.google.mlkit.vision.common.InputImage.fromBitmap(image,0);
     return com.google.android.gms.tasks.Tasks.await(reader.process(frame),30,java.util.concurrent.TimeUnit.SECONDS).getText();
    } finally { reader.close();image.recycle(); }
   }
   case "printOffice":{
    runOnUiThread(()->{
     WebView paper=new WebView(this);
     paper.getSettings().setAllowFileAccess(false);paper.getSettings().setAllowContentAccess(false);
     paper.getSettings().setBlockNetworkLoads(true);
     paper.setWebViewClient(new WebViewClient(){
      @Override public void onPageFinished(WebView view,String url){
       android.print.PrintManager printer=(android.print.PrintManager)getSystemService(PRINT_SERVICE);
       printer.print(x,paper.createPrintDocumentAdapter(x),new android.print.PrintAttributes.Builder()
        .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS).setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
      }
     });paper.loadDataWithBaseURL(null,y,"text/html","UTF-8",null);
    });return true;
   }
   case "uuid":return UUID.randomUUID().toString();
   case "random":{byte[] b=new byte[a.getInt(0)];rng.nextBytes(b);return enc(b);}
   case "exists":return file(x).exists();
   case "mkdir":Files.createDirectories(file(x).toPath());return true;
   case "list":return new JSONArray(Arrays.asList(Objects.requireNonNull(file(x).list())));
   case "write":Files.write(file(x).toPath(),decode(y));return true;
   case "read":return enc(Files.readAllBytes(file(x).toPath()));
   case "rename":Files.move(file(x).toPath(),file(y).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);return true;
   case "copy":Files.copy(file(x).toPath(),file(y).toPath());return true;
   case "stage":{String n="stage-"+UUID.randomUUID();Files.createDirectories(file(n+"/files").toPath());return n;}
   case "resetVault":{try(java.util.stream.Stream<Path> paths=Files.walk(file("vault").toPath())){for(java.nio.file.Path p: (Iterable<java.nio.file.Path>)paths.sorted(Comparator.reverseOrder())::iterator)Files.delete(p);}return true;}
   case "clean":{if(!x.matches("stage-[a-f0-9-]+"))throw new IOException();try(java.util.stream.Stream<Path> paths=Files.walk(file(x).toPath())){paths.sorted(Comparator.reverseOrder()).forEach(p->p.toFile().delete());}return true;}
   case "kdf":return enc(SCrypt.generate(x.getBytes(StandardCharsets.UTF_8),decode(y),131072,8,1,32));
   case "hash":{if(x.isEmpty())return enc(MessageDigest.getInstance("SHA-256").digest(decode(y)));Mac m=Mac.getInstance("HmacSHA256");m.init(new SecretKeySpec(decode(x),"HmacSHA256"));return enc(m.doFinal(decode(y)));}
   case "enc":case "dec":{
    boolean encrypt=op.equals("enc");byte[] input=decode(y),iv=new byte[12];
    if(encrypt)rng.nextBytes(iv);else{if(input.length<28)throw new IOException("Beschädigte Datei.");System.arraycopy(input,0,iv,0,12);}
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(encrypt?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,new SecretKeySpec(decode(x),"AES"),new GCMParameterSpec(128,iv));
    if(encrypt){byte[] ct=c.doFinal(input),out=new byte[12+ct.length];System.arraycopy(iv,0,out,0,12);System.arraycopy(ct,ct.length-16,out,12,16);System.arraycopy(ct,0,out,28,ct.length-16);return enc(out);}
    byte[] ct=new byte[input.length-12];System.arraycopy(input,28,ct,0,input.length-28);System.arraycopy(input,12,ct,ct.length-16,16);return enc(c.doFinal(ct));
   }
   case "document":{
    if(action!=null)throw new IOException("Dateiauswahl läuft bereits.");action=x;
    Intent i=new Intent(x.equals("save")?Intent.ACTION_CREATE_DOCUMENT:x.equals("tree")?Intent.ACTION_OPEN_DOCUMENT_TREE:Intent.ACTION_OPEN_DOCUMENT);
    if(!x.equals("tree")){i.setType("application/octet-stream");if(x.equals("open"))i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);}
    if(x.equals("save")){i.putExtra(Intent.EXTRA_TITLE,y);output=decode(a.getString(2));}
    runOnUiThread(()->{try{startActivityForResult(i,1);}catch(Exception e){finishDocument(false,e.getMessage());}});return true;
   }
   case "xlsx":{
    JSONObject parts=new JSONObject();int total=0;
    try(ZipInputStream z=new ZipInputStream(new ByteArrayInputStream(decode(x)))){
     ZipEntry e;while((e=z.getNextEntry())!=null){String n=e.getName();
      if(!n.matches("xl/(workbook.xml|_rels/workbook.xml.rels|sharedStrings.xml|worksheets/[^/]+.xml)"))continue;
      ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int len;
      while((len=z.read(buf))!=-1){total+=len;if(total>96*1024*1024)throw new IOException("Arbeitsmappe zu groß.");out.write(buf,0,len);}parts.put(n,out.toString("UTF-8"));
     }
    }return parts;
   }
   case "download":case "upload":new Transfer(this).run(op,a);return true;
   default:throw new IOException("Unbekannter Vorgang.");
  }
 }
 void finishDocument(boolean ok,String value){action=null;output=null;runOnUiThread(()->web.evaluateJavascript("window.finishDocument("+ok+","+JSONObject.quote(value)+")",null));}
 @Override protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==2){if(chooser!=null)chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));chooser=null;return;}
  if(code!=1)return;if(result!=RESULT_OK||data==null){finishDocument(true,"");return;}
  Uri u=data.getData();
  new Thread(()->{try{
    if("tree".equals(action)){getContentResolver().takePersistableUriPermission(u,data.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION));finishDocument(true,u.toString());}
    else if("save".equals(action)){try(OutputStream o=getContentResolver().openOutputStream(u,"wt")){o.write(output);}finishDocument(true,"ok");}
    else finishDocument(true,enc(limited(getContentResolver().openInputStream(u),64*1024*1024)));
   }catch(Exception e){finishDocument(false,e.getMessage());}}).start();
 }
}
