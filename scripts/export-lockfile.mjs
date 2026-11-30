// Temporary bootstrap transfer: only package-lock.json, never env/runtime config.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const raw=readFileSync('package-lock.json');
const lock=JSON.parse(raw);
for(const p of Object.values(lock.packages??{})){
 if(p.resolved && !/^https:\/\/registry\.npmjs\.org\//.test(p.resolved))throw new Error('Unexpected dependency source');
}
console.log('LOCKFILE_SHA256 '+createHash('sha256').update(raw).digest('hex'));
const encoded=raw.toString('base64');
for(let i=0;i<encoded.length;i+=4000) console.log('LOCKFILE_CHUNK '+String(i/4000).padStart(4,'0')+' '+encoded.slice(i,i+4000));
