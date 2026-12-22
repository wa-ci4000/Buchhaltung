"""Offline RSA signing for APK Signature Scheme v2; checked by Android apksigner."""
import base64
import hashlib
import json
import shutil
import struct
import sys
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding

root=Path(__file__).resolve().parent
cert=x509.load_pem_x509_certificate((root/'release-cert.pem').read_bytes())
pub=cert.public_key()
out=root/'out'
u32=lambda x:struct.pack('<I',x)
lp=lambda s:u32(len(s))+s
alg=u32(0x0103)

def sections(data):
    pos=data.rfind(b'PK\x05\x06',max(0,len(data)-65557))
    if pos<0 or pos+22+struct.unpack_from('<H',data,pos+20)[0]!=len(data):raise ValueError('Ungültiges ZIP-Ende')
    offset=struct.unpack_from('<I',data,pos+16)[0]
    if data[offset:offset+4]!=b'PK\x01\x02':raise ValueError('Ungültiges ZIP-Verzeichnis')
    return data[:offset],data[offset:pos],bytearray(data[pos:])

def sign_data(parts):
    chunks=[]
    for part in parts:
        for i in range(0,len(part),1048576):
            block=part[i:i+1048576]
            chunks.append(hashlib.sha256(b'\xa5'+u32(len(block))+block).digest())
    digest=hashlib.sha256(b'\x5a'+u32(len(chunks))+b''.join(chunks)).digest()
    return lp(lp(alg+lp(digest)))+lp(lp(cert.public_bytes(serialization.Encoding.DER)))+lp(b'')

if __name__=='__main__':
    out.mkdir(exist_ok=True)
    apk=out/'unsigned.apk'
    if sys.argv[1]=='prepare':shutil.copyfile(root/'app/build/outputs/apk/release/app-release-unsigned.apk',apk)
    a,b,e=sections(apk.read_bytes())
    payload=sign_data((a,b,e))
    if sys.argv[1]=='prepare':
        print('SIGN_REQUEST='+hashlib.sha256(payload).hexdigest())
    else:
        req=json.loads((root/'signature.json').read_text())
        sig=base64.b64decode(req['signature'])
        pub.verify(sig,payload,padding.PKCS1v15(),hashes.SHA256())
        spki=pub.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
        signer=lp(payload)+lp(lp(alg+lp(sig)))+lp(spki)
        value=lp(lp(signer))
        pair=struct.pack('<Q',len(value)+4)+u32(0x7109871a)+value
        size=struct.pack('<Q',len(pair)+24)
        block=size+pair+size+b'APK Sig Block 42'
        struct.pack_into('<I',e,16,len(a)+len(block))
        (out/'WA-Ci-Buchhaltung.apk').write_bytes(a+block+b+e)
