// Isolated local REST Auth + Data API test. No credentials logged.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js',import.meta.url));
const status=JSON.parse(execFileSync(process.execPath,[cli,'status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const url=status.API_URL??status.api_url;
const key=status.PUBLISHABLE_KEY??status.ANON_KEY??status.publishable_key??status.anon_key;
assert.ok(typeof url==='string'&&/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url),'local stack only');
assert.ok(typeof key==='string'&&key.length>10,'local public key available');
async function req(path,{method='GET',body,token,prefer}={}){
 const response=await fetch(url+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(prefer?{Prefer:prefer}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const text=await response.text();let data;try{data=JSON.parse(text)}catch{data=null}return {status:response.status,data};
}
const stamp=Date.now();
async function account(n){
 const email='synthetic-'+stamp+'-'+n+'@example.com',password='Test-only-'+crypto.randomUUID();
 const s=await req('/auth/v1/signup',{method:'POST',body:{email,password}});
 assert.ok(s.status>=200&&s.status<300,'local signup');
 const login=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
 assert.equal(login.status,200,'local login');
 assert.ok(login.data?.access_token&&login.data?.user?.id);
 return {id:login.data.user.id,token:login.data.access_token,refresh:login.data.refresh_token};
}
const a=await account('a'),b=await account('b');
for(const u of [a,b]){const p=await req('/rest/v1/profiles',{method:'POST',token:u.token,body:{user_id:u.id},prefer:'return=minimal'});assert.equal(p.status,201,'own insert')}
const anon=await req('/rest/v1/profiles?select=user_id');assert.ok(anon.status>=400,'anon denied');
const mine=await req('/rest/v1/profiles?select=user_id',{token:a.token});assert.equal(mine.status,200);assert.deepEqual(mine.data,[{user_id:a.id}]);
const other=await req('/rest/v1/profiles?select=user_id&user_id=eq.'+b.id,{token:a.token});assert.deepEqual(other.data,[]);
const forbidden=await req('/rest/v1/profiles?user_id=eq.'+a.id,{method:'PATCH',token:a.token,body:{user_id:b.id}});assert.ok(forbidden.status>=400,'ownership mutation denied');
const role=await req('/rest/v1/user_roles?select=*',{token:a.token});assert.ok(role.status>=400,'private role inaccessible');
const gardenAnon=await req('/rest/v1/rpc/garden_status',{method:'POST',body:{}});
assert.ok(gardenAnon.status>=400,'anonymous garden denied');
const gardenA=await req('/rest/v1/rpc/garden_status',{method:'POST',body:{},token:a.token});
assert.equal(gardenA.status,200,'own garden status');assert.equal(gardenA.data.wateredDays,0);assert.equal(gardenA.data.available,false,'no unreviewed vocabulary published');
const gardenClaim=await req('/rest/v1/rpc/garden_checkin',{method:'POST',body:{},token:a.token});
assert.equal(gardenClaim.status,200);assert.equal(gardenClaim.data.dew,20);
const gardenB=await req('/rest/v1/rpc/garden_status',{method:'POST',body:{},token:b.token});
assert.equal(gardenB.status,200);assert.equal(gardenB.data.dew,0,'garden rewards isolated');
const directWords=await req('/rest/v1/vocabulary_entries?select=*',{token:a.token});
assert.ok(directWords.status>=400,'private word bank denied');
const refresh=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:a.refresh}});assert.equal(refresh.status,200,'refresh');
const logout=await req('/auth/v1/logout?scope=local',{method:'POST',token:refresh.data.access_token});assert.ok(logout.status>=200&&logout.status<300,'logout');
const after=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh.data.refresh_token}});assert.ok(after.status>=400,'revoked refresh denied');
console.log('Local REST Auth, isolation and refresh/logout smoke PASS');
