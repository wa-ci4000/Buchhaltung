package de.waci.buchhaltung;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import com.jcraft.jsch.*;
import org.json.*;
import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.regex.Pattern;

class Transfer {
 final Main app;
 Transfer(Main app){this.app=app;}
 static final String UUID_RE="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
 void run(String operation,JSONArray args)throws Exception{
  String tid=args.getString(4),device=args.getString(5),mine=tid+"."+device+".wsync";
  if(!tid.matches(UUID_RE)||!device.matches(UUID_RE))throw new IOException("Ungültige Tresor-ID.");
  File stage=app.file(args.getString(0)),files=new File(stage,"files");
  Pattern snap=Pattern.compile(Pattern.quote(tid)+ "\\."+UUID_RE+"(?:\\."+UUID_RE+")?\\.wsync");
  Pattern bin=Pattern.compile(UUID_RE+"\\.bin");
  boolean down=operation.equals("download");
  JSONObject cfg=args.optJSONObject(1);
  if(cfg==null){folder(args.getString(6),stage,files,mine,snap,bin,down);return;}
  JSch ssh=new JSch();String pin=cfg.getString("pin").replace("=","");
  ssh.setHostKeyRepository(new HostKeyRepository(){
   public int check(String host,byte[] key){try{return ("SHA256:"+Main.enc(MessageDigest.getInstance("SHA-256").digest(key)).replace("=","")).equals(pin)?OK:CHANGED;}catch(Exception e){return CHANGED;}}
   public void add(HostKey k,UserInfo ui){} public void remove(String h,String t){}public void remove(String h,String t,byte[] k){}
   public String getKnownHostsRepositoryID(){return "WA-Ci";} public HostKey[] getHostKey(){return new HostKey[0];}public HostKey[] getHostKey(String h,String t){return new HostKey[0];}
  });
  boolean password="password".equals(cfg.getString("auth"));
  if(!password)ssh.addIdentity("Android",Main.decode(args.getString(3)),null,null);
  Session session=ssh.getSession(cfg.getString("user"),cfg.getString("host"),cfg.getInt("port"));
  session.setConfig("StrictHostKeyChecking","yes");session.setConfig("PreferredAuthentications",password?"password":"publickey");
  if(password)session.setPassword(args.getString(2));
  try{
   session.setTimeout(60000);session.connect(15000);
   ChannelSftp s=(ChannelSftp)session.openChannel("sftp");s.connect(15000);
   s.cd(cfg.getString("folder"));String sub="waci-"+tid;
   try{s.mkdir(sub);}catch(SftpException e){if(!s.lstat(sub).isDir())throw e;}
   s.chmod(0700,sub);s.cd(sub);
   Set<String> names=new HashSet<>();
   for(Object obj:s.ls(".")){ChannelSftp.LsEntry e=(ChannelSftp.LsEntry)obj;if(e.getAttrs().isReg())names.add(e.getFilename());}
   if(down){
    for(String n:names){File target=null;if(snap.matcher(n).matches()&&!n.equals(mine))target=new File(stage,n);
     if(bin.matcher(n).matches()&&!app.file("vault/files/"+n).exists())target=new File(files,n);
     if(target!=null)Files.write(target.toPath(),Main.limited(s.get(n),128*1024*1024));
    }
   }else{
    for(File f:Objects.requireNonNull(files.listFiles()))if(bin.matcher(f.getName()).matches()&&!names.contains(f.getName()))publish(s,f);
    for(File f:Objects.requireNonNull(files.listFiles())){
     if(bin.matcher(f.getName()).matches()&&!names.contains(f.getName()+".bak")){
      File copy=new File(stage,f.getName()+".bak");
      Files.copy(f.toPath(),copy.toPath());publish(s,copy);
     }
    }
    for(File f:Objects.requireNonNull(stage.listFiles()))if(f.getName().endsWith(".wabak"))publish(s,f);
    publish(s,new File(stage,mine));
   }
  }finally{session.disconnect();}
 }
 void publish(ChannelSftp s,File f)throws Exception{
  String tmp=".upload-"+UUID.randomUUID();
  try(InputStream in=new FileInputStream(f)){s.put(in,tmp);s.chmod(0600,tmp);s.rename(tmp,f.getName());}
  catch(Exception e){try{s.rm(tmp);}catch(Exception ignored){}throw e;}
 }
 Map<String,Uri> children(Uri tree,Uri parent)throws IOException{
  String id=DocumentsContract.getDocumentId(parent);Map<String,Uri> result=new HashMap<>();
  String[] cols={"document_id","_display_name"};
  try(Cursor c=app.getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree,id),cols,null,null,null)){
   if(c==null)throw new IOException("Ordner nicht lesbar.");while(c.moveToNext())result.put(c.getString(1),DocumentsContract.buildDocumentUriUsingTree(tree,c.getString(0)));
  }return result;
 }
 void folder(String location,File stage,File files,String mine,Pattern snap,Pattern bin,boolean down)throws Exception{
  Uri tree=Uri.parse(location),root=DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
  ContentResolver cr=app.getContentResolver();Map<String,Uri> docs=children(tree,root);Uri dir=docs.get("files");
  if(dir==null)dir=Objects.requireNonNull(DocumentsContract.createDocument(cr,root,DocumentsContract.Document.MIME_TYPE_DIR,"files"));
  Map<String,Uri> blobs=children(tree,dir);String prefix=mine.substring(0,mine.length()-6);
  if(down){
   for(Map.Entry<String,Uri> e:docs.entrySet())if(snap.matcher(e.getKey()).matches()&&!e.getKey().startsWith(prefix+"."))Files.write(new File(stage,e.getKey()).toPath(),Main.limited(cr.openInputStream(e.getValue()),128*1024*1024));
   for(Map.Entry<String,Uri> e:blobs.entrySet())if(bin.matcher(e.getKey()).matches()&&!app.file("vault/files/"+e.getKey()).exists())Files.write(new File(files,e.getKey()).toPath(),Main.limited(cr.openInputStream(e.getValue()),26*1024*1024));
  }else{
   for(File f:Objects.requireNonNull(files.listFiles()))if(bin.matcher(f.getName()).matches()&&!blobs.containsKey(f.getName()))publish(cr,dir,f,f.getName());
   publish(cr,root,new File(stage,mine),prefix+"."+UUID.randomUUID()+".wsync");
   for(Map.Entry<String,Uri> e:docs.entrySet())if(snap.matcher(e.getKey()).matches()&&e.getKey().startsWith(prefix+"."))DocumentsContract.deleteDocument(cr,e.getValue());
  }
 }
 void publish(ContentResolver cr,Uri dir,File f,String name)throws Exception{
  Uri tmp=Objects.requireNonNull(DocumentsContract.createDocument(cr,dir,"application/octet-stream",".upload-"+UUID.randomUUID()));
  try{try(OutputStream o=cr.openOutputStream(tmp,"wt")){Files.copy(f.toPath(),o);}if(DocumentsContract.renameDocument(cr,tmp,name)==null)throw new IOException("Datei konnte nicht veröffentlicht werden.");}
  catch(Exception e){DocumentsContract.deleteDocument(cr,tmp);throw e;}
 }
}
