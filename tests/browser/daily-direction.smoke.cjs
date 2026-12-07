// Owner-only settings interactions against fixture HTTP responses. No real writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const base=process.env.MATCH_TEST_BASE_URL||'http://localhost:3002',out=fs.mkdtempSync(path.join(os.tmpdir(),'webtoon-daily-direction-'));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const blank=()=>({anchorIds:[],platformKeys:[],lessKeys:[],onlyPlatforms:false,remember:true});
  let preferences=blank(),revision=0,puts=0,gets=0,conflict=false,optionsFail=false;
  const reference={canonicalWebtoonId:'reference',title:'일타강사 백사부',platform:'네이버웹툰',coverUrl:'/match/covers/wt_murim_017.webp'};
  const labels=()=>[...(preferences.anchorIds.length?['일타강사 백사부 기준']:[]),...(preferences.platformKeys.length?['네이버웹툰'+(preferences.onlyPlatforms?'만':' 우선')]:[]),...(preferences.lessKeys.length?['궁정·가문 덜']:[])];
  const options=()=>({preferences,revision,references:[reference,{...reference,canonicalWebtoonId:'long-reference',title:'천재소녀가 무림공적을 숨김 아주 긴 제목',coverUrl:null},{...reference,canonicalWebtoonId:'short-reference',title:'김부장'}],platforms:[{key:'naverWebtoon',label:'네이버웹툰'},{key:'ridi',label:'리디'}],elements:[{key:'tag:palace',label:'궁정·가문'},{key:'tag:growth',label:'성장'},{key:'content:politics',label:'무림 정치'}],suggestedKeys:['tag:palace','tag:growth'],labels:labels()});
  const picks={publicProfileId:'direction-fixture',mode:'personalized',selectionVersion:'fixture',items:[{canonicalWebtoonId:'daily',title:'신마대제',mainGenreLabel:'무협',platform:'카카오페이지',coverUrl:'/match/covers/wt_murim_017.webp',keywords:['무림 복수']}]};
  await context.route('**/api/v1/**',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.pathname==='/api/v1/results/direction-fixture')return route.fulfill({json:{publicProfileId:'direction-fixture',nickname:'독자',canManage:true,activeChallengeCode:null,topGenres:[],displayGenres:[],wellMatchedLabels:[],lessMatchedLabels:[],readerExplanation:{headline:'취향 설명',introduction:'취향 설명 본문',scene:'일상의 장면'}}});
   if(url.pathname.endsWith('/daily-direction')){
    assert.ok(request.headers()['x-match-anonymous-id']);
    if(request.method()==='GET')return route.fulfill(optionsFail?{status:503,json:{error:'FAILED'}}:{json:options()});
    assert.equal(request.method(),'PUT');puts++;
    if(conflict){revision++;conflict=false;return route.fulfill({status:409,json:{error:'DAILY_DIRECTION_CHANGED'}});}
    const body=request.postDataJSON();assert.equal(body.revision,revision);preferences=body.preferences;revision++;return route.fulfill({json:options()});
   }
   if(url.pathname.endsWith('/daily-picks')){gets++;return route.fulfill({json:{...picks,direction:labels().length?{...preferences,labels:labels()}:null}});}
   assert.ok(['GET','HEAD'].includes(request.method())||url.pathname.endsWith('/match-events'),'no unrelated mutation');return route.fulfill({json:{items:[],ok:true}});
  });
  await page.goto(base+'/match/result/direction-fixture');await page.locator('.wm-daily-preview-covers img').waitFor();
  const initialGets=gets;
  const fanBefore=await page.locator('.wm-daily-preview-covers').innerHTML();
  const entry=page.locator('.wm-daily-direction-entry button');
  await page.getByText('원하는 쪽으로 골라보기',{exact:true}).waitFor();
  assert.ok(await page.locator('.wm-daily-discovery-card').evaluate(el=>{const card=el.getBoundingClientRect(),footer=el.querySelector('.wm-daily-direction-entry').getBoundingClientRect();return footer.top<card.bottom&&footer.bottom<=card.bottom;}),'direction footer is inside the preview card');
  await page.addStyleTag({content:'.wm-action-bar,.wm-floating-search{visibility:hidden!important}'});
  await page.locator('.wm-daily-discovery-card').screenshot({path:path.join(out,'card-footer.png')});
  await entry.click();
  const sheet=page.locator('dialog.wm-daily-sheet'),editor=page.locator('.wm-direction-editor');await editor.waitFor();
  assert.equal(await page.locator('dialog[open]').count(),1,'settings reuse the daily sheet');
  assert.equal(await editor.locator('.wm-direction-less-title > svg').count(),1,'less-wanted section has a ban icon');
  await editor.locator('.wm-scrolling-title[data-overflow=true]').first().waitFor();
  assert.ok(await editor.locator('.wm-direction-reference-cover').evaluateAll(items=>{const boxes=items.map(item=>item.getBoundingClientRect());return boxes.every(box=>Math.abs(box.height-141)<1&&Math.abs(box.top-boxes[0].top)<1);}),'short/long/missing-cover works have identical aligned cover heights');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await editor.locator('.wm-scrolling-title[data-overflow=true] > span').first().evaluate(el=>getComputedStyle(el).animationName),'wm-title-pan','long titles use the existing measured pan');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.screenshot({path:path.join(out,'aligned-titles.png')});
  await editor.getByRole('button',{name:'일타강사 백사부',exact:true}).click();await editor.getByRole('button',{name:'네이버웹툰',exact:true}).click();await editor.getByLabel('선택한 플랫폼에서만 추천받기').check();await editor.getByRole('button',{name:'궁정·가문',exact:true}).click();
  assert.equal(await editor.locator('.wm-direction-chips.is-less [aria-pressed=true] > svg').count(),1,'selected less-wanted chip has a ban icon');
  assert.equal(await editor.locator('.wm-direction-chips.is-less [aria-pressed=false] > svg').count(),0,'unselected chips stay neutral');
  assert.equal(puts,0,'draft changes never save or recompute');assert.equal(gets,initialGets);
  await sheet.getByRole('button',{name:'추천 방향 수정 취소'}).click();await sheet.locator('.wm-daily-list').waitFor();assert.match(await sheet.locator('.wm-daily-active-direction').innerText(),/현재 취향 기준 · 전체 플랫폼/);
  await sheet.getByRole('button',{name:'수정',exact:true}).click();await editor.waitFor();assert.equal(await editor.getByRole('button',{name:'일타강사 백사부',exact:true}).getAttribute('aria-pressed'),'false','cancelled choices are discarded');
  await editor.getByRole('button',{name:'일타강사 백사부',exact:true}).click();await editor.getByRole('button',{name:'네이버웹툰',exact:true}).click();await editor.getByLabel('선택한 플랫폼에서만 추천받기').check();await editor.getByRole('button',{name:'궁정·가문',exact:true}).click();
  await editor.getByRole('button',{name:'이 조건으로 추천받기'}).click();await sheet.locator('.wm-daily-active-direction').waitFor();assert.equal(puts,1);await page.waitForFunction(()=>document.querySelector('.wm-daily-list > li'));assert.equal(gets,initialGets+1);
  assert.match(await sheet.locator('.wm-daily-active-direction').innerText(),/일타강사 백사부 기준.*네이버웹툰만.*궁정·가문 덜/s);assert.equal(await page.locator('.wm-daily-preview-covers').innerHTML(),fanBefore,'cover fan remains unchanged');
  await page.addStyleTag({content:'nextjs-portal{display:none!important}'});await page.screenshot({path:path.join(out,'applied-mobile.png')});
  await sheet.getByRole('button',{name:'수정',exact:true}).click();await editor.waitFor();
  for(const [width,height] of [[320,740],[390,844],[540,844],[900,800]]){
   await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.ok(await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;}),'no horizontal overflow at '+width);
   assert.ok(await editor.locator('.wm-direction-save-row').evaluate(el=>{const [a,b]=[...el.children].map(child=>({box:child.getBoundingClientRect(),font:getComputedStyle(child)}));return Math.abs(a.box.width-b.box.width)<1&&Math.abs(a.box.height-b.box.height)<1&&a.font.fontSize===b.font.fontSize&&a.font.fontWeight===b.font.fontWeight;}),'equal footer buttons and typography');
   assert.equal(await editor.locator('.wm-direction-apply').innerText(),'추천받기');
   assert.ok(await editor.locator('.wm-direction-save-row button').evaluateAll(buttons=>buttons.every(button=>{const range=document.createRange();range.selectNodeContents(button);return range.getClientRects().length===1&&button.scrollWidth<=button.clientWidth+1;})),'footer copy stays on one line at '+width);
  }
  await page.setViewportSize({width:390,height:844});await editor.getByRole('button',{name:'다른 요소 찾기'}).click();await editor.getByLabel('덜 보고 싶은 요소 찾기').fill('정치');assert.equal(await editor.getByRole('button',{name:'무림 정치',exact:true}).count(),1);
  await editor.getByRole('button',{name:'접기',exact:true}).click();await page.screenshot({path:path.join(out,'settings-mobile.png')});
  conflict=true;await editor.getByRole('button',{name:'이 조건으로 추천받기'}).click();await editor.getByRole('alert').waitFor();assert.match(await editor.getByRole('alert').innerText(),/다시 확인/);
  await editor.getByRole('button',{name:'초기화',exact:true}).click();assert.equal(await editor.locator('.wm-direction-chips.is-less [aria-pressed=true] > svg').count(),0,'reset clears less-wanted markers');assert.equal(await editor.getByLabel('선택한 플랫폼에서만 추천받기').isChecked(),false);assert.equal(await editor.getByLabel('선택한 플랫폼에서만 추천받기').isDisabled(),true);
  await editor.getByRole('button',{name:'이 조건으로 추천받기'}).click();await sheet.locator('.wm-daily-list').waitFor();assert.match(await sheet.locator('.wm-daily-active-direction').innerText(),/현재 취향 기준 · 전체 플랫폼/);
  await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
  optionsFail=true;await entry.click();await sheet.getByRole('alert').waitFor();optionsFail=false;await sheet.getByRole('button',{name:'다시 불러오기'}).click();await editor.waitFor();
  assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,out,checks:['one sheet','draft/cancel/apply','one recalculation after save','existing fan/list retained','current direction summary including default','320/390/540/900 layout','taxonomy search','409 reload','reset','request retry'],puts,gets}));await context.close();
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
