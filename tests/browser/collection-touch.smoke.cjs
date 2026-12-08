// Trusted touch gestures, not mouse drags or synthetic DOM pointer events.
// All HTTP data is fixture-only; no collection records are changed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
  const legacyScrollEnd=process.env.MATCH_TEST_NO_SCROLLEND==='1';
  if(legacyScrollEnd)await context.addInitScript(()=>{
   for(let prototype=HTMLElement.prototype;prototype;prototype=Object.getPrototypeOf(prototype)){
    if(Object.hasOwn(prototype,'onscrollend'))delete prototype.onscrollend;
   }
   const add=Element.prototype.addEventListener;
   Element.prototype.addEventListener=function(type,...args){if(type!=='scrollend')return add.call(this,type,...args);};
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const covers=['wt_romance_ropan_016','wt_murim_011','wt_fantasy_081'];
  const items=Array.from({length:10},(_,i)=>({canonicalWebtoonId:'touch-fixture-'+i,title:'터치 검증 작품 '+i,mainGenre:'murim',coverUrl:i%4?'/match/covers/'+covers[i%3]+'.webp':null,platform:'네이버웹툰',status:'reading',rating:4,privateMemo:'다음에 읽을 때 기억할 내용.\n'.repeat(i%2?12:8),recommendationComment:i%2?'길이가 다른 후기입니다. '.repeat(6):'공개 후기',enjoyment:{},impressions:{},highlights:[],recommended:true}));
  await context.route('**/api/v1/**',route=>{
   const request=route.request(),p=new URL(request.url()).pathname;
   assert.ok(request.method()==='GET'||p.endsWith('/match-events'),'no source-data writes');
   return route.fulfill({json:{items:p.endsWith('/library')||p.endsWith('/recommendations')?items:[],ok:true}});
  });
  await page.goto((process.env.MATCH_TEST_BASE_URL||'http://localhost:3000')+'/match/result/touch-fixture/library');
  const rail=page.locator('.wm-collection-fan');await rail.waitFor();await page.waitForTimeout(500);
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  assert.equal(await rail.evaluate(el=>'onscrollend' in el),!legacyScrollEnd);
  await rail.evaluate(el=>{window.touchPointerCancels=0;el.addEventListener('pointercancel',()=>window.touchPointerCancels++);});
  await rail.evaluate(el=>{
   window.hiddenCoverStyleWrites=0;
   new MutationObserver(changes=>{for(const change of changes)if(change.target.matches('.wm-collection-fan-cover[aria-hidden=true]'))window.hiddenCoverStyleWrites++;}).observe(el,{subtree:true,attributes:true,attributeFilter:['style']});
  });
  const current=()=>page.locator('.wm-collection-caption h2').innerText();
  const centered=()=>page.waitForFunction(()=>{const el=document.querySelector('.wm-collection-fan'),step=parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));return Math.abs(el.scrollLeft/step-Math.round(el.scrollLeft/step))<.01;});
  async function swipe(dx,dy,pause=1000){
   const captionBefore=await current();
   const box=await rail.boundingBox(),x=dx<0?240:130,y=box.y+150;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   for(let i=1;i<=12;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y:y+dy*i/12,id:1}]});await page.waitForTimeout(16);
   }
   assert.equal(await current(),captionBefore,'caption layout stays still while the finger is on the covers');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(pause);if(pause>=1000)await centered();
  }
  await rail.evaluate(el=>{el.scrollLeft=3*parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));});await page.waitForTimeout(850);
  const initial=await current();await swipe(-130,0);assert.notEqual(await current(),initial,'horizontal finger movement changes the selected work');
  assert.ok(await page.evaluate(()=>window.touchPointerCancels>0),'horizontal touch is owned by the native scroller rather than custom pointer capture');
  const afterFirst=await current();await swipe(-130,35);assert.notEqual(await current(),afterFirst,'a diagonal horizontal swipe still scrolls');
  const afterDiagonal=await current();await swipe(130,-20);assert.notEqual(await current(),afterDiagonal,'reverse touch swipe works');
  await swipe(-110,12,60);await swipe(110,-8);
  assert.ok(await rail.evaluate(el=>{const active=el.querySelector('[aria-current=true]').getBoundingClientRect(),box=el.getBoundingClientRect();return Math.abs(active.x+active.width/2-box.x-box.width/2)<2;}),'a new swipe interrupts momentum and still finishes centered');
  assert.equal(await page.getByRole('dialog').count(),0,'swipes never activate a cover editor');
  const left=await rail.evaluate(el=>el.scrollLeft),beforeY=await page.evaluate(()=>scrollY);
  await swipe(0,-120);
  assert.ok(await page.evaluate(()=>scrollY)>beforeY+20,'vertical page scrolling remains available over the fan');
  assert.ok(Math.abs(await rail.evaluate(el=>el.scrollLeft)-left)<1,'vertical scroll does not change the selected card');
  assert.equal(await page.getByRole('dialog').count(),0);assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>window.hiddenCoverStyleWrites),0,'offscreen loop copies do not receive per-frame style updates');
  console.log(JSON.stringify({ok:true,legacyScrollEnd,checks:['10 recommended works','4x CPU slowdown','trusted mobile touches','native horizontal scrolling','diagonal swipe','reverse swipe','interrupting swipe','settles centered','stable caption during touch','no offscreen style churn','no accidental editor','vertical page scroll'],sourceWrites:0}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
