import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';
const port=3117,base=`http://127.0.0.1:${port}`;
await new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(port,'127.0.0.1',()=>s.close(resolve));});
async function run(enabled){
 const production=process.env.WORLD_LAB_PRODUCTION==='1';
 const server=spawn(process.execPath,['node_modules/next/dist/bin/next',production?'start':'dev','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,ENABLE_WORLD_LAB:enabled?'1':'0',NEXT_TELEMETRY_DISABLED:'1'},stdio:'ignore',detached:true});
 let browser;
 try{
  let ready=false;
  for(let i=0;i<60;i++){if(server.exitCode!==null||server.signalCode!==null)throw Error('World Lab server exited');try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await delay(1000);}
  assert.ok(ready,'World Lab server ready');
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],...(process.env.SMART_ENGLISH_LAB_CHROMIUM?{executablePath:process.env.SMART_ENGLISH_LAB_CHROMIUM}:{})});
  const page=await browser.newPage();
  const scripts=[];page.on('request',request=>{if(request.url().includes('/_next/static/chunks/')&&request.url().includes('.js'))scripts.push(request.url());});
  const response=await page.goto(base+'/world-lab');
  if(!enabled){assert.equal(response.status(),404);return;}
  assert.equal(response.status(),200);
  await page.getByRole('heading',{name:'Khám phá ở chế độ 2D'}).waitFor();
  await page.getByRole('button',{name:'Lantern street / Phố đèn lồng'}).click();
  await page.getByText('Lantern street / Phố đèn lồng',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Về điểm bắt đầu'}).click();
  assert.match(await page.locator('[aria-live="polite"]').innerText(),/Town square/);
  assert.equal(await page.locator('canvas').count(),0);
  const talk=page.getByRole('button',{name:'Trò chuyện',exact:true});
  await talk.focus();await page.keyboard.press('Enter');
  await page.getByText('Hello! Welcome to the town square.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Ask for directions / Hỏi đường'}).click();
  await page.getByText('The lantern street is next to the square.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Góc phố',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Góc phố',exact:true}).getAttribute('aria-pressed'),'true');
  const before3d=scripts.length;
  const sceneRequests=[];
  const capture=request=>{if(request.url().startsWith(base))sceneRequests.push(request);};
  page.on('request',capture);
  await page.getByRole('button',{name:'Thử chế độ 3D'}).click();
  const canvas=page.locator('[data-world-renderer="3d"] canvas');
  await canvas.waitFor({state:'visible',timeout:30000});
  assert.ok(scripts.length>before3d,'3D selection loads additional JavaScript on demand');
  const details=await canvas.evaluate(el=>{const gl=el.getContext('webgl2');return {version:gl?.getParameter(gl.VERSION),canLose:!!gl?.getExtension('WEBGL_lose_context')};});
  assert.match(details.version,/WebGL 2/);assert.equal(details.canLose,true);
  await page.getByText('The lantern street is next to the square.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Toàn cảnh',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Toàn cảnh',exact:true}).getAttribute('aria-pressed'),'true');
  const bytes=await page.evaluate(async()=>{
   const entries=performance.getEntriesByType('resource').filter(e=>e.name.includes('/_next/static/chunks/')&&e.name.includes('.js'));
   const urls=[...new Set(entries.map(e=>e.name))];
   return Object.fromEntries(await Promise.all(urls.map(async url=>{
    const response=await fetch(url);
    if(!response.ok)throw Error('Unable to measure a loaded JavaScript chunk');
    return [url,(await response.arrayBuffer()).byteLength];
   })));
  });
  const beforeUrls=new Set(scripts.slice(0,before3d));
  const added=Object.entries(bytes).filter(([url])=>!beforeUrls.has(url));
  assert.ok(added.length>0&&added.every(([,size])=>Number.isSafeInteger(size)&&size>0),'complete decoded chunk byte measurement');
  const sceneBytes=added.reduce((sum,[,size])=>sum+size,0);
  assert.ok(sceneBytes>0,'lazy 3D code measurement');
  if(production)assert.ok(sceneBytes<=3_000_000,`production lazy 3D code bytes ${sceneBytes} exceed budget`);
  assert.equal(sceneRequests.filter(request=>/\.(glb|gltf|png|jpe?g|webp)(?:\?|$)/i.test(request.url())).length,0);
  page.off('request',capture);
  console.log(`${production?'Production':'Development'} lazy 3D JavaScript bytes (decoded response bodies): ${sceneBytes}; external scene assets: 0.`);
  await page.getByRole('button',{name:'Lantern street / Phố đèn lồng'}).click();
  await canvas.evaluate(el=>el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByText(/3D bị gián đoạn/).waitFor();
  assert.equal(await page.locator('canvas').count(),0);
  assert.match(await page.locator('[aria-live="polite"]').innerText(),/Lantern street/);
  await page.getByRole('button',{name:'Thử chế độ 3D'}).click();
  await page.locator('[data-world-renderer="3d"] canvas').waitFor({state:'visible',timeout:30000});
  await page.getByRole('button',{name:'Dùng chế độ 2D'}).click();
  assert.equal(await page.locator('canvas').count(),0);
  const touch=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:3});
  await touch.goto(base+'/world-lab');await touch.getByRole('button',{name:'Lantern street / Phố đèn lồng'}).tap();
  await touch.getByRole('button',{name:'Trò chuyện',exact:true}).tap();
  await touch.getByText('Hello! Would you like to see the lanterns?',{exact:true}).waitFor();
  await touch.getByRole('button',{name:'Kết thúc trò chuyện'}).tap();
  await touch.getByRole('button',{name:'Thử chế độ 3D'}).tap();
  const mobileCanvas=touch.locator('[data-world-renderer="3d"] canvas');
  await mobileCanvas.waitFor({state:'visible',timeout:30000});
  const mobileDimensions=await mobileCanvas.evaluate(el=>({dpr:el.width/el.clientWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}));
  assert.ok(mobileDimensions.dpr<=1.27,'renderer DPR cap');assert.equal(mobileDimensions.overflow,false,'small viewport horizontal overflow');
  await touch.getByRole('button',{name:'Đo hiệu năng 3D'}).tap();
  const report=touch.locator('[data-frame-report]');
  await report.waitFor({state:'visible',timeout:15000});
  const measured=JSON.parse(await report.getAttribute('data-frame-report'));
  assert.equal(measured.samples,60);assert.ok(Number.isFinite(measured.observedFps)&&measured.observedFps>0);assert.ok(Number.isFinite(measured.p95Ms)&&measured.p95Ms>0);
  console.log('World diagnostic on desktop mobile emulation (not physical phone acceptance): '+JSON.stringify(measured));
  await touch.getByRole('button',{name:'Dùng chế độ 2D'}).tap();assert.equal(await mobileCanvas.count(),0);
  await touch.close();
  const reduced=await browser.newPage({reducedMotion:'reduce'});
  await reduced.goto(base+'/world-lab');await reduced.getByRole('button',{name:'Thử chế độ 3D'}).click();
  await reduced.getByText(/giảm chuyển động/).waitFor();assert.equal(await reduced.locator('canvas').count(),0);await reduced.close();
  const noWebgl=await browser.newPage();
  await noWebgl.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
  await noWebgl.goto(base+'/world-lab');await noWebgl.getByRole('button',{name:'Thử chế độ 3D'}).click();
  await noWebgl.getByText(/3D không khả dụng/).waitFor();assert.equal(await noWebgl.locator('canvas').count(),0);await noWebgl.close();
  console.log('World lab: disabled route, real WebGL2, context loss/retry, 2D, unavailable and reduced motion PASS; keyboard/touch, camera controls and shared dialogue PASS');
 }finally{
  await browser?.close();
  if(server.pid&&server.exitCode===null&&server.signalCode===null){
   try{if(process.platform==='win32')execFileSync('taskkill',['/pid',String(server.pid),'/t','/f'],{stdio:'ignore'});else process.kill(-server.pid,'SIGTERM');}catch{}
   for(let i=0;i<50&&server.exitCode===null&&server.signalCode===null;i++)await delay(100);
   if(server.exitCode===null&&server.signalCode===null){
    try{if(process.platform==='win32')execFileSync('taskkill',['/pid',String(server.pid),'/t','/f'],{stdio:'ignore'});else process.kill(-server.pid,'SIGKILL');}catch{}
    for(let i=0;i<50&&server.exitCode===null&&server.signalCode===null;i++)await delay(100);
   }
   assert.ok(server.exitCode!==null||server.signalCode!==null,'World Lab child must exit before next build/server');
  }
 }
}
await run(false);
await run(true);
