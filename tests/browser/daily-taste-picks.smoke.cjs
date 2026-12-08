/* Isolated interactions; optional live captures block source-data HTTP writes.
 * An owner daily GET may populate the derived daily cache when live mode is used. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const postgres=require('postgres');
(async()=>{
 const base=process.env.MATCH_TEST_BASE_URL||'http://127.0.0.1:3000';
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'webtoon-daily-picks-'));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let owner=true,mode='hold',release,calls=0;
  const picks={publicProfileId:'daily-fixture',mode:'personalized',selectionVersion:'fixture-personalized',items:[{canonicalWebtoonId:'daily-work',title:'임시 선정 작품',mainGenreLabel:'판타지',platform:'플랫폼',coverUrl:null},{canonicalWebtoonId:'daily-work-2',title:'작품명 '.repeat(25),mainGenreLabel:'로맨스·로판',platform:'플랫폼',coverUrl:null},{canonicalWebtoonId:'daily-work-3',title:'세 번째 작품',mainGenreLabel:'드라마·일상',platform:'플랫폼',coverUrl:null}]};
  picks.items.forEach((item,i)=>{item.coverUrl='/match/covers/'+['wt_murim_017','wt_fantasy_081','wt_romance_ropan_016'][i]+'.webp';item.officialUrl=['https://comic.naver.com/webtoon/list?titleId=123','https://page.kakao.com/content/456','javascript:alert(1)'][i];item.keywords=['성장','동료'];item.matchReason={version:3,summary:'내 취향과 겹치는 성장·동료 요소가 있어요.',labels:['성장','동료'],referenceWork:{canonicalWebtoonId:'my-work',title:'내가 등록한 작품',labels:[],similarityScore:85}};});
  await context.route('**/api/v1/**',async route=>{
   const req=route.request(),p=new URL(req.url()).pathname;
   assert.ok(['GET','HEAD'].includes(req.method())||p.includes('match-events'),'no user-data mutations');
   if(p==='/api/v1/results/daily-fixture')return route.fulfill({json:{publicProfileId:'daily-fixture',nickname:'독자',canManage:owner,activeChallengeCode:null,topGenres:[],displayGenres:[],wellMatchedLabels:[],lessMatchedLabels:[],readerExplanation:{headline:'취향 설명',introduction:'취향 설명 본문',scene:'장면을 상상해요.'}}});
   if(p.endsWith('/daily-picks')){
    calls++;assert.ok(req.headers()['x-match-anonymous-id']);
    if(mode==='hold')await new Promise(resolve=>{release=resolve;});
    if(mode==='fail')return route.fulfill({status:503,json:{error:'TEMPORARY_FAILURE'}});
    if(mode==='preparing')return route.fulfill({status:202,json:{...picks,mode:'preparing',retryAfterMs:1000,items:[]}});
    return route.fulfill({json:{...picks,items:mode==='empty'?[]:picks.items}});
   }
   if(p==='/api/v1/webtoons/daily-work')return route.fulfill({json:{canonicalWebtoonId:'daily-work',title:'임시 선정 작품',mainGenreLabel:'판타지',platform:'플랫폼',coverUrl:null,officialUrl:null,creators:[],contentLabels:[],appreciationPoints:[],artStyles:[],fit:null,fitStatus:'pending'}});
   if(p==='/api/v1/webtoons/daily-work/fit')return route.fulfill({json:{fit:null,fitStatus:'test_required'}});
   return route.fulfill({json:{items:[],ok:true}});
  });
  await page.goto(base+'/match/result/daily-fixture');const preview=page.locator('.wm-daily-preview'),sheet=page.getByRole('dialog',{name:'오늘의 취향작',exact:true});await preview.waitFor();
  await page.locator('.wm-action-bar .wm-invite-button').waitFor();assert.equal(await page.locator('.wm-result-title-mark').count(),1,'result/footer do not wait for daily picks');
  assert.ok(await page.locator('.wm-result-body').evaluate(el=>{const children=[...el.children];return children.findIndex(e=>e.classList.contains('wm-reader-explanation'))<children.findIndex(e=>e.classList.contains('wm-daily-picks'))&&children.findIndex(e=>e.classList.contains('wm-daily-picks'))<children.findIndex(e=>e.querySelector('.wm-recommendations-heading'));}));
  const {DAILY_LOADING_MESSAGES}=await import('../../src/features/match/config/dailyPicksPresentation.mjs');
  const before=await preview.boundingBox();await preview.click();await sheet.waitFor();await sheet.locator('.wm-daily-quiet-placeholder').waitFor();
  assert.equal(await sheet.locator('.wm-loading').count(),0,'ordinary cache reads have no work-in-progress copy');
  assert.equal(await preview.locator('[role="status"]').count(),0);
  assert.equal(await preview.getAttribute('aria-busy'),'true');
  assert.equal(await preview.getByText('3편 만나보기',{exact:true}).count(),0);
  assert.equal(await preview.locator('> .wm-daily-preview-arrow').count(),1);
  assert.ok(await sheet.evaluate(el=>{const r=document.querySelector('.wm-floating-search').getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('dialog')===el;}),'global search remains under the native modal layer');
  mode='ok';release();await sheet.locator('.wm-daily-list > li').nth(2).waitFor();
  assert.equal(await sheet.locator('.wm-daily-match-reason').count(),3);
  assert.equal(await sheet.locator('.wm-daily-work-actions .wm-daily-detail').count(),0);
  assert.equal(await sheet.locator('.wm-daily-watch').count(),0,'watch action is removed for all works');
  assert.equal(await sheet.locator('.wm-daily-sheet-intro').count(),0);
  assert.ok(await sheet.locator('.wm-daily-work').first().evaluate(el=>{const cover=el.querySelector('.wm-daily-artwork').getBoundingClientRect(),copy=el.querySelector('.wm-daily-work-copy').getBoundingClientRect(),title=el.querySelector('h3').getBoundingClientRect(),similarity=el.querySelector('.wm-daily-similarity').getBoundingClientRect(),genre=el.querySelector('.wm-daily-genre').getBoundingClientRect(),platform=el.querySelector('.wm-work-platform').getBoundingClientRect();return Math.abs(cover.height-copy.height)<1&&similarity.bottom<=title.top&&genre.left>cover.left&&genre.top>cover.top&&platform.top===cover.top&&platform.right===cover.right&&parseFloat(getComputedStyle(el.querySelector('h3')).fontSize)>=19;}));

  await page.addStyleTag({content:'nextjs-portal{display:none!important}'});await page.screenshot({path:path.join(out,'daily-sheet-fixture.png')});
  // The handle dismisses by dragging without introducing a second resting height.
  const grip=sheet.locator('.wm-daily-sheet-grab'),rest=await sheet.boundingBox();
  await grip.click();assert.equal((await sheet.boundingBox()).height,rest.height,'a handle tap keeps the fixed resting size');
  await page.emulateMedia({reducedMotion:'no-preference'});
  let handleBox=await grip.boundingBox(),dragX=handleBox.x+handleBox.width/2,dragY=handleBox.y+handleBox.height/2;
  await page.mouse.move(dragX,dragY);await page.mouse.down();await page.mouse.move(dragX,dragY+24,{steps:5});
  assert.ok(Math.abs((await sheet.boundingBox()).y-rest.y-24)<2,'sheet follows the handle during a short drag');
  assert.ok(Math.abs((await sheet.boundingBox()).height-rest.height)<1,'drag moves the sheet without stretching its contents');
  await page.mouse.up();await page.waitForFunction(top=>Math.abs(document.querySelector('.wm-daily-sheet').getBoundingClientRect().top-top)<1,rest.y);
  const touch=await context.newCDPSession(page);
  async function touchStart(){handleBox=await grip.boundingBox();dragX=handleBox.x+handleBox.width/2;dragY=handleBox.y+handleBox.height/2;await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:dragX,y:dragY}]});}
  async function touchMove(distance,steps=6){for(let i=1;i<=steps;i++){await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:dragX,y:dragY+distance*i/steps}]});await page.waitForTimeout(16);}}
  await touchStart();await touchMove(80);
  assert.ok(Math.abs((await sheet.boundingBox()).y-rest.y-80)<3,'native mobile touch moves the sheet with the finger');
  await page.screenshot({path:path.join(out,'daily-sheet-dragging.png')});
  await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await page.waitForFunction(top=>Math.abs(document.querySelector('.wm-daily-sheet').getBoundingClientRect().top-top)<1,rest.y);
  assert.ok(await sheet.isVisible(),'an interrupted touch returns the sheet instead of dismissing it');
  await touchStart();await touchMove(190);await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await sheet.waitFor({state:'hidden'});
  assert.ok(await preview.evaluate(el=>document.activeElement===el),'drag dismiss restores trigger focus');
  assert.equal(await page.evaluate(()=>location.hash),'','drag dismiss clears the sheet history entry');
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'','drag dismiss unlocks page scrolling');
  await preview.click();await sheet.waitFor();
  await page.waitForFunction(top=>Math.abs(document.querySelector('.wm-daily-sheet').getBoundingClientRect().top-top)<1,rest.y);
  assert.ok(Math.abs((await sheet.boundingBox()).height-rest.height)<1,'reopening restores the original height and position');
  const body=sheet.locator('.wm-daily-sheet-body'),bodyBox=await body.boundingBox();
  const bodyX=bodyBox.x+bodyBox.width*.7,bodyY=bodyBox.y+bodyBox.height*.7;
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bodyX,y:bodyY}]});
  for(let i=1;i<=8;i++){await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bodyX,y:bodyY-i*18}]});await page.waitForTimeout(16);}
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('.wm-daily-sheet-body').scrollTop>20);
  assert.ok(Math.abs((await sheet.boundingBox()).y-rest.y)<1,'scrolling the work list does not move or dismiss the sheet');
  await page.waitForTimeout(450);await body.evaluate(el=>el.scrollTop=0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.match(await sheet.locator('.wm-daily-artwork .wm-work-platform img').first().getAttribute('src'),/naverWebtoon/);assert.match(await sheet.locator('.wm-daily-artwork .wm-work-platform img').nth(1).getAttribute('src'),/kakaoPage/);
  const loadedCalls=calls;
  assert.ok(await sheet.getByText(/매일 자정, 한국시간/).isVisible());assert.equal(await sheet.locator('[role="meter"]').count(),0);
  for(const [width,height] of [[320,740],[390,844],[540,844],[900,800],[390,520]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const bounds=await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right,top:r.top,bottom:r.bottom,viewport:innerHeight,horizontalFit:el.scrollWidth<=el.clientWidth+1};});
   assert.ok(bounds.width<=540&&bounds.left>=0&&bounds.right<=width+1&&bounds.top>=0&&bounds.bottom<=height+1&&bounds.horizontalFit,JSON.stringify(bounds));
   assert.ok(await sheet.locator('.wm-daily-list > li').evaluateAll(rows=>rows.every(el=>{const title=el.querySelector('h3').getBoundingClientRect(),titleLink=el.querySelector('.wm-daily-title-link').getBoundingClientRect(),similarity=el.querySelector('.wm-daily-similarity').getBoundingClientRect();return similarity.bottom<=title.top&&titleLink.height>=44;})), 'title links remain readable after removing watch actions');

   await sheet.getByRole('button',{name:'내 결과로 돌아가기'}).click();await sheet.waitFor({state:'hidden'});
   await preview.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const coverVisibility=await page.locator('.wm-daily-preview-covers').evaluate(el=>{const cards=[...el.children],rects=cards.map(c=>c.getBoundingClientRect());return {middle:getComputedStyle(cards[1]).zIndex,centers:rects.map((r,i)=>({x:r.x,y:r.y,visible:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.wm-daily-preview-covers > span')===cards[i],hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.className}))};});
   assert.ok(coverVisibility.middle==='3'&&coverVisibility.centers.every(c=>c.visible),`all three fan covers remain visible at ${width}: ${JSON.stringify(coverVisibility)}`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'preview does not overflow');
   assert.ok(await preview.evaluate(el=>document.activeElement===el),'focus returns to preview');
   await preview.click();await sheet.waitFor();assert.ok(await sheet.locator('.wm-daily-close').evaluate(el=>document.activeElement===el));
   await page.keyboard.press('Shift+Tab');assert.ok(await sheet.getByRole('button',{name:'내 결과로 돌아가기'}).evaluate(el=>document.activeElement===el),'native modal traps keyboard focus without a decorative handle in the tab order');
   await page.keyboard.press('Tab');assert.ok(await sheet.locator('.wm-daily-close').evaluate(el=>document.activeElement===el));
  }
  await page.setViewportSize({width:390,height:844});await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
  const after=await preview.boundingBox();assert.equal(after.width,before.width);assert.ok(after.height<before.height,'completed preview removes excess loading space');
  await preview.click();await sheet.waitFor();await page.mouse.click(3,3);await sheet.waitFor({state:'hidden'});
  await preview.click();await sheet.waitFor();await page.goBack();await sheet.waitFor({state:'hidden'});
  assert.equal(calls,loadedCalls,'opening and closing loaded daily picks does not request selection again');
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForTimeout(700);assert.equal(calls,loadedCalls+1,'focus/visibility are coalesced into one cache recheck');
  await preview.click();await sheet.waitFor();const pageY=await page.evaluate(()=>scrollY);
  await sheet.getByRole('link',{name:'임시 선정 작품 제목으로 더 알아보기',exact:true}).click();await page.waitForURL('**/match/work/daily-work?*');
  await page.getByRole('heading',{name:'임시 선정 작품',level:1,exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
  await page.goBack();await sheet.waitFor();await sheet.locator('.wm-daily-list > li').nth(2).waitFor();await page.waitForFunction(y=>Math.abs(scrollY-y)<2,pageY);
  await sheet.getByRole('button',{name:'내 결과로 돌아가기'}).click();await sheet.waitFor({state:'hidden'});
  mode='fail';await page.reload();await preview.click();await sheet.getByRole('button',{name:'다시 불러오기'}).waitFor();
  mode='ok';await sheet.getByRole('button',{name:'다시 불러오기'}).click();await sheet.locator('.wm-daily-list > li').nth(2).waitFor();
  mode='empty';await page.reload();await sheet.getByText('현재 보여드릴 수 있는 작품을 준비 중이에요.').waitFor();assert.equal(await sheet.locator('.wm-daily-list > li').count(),0);
  mode='preparing';await page.reload();await sheet.locator('.wm-loading p').waitFor();assert.ok(DAILY_LOADING_MESSAGES.includes(await sheet.locator('.wm-loading p').innerText()));
  assert.equal(await sheet.locator('.wm-daily-list > li').count(),0,'no previous-taste picks while the new batch is preparing');
  mode='ok';await sheet.locator('.wm-daily-list > li').nth(2).waitFor();
  mode='preparing';await page.evaluate(()=>window.dispatchEvent(new CustomEvent('match-recommendations-changed',{detail:{profileId:'daily-fixture',membershipChanged:true}})));
  await sheet.locator('.wm-loading p').waitFor();assert.equal(await sheet.locator('.wm-daily-list > li').count(),0,'a same-page membership edit immediately hides old picks and reasons');
  mode='ok';await sheet.locator('.wm-daily-list > li').nth(2).waitFor();
  await sheet.getByRole('button',{name:'내 결과로 돌아가기'}).click();await sheet.waitFor({state:'hidden'});
  // Test-only picks with no registered recommendations must still show current-taste scores.
  picks.items.forEach((item,i)=>{delete item.matchReason.referenceWork;item.matchReason.tasteFitScore=[77,0,null][i];});
  await page.reload();await preview.click();await sheet.locator('.wm-daily-list > li').nth(2).waitFor();
  assert.equal(await sheet.locator('.wm-daily-similarity').count(),2,'zero is a real score; missing comparison data is not fabricated');
  assert.match(await sheet.locator('.wm-daily-list > li').nth(0).innerText(),/취향 77%/);
  assert.match(await sheet.locator('.wm-daily-list > li').nth(1).innerText(),/취향 0%/);
  assert.equal(await sheet.locator('.wm-daily-reference').count(),0,'no invented reference work when the recommendation list is empty');
  await page.screenshot({path:path.join(out,'daily-without-recommendations.png')});
  await sheet.getByRole('button',{name:'내 결과로 돌아가기'}).click();await sheet.waitFor({state:'hidden'});
  owner=false;const beforeVisitor=calls;await page.reload();await page.locator('.wm-result-title-mark').waitFor();assert.equal(await preview.count(),0);assert.equal(calls,beforeVisitor,'shared visitors never request owner-only picks');
  assert.deepEqual(errors,[]);await context.close();

  if(process.env.WEBTOON_MATCH_DATABASE_URL){
   const sql=postgres(process.env.WEBTOON_MATCH_DATABASE_URL,{ssl:'require',prepare:false,max:1,onnotice:()=>{}});let identity;
   try{[identity]=await sql.begin('read only',tx=>tx`select p.anonymous_id from public.match_profiles p join public.match_taste_snapshots s on s.profile_id=p.profile_id where s.public_profile_id='xys7o3_7JlgZl91b'`);}finally{await sql.end();}
   assert.ok(identity);
   const live=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,reducedMotion:'reduce'});
   await live.addCookies([{name:'wm_aid',value:identity.anonymous_id,url:base}]);
   await live.route('**/api/v1/**',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.fulfill({status:202,json:{ok:true}}));
   const real=await live.newPage();await real.goto(base+'/match/result/xys7o3_7JlgZl91b');
   await real.locator('.wm-daily-preview').waitFor();
   await real.waitForFunction(()=>document.querySelectorAll('.wm-daily-preview-covers img').length===3);
   await real.locator('.wm-daily-preview-covers img').evaluateAll(items=>Promise.all(items.map(img=>img.decode())));await real.evaluate(()=>document.fonts.ready);
   await real.addStyleTag({content:'nextjs-portal{display:none!important}'});
   await real.locator('.wm-daily-preview').evaluate(el=>window.scrollTo({top:scrollY+el.getBoundingClientRect().top-170,behavior:'instant'}));
   await real.screenshot({path:path.join(out,'daily_picks_actual_preview.png')});
   await real.locator('.wm-daily-preview').click();const actualSheet=real.getByRole('dialog',{name:'오늘의 취향작',exact:true});await actualSheet.waitFor();
   await actualSheet.locator('.wm-daily-work img').evaluateAll(items=>Promise.all(items.map(img=>img.decode())));
   assert.equal(await actualSheet.locator('.wm-daily-list > li').count(),3);await real.screenshot({path:path.join(out,'daily_picks_actual_sheet.png')});
   await live.close();
  }
  console.log(JSON.stringify({ok:true,out,checks:['independent loading','preview after explanation before own recommendations','personalized works without temporary notice','320/390/540/900 and short viewport','keyboard/backdrop/native history closing','detail navigation and sheet/scroll restoration','error retry and empty state','pending polls without stale picks','reopening does not fetch; focus events coalesce','no shared-visitor request','source-data HTTP writes blocked; optional live GET may populate derived cache']}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
