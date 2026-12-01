// Real browser session + Next.js server actions against the same isolated Docker stack.
// No test-only application routes, no bypassed auth, no hosted credentials.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {setTimeout as delay} from 'node:timers/promises';
export async function browserAcceptance({engagementConfigs,api,key,studioDb,learningDb,author,reviewer,student,source,objective,publicationId,stamp,missionTitle,admin,sharedGardenStudent,sharedMission,readingId:previewReadingId,retireReading,assessmentStudent,assessmentId,assessmentMission,retireAssessment,assessmentVariants,contextWord,listeningStudent,listeningMission,listeningObjective,writingStudent,writingMission,writingObjective}){
 const origin='http://127.0.0.1:3001';
 assert.match(api,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
 for(const raw of [studioDb,learningDb])assert.ok(['127.0.0.1','localhost'].includes(new URL(raw).hostname));
 assert.ok(!process.env.VERCEL,'isolated lab only');
 // Never attach to a leftover or unrelated server using stale test credentials.
 await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',reject);probe.listen(3001,'127.0.0.1',()=>probe.close(resolve));});
 // Use the same production build mode as deployment rather than an HMR server.
 // NEXT_PUBLIC values must be supplied to the build and start process together.
 const labEnv={...process.env,NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key,SITE_URL:origin,
   ENABLE_PASSWORD_LOGIN:'1',ENABLE_GOOGLE_AUTH:'0',ENABLE_CONTENT_STUDIO:'1',STUDIO_DB_URL:studioDb,STUDIO_DB_LOCAL_TEST:'1',
   ENABLE_LEARNING:'1',LEARNING_DB_URL:learningDb,LEARNING_DB_LOCAL_TEST:'1',ENABLE_WORLD_LAB:'1',ENABLE_MISSION_WORLD_LAB:'1',NEXT_TELEMETRY_DISABLED:'1',ENABLE_SHARED_GARDEN_LAB:'1',ENABLE_SHARED_MISSION_LAB:'1',ENABLE_VOCABULARY_STUDIO_LAB:'1',SHARED_GARDEN_LAB_LEARNER:sharedGardenStudent.id,ENABLE_READING_STUDIO_LAB:'1',READING_STUDIO_LAB_LEARNER:student.id,READING_STUDIO_LAB_EXERCISE:previewReadingId,ENABLE_READING_ASSESSMENT_LAB:'1',READING_ASSESSMENT_LAB_LEARNER:assessmentStudent.id,READING_ASSESSMENT_LAB_EXERCISE:assessmentId,READING_ASSESSMENT_LAB_MISSION:assessmentMission,READING_ASSESSMENT_LAB_VARIANTS:JSON.stringify(assessmentVariants),ENABLE_LISTENING_PRACTICE_LAB:'1',LISTENING_PRACTICE_LAB_LEARNER:student.id,ENABLE_LISTENING_MISSION_LAB:'1',LISTENING_MISSION_LAB_LEARNER:listeningStudent.id,LISTENING_MISSION_LAB_MISSION:listeningMission,LISTENING_MISSION_LAB_OBJECTIVE:listeningObjective,ENABLE_WRITING_STUDIO_LAB:'1',WRITING_STUDIO_LAB_LEARNER:student.id,ENABLE_WRITING_MISSION_LAB:'1',WRITING_MISSION_LAB_LEARNER:writingStudent.id,WRITING_MISSION_LAB_MISSION:writingMission,WRITING_MISSION_LAB_OBJECTIVE:writingObjective,ENABLE_SPEAKING_STUDIO_LAB:'1',SPEAKING_STUDIO_LAB_LEARNER:student.id,ENABLE_COMPANION_LAB:'1',COMPANION_LAB_LEARNER:student.id,COMPANION_GATEWAY_MODE:'fixture',WRITING_FEEDBACK_MODE:'fixture',PRONUNCIATION_LAB_MODE:'fixture',ENABLE_ROLEPLAY_LAB:'1',ROLEPLAY_GATEWAY_MODE:'fixture',ENABLE_ENGAGEMENT_LAB:'1',ENGAGEMENT_ARENA_MISSION:engagementConfigs[0].missionId,ENGAGEMENT_ARENA_OBJECTIVE:engagementConfigs[0].objectiveId,ENGAGEMENT_GAME_MISSION:engagementConfigs[1].missionId,ENGAGEMENT_GAME_OBJECTIVE:engagementConfigs[1].objectiveId};
 console.log('Building isolated authenticated production browser fixture');
 try{execFileSync(process.execPath,['node_modules/next/dist/bin/next','build'],{env:labEnv,stdio:'ignore',timeout:600000});}
 catch{throw new Error('Isolated authenticated production build failed; inspect locally with synthetic credentials only');}
 // Reuse this exact build for the World Lab byte budget and mobile smoke.
 // No second build/workflow; no development bundle used as release-size evidence.
 console.log('Running World Lab acceptance against the isolated production build');
 execFileSync(process.execPath,[fileURLToPath(new URL('./world-lab-smoke.mjs',import.meta.url))],{
  env:{...labEnv,WORLD_LAB_PRODUCTION:'1',ENABLE_MISSION_WORLD_LAB:'0'},stdio:'inherit',timeout:180000
 });
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3001'],{
  env:labEnv,stdio:'ignore',detached:true
 });
 let chrome;
 let stage='start';
 try{
  let ready=false;
  for(let i=0;i<90;i++){
   if(child.exitCode!==null||child.signalCode!==null)throw new Error('Next production server exited');
   try{const r=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(3000)});if(r.ok){ready=true;break}}catch{/* wait for startup */}
   await delay(1000);
  }
  assert.ok(ready,'Next production server ready');
  chrome=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],...(process.env.SMART_ENGLISH_LAB_CHROMIUM?{executablePath:process.env.SMART_ENGLISH_LAB_CHROMIUM}:{channel:'chromium'})});
  const context=()=>chrome.newContext({viewport:{width:390,height:844}});
  async function login(user){
   const ctx=await context(),page=await ctx.newPage();page.setDefaultTimeout(30000);
   // Record only allowlisted navigation paths/statuses. Never log cookies, request
   // bodies, credentials, arbitrary query strings or raw application responses.
   const navigation=[],loginPosts=[];
   page.on('framenavigated',frame=>{if(frame===page.mainFrame()){const u=new URL(frame.url());if(u.origin===origin&&navigation.length<16){const error=u.searchParams.get('error');navigation.push({path:['/login','/today'].includes(u.pathname)?u.pathname:'other',error:['invalid','profile','unavailable'].includes(error)?error:null});}}});
   page.on('response',response=>{const u=new URL(response.url());if(u.origin===origin&&u.pathname==='/login'&&response.request().method()==='POST'&&loginPosts.length<8)loginPosts.push(response.status());});
   try{
    const response=await page.goto(origin+'/login');
    assert.equal(response?.status(),200);
    await page.getByLabel('Email',{exact:true}).fill(user.email);
    await page.getByLabel('Mật khẩu',{exact:true}).fill(user.password);
    await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await page.waitForURL(origin+'/today');
    await page.getByRole('heading',{name:'Hành trình hôm nay'}).waitFor();
   }catch(error){console.error('Login diagnostic (allowlisted path/error and POST status): '+JSON.stringify({navigation,loginPosts}));throw error;}
   return {ctx,page};
  }
  stage='author draft';
  const authorBrowser=await login(author),p=authorBrowser.page;
  assert.equal(await p.getByRole('link',{name:'Listening Studio — luyện nghe',exact:true}).count(),0);
  assert.equal((await p.goto(origin+'/listening-studio'))?.status(),404);
  assert.equal((await p.goto(origin+'/writing-studio'))?.status(),404);
  assert.equal((await p.goto(origin+'/speaking-studio'))?.status(),404);
  assert.equal((await p.goto(origin+'/companion'))?.status(),404);
  assert.equal((await p.goto(origin+'/roleplay'))?.status(),404);
  assert.equal((await p.goto(origin+'/engagement'))?.status(),404);
  await p.goto(origin+'/studio');
  const title='Browser original '+stamp,code='browser-'+stamp;
  await p.getByLabel('Mã nội dung').fill(code);
  stage='author select source and objective';
  const sourceField=p.getByRole('combobox',{name:'Nguồn',exact:true});
  const objectiveField=p.getByRole('combobox',{name:'Mục tiêu học tập',exact:true});
  await sourceField.selectOption(source);
  await objectiveField.selectOption(objective);
  assert.equal(await sourceField.inputValue(),source);
  assert.equal(await objectiveField.inputValue(),objective);
  stage='author submit draft';
  await p.getByLabel('Tiêu đề').fill(title);
  await p.getByLabel('Nội dung',{exact:true}).fill('Walk past the library. Stop at the museum.');
  await p.getByRole('button',{name:'Tạo nháp'}).click();
  const article=page=>page.locator('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
  await article(p).getByText('Nháp / chờ duyệt',{exact:false}).waitFor();
  assert.equal(await article(p).getByRole('button',{name:'Gửi kiểm duyệt'}).count(),0);

  stage='author exercise draft';
  await p.goto(origin+'/studio/exercises');
  const question='Complete: Stop at ___. '+stamp;
  const form=p.getByRole('form',{name:'Tạo câu trả lời ngắn'});
  await form.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
  await form.getByRole('combobox',{name:'Dạng bài',exact:true}).selectOption('fill-in-blank');
  await form.getByLabel('Mã câu hỏi').fill('browser-question-'+stamp);
  await form.getByLabel('Câu hỏi',{exact:true}).fill(question);
  await form.getByLabel('Đáp án chấp nhận',{exact:false}).fill('At the park.');
  await form.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
  const questionCard=page=>page.locator('article').filter({has:page.getByRole('heading',{name:question,exact:true})});
  await questionCard(p).getByText('Chờ duyệt',{exact:false}).waitFor();
  await questionCard(p).getByText('Điền một chỗ trống',{exact:true}).waitFor();
  assert.equal(await questionCard(p).getByRole('button',{name:'Duyệt câu hỏi'}).count(),0);
  const structuredCases=[
   {type:'multiple-answer',form:'Tạo Chọn nhiều đáp án',prompt:'Choose two directions. '+stamp,items:'Left\nApple\nRight',solution:'1 3'},
   {type:'sentence-order',form:'Tạo Sắp xếp câu',prompt:'Order the words. '+stamp,items:'straight\nGo',solution:'2 1'},
   {type:'matching',form:'Tạo Nối cặp',prompt:'Match the directions. '+stamp,items:'Phải\nTrái',leftItems:'Left\nRight',solution:'2 1'}
  ];
  for(const item of structuredCases){
   stage='author '+item.type;
   const f=p.getByRole('form',{name:item.form,exact:true});
   await f.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
   await f.getByLabel('Mã câu hỏi').fill('browser-'+item.type+'-'+stamp);
   await f.getByLabel('Câu hỏi',{exact:true}).fill(item.prompt);
   if(item.leftItems)await f.getByLabel('Vế trái',{exact:false}).fill(item.leftItems);
   await f.locator('textarea[name=items]').fill(item.items);
   await f.getByLabel('Chỉ số đáp án').fill(item.solution);
   await f.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
   await p.locator('article').filter({has:p.getByRole('heading',{name:item.prompt,exact:true})}).getByText('Chờ duyệt',{exact:false}).waitFor();
  }
  stage='author open cloze';
  const slotPrompt='Go ___ and turn ___. '+stamp;
  const sf=p.getByRole('form',{name:'Tạo điền nhiều chỗ trống',exact:true});
  await sf.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
  await sf.getByRole('combobox',{name:'Dạng bài',exact:true}).selectOption('open-cloze');
  await sf.getByLabel('Mã câu hỏi').fill('browser-slots-'+stamp);
  await sf.getByLabel('Câu hỏi',{exact:true}).fill(slotPrompt);
  await sf.getByLabel('Đáp án ô 1',{exact:true}).fill('straight\nahead');
  await sf.getByLabel('Đáp án ô 2',{exact:true}).fill('left');
  await sf.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
  const slotCard=page=>page.locator('article').filter({has:page.getByRole('heading',{name:slotPrompt,exact:true})});
  await slotCard(p).getByText('Chờ duyệt',{exact:false}).waitFor();
  stage='author cloze choice';
  const choicePrompt='Walk ___ the bridge and turn ___. '+stamp;
  const cf=p.getByRole('form',{name:'Tạo Cloze Choice',exact:true});
  await cf.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
  await cf.getByLabel('Mã câu hỏi').fill('browser-choice-slots-'+stamp);
  await cf.getByLabel('Câu hỏi',{exact:true}).fill(choicePrompt);
  await cf.getByLabel('Lựa chọn ô 1',{exact:true}).fill('under\nacross');
  await cf.getByLabel('Lựa chọn ô 2',{exact:true}).fill('left\nright');
  await cf.getByLabel('Chỉ số đáp án').fill('2 1');
  await cf.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
  const choiceCard=page=>page.locator('article').filter({has:page.getByRole('heading',{name:choicePrompt,exact:true})});
  await choiceCard(p).getByText('Chờ duyệt',{exact:false}).waitFor();
  stage='author gapped text';
  const gapPrompt='Lan saw clouds. ___ It began raining. ___ She stayed dry. '+stamp;
  const gf=p.getByRole('form',{name:'Tạo Gapped Text',exact:true});
  await gf.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
  await gf.getByLabel('Mã câu hỏi').fill('browser-gaps-'+stamp);
  await gf.getByLabel('Câu hỏi',{exact:true}).fill(gapPrompt);
  await gf.locator('textarea[name=items]').fill('The book was red.\nThe sky grew dark.\nShe took an umbrella.');
  await gf.getByLabel('Chỉ số đáp án').fill('2 3');
  await gf.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
  const gapCard=page=>page.locator('article').filter({has:page.getByRole('heading',{name:gapPrompt,exact:true})});
  await gapCard(p).getByText('Chờ duyệt',{exact:false}).waitFor();
  stage='author reading comprehension';
  const readingPrompt='Which way should you turn at the park? '+stamp;
  const rf=p.getByRole('form',{name:'Tạo trắc nghiệm',exact:true});
  await rf.getByRole('combobox',{name:'Nội dung nguồn'}).selectOption(publicationId);
  await rf.getByRole('combobox',{name:'Dạng bài',exact:true}).selectOption('reading-comprehension');
  await rf.getByLabel('Mã câu hỏi').fill('browser-reading-'+stamp);
  await rf.getByLabel('Câu hỏi',{exact:true}).fill(readingPrompt);
  await rf.getByLabel('Lựa chọn A',{exact:true}).fill('Left');
  await rf.getByLabel('Lựa chọn B',{exact:true}).fill('Right');
  await rf.getByRole('combobox',{name:'Đáp án đúng',exact:true}).selectOption('option-a');
  await rf.getByRole('button',{name:'Tạo câu hỏi nháp'}).click();
  const readingCard=page=>page.locator('article').filter({has:page.getByRole('heading',{name:readingPrompt,exact:true})});
  await readingCard(p).getByText('Chờ duyệt',{exact:false}).waitFor();
  await authorBrowser.ctx.close();
  stage='review and publish';
  const reviewerBrowser=await login(reviewer),r=reviewerBrowser.page;
  await r.goto(origin+'/studio');
  const card=article(r);
  // Scope forms with a CSS :has selector rather than depending on row order.
  for(const dimension of ['pedagogy','rights']){
   stage='review '+dimension;
   const form=card.locator('form:has(input[name="dimension"][value="'+dimension+'"])');
   await form.locator('textarea[name=note]').fill('Synthetic browser review');
   await form.getByRole('button',{name:'Gửi kiểm duyệt'}).click();
   await card.locator('form:has(input[name="dimension"][value="'+dimension+'"])').waitFor({state:'detached'});
  }
  stage='publish reviewed passage';
  await card.getByRole('button',{name:'Xuất bản',exact:true}).click();
  await card.getByText('Đang phát hành',{exact:false}).waitFor();
  stage='withdraw publication';
  await card.locator('textarea[name=note]').fill('Synthetic browser withdrawal');
  await card.getByRole('button',{name:'Thu hồi nội dung'}).click();
  await card.getByText('Đã thu hồi',{exact:false}).waitFor();

  stage='review exercise and assemble mission';
  await r.goto(origin+'/studio/exercises');
  const qcard=questionCard(r);
  await qcard.getByText('Đáp án: At the park.',{exact:true}).waitFor();
  await qcard.getByLabel('Ghi chú').fill('Synthetic independent question review');
  await qcard.getByRole('button',{name:'Duyệt câu hỏi'}).click();
  await qcard.getByText('Đã duyệt',{exact:false}).waitFor();
  const [{id:questionId}]=await admin`select id from private.exercise_versions where code=${'browser-question-'+stamp}`;
  const structuredIds=[];
  for(const item of structuredCases){
   stage='review '+item.type;
   const q=r.locator('article').filter({has:r.getByRole('heading',{name:item.prompt,exact:true})});
   await q.getByLabel('Ghi chú').fill('Synthetic independent review');
   await q.getByRole('button',{name:'Duyệt câu hỏi'}).click();
   await q.getByText('Đã duyệt',{exact:false}).waitFor();
   const [{id}]=await admin`select id from private.exercise_versions where code=${'browser-'+item.type+'-'+stamp}`;
   structuredIds.push(id);
  }
  const mf=r.getByRole('form',{name:'Tạo nhiệm vụ'});
  const newTitle='Browser mission '+stamp;
  await mf.getByLabel('Mã nhiệm vụ').fill('browser-mission-'+stamp);
  await mf.getByLabel('Tên nhiệm vụ').fill(newTitle);
  await mf.getByRole('combobox',{name:'Bước 1',exact:true}).selectOption(questionId);
  for(let i=0;i<structuredIds.length;i++)await mf.getByRole('combobox',{name:'Bước '+(i+2),exact:true}).selectOption(structuredIds[i]);
  await mf.getByRole('button',{name:'Phát hành nhiệm vụ'}).click();
  const missionCard=r.locator('article').filter({has:r.getByRole('heading',{name:newTitle,exact:true})});
  await missionCard.getByText('Khả dụng',{exact:false}).waitFor();
  stage='review and publish open cloze';
  await slotCard(r).getByLabel('Ghi chú').fill('Synthetic cloze review');
  await slotCard(r).getByRole('button',{name:'Duyệt câu hỏi'}).click();
  await slotCard(r).getByText('Đã duyệt',{exact:false}).waitFor();
  const [{id:slotId}]=await admin`select id from private.exercise_versions where code=${'browser-slots-'+stamp}`;
  const slotTitle='Browser cloze '+stamp;
  await mf.getByLabel('Mã nhiệm vụ').fill('browser-cloze-'+stamp);
  await mf.getByLabel('Tên nhiệm vụ').fill(slotTitle);
  await mf.getByRole('combobox',{name:'Bước 1',exact:true}).selectOption(slotId);
  for(let i=2;i<=4;i++)await mf.getByRole('combobox',{name:'Bước '+i,exact:true}).selectOption('');
  await mf.getByRole('button',{name:'Phát hành nhiệm vụ'}).click();
  await r.locator('article').filter({has:r.getByRole('heading',{name:slotTitle,exact:true})}).getByText('Khả dụng',{exact:false}).waitFor();
  stage='review and publish cloze choice';
  await choiceCard(r).getByLabel('Ghi chú').fill('Synthetic independent cloze choice review');
  await choiceCard(r).getByRole('button',{name:'Duyệt câu hỏi'}).click();
  await choiceCard(r).getByText('Đã duyệt',{exact:false}).waitFor();
  const [{id:choiceId}]=await admin`select id from private.exercise_versions where code=${'browser-choice-slots-'+stamp}`;
  stage='review gapped text';
  await gapCard(r).getByLabel('Ghi chú').fill('Synthetic independent gapped text review');
  await gapCard(r).getByRole('button',{name:'Duyệt câu hỏi'}).click();
  await gapCard(r).getByText('Đã duyệt',{exact:false}).waitFor();
  const [{id:gapId}]=await admin`select id from private.exercise_versions where code=${'browser-gaps-'+stamp}`;
  stage='review reading comprehension';
  await readingCard(r).getByText('Go straight. Turn left at the park.',{exact:true}).waitFor();
  await readingCard(r).getByLabel('Ghi chú').fill('Synthetic review against bound passage');
  await readingCard(r).getByRole('button',{name:'Duyệt câu hỏi'}).click();
  await readingCard(r).getByText('Đã duyệt',{exact:false}).waitFor();
  const [{id:readingId}]=await admin`select id from private.exercise_versions where code=${'browser-reading-'+stamp}`;
  const choiceTitle='Browser cloze choice '+stamp;
  await mf.getByLabel('Mã nhiệm vụ').fill('browser-choice-mission-'+stamp);
  await mf.getByLabel('Tên nhiệm vụ').fill(choiceTitle);
  await mf.getByRole('combobox',{name:'Bước 1',exact:true}).selectOption(choiceId);
  await mf.getByRole('combobox',{name:'Bước 2',exact:true}).selectOption(gapId);
  await mf.getByRole('combobox',{name:'Bước 3',exact:true}).selectOption(readingId);
  await mf.getByRole('combobox',{name:'Bước 4',exact:true}).selectOption('');
  await mf.getByRole('button',{name:'Phát hành nhiệm vụ'}).click();
  await r.locator('article').filter({has:r.getByRole('heading',{name:choiceTitle,exact:true})}).getByText('Khả dụng',{exact:false}).waitFor();
  stage='student completes expanded variant';
  const variantBrowser=await login(student),vp=variantBrowser.page;
  await vp.goto(origin+'/learn');
  await vp.locator('article').filter({has:vp.getByRole('heading',{name:newTitle,exact:true})}).getByRole('button',{name:'Bắt đầu'}).click();
  await vp.waitForURL(/\/learn\/[0-9a-f-]{36}$/);
  await vp.getByRole('heading',{name:question,exact:true}).waitFor();
  await vp.getByText('Điền một chỗ trống',{exact:true}).waitFor();
  await vp.getByLabel('Câu trả lời',{exact:true}).fill('At the park.');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  stage='student multiple-answer';
  await vp.getByRole('heading',{name:structuredCases[0].prompt,exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctOptionIds'));
  await vp.getByRole('checkbox',{name:'Left',exact:true}).check();
  await vp.getByRole('checkbox',{name:'Right',exact:true}).check();
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  stage='student sentence-order';
  await vp.getByRole('heading',{name:structuredCases[1].prompt,exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctOrder'));
  await vp.getByRole('combobox',{name:'Vị trí 1',exact:true}).selectOption('item-2');
  await vp.getByRole('combobox',{name:'Vị trí 2',exact:true}).selectOption('item-1');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  stage='student matching';
  await vp.getByRole('heading',{name:structuredCases[2].prompt,exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctMatches'));
  await vp.getByRole('combobox',{name:'Left',exact:true}).selectOption('item-2');
  await vp.getByRole('combobox',{name:'Right',exact:true}).selectOption('item-1');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  await vp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  const variantId=vp.url().split('/').at(-1);
  const [variantCounts]=await admin`select (select count(*)::int from private.exercise_attempts where session_id=${variantId}) as attempts,(select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${variantId}) as evidence,(select count(*)::int from private.mission_rewards where session_id=${variantId}) as rewards`;
  assert.deepEqual(variantCounts,{attempts:4,evidence:4,rewards:1});
  stage='student open cloze';
  await vp.goto(origin+'/learn');
  await vp.locator('article').filter({has:vp.getByRole('heading',{name:slotTitle,exact:true})}).getByRole('button',{name:'Bắt đầu'}).click();
  await vp.getByRole('heading',{name:slotPrompt,exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('acceptedSlots'));
  await vp.getByLabel('Chỗ trống 1',{exact:true}).fill('ahead');
  await vp.getByLabel('Chỗ trống 2',{exact:true}).fill('left');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  await vp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  stage='student cloze choice';
  await vp.goto(origin+'/learn');
  await vp.locator('article').filter({has:vp.getByRole('heading',{name:choiceTitle,exact:true})}).getByRole('button',{name:'Bắt đầu'}).click();
  await vp.getByRole('heading',{name:choicePrompt,exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctSlots'));
  assert.equal(await vp.getByRole('button',{name:'Gửi câu trả lời'}).isDisabled(),true);
  await vp.getByRole('combobox',{name:'Chỗ trống 1',exact:true}).selectOption('item-2');
  await vp.getByRole('combobox',{name:'Chỗ trống 2',exact:true}).selectOption('item-1');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  stage='student gapped text';
  await vp.getByRole('heading',{name:gapPrompt,exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctGaps'));
  assert.equal(await vp.getByRole('button',{name:'Gửi câu trả lời'}).isDisabled(),true);
  await vp.getByRole('combobox',{name:'Khoảng trống 1',exact:true}).selectOption('item-2');
  assert.equal(await vp.getByRole('combobox',{name:'Khoảng trống 2',exact:true}).locator('option[value="item-2"]').isDisabled(),true);
  await vp.getByRole('combobox',{name:'Khoảng trống 2',exact:true}).selectOption('item-3');
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  stage='student reading comprehension';
  await vp.getByRole('heading',{name:readingPrompt,exact:true}).waitFor();
  await vp.getByRole('heading',{name:'Đọc đoạn văn',exact:true}).waitFor();
  await vp.getByText('Go straight. Turn left at the park.',{exact:true}).waitFor();
  assert.ok(!(await vp.content()).includes('correctOptionId'));
  await vp.getByRole('radio',{name:'Left',exact:true}).check();
  await vp.getByRole('button',{name:'Gửi câu trả lời'}).click();
  await vp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await vp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  const choiceSession=vp.url().split('/').at(-1);
  const [choiceCounts]=await admin`select (select count(*)::int from private.exercise_attempts where session_id=${choiceSession}) as attempts,(select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${choiceSession}) as evidence,(select count(*)::int from private.mission_rewards where session_id=${choiceSession}) as rewards`;
  assert.deepEqual(choiceCounts,{attempts:3,evidence:3,rewards:1});
  await variantBrowser.ctx.close();
  stage='retire exercise';
  await qcard.getByLabel('Lý do thu hồi').fill('Synthetic retirement');
  await qcard.getByRole('button',{name:'Thu hồi câu hỏi'}).click();
  await qcard.getByText('Đã thu hồi',{exact:false}).waitFor();
  await missionCard.getByText('Đã ngừng phục vụ',{exact:false}).waitFor();
  await reviewerBrowser.ctx.close();
  stage='student mission';
  const studentBrowser=await login(student),s=studentBrowser.page;
  await s.goto(origin+'/studio');
  await s.getByText('Bạn không có quyền truy cập.',{exact:true}).waitFor();
  await s.goto(origin+'/studio/exercises');
  await s.getByText('Không có quyền truy cập hoặc hệ thống chưa sẵn sàng.',{exact:true}).waitFor();
  await s.goto(origin+'/learn');
  const catalogFilter=s.getByRole('region',{name:'Tìm và lọc nhiệm vụ',exact:true});
  await catalogFilter.getByLabel('Tìm nhiệm vụ',{exact:true}).fill('no-matching-mission-000');
  await catalogFilter.getByRole('button',{name:'Lọc nhiệm vụ',exact:true}).click();
  await s.getByText('Không tìm thấy nhiệm vụ phù hợp.',{exact:true}).waitFor();
  await catalogFilter.getByLabel('Tìm nhiệm vụ',{exact:true}).fill('hoi an');
  await catalogFilter.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('new');
  await catalogFilter.getByRole('button',{name:'Lọc nhiệm vụ',exact:true}).click();
  await s.getByRole('heading',{name:missionTitle,exact:true}).waitFor();
  await s.locator('article').filter({has:s.getByRole('heading',{name:missionTitle,exact:true})}).getByRole('button',{name:'Bắt đầu'}).click();
  await s.waitForURL(/\/learn\/[0-9a-f-]{36}$/);
  const sessionUrl=s.url(),sessionId=sessionUrl.split('/').at(-1);
  await s.getByRole('heading',{name:'Which way at the park?',exact:true}).waitFor();
  assert.ok(!(await s.content()).includes('correctOptionId'));
  stage='student mission presentation equivalence';
  const preview=s.locator('[data-world-purpose="mission-preview"]');
  await preview.getByRole('heading',{name:'Khám phá ở chế độ 2D'}).waitFor();
  assert.equal(await preview.getByRole('button',{name:'Trò chuyện',exact:true}).count(),0);
  const missionForm=s.locator('form:has(input[name="expectedRevision"])');
  const progress=s.getByRole('progressbar',{name:'Tiến độ nhiệm vụ'});
  const snapshot=async()=>({session:await missionForm.locator('input[name="sessionId"]').inputValue(),revision:await missionForm.locator('input[name="expectedRevision"]').inputValue(),key:await missionForm.locator('input[name="idempotencyKey"]').inputValue(),progress:await progress.getAttribute('value'),prompt:await s.getByRole('heading',{name:'Which way at the park?',exact:true}).innerText()});
  const initial=await snapshot();
  assert.equal(await missionForm.count(),1);
  await s.getByRole('radio',{name:'Left',exact:true}).check();
  await preview.getByRole('button',{name:'Thử chế độ 3D'}).click();
  const canvas=preview.locator('[data-world-renderer="3d"] canvas');
  await canvas.waitFor({state:'visible',timeout:30000});
  assert.deepEqual(await snapshot(),initial);
  assert.equal(await s.getByRole('radio',{name:'Left',exact:true}).isChecked(),true);
  await preview.getByRole('button',{name:'Lantern street / Phố đèn lồng'}).click();
  await canvas.evaluate(el=>el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await preview.getByText(/3D bị gián đoạn/).waitFor();
  assert.equal(await canvas.count(),0);
  assert.deepEqual(await snapshot(),initial);
  assert.equal(await s.getByRole('radio',{name:'Left',exact:true}).isChecked(),true);
  const [beforeAttempt]=await admin`select count(*)::int as attempts from private.exercise_attempts where session_id=${sessionId}`;
  assert.equal(beforeAttempt.attempts,0);
  await preview.getByRole('button',{name:'Thử chế độ 3D'}).click();
  await canvas.waitFor({state:'visible',timeout:30000});
  assert.deepEqual(await snapshot(),initial);
  await s.getByRole('button',{name:'Gửi câu trả lời'}).click();
  await s.getByRole('heading',{name:'Write the first direction.',exact:true}).waitFor();
  await s.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
  await s.reload();
  await s.getByRole('heading',{name:'Write the first direction.',exact:true}).waitFor();
  await preview.getByRole('heading',{name:'Khám phá ở chế độ 2D'}).waitFor();
  assert.ok(!(await s.content()).includes('acceptedAnswers'));
  const [after3D]=await admin`select count(*)::int as attempts from private.exercise_attempts where session_id=${sessionId}`;
  assert.equal(after3D.attempts,1);
  await s.getByLabel('Câu trả lời',{exact:true}).fill('Go straight.');
  await s.getByRole('button',{name:'Gửi câu trả lời'}).click();
  await s.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await s.reload();await s.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  const [counts]=await admin`select (select count(*)::int from private.exercise_attempts where session_id=${sessionId}) as attempts,(select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sessionId}) as evidence,(select count(*)::int from private.mission_rewards where session_id=${sessionId}) as rewards`;
  assert.deepEqual(counts,{attempts:2,evidence:2,rewards:1});
  assert.equal(await preview.count(),0,'completed mission has no preview');
  stage='logout';
  await s.goto(origin+'/today');
  await s.getByRole('button',{name:'Đăng xuất'}).click();
  await s.waitForURL(origin+'/login');
  await s.goto(sessionUrl);
  await s.waitForURL(origin+'/login');
  await studentBrowser.ctx.close();
  console.log('Chromium authenticated Studio draft/review/publish/withdraw and Mission 2D resume/completion/logout PASS; same mission form, 3D submit, context loss, 2D resume and exact evidence/reward PASS');
  stage='reading studio preview without authentication';
  const guest=await context(),guestPage=await guest.newPage();
  await guestPage.goto(origin+'/reading-lab');await guestPage.waitForURL(origin+'/login');
  await guestPage.goto(origin+'/vocabulary-studio');await guestPage.waitForURL(origin+'/login');
  await guest.close();
  stage='reading studio reviewed preview';
  // The earlier authoring/mission regression has its own readingId.
  // Never confuse that completed exercise with the configured read-only preview.
  assert.notEqual(previewReadingId,readingId);
  const previewCounts=async()=> (await admin`select
   (select count(*)::int from private.exercise_attempts where exercise_id=${previewReadingId}) as attempts,
   (select count(*)::int from private.recall_cards where exercise_id=${previewReadingId}) as cards`)[0];
  assert.deepEqual(await previewCounts(),{attempts:0,cards:0});
  const rb=await login(student),rp=rb.page;
  stage='Listening practice browser';
  const listeningCounts=async()=> (await admin`select
   (select count(*)::int from private.mission_sessions where user_id=${student.id}) as sessions,
   (select count(*)::int from private.exercise_attempts a join private.mission_sessions s on s.id=a.session_id where s.user_id=${student.id}) as attempts,
   (select count(*)::int from private.recall_cards where learner_id=${student.id}) as cards`)[0];
  const beforeListening=await listeningCounts();
  await rp.getByRole('link',{name:'Listening Studio — luyện nghe',exact:true}).click();
  await rp.waitForURL(origin+'/listening-studio');
  await rp.getByRole('heading',{name:'Cuộc hẹn ở thư viện',exact:true}).waitFor();
  const audio=rp.locator('audio');
  await audio.waitFor({state:'visible'});
  await rp.waitForFunction(()=>{const a=document.querySelector('audio');return a&&a.readyState>=2&&Number.isFinite(a.duration)&&a.duration>=2&&a.duration<=15});
  await audio.evaluate(async a=>{a.muted=true;await a.play()});
  await rp.waitForFunction(()=>{const a=document.querySelector('audio');return a&&a.currentTime>0.2&&!a.error});
  await audio.evaluate(a=>a.pause());
  assert.equal(await rp.getByText('Meet me at the library at nine. Bring your English book.',{exact:true}).count(),0);
  await rp.getByRole('radio',{name:'At the library',exact:true}).check();
  await rp.getByRole('radio',{name:'At eight',exact:true}).check();
  await rp.getByRole('radio',{name:'An English book',exact:true}).check();
  await rp.getByRole('button',{name:'Kiểm tra đáp án',exact:true}).click();
  await rp.getByRole('heading',{name:'3. Kết quả: 2/3',exact:true}).waitFor();
  await rp.getByRole('heading',{name:'Câu 2: Cần luyện thêm',exact:true}).waitFor();
  await rp.getByText('Xem lời thoại',{exact:true}).click();
  await rp.getByText('Meet me at the library at nine. Bring your English book.',{exact:true}).waitFor();
  await rp.getByRole('link',{name:'Luyện lại',exact:true}).click();
  await rp.getByRole('button',{name:'Kiểm tra đáp án',exact:true}).waitFor();
  assert.equal(await rp.getByRole('heading',{name:'3. Kết quả: 2/3',exact:true}).count(),0);
  await rp.getByRole('radio',{name:'At the library',exact:true}).check();
  await rp.getByRole('radio',{name:'At nine',exact:true}).check();
  await rp.getByRole('radio',{name:'An English book',exact:true}).check();
  await rp.getByRole('button',{name:'Kiểm tra đáp án',exact:true}).click();
  await rp.getByRole('heading',{name:'3. Kết quả: 3/3',exact:true}).waitFor();
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Listening practice browser: navigation, real decoded audio playback, wrong/correct answers, transcript after submission, retry, access denial and no assessment writes PASS');
  stage='Writing Studio guided practice';
  await rp.getByRole('link',{name:'Writing Studio — luyện viết',exact:true}).click();
  await rp.waitForURL(origin+'/writing-studio');
  const guided=rp.getByRole('region',{name:'Viết câu theo gợi ý',exact:true});
  const writing=guided.getByRole('textbox');
  await writing.fill('Lan go to school by bus every day.');
  await guided.getByRole('button',{name:'Xem phản hồi',exact:true}).click();
  await guided.getByRole('heading',{name:'Thử chỉnh lại câu',exact:true}).waitFor();
  await writing.fill('Lan goes to school by bus every day.');
  await guided.getByRole('button',{name:'Xem phản hồi',exact:true}).click();
  await guided.getByRole('heading',{name:'Khớp đáp án mẫu!',exact:true}).waitFor();
  const paragraph=rp.getByRole('region',{name:'Viết đoạn văn ngắn',exact:true});
  await paragraph.getByRole('textbox').fill('I goes to school at seven.');
  await paragraph.getByRole('button',{name:'Xem phản hồi',exact:true}).click();
  await paragraph.getByText('6 từ — chưa nằm trong khoảng 30–50 từ.',{exact:true}).waitFor();
  await paragraph.getByRole('heading',{name:'Gợi ý theo rubric (Lab mô phỏng)',exact:true}).waitFor();
  await paragraph.locator('q').filter({hasText:'I goes'}).waitFor();
  await paragraph.getByRole('textbox').fill('I go to school at seven.');
  await paragraph.getByRole('button',{name:'Xem phản hồi',exact:true}).click();
  await paragraph.getByText('Chưa có gợi ý cụ thể từ bộ mô phỏng; hãy dùng danh sách tự kiểm tra. Điều này không có nghĩa bài viết không có lỗi.',{exact:true}).waitFor();
  await paragraph.getByRole('checkbox').first().check();
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Writing Studio: authenticated guided revision, paragraph checklist and no assessment writes PASS');
  stage='Speaking Studio private recording';
  await rb.ctx.grantPermissions(['microphone'],{origin});
  await rp.getByRole('link',{name:'Speaking Studio — luyện nói',exact:true}).click();
  await rp.waitForURL(origin+'/speaking-studio');
  const shadow=rp.getByRole('region',{name:'Nghe và nói theo',exact:true});
  await shadow.getByLabel('Giọng mẫu',{exact:true}).evaluate(a=>a.load());
  await rp.waitForFunction(()=>{const a=document.querySelector('audio[aria-label="Giọng mẫu"]');return a&&a.readyState>=1&&Number.isFinite(a.duration)&&a.duration>=1});
  const uploads=[];
  const captureRequest=request=>{if(['POST','PUT','PATCH'].includes(request.method()))uploads.push(request.url())};
  rp.on('request',captureRequest);
  const mediaCapability=await rp.evaluate(async()=>({secure:isSecureContext,media:typeof navigator.mediaDevices?.getUserMedia==='function',recorder:typeof MediaRecorder==='function',permission:await navigator.permissions.query({name:'microphone'}).then(p=>p.state).catch(()=>'unknown')}));
  console.log('Speaking browser capabilities: '+JSON.stringify(mediaCapability));
  assert.ok(mediaCapability.secure&&mediaCapability.media&&mediaCapability.recorder,'secure microphone and recorder available');
  await shadow.getByRole('button',{name:'Bắt đầu ghi âm',exact:true}).click();
  const recordingStatus=shadow.getByText('Đang ghi âm…',{exact:true});
  const recordingError=shadow.getByRole('alert');
  try{
   await recordingStatus.or(recordingError).waitFor();
   assert.equal(await recordingStatus.count(),1,'microphone recording started; '+(await recordingError.allTextContents()).join(' '));
  }catch(error){
   console.error('Speaking recording status: '+JSON.stringify({status:await shadow.getByRole('status').allTextContents(),error:await recordingError.allTextContents()}));
   throw error;
  }
  await rp.waitForTimeout(800);
  await shadow.getByRole('button',{name:'Dừng ghi âm',exact:true}).click();
  const recording=shadow.getByLabel('Bản ghi của em',{exact:true});
  await recording.waitFor();
  assert.match(await recording.getAttribute('src'),/^blob:/);
  await recording.evaluate(a=>a.play());
  await shadow.getByRole('button',{name:'Xóa bản ghi',exact:true}).click();
  await recording.waitFor({state:'detached'});
  const pronunciationDemo=rp.getByRole('region',{name:'Minh họa phản hồi phát âm',exact:true});
  await pronunciationDemo.getByText('Dữ liệu mô phỏng cố định, không phải kết quả ghi âm của em. Chưa kết nối Azure Speech.',{exact:true}).waitFor();
  await pronunciationDemo.getByText('Xem ví dụ phản hồi',{exact:true}).click();
  await pronunciationDemo.getByText('82/100',{exact:true}).waitFor();
  await pronunciationDemo.getByText('Chưa có dữ liệu',{exact:true}).waitFor();
  await shadow.getByRole('checkbox').first().check();
  assert.deepEqual(uploads,[]);
  rp.off('request',captureRequest);
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Speaking Studio: local microphone recording, blob playback, deletion, no upload and no assessment writes PASS');
  stage='Companion guided practice';
  await rp.getByRole('link',{name:'AI Companion — trợ giảng gợi mở',exact:true}).click();
  await rp.waitForURL(origin+'/companion');
  const lesson=rp.getByRole('region',{name:'Thói quen hằng ngày',exact:true});
  assert.equal(await lesson.getByRole('paragraph').filter({hasText:/^Mai walks to school every morning\.$/}).count(),0);
  await lesson.getByRole('textbox').fill('Mai walk to school every morning.');
  await lesson.getByRole('button',{name:'Cho em gợi ý',exact:true}).click();
  await lesson.getByRole('heading',{name:'Gợi ý 1',exact:true}).waitFor();
  await lesson.getByText('Gợi ý được chọn bởi bộ kiểm thử Gateway (không gọi AI thật).',{exact:true}).waitFor();
  await lesson.getByText('Em hãy tìm chủ ngữ trước khi chia động từ.',{exact:true}).waitFor();
  assert.equal(await lesson.getByRole('textbox').inputValue(),'Mai walk to school every morning.');
  await lesson.getByRole('button',{name:'Gợi ý thêm',exact:true}).click();
  await lesson.getByRole('heading',{name:'Gợi ý 2',exact:true}).waitFor();
  await lesson.getByRole('textbox').fill('Mai walks to school every morning.');
  await lesson.getByRole('button',{name:'Xem câu mẫu',exact:true}).click();
  await lesson.getByRole('heading',{name:'Câu mẫu và giải thích',exact:true}).waitFor();
  await lesson.getByRole('paragraph').filter({hasText:/^Mai walks to school every morning\.$/}).waitFor();
  assert.equal(await lesson.getByRole('textbox').inputValue(),'Mai walks to school every morning.');
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Companion: authenticated progressive reviewed hints, local draft, example and no learning writes PASS');
  stage='Roleplay guided dialogue';
  await rp.getByRole('link',{name:'AI Roleplay — hội thoại tình huống',exact:true}).click();
  await rp.waitForURL(origin+'/roleplay');
  const library=rp.getByRole('region',{name:'Tại thư viện',exact:true});
  await library.getByRole('button',{name:'Gợi ý tiếng Việt',exact:true}).click();
  await library.getByRole('status').waitFor();
  await library.getByRole('textbox').fill('Could you show me the English books?');
  await library.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await library.getByText('Our books are on the second shelf. When would you like to return your book?',{exact:true}).waitFor();
  await library.getByRole('textbox').fill('Next Friday, please.');
  await library.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await library.getByText('The borrowing period is two weeks. Do you have another question?',{exact:true}).waitFor();
  await library.getByRole('textbox').fill('Thanks for your help!');
  await library.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await library.getByRole('heading',{name:'Hoàn thành lượt hội thoại!',exact:true}).waitFor();
  await library.getByText('3/3 lượt luyện tập',{exact:true}).waitFor();
  await library.getByRole('button',{name:'Luyện lại từ đầu',exact:true}).click();
  await library.getByText('0/3 lượt luyện tập',{exact:true}).waitFor();
  assert.equal(await library.getByText('Could you show me the English books?',{exact:true}).count(),0);
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Roleplay: authenticated multi-turn fixture, free text, hints, reset and no assessment writes PASS');
  stage='Engagement full batch';
  await rp.getByRole('link',{name:'Arena, Games & Portfolio',exact:true}).click();
  await rp.waitForURL(origin+'/engagement');
  await rp.getByRole('heading',{name:'Daily Quest — nhiệm vụ hôm nay',exact:true}).waitFor();
  await rp.getByRole('heading',{name:'Portfolio — hồ sơ học tập',exact:true}).waitFor();
  const arena=rp.getByRole('region',{name:'Arena — Thử thách cá nhân',exact:true});
  for(const answer of ['Where are the English books, please?','Go straight and turn left.','Mai walks to school every day.']){
   await arena.getByRole('radio',{name:answer,exact:true}).check();
   await arena.getByRole('button',{name:'Kiểm tra',exact:true}).click();
   await arena.getByText('Khớp đáp án mẫu!',{exact:true}).waitFor();
   await arena.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  }
  await arena.getByText('3/3 câu khớp đáp án mẫu (lượt này).',{exact:true}).waitFor();
  await arena.getByRole('button',{name:'Chơi lại',exact:true}).click();
  await arena.getByText('Câu 1/3',{exact:true}).waitFor();
  const mini=rp.getByRole('region',{name:'Mini Game — Ghép nghĩa nhanh',exact:true});
  await mini.getByRole('radio',{name:'Turn left.',exact:true}).check();
  await mini.getByRole('button',{name:'Kiểm tra',exact:true}).click();
  await mini.getByText('Chưa khớp đáp án mẫu.',{exact:true}).waitFor();
  assert.deepEqual(await listeningCounts(),beforeListening);
  await rp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await rp.waitForURL(origin+'/today');
  console.log('Engagement: server-scored practice, retry, daily and portfolio projection, no learning writes PASS');
  stage='reading studio preview';
  assert.equal(await rp.getByRole('link',{name:'Vocabulary Studio — luyện từ',exact:true}).count(),0);
  assert.equal(await rp.goto(origin+'/vocabulary-studio').then(r=>r?.status()),404);
  await rp.goto(origin+'/today');
  await rp.getByRole('link',{name:'Reading Studio — xem trước',exact:true}).click();
  await rp.waitForURL(origin+'/reading-lab');
  await rp.getByRole('heading',{name:'A walk to the park',exact:true}).waitFor();
  await rp.getByText('Go straight. Turn left at the park.',{exact:true}).waitFor();
  await rp.getByText('Where should you turn left?',{exact:true}).waitFor();
  await rp.getByText('At the park',{exact:true}).waitFor();
  const html=await rp.content();
  assert.ok(!html.includes('Internal rubric only.'));
  assert.ok(!html.includes('correctOptionId'));
  assert.equal(await rp.locator('main form').count(),0);
  await rp.reload();
  await rp.getByRole('heading',{name:'A walk to the park',exact:true}).waitFor();
  assert.deepEqual(await previewCounts(),{attempts:0,cards:0});
  stage='reading studio retirement';
  await retireReading();
  await rp.reload();await rp.getByRole('heading',{name:'Bài đọc không khả dụng',exact:true}).waitFor();
  assert.equal(await rp.getByText('Go straight. Turn left at the park.',{exact:true}).count(),0);
  assert.deepEqual(await previewCounts(),{attempts:0,cards:0});
  await rp.goto(origin+'/today');await rp.getByRole('button',{name:'Đăng xuất'}).click();await rp.waitForURL(origin+'/login');
  await rb.ctx.close();
  stage='reading assessment authenticated submit';
  const ab=await login(assessmentStudent),ap=ab.page;
  await ap.getByRole('link',{name:'Reading Studio — luyện tập',exact:true}).click();
  await ap.waitForURL(origin+'/reading-assessment');
  await ap.getByRole('heading',{name:'A walk to the park',exact:true}).waitFor();
  const [beforeReading]=await admin`select count(*)::int as sessions from private.mission_sessions where user_id=${assessmentStudent.id} and mission_id=${assessmentMission}`;
  assert.equal(beforeReading.sessions,0);
  await ap.getByRole('button',{name:'Bắt đầu bài đọc',exact:true}).click();
  await ap.getByRole('heading',{name:'Where should you turn left?',exact:true}).waitFor();
  const sid=await ap.locator('input[name=sessionId]').inputValue();
  await ap.reload();assert.equal(await ap.locator('input[name=sessionId]').inputValue(),sid);
  assert.ok(!(await ap.content()).includes('correctOptionId'));
  assert.ok(!(await ap.content()).includes('Internal assessment rubric only.'));
  await ap.getByRole('radio',{name:'At the park',exact:true}).check();
  await ap.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await ap.getByRole('heading',{name:'Hoàn thành bài đọc!',exact:true}).waitFor();
  await ap.getByText('Câu trả lời chính xác.',{exact:true}).waitFor();
  await ap.reload();await ap.getByRole('heading',{name:'Hoàn thành bài đọc!',exact:true}).waitFor();
  const readingAssessmentCounts=async()=> (await admin`select
   (select count(*)::int from private.exercise_attempts where session_id=${sid} and exercise_id=${assessmentId}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sid} and e.support='independent' and e.correct) as evidence,
   (select count(*)::int from private.mission_recall_sources b join private.exercise_attempts a on a.id=b.attempt_id where a.session_id=${sid}) as bindings,
   (select count(*)::int from private.mission_rewards where session_id=${sid}) as rewards,
   (select count(*)::int from private.recall_cards where learner_id=${assessmentStudent.id}) as cards`)[0];
  assert.deepEqual(await readingAssessmentCounts(),{attempts:1,evidence:1,bindings:0,rewards:1,cards:0});
  await ap.goto(origin+'/learn');assert.equal(await ap.getByRole('heading',{name:'Reading assessment synthetic mission',exact:true}).count(),0);
  await ap.goto(origin+'/learn/'+sid);await ap.getByRole('heading',{name:'Nhiệm vụ không khả dụng',exact:true}).waitFor();
  await retireAssessment();
  await ap.goto(origin+'/reading-assessment');await ap.getByRole('heading',{name:'Bài đọc không khả dụng',exact:true}).waitFor();
  assert.deepEqual(await readingAssessmentCounts(),{attempts:1,evidence:1,bindings:0,rewards:1,cards:0});
  // All four variants use their own immutable one-step Mission and the same adapter.
  for(const v of assessmentVariants){
   stage='reading variant '+v.key;
   const url=origin+'/reading-assessment?activity='+v.key;
   await ap.goto(url);
   await ap.getByRole('button',{name:'Bắt đầu bài đọc',exact:true}).click();
   await ap.locator('input[name=sessionId]').waitFor({state:'attached'});
   const variantSession=await ap.locator('input[name=sessionId]').inputValue();
   assert.ok(!(await ap.content()).match(/correctSlots|acceptedSlots|correctGaps|correctOptionId|Internal variant rubric only\./));
   const submit=ap.getByRole('button',{name:'Gửi câu trả lời',exact:true});
   if(v.key==='cloze'){
    assert.equal(await submit.isDisabled(),true);
    await ap.getByRole('combobox',{name:'Chỗ trống 1',exact:true}).selectOption('item-1');
    await ap.getByRole('combobox',{name:'Chỗ trống 2',exact:true}).selectOption('item-1');
   }else if(v.key==='open-cloze'){
    assert.equal(await submit.isDisabled(),true);
    await ap.getByLabel('Chỗ trống 1',{exact:true}).fill('straight');
    await ap.getByLabel('Chỗ trống 2',{exact:true}).fill('left');
   }else if(v.key==='gapped'){
    assert.equal(await submit.isDisabled(),true);
    await ap.getByRole('combobox',{name:'Khoảng trống 1',exact:true}).selectOption('item-1');
    await ap.getByRole('combobox',{name:'Khoảng trống 2',exact:true}).selectOption('item-2');
   }else{
    await ap.getByRole('radio',{name:'Without turning',exact:true}).check();
    // Missing canonical card must fail without an attempt. No fallback.
    await submit.click();
    // Wait for the rejected action's own redirect, not a transient generic alert.
    await ap.waitForURL(u=>u.pathname==='/reading-assessment'&&u.searchParams.get('activity')===v.key&&u.searchParams.has('status'));
    await ap.getByText('Chưa ghi nhận yêu cầu mới. Tiến độ hiện tại đã được tải lại.',{exact:true}).waitFor();
    const [{attempts}]=await admin`select count(*)::int as attempts from private.exercise_attempts where session_id=${variantSession}`;
    assert.equal(attempts,0);
    const initial={dueAt:new Date().toISOString(),lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
    await admin`insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,scheduler,data)
     values(${assessmentStudent.id},${contextWord},1,'ts-fsrs@5.4.2/FSRS-6',${JSON.stringify(initial)}::text::jsonb)`;
    // Start the retry from the authoritative page after provisioning the card.
    // The original mission session and revision must survive the failed attempt.
    const retryPage=await ap.goto(url,{waitUntil:'load'});
    assert.equal(retryPage?.status(),200);
    assert.equal(await ap.locator('input[name=sessionId]').inputValue(),variantSession);
    assert.equal(await ap.locator('input[name=expectedRevision]').inputValue(),'0');
    await ap.getByRole('radio',{name:'Without turning',exact:true}).check();
   }
   await submit.click();await ap.getByRole('heading',{name:'Hoàn thành bài đọc!',exact:true}).waitFor();
   await ap.getByText('Câu trả lời chính xác.',{exact:true}).waitFor();
   await ap.reload();await ap.getByRole('heading',{name:'Hoàn thành bài đọc!',exact:true}).waitFor();
   const [counts]=await admin`select
    (select count(*)::int from private.exercise_attempts where session_id=${variantSession} and exercise_id=${v.exerciseId}) as attempts,
    (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${variantSession} and e.correct and e.support='independent') as evidence,
    (select count(*)::int from private.mission_recall_sources b join private.exercise_attempts a on a.id=b.attempt_id where a.session_id=${variantSession}) as bindings,
    (select count(*)::int from private.mission_rewards where session_id=${variantSession}) as rewards`;
   assert.deepEqual(counts,{attempts:1,evidence:1,bindings:v.key==='context'?1:0,rewards:1});
  }
  const [contextCounts]=await admin`select
   (select count(*)::int from private.recall_cards where learner_id=${assessmentStudent.id} and vocabulary_entry_id=${contextWord} and revision=1) as cards,
   (select count(*)::int from private.recall_review_events where learner_id=${assessmentStudent.id} and (receipt->>'rating')::int=3) as reviews,
   (select count(*)::int from private.fsrs_review_logs where user_id=${assessmentStudent.id}) as legacy`;
  assert.deepEqual(contextCounts,{cards:1,reviews:1,legacy:0});
  assert.equal(await ap.goto(origin+'/reading-assessment?activity=unknown').then(r=>r?.status()),404);
  await admin`update private.vocabulary_entries set review_status='retired' where id=${contextWord}`;
  await ap.goto(origin+'/reading-assessment?activity=context');await ap.getByRole('heading',{name:'Bài đọc không khả dụng',exact:true}).waitFor();
  console.log('Reading Studio 07A6A browser: cloze choice, open cloze, gapped text and mapped context, missing-card rollback, canonical receipt and retirement PASS');
  await ap.goto(origin+'/today');await ap.getByRole('button',{name:'Đăng xuất'}).click();await ap.waitForURL(origin+'/login');
  await ap.goto(origin+'/reading-assessment');await ap.waitForURL(origin+'/login');
  await ab.ctx.close();
  stage='shared Garden browser fixture';
  for(let n=1;n<=5;n++){
   await admin`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
    values(${'browser-garden-'+stamp+'-'+n},${'Browser meaning '+n},'noun','A1','Synthetic sentence.','Local browser only','approved',${author.id},${reviewer.id},'Synthetic review')`;
  }
  const pilot=await login(sharedGardenStudent),gp=pilot.page;
  stage='homepage account and daily garden';
  await gp.goto(origin+'/');
  const homeGarden=gp.locator('section[aria-label="Vườn từ vựng"]');
  await homeGarden.waitFor();
  await gp.locator('summary[aria-label^="Tài khoản "]').waitFor();
  const homeDialog=homeGarden.locator('dialog[open]');
  await homeDialog.getByRole('heading',{name:'Học 5 từ vựng hôm nay',exact:true}).waitFor();
  await homeDialog.getByRole('button',{name:'Đóng, học sau',exact:true}).click();
  await gp.reload();
  await homeGarden.waitFor();
  await gp.waitForFunction(()=>localStorage.length>0);
  assert.equal(await homeGarden.locator('dialog[open]').count(),0);
  assert.equal(await homeGarden.locator('details').getAttribute('open'),null);
  await homeGarden.locator('summary').click();
  await homeGarden.getByRole('heading',{name:'Cây tri thức của bạn'}).waitFor();
  await homeGarden.getByRole('button',{name:'Tưới cây ngay 💧',exact:true}).click();
  await homeDialog.getByRole('button',{name:'Đóng, học sau',exact:true}).click();
  await homeGarden.locator('summary').click();
  await gp.goto(origin+'/today');
  stage='reading studio other learner denial';
  assert.equal(await gp.getByRole('link',{name:'Reading Studio — xem trước',exact:true}).count(),0);
  const deniedReading=await gp.goto(origin+'/reading-lab');assert.equal(deniedReading?.status(),404);
  assert.equal(await gp.goto(origin+'/reading-assessment').then(r=>r?.status()),404);
  await gp.goto(origin+'/today');
  console.log('Reading Studio 07A4B3 browser: authenticated start, persisted single independent attempt/evidence/reward, reload, no recall, ordinary mission isolation, retirement and logout PASS');
  console.log('Reading Studio 07A4A browser: real reviewed passage, safe projection, reload, no assessment writes, retirement and authenticated learner isolation PASS');
  const dialog=gp.locator('dialog[open]');
  await dialog.waitFor();
  await dialog.getByRole('button',{name:'Tưới cây ngay 💧',exact:true}).click();
  await dialog.getByText('CHỌN Ý NGHĨA ĐÚNG',{exact:true}).waitFor();
  const [{id:dayId,shared}]=await admin`select id,shared_recall as shared from private.vocabulary_sessions where user_id=${sharedGardenStudent.id}`;
  assert.equal(shared,true);
  const questions=await admin`select position,prompt,choices,correct_choice from private.vocabulary_session_items where day_id=${dayId} order by position`;
  assert.equal(questions.length,5);
  for(const q of questions){
   stage='shared Garden answer '+q.position;
   await dialog.getByRole('heading',{name:q.prompt,exact:true}).waitFor();
   await dialog.getByRole('button',{name:q.choices[q.correct_choice-1],exact:true}).click();
   await dialog.getByRole('heading',{name:'Chính xác!',exact:true}).waitFor();
   if(q.position===1){
    await gp.reload();await dialog.waitFor();
    await dialog.getByRole('heading',{name:questions[1].prompt,exact:true}).waitFor();
    stage='Vocabulary Studio resumes existing Garden session';
    await dialog.getByRole('button',{name:'Đóng, học sau',exact:true}).click();
    await gp.getByRole('link',{name:'Vocabulary Studio — luyện từ',exact:true}).click();
    await gp.waitForURL(origin+'/vocabulary-studio');
    await dialog.getByRole('heading',{name:questions[1].prompt,exact:true}).waitFor();
    await gp.reload();
    await dialog.getByRole('heading',{name:questions[1].prompt,exact:true}).waitFor();
    const [same]=await admin`select
     (select count(*)::int from private.vocabulary_sessions where user_id=${sharedGardenStudent.id}) as sessions,
     (select count(*)::int from private.vocabulary_session_items where day_id=${dayId} and chosen is not null) as answered,
     (select count(*)::int from private.recall_cards where learner_id=${sharedGardenStudent.id}) as cards,
     (select count(*)::int from private.recall_review_events where learner_id=${sharedGardenStudent.id}) as reviews`;
    assert.deepEqual(same,{sessions:1,answered:1,cards:5,reviews:1});
   }else{
    await dialog.getByRole('button',{name:q.position===5?'Xem kết quả':'Câu tiếp theo',exact:true}).click();
   }
  }
  await dialog.getByRole('heading',{name:'5/5 đúng!',exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Tiếp tục học nhé!',exact:true}).click();
  await gp.reload();
  await gp.getByRole('heading',{name:'Cây 1 ngày',exact:true}).waitFor();
  assert.equal(await gp.getByRole('button',{name:'🌟 Đã tưới cây hôm nay',exact:true}).isDisabled(),true);
  await gp.getByRole('link',{name:'Về hành trình hôm nay',exact:true}).click();
  await gp.waitForURL(origin+'/today');
  await gp.getByRole('heading',{name:'Cây 1 ngày',exact:true}).waitFor();
  assert.equal(await gp.getByRole('button',{name:'🌟 Đã tưới cây hôm nay',exact:true}).isDisabled(),true);
  const [gardenCounts]=await admin`select
   (select count(*)::int from private.garden_recall_sources where day_id=${dayId}) as bindings,
   (select count(*)::int from private.recall_review_events where learner_id=${sharedGardenStudent.id}) as reviews,
   (select count(*)::int from private.fsrs_review_logs where user_id=${sharedGardenStudent.id}) as legacy,
   (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=${sharedGardenStudent.id} and reward_kind='garden_growth') as growth`;
  assert.deepEqual(gardenCounts,{bindings:5,reviews:5,legacy:0,growth:1});
  console.log('Vocabulary Studio 07A5 browser: shared Garden session across routes, reload, five canonical reviews, one growth, no legacy writes PASS');
  // Use exactly two of the five already-reviewed cards from this Garden.
  const mapped=await admin`select i.word_id,c.id as card_id,c.revision from private.vocabulary_session_items i
   join private.recall_cards c on c.learner_id=${sharedGardenStudent.id} and c.vocabulary_entry_id=i.word_id
   and c.vocabulary_entry_version=i.shared_entry_version where i.day_id=${dayId} order by i.position limit 2`;
  assert.equal(mapped.length,2);assert.ok(mapped.every(x=>x.revision===1));
  await admin`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
   select v.exercise_id,w.id,w.version,${reviewer.id},'Synthetic browser review'
   from (values(${sharedMission.firstId}::uuid,${mapped[0].word_id}::uuid),(${sharedMission.secondId}::uuid,${mapped[1].word_id}::uuid)) v(exercise_id,word_id)
   join private.vocabulary_entries w on w.id=v.word_id`;
  // Projection is activated only for this disposable CI test, not by the app.
  const [{disabled}]=await admin`select tgenabled='D' as disabled from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward'`;
  assert.equal(disabled,true);
  await admin.unsafe('alter table private.mission_rewards enable trigger shared_project_mission_reward');
  let pilotSessionUrl;
  try{
   stage='shared Mission start';
   await gp.goto(origin+'/learn');
   await gp.locator('article').filter({has:gp.getByRole('heading',{name:sharedMission.title,exact:true})}).getByRole('button',{name:'Bắt đầu'}).click();
  await gp.waitForURL(/\/learn\/[0-9a-f-]{36}$/);
   pilotSessionUrl=gp.url();
   const sid=pilotSessionUrl.split('/').at(-1);
   await gp.getByRole('heading',{name:'Which way at the park?',exact:true}).waitFor();
   assert.ok(!(await gp.content()).includes('correctOptionId'));
   const pilotPreview=gp.locator('[data-world-purpose="mission-preview"]');
   await pilotPreview.getByRole('heading',{name:'Khám phá ở chế độ 2D'}).waitFor();
   const pilotForm=gp.locator('form:has(input[name="expectedRevision"])');
   const pilotSnapshot=async()=>({session:await pilotForm.locator('input[name="sessionId"]').inputValue(),revision:await pilotForm.locator('input[name="expectedRevision"]').inputValue(),key:await pilotForm.locator('input[name="idempotencyKey"]').inputValue()});
   const before3D=await pilotSnapshot();
   await gp.getByRole('radio',{name:'Left',exact:true}).check();
   await pilotPreview.getByRole('button',{name:'Thử chế độ 3D'}).click();
   const pilotCanvas=pilotPreview.locator('[data-world-renderer="3d"] canvas');
   await pilotCanvas.waitFor({state:'visible',timeout:30000});
   assert.deepEqual(await pilotSnapshot(),before3D);
   await pilotCanvas.evaluate(el=>el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
   await pilotPreview.getByText(/3D bị gián đoạn/).waitFor();
   assert.deepEqual(await pilotSnapshot(),before3D);
   assert.equal(await gp.getByRole('radio',{name:'Left',exact:true}).isChecked(),true);
   await pilotPreview.getByRole('button',{name:'Thử chế độ 3D'}).click();
   await pilotCanvas.waitFor({state:'visible',timeout:30000});
   stage='shared Mission 3D answer';
   await gp.getByRole('button',{name:'Gửi câu trả lời'}).click();
   await gp.getByRole('heading',{name:'Write the first direction.',exact:true}).waitFor();
   await gp.getByText('Câu trước: chính xác.',{exact:true}).waitFor();
   const [partial]=await admin`select m.card_id,c.revision,m.rating from private.mission_recall_sources m
    join private.exercise_attempts t on t.id=m.attempt_id join private.recall_cards c on c.id=m.card_id where t.session_id=${sid}`;
   assert.deepEqual(partial,{card_id:mapped[0].card_id,revision:2,rating:3});
   await gp.reload();
   await gp.getByRole('heading',{name:'Write the first direction.',exact:true}).waitFor();
   await pilotPreview.getByRole('heading',{name:'Khám phá ở chế độ 2D'}).waitFor();
   stage='shared Mission 2D answer';
   await gp.getByLabel('Câu trả lời',{exact:true}).fill('Go straight.');
   await gp.getByRole('button',{name:'Gửi câu trả lời'}).click();
   await gp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
   await gp.reload();await gp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
   const [sharedCounts]=await admin`select
    (select count(*)::int from private.exercise_attempts where session_id=${sid}) as attempts,
    (select count(*)::int from private.assessment_evidence e join private.exercise_attempts t on t.id=e.attempt_id where t.session_id=${sid}) as evidence,
    (select count(*)::int from private.mission_recall_sources m join private.exercise_attempts t on t.id=m.attempt_id where t.session_id=${sid}) as bindings,
    (select count(*)::int from private.recall_cards where learner_id=${sharedGardenStudent.id}) as cards,
    (select count(*)::int from private.recall_review_events where learner_id=${sharedGardenStudent.id}) as reviews,
    (select count(*)::int from private.fsrs_review_logs where user_id=${sharedGardenStudent.id}) as legacy,
    (select count(*)::int from private.mission_rewards where session_id=${sid}) as source_rewards,
    (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=${sharedGardenStudent.id} and source_kind='mission_completion_v1' and source_key=${sid}) as points`;
   assert.deepEqual(sharedCounts,{attempts:2,evidence:2,bindings:2,cards:5,reviews:7,legacy:0,source_rewards:1,points:1});
   const finalCards=await admin`select id,revision from private.recall_cards where id in (${mapped[0].card_id},${mapped[1].card_id})`;
   assert.equal(finalCards.length,2);assert.ok(finalCards.every(x=>x.revision===2));
  }finally{
   await admin.unsafe('alter table private.mission_rewards disable trigger shared_project_mission_reward');
  }
  await gp.goto(origin+'/today');
  await gp.getByRole('heading',{name:'Cây 1 ngày',exact:true}).waitFor();
  await gp.getByRole('button',{name:'Đăng xuất'}).click();await gp.waitForURL(origin+'/login');
  await gp.goto(pilotSessionUrl);await gp.waitForURL(origin+'/login');
  await gp.goto(origin+'/vocabulary-studio');await gp.waitForURL(origin+'/login');
  await pilot.ctx.close();
  stage='Listening mission persisted progress';
  const lb=await login(listeningStudent),lp=lb.page;
  const journey=lp.getByRole('region',{name:'Tiến độ học tập',exact:true});
  await journey.getByText('Thử bài luyện đầu tiên để thu thập bằng chứng.',{exact:true}).waitFor();
  await lp.goto(origin+'/learn');
  const listeningCard=lp.locator('article').filter({has:lp.getByRole('heading',{name:'Listening — School bus',exact:true})});
  await listeningCard.getByRole('button',{name:'Bắt đầu',exact:true}).click();
  await lp.getByRole('heading',{name:'What time does the school bus leave?',exact:true}).waitFor();
  const listeningSid=await lp.locator('input[name=sessionId]').inputValue();
  await lp.waitForFunction(()=>{const a=document.querySelector('audio');return a&&a.readyState>=2&&Number.isFinite(a.duration)&&a.duration>=2});
  assert.ok(!(await lp.content()).includes('The school bus leaves at seven thirty.'));
  await lp.getByRole('radio',{name:'At seven thirty',exact:true}).check();
  await lp.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await lp.getByRole('heading',{name:'Where should you wait?',exact:true}).waitFor();
  await lp.reload();
  await lp.getByRole('heading',{name:'Where should you wait?',exact:true}).waitFor();
  assert.equal(await lp.locator('input[name=sessionId]').inputValue(),listeningSid);
  assert.equal(await lp.locator('input[name=expectedRevision]').inputValue(),'1');
  await lp.goto(origin+'/today');
  await journey.getByText('Listening — School bus — 1/2 bước',{exact:true}).waitFor();
  await journey.getByText('1/1 câu tự làm khớp đáp án đã duyệt.',{exact:true}).waitFor();
  assert.equal(await journey.getByRole('link',{name:'Tiếp tục nhiệm vụ đang học',exact:true}).getAttribute('href'),'/learn/'+listeningSid);
  await lp.goto(origin+'/learn/'+listeningSid);
  await lp.getByRole('radio',{name:'At the library',exact:true}).check();
  await lp.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await lp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await lp.getByText('Xem lời thoại',{exact:true}).click();
  await lp.getByText('The school bus leaves at seven thirty. Please wait at the front gate.',{exact:true}).waitFor();
  await lp.reload();await lp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  const [listeningStored]=await admin`select
   (select count(*)::int from private.exercise_attempts where session_id=${listeningSid}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${listeningSid} and e.objective_id=${listeningObjective} and e.support='independent') as evidence,
   (select count(*)::int from private.exercise_attempts where session_id=${listeningSid} and correct) as correct,
   (select count(*)::int from private.mission_rewards where session_id=${listeningSid}) as rewards,
   (select count(*)::int from private.recall_cards where learner_id=${listeningStudent.id}) as cards`;
  assert.deepEqual(listeningStored,{attempts:2,evidence:2,correct:1,rewards:1,cards:0});
  await lp.goto(origin+'/today');
  await journey.getByText('1/2 câu tự làm khớp đáp án đã duyệt.',{exact:true}).waitFor();
  await journey.getByText('Ôn lại những nội dung chưa khớp đáp án đã duyệt.',{exact:true}).waitFor();
  assert.equal(await journey.getByRole('link',{name:'Tiếp tục nhiệm vụ đang học',exact:true}).count(),0);
  await lp.goto(origin+'/learn');
  await listeningCard.getByRole('link',{name:'Xem kết quả',exact:true}).waitFor();
  await lb.ctx.close();
  const denied=await login(student);
  assert.equal(await denied.page.getByRole('heading',{name:'Gợi ý theo bằng chứng — Nghe',exact:true}).count(),0);
  await denied.page.goto(origin+'/learn');
  assert.equal(await denied.page.getByRole('heading',{name:'Listening — School bus',exact:true}).count(),0);
  await denied.page.goto(origin+'/learn/'+listeningSid);
  await denied.page.getByRole('heading',{name:'Nhiệm vụ không khả dụng',exact:true}).waitFor();
  await denied.ctx.close();
  console.log('Listening mission: reviewed synthetic objective, resume, persisted evidence, one reward, no recall and foreign session denial PASS');
  stage='Writing mission persisted progress';
  const wb=await login(writingStudent),wp=wb.page;
  await wp.goto(origin+'/learn');
  const writingCard=wp.locator('article').filter({has:wp.getByRole('heading',{name:'Writing — School routines',exact:true})});
  await writingCard.getByRole('button',{name:'Bắt đầu',exact:true}).click();
  await wp.getByRole('heading',{name:'Rewrite using There are: My classroom has two windows.',exact:true}).waitFor();
  const writingSid=await wp.locator('input[name=sessionId]').inputValue();
  assert.ok(!(await wp.content()).includes('There are two windows in my classroom.'));
  await wp.getByRole('textbox',{name:'Câu trả lời',exact:true}).fill('There are two windows in my classroom.');
  await wp.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await wp.getByRole('heading',{name:'Write a sentence: Minh / play / football / after school / every Friday.',exact:true}).waitFor();
  await wp.reload();
  assert.equal(await wp.locator('input[name=sessionId]').inputValue(),writingSid);
  assert.equal(await wp.locator('input[name=expectedRevision]').inputValue(),'1');
  await wp.getByRole('textbox',{name:'Câu trả lời',exact:true}).fill('Minh play football after school every Friday.');
  await wp.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
  await wp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  await wp.getByText('Xem câu mẫu và giải thích',{exact:true}).click();
  await wp.getByText('Minh plays football after school every Friday.',{exact:true}).waitFor();
  await wp.reload();
  await wp.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
  const [writingStored]=await admin`select
   (select count(*)::int from private.exercise_attempts where session_id=${writingSid}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${writingSid} and e.objective_id=${writingObjective} and e.support='independent') as evidence,
   (select count(*)::int from private.exercise_attempts where session_id=${writingSid} and correct) as correct,
   (select count(*)::int from private.mission_rewards where session_id=${writingSid}) as rewards,
   (select count(*)::int from private.recall_cards where learner_id=${writingStudent.id}) as cards`;
  assert.deepEqual(writingStored,{attempts:2,evidence:2,correct:1,rewards:1,cards:0});
  await wp.goto(origin+'/today');
  const writingJourney=wp.getByRole('region',{name:'Tiến độ học tập',exact:true});
  await writingJourney.getByRole('heading',{name:'Gợi ý theo bằng chứng — Viết',exact:true}).waitFor();
  await writingJourney.getByText('1/2 câu tự làm khớp đáp án đã duyệt.',{exact:true}).waitFor();
  await wp.goto(origin+'/learn');await writingCard.getByRole('link',{name:'Xem kết quả',exact:true}).waitFor();
  await wb.ctx.close();
  const writingDenied=await login(student);
  await writingDenied.page.goto(origin+'/learn');
  assert.equal(await writingDenied.page.getByRole('heading',{name:'Writing — School routines',exact:true}).count(),0);
  await writingDenied.page.goto(origin+'/learn/'+writingSid);
  await writingDenied.page.getByRole('heading',{name:'Nhiệm vụ không khả dụng',exact:true}).waitFor();
  await writingDenied.ctx.close();
  console.log('Writing mission: constrained answers, persisted revision/evidence, one reward, no recall and foreign session denial PASS');
  stage='Engagement durable challenges';
  const eb=await login(student),ep=eb.page;
  for(const challenge of engagementConfigs){
   await ep.goto(origin+'/engagement');
   const card=ep.getByRole('region',{name:'Thử thách có ghi nhận',exact:true}).locator('article').filter({has:ep.getByRole('heading',{name:challenge.title,exact:true})});
   await card.getByRole('button',{name:'Bắt đầu thử thách',exact:true}).click();
   const [first,second]=challenge.items;
   await ep.getByRole('heading',{name:first[0],exact:true}).waitFor();
   const sid=await ep.locator('input[name=sessionId]').inputValue();
   await ep.getByRole('radio',{name:first[1][first[2]],exact:true}).check();
   await ep.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
   await ep.getByRole('heading',{name:second[0],exact:true}).waitFor();
   await ep.reload();assert.equal(await ep.locator('input[name=expectedRevision]').inputValue(),'1');
   await ep.getByRole('radio',{name:second[1][second[2]],exact:true}).check();
   await ep.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
   await ep.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
   await ep.reload();await ep.getByRole('heading',{name:'Hoàn thành nhiệm vụ!',exact:true}).waitFor();
   const [stored]=await admin`select
     (select count(*)::int from private.exercise_attempts where session_id=${sid}) as attempts,
     (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sid} and e.objective_id=${challenge.objectiveId} and e.support='independent') as evidence,
     (select count(*)::int from private.mission_rewards where session_id=${sid}) as rewards`;
   assert.deepEqual(stored,{attempts:2,evidence:2,rewards:1});
   await ep.goto(origin+'/engagement');
   await card.getByRole('link',{name:'Xem kết quả',exact:true}).waitFor();
   await card.getByText('Bằng chứng nhiệm vụ: 2 tự làm · 0 có gợi ý · 0 có hỗ trợ.',{exact:true}).waitFor();
  }
  await eb.ctx.close();
  const ed=await login(writingStudent);await ed.page.goto(origin+'/learn');
  for(const challenge of engagementConfigs)assert.equal(await ed.page.getByRole('heading',{name:challenge.title,exact:true}).count(),0);
  await ed.ctx.close();
  console.log('Engagement durable challenges: canonical Mission scoring, resume, one reward, evidence and foreign catalog denial PASS');
  console.log('Shared engine 05C1 browser: explicit local learner, existing Garden UI, five authoritative answers, reload/resume, canonical reviews, one growth and logout PASS');
  console.log('Shared engine 05C2 browser: same learner and cards, existing Mission 2D/3D form, context loss and reload, two attempts/evidence/source bindings, seven reviews on five cards, one projected mission point, logout PASS');
 }catch(error){
  // Do not print browser cookies, credentials, request bodies or raw server logs.
  console.error('Browser acceptance failed at stage: '+stage);
  throw error;
 }finally{
  if(chrome)await chrome.close();
  if(child.pid){try{if(process.platform==='win32')execFileSync('taskkill',['/pid',String(child.pid),'/t','/f'],{stdio:'ignore'});else process.kill(-child.pid,'SIGTERM')}catch{/* already stopped */}}
 }
}
