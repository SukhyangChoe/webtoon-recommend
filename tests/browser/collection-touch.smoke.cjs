// Trusted touch gestures, not mouse drags or synthetic DOM pointer events.
// All HTTP data is fixture-only; no collection records are changed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const items=Array.from({length:6},(_,i)=>({canonicalWebtoonId:'touch-fixture-'+i,title:'터치 검증 작품 '+i,mainGenre:'murim',coverUrl:null,platform:'네이버웹툰',status:'reading',rating:4,privateMemo:'다음에 읽을 때 기억할 내용.\n'.repeat(8),recommendationComment:'공개 후기',enjoyment:{},impressions:{},highlights:[],recommended:true}));
  await context.route('**/api/v1/**',route=>{
   const request=route.request(),p=new URL(request.url()).pathname;
   assert.ok(request.method()==='GET'||p.endsWith('/match-events'),'no source-data writes');
   return route.fulfill({json:{items:p.endsWith('/library')||p.endsWith('/recommendations')?items:[],ok:true}});
  });
  await page.goto((process.env.MATCH_TEST_BASE_URL||'http://localhost:3000')+'/match/result/touch-fixture/library');
  const rail=page.locator('.wm-collection-fan');await rail.waitFor();await page.waitForTimeout(500);
  const cdp=await context.newCDPSession(page);
  await rail.evaluate(el=>{window.touchPointerCancels=0;el.addEventListener('pointercancel',()=>window.touchPointerCancels++);});
  const current=()=>page.locator('.wm-collection-caption h2').innerText();
  const centered=()=>page.waitForFunction(()=>{const el=document.querySelector('.wm-collection-fan'),step=parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));return Math.abs(el.scrollLeft/step-Math.round(el.scrollLeft/step))<.01;});
  async function swipe(dx,dy){
   const box=await rail.boundingBox(),x=dx<0?240:130,y=box.y+150;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   for(let i=1;i<=12;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y:y+dy*i/12,id:1}]});await page.waitForTimeout(16);
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(1000);await centered();
  }
  const initial=await current();await swipe(-130,0);assert.notEqual(await current(),initial,'horizontal finger movement changes the selected work');
  assert.ok(await page.evaluate(()=>window.touchPointerCancels>0),'horizontal touch is owned by the native scroller rather than custom pointer capture');
  const afterFirst=await current();await swipe(-130,35);assert.notEqual(await current(),afterFirst,'a diagonal horizontal swipe still scrolls');
  const afterDiagonal=await current();await swipe(130,-20);assert.notEqual(await current(),afterDiagonal,'reverse touch swipe works');
  assert.equal(await page.getByRole('dialog').count(),0,'swipes never activate a cover editor');
  const left=await rail.evaluate(el=>el.scrollLeft),beforeY=await page.evaluate(()=>scrollY);
  await swipe(0,-120);
  assert.ok(await page.evaluate(()=>scrollY)>beforeY+20,'vertical page scrolling remains available over the fan');
  assert.ok(Math.abs(await rail.evaluate(el=>el.scrollLeft)-left)<1,'vertical scroll does not change the selected card');
  assert.equal(await page.getByRole('dialog').count(),0);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,checks:['trusted mobile touches','native horizontal scrolling','diagonal swipe','reverse swipe','settles centered','no accidental editor','vertical page scroll'],sourceWrites:0}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
