'use strict';
const mobile=(()=>{
  function call(op,...args){
    const r=JSON.parse(Native.invoke(op,JSON.stringify(args)));
    if(r.error){const e=new Error(r.error);e.code=r.code;throw e}return r.data;
  }
  class Bytes extends Uint8Array {
    static from(x,fmt){
      if(typeof x==='string')return fmt==='base64'?Bytes.from(Uint8Array.from(atob(x),c=>c.charCodeAt(0))):Bytes.from(new TextEncoder().encode(x));
      return new Bytes(x);
    }
    toString(fmt){
      if(fmt==='hex')return Array.from(this,n=>n.toString(16).padStart(2,'0')).join('');
      if(fmt!=='base64')return new TextDecoder().decode(this);
      let out='';for(let i=0;i<this.length;i+=8192)out+=String.fromCharCode(...this.subarray(i,i+8192));return btoa(out);
    }
  }
  const b64=x=>Bytes.from(x).toString('base64'), bin=s=>Bytes.from(s,'base64');
  const fs={existsSync:p=>call('exists',p),mkdirSync:p=>call('mkdir',p),renameSync:(a,b)=>call('rename',a,b),
    writeFileSync:(p,x)=>call('write',p,b64(x)),readFileSync:(p,fmt)=>{const b=bin(call('read',p));return fmt?b.toString():b},
    readdirSync:p=>call('list',p),copyFileSync:(a,b)=>call('copy',a,b)};
  function digest(key){return {update:x=>({digest:fmt=>{const b=bin(call('hash',key?b64(key):'',b64(x)));return fmt?b.toString(fmt):b}})}}
  return {call,b64,bin,fs,Buffer:Bytes,path:{join:(...p)=>p.join('/'),basename:p=>p.split(/[\\/]/).pop()},
    uuid:()=>call('uuid'),crypto:{randomBytes:n=>bin(call('random',n)),createHash:()=>digest(),createHmac:(_,k)=>digest(k)},
    kdf:(pw,salt)=>bin(call('kdf',pw,b64(salt))),enc:(k,v)=>bin(call('enc',b64(k),b64(v))),dec:(k,v)=>bin(call('dec',b64(k),b64(v)))};
})();
