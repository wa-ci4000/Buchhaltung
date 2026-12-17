'use strict';
const fs=require('fs'),path=require('path');
const [root='.',version]=process.argv.slice(2);
if(!/^\d+\.\d+\.\d+$/.test(version||''))throw Error('Aufruf: node patches/set-version.cjs <Wurzel> <x.y.z>');
const f=path.join(path.resolve(root),'desktop/package.json'),p=JSON.parse(fs.readFileSync(f,'utf8'));
p.version=version;fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n');console.log('Version gesetzt:',version);
