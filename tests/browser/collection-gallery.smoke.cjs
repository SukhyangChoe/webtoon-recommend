const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
(async()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'webtoon-collection-gallery-'));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const titles=['새벽을 여는 이야기','성장하는 무림의 제자','함께 읽은 웹툰','천재소녀가 무림공적을 숨김 그리고 이어지는 아주 긴 작품 이름','다시 시작하는 모험','마지막 한 장','새로 담을 작품'];
  const covers=['wt_romance_ropan_016','wt_murim_011','wt_fantasy_081',null,'wt_murim_017','wt_drama_daily_015','wt_thriller_horror_323'];
  const works=titles.map((title,i)=>({canonicalWebtoonId:'collection-fixture-'+i,title,mainGenre:i?'murim':'romance_ropan',coverUrl:covers[i]?'/match/covers/'+covers[i]+'.webp':null,platform:'네이버웹툰',highlightOptions:i?['성장 과정','전투 연출','작화']:['감정선','인물 관계','작화']}));
  const items=works.slice(0,6).map((work,i)=>({...work,status:i===1||i===5?null:i%2?'reading':'caught_up',rating:i===1||i===2?null:4.5,episode:null,privateMemo:'친구와 함께 읽었어요. 다음 주말에 다시 보기.',recommendationComment:i===1?null:'인물들의 변화와 다음 이야기가 궁금해서 계속 읽었어요.',enjoyment:{},impressions:{},highlights:[]}));
  let order=items.slice(0,5).map(x=>x.canonicalWebtoonId),reads=0;const writes=[];
  const profile='collection-gallery-fixture';const base=process.env.MATCH_TEST_BASE_URL||'http://localhost:3000';
  const libraryItems=()=>items.map(item=>({...item,recommended:order.includes(item.canonicalWebtoonId)}));
  const recItems=()=>order.map(id=>items.find(item=>item.canonicalWebtoonId===id));
  await context.route('**/api/v1/**',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname,method=req.method(),body=method==='GET'?null:req.postDataJSON();
   const reply=(json,status=200)=>route.fulfill({json,status});
   if(p.endsWith('/library')){reads++;return reply({items:libraryItems()});}
   if(p.endsWith('/recommendations')){reads++;return reply({items:recItems()});}
   if(p.includes('/library/')){writes.push({method,p,body});assert.ok(body.anonymousId);const id=p.split('/').at(-1),index=items.findIndex(x=>x.canonicalWebtoonId===id);if(method==='DELETE'){items.splice(index,1);order=order.filter(x=>x!==id);}else{const item={...works.find(x=>x.canonicalWebtoonId===id),...body.record,recommendationComment:body.recommendationComment};if(index<0)items.unshift(item);else items[index]=item;}return reply({ok:true});}
   if(p.includes('/recommendations/')){writes.push({method,p,body});const id=p.split('/').at(-1);assert.ok(items.some(x=>x.canonicalWebtoonId===id));assert.equal(body.record,undefined,'private records never go into recommendation requests');order=order.filter(x=>x!==id);if(method==='POST')order.push(id);return reply({items:method==='DELETE'?[]:recItems(),change:{canonicalWebtoonId:id,recommended:method==='POST'}});}
   if(p.endsWith('/recommendation-order')){writes.push({method,p,body});order=body.canonicalWebtoonIds;return reply({items:recItems()});}
   if(p.includes('/webtoons/search'))return reply({items:works});
   if(p.includes('/webtoons/'))return reply({error:'WEBTOON_NOT_FOUND'},404);
   return reply({items:[]});
  });
  await page.goto(`${base}/match/result/${profile}/library`);
  await page.locator('.wm-collection-caption h2').waitFor();await page.waitForTimeout(500);
  assert.equal(await page.getByRole('tab',{name:/진열대/}).getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('.wm-collection-fan-cover').count(),5,'each recommended work appears once with a finite first and last cover');
  assert.ok(await page.locator('.wm-collection-memo').isVisible(),'private memo is always expanded for the owner');
  assert.ok(!(await page.locator('.wm-collection-caption').innerText()).includes('비공개'));
  const titleBefore=await page.locator('.wm-collection-caption h2').innerText();
  const rail=page.locator('.wm-collection-fan');
  async function tapNeighbour(direction){
   const target=await rail.evaluate((el,direction)=>{
    const current=Number(el.querySelector('[aria-current=true]').dataset.shelfIndex),box=el.getBoundingClientRect();
    const expected=el.querySelector(`[data-shelf-index="${current+direction}"]`);
    for(let y=Math.max(0,box.top)+30;y<Math.min(innerHeight,box.bottom)-50;y+=8){
     for(let x=box.left+5;x<box.right-5;x+=5){
      if(document.elementFromPoint(x,y)?.closest('[data-shelf-index]')===expected)return {x,y,title:expected.getAttribute('aria-label').replace(/ 감상 기록 수정$/,'')};
     }
    }
    return null;
   },direction);
   assert.ok(target,'neighbouring visible cover can receive touches');
   await page.touchscreen.tap(target.x,target.y);
   await page.waitForFunction(title=>document.querySelector('.wm-collection-caption h2')?.textContent===title,target.title);
   await page.waitForTimeout(400);
   assert.equal(await page.getByRole('dialog').count(),0,'side tap selects a work without opening its editor');
   assert.ok(await rail.evaluate(el=>{const selected=el.querySelector('[aria-current=true]'),cover=selected.getBoundingClientRect(),box=el.getBoundingClientRect();return Math.abs(cover.x+cover.width/2-(box.x+box.width/2))<2;}),'tapped work settles at the center');
  }
  await tapNeighbour(1);await tapNeighbour(-1);
  assert.ok(await rail.evaluate(el=>{const selected=el.querySelector('[aria-current=true]'),side=selected.parentElement.nextElementSibling.querySelector('.wm-work-cover');return getComputedStyle(selected.querySelector('.wm-work-cover')).opacity==='1'&&Number(getComputedStyle(side).opacity)<.9;}),'central cover stays clear and side covers are lighter');
  for(const selector of ['.wm-collection-caption-title','.wm-collection-own-rating','.wm-collection-review','.wm-collection-memo']){
   await page.locator(selector).click();const editor=page.getByRole('dialog',{name:'나의 기록',exact:true});await editor.waitFor();
   assert.equal(await editor.locator('.wm-editor-work-title').innerText(),await page.locator('.wm-collection-caption h2').innerText());
   if(selector==='.wm-collection-own-rating'){
    const highlights=editor.getByRole('group',{name:'특히 좋았던 점',exact:true});
    assert.equal(await highlights.getByRole('button',{name:'감정선',exact:true}).count(),1);
    assert.equal(await highlights.getByRole('button',{name:'전투 연출',exact:true}).count(),0);
    await highlights.getByRole('button',{name:'감정선',exact:true}).click();assert.equal(await highlights.getByRole('button',{name:'감정선',exact:true}).getAttribute('aria-pressed'),'true');
    await highlights.getByRole('button',{name:'감정선',exact:true}).click();assert.equal(await highlights.getByRole('button',{name:'감정선',exact:true}).getAttribute('aria-pressed'),'false');
    await editor.getByRole('button',{name:'다른 항목도 보기',exact:true}).click();assert.equal(await highlights.getByRole('button').count(),8);
   }
   await editor.getByRole('button',{name:'닫기',exact:true}).click();await editor.waitFor({state:'detached'});
   assert.ok(await page.locator(selector).evaluate(el=>el===document.activeElement),'focus returns to the tapped caption control');
  }
  await rail.evaluate(el=>{el.scrollLeft+=parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));});
  await page.waitForFunction(before=>document.querySelector('.wm-collection-caption h2').textContent!==before,titleBefore);
  const afterScroll=await page.locator('.wm-collection-caption h2').innerText();assert.notEqual(afterScroll,titleBefore);
  // Horizontal drag keeps the same fan and changes the selected record.
  await page.mouse.move(230,380);await page.mouse.down();await page.mouse.move(150,380,{steps:14});
  await rail.evaluate(el=>{window.shelfReleaseSamples=[];const start=performance.now();const sample=()=>{window.shelfReleaseSamples.push(el.scrollLeft);if(performance.now()-start<750)requestAnimationFrame(sample);};requestAnimationFrame(sample);});
  await page.mouse.up();await page.waitForTimeout(800);
  const releaseSamples=await page.evaluate(()=>window.shelfReleaseSamples);
  assert.ok(new Set(releaseSamples).size>5,'release visibly eases through multiple positions');
  assert.ok(releaseSamples.slice(1).every((x,i)=>Math.abs(x-releaseSamples[i])<26),'no one-frame jump to a different card');
  assert.ok(await rail.evaluate(el=>{const step=parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));return Math.abs(el.scrollLeft/step-Math.round(el.scrollLeft/step))<.01;}),'release finishes centered on a card');
  assert.equal(await page.getByRole('dialog').count(),0,'swiping does not open the editor');
  await page.screenshot({path:path.join(out,'shelf-390.png'),fullPage:true});
  await page.locator('.wm-collection-fan-cover[aria-current=true]').focus();await page.keyboard.press('ArrowRight');await page.waitForTimeout(600);
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-current')),'true','keyboard focus follows the selected cover');
  // Finite ends and a motion-only halo: neither end wraps to another copy.
  await rail.evaluate(el=>{el.scrollLeft=0;});await page.waitForTimeout(850);
  await page.locator('.wm-collection-fan-cover[aria-current=true]').focus();await page.keyboard.press('ArrowLeft');await page.waitForTimeout(750);
  assert.equal(await rail.evaluate(el=>el.scrollLeft),0);assert.equal(await page.locator('.wm-collection-caption h2').innerText(),titles[0]);
  await rail.evaluate(el=>{el.scrollLeft=el.scrollWidth;});await page.waitForTimeout(850);
  assert.equal(await page.locator('.wm-collection-caption h2').innerText(),titles[4]);
  await page.locator('.wm-collection-fan-cover[aria-current=true]').focus();await page.keyboard.press('ArrowRight');await page.waitForTimeout(750);
  assert.equal(await page.locator('.wm-collection-caption h2').innerText(),titles[4]);
  assert.equal(await rail.getAttribute('data-moving'),'false');
  assert.ok(await rail.locator('[aria-current=true]').evaluate(el=>Number(getComputedStyle(el,'::before').opacity)>.7),'resting central cover has a halo');
  await page.locator('.wm-collection-fan-cover[aria-current=true]').focus();await page.keyboard.press('ArrowLeft');
  assert.equal(await rail.getAttribute('data-moving'),'true','halo is hidden while the shelf moves');
  await page.waitForTimeout(800);
  const beforeTabs=reads;
  await page.getByRole('tab',{name:/담은 작품/}).click();await page.waitForTimeout(500);
  assert.equal(reads,beforeTabs,'tabs reuse the loaded collection');
  assert.equal(await page.locator('.wm-collection-grid > li').count(),6);
  const cards=page.locator('.wm-collection-grid > li');
  assert.equal(await cards.nth(0).locator('.wm-collection-gallery-meta').innerText(),'★ 4.5\n·\n다 봄','both recorded values are shown together');
  assert.equal(await cards.nth(1).locator('.wm-collection-gallery-meta').innerText(),'','unrecorded metadata does not duplicate the review invitation');
  assert.equal(await cards.nth(2).locator('.wm-collection-gallery-meta').innerText(),'다 봄','status alone is shown without an empty rating');
  assert.equal(await cards.nth(5).locator('.wm-collection-gallery-meta').innerText(),'★ 4.5','rating alone is shown without an empty status');
  await page.getByRole('button',{name:'성장하는 무림의 제자 추천 한마디 입력',exact:true}).click();
  await page.getByRole('dialog',{name:'나의 기록',exact:true}).waitFor();await page.getByRole('dialog').getByRole('button',{name:'닫기',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
  const galleryTitles=page.locator('.wm-collection-gallery-title .wm-scrolling-title');
  await page.waitForFunction(()=>document.querySelectorAll('.wm-collection-gallery-title [data-overflow="true"]').length>0);
  assert.ok(await galleryTitles.evaluateAll(els=>els.every(el=>{const s=getComputedStyle(el);return s.whiteSpace==='nowrap'&&el.getBoundingClientRect().height<=parseFloat(s.lineHeight)+1;})),'gallery titles stay on one line');
  assert.equal(await page.locator('.wm-collection-gallery-meta').first().evaluate(el=>getComputedStyle(el).fontSize),'14px','metadata uses the shared caption size');
  assert.equal(await page.locator('.wm-collection-reading-trigger').evaluate(el=>getComputedStyle(el).fontSize),'16px','filter uses the same body size as daily picks');

  await page.locator('.wm-collection-reading-trigger').click();await page.getByRole('menuitemradio',{name:/다 봄/}).click();assert.equal(await page.locator('.wm-collection-grid > li').count(),3);
  await page.locator('.wm-collection-reading-trigger').click();await page.keyboard.press('Escape');assert.equal(await page.getByRole('menu').count(),0);
  await page.locator('.wm-collection-reading-trigger').click();await page.getByRole('menuitemradio',{name:/전체/}).click();
  await page.locator('.wm-collection-reading-trigger').click();await page.locator('.wm-collection-heading h1').click();assert.equal(await page.getByRole('menu').count(),0,'outside closes the reading picker');
  await page.getByRole('button',{name:'추천작',exact:true}).click();assert.equal(await page.locator('.wm-collection-grid > li').count(),5);
  const orderButton=page.getByRole('button',{name:'순서 바꾸기',exact:true});await orderButton.click();
  const initialOrder=[...order];const handle=page.getByRole('button',{name:/새벽을 여는 이야기 순서 변경/});await handle.focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('추천 순서를 저장'));
  assert.equal(order[1],initialOrder[0],'keyboard reorder persists the real recommendation order');
  await page.getByRole('button',{name:'순서 변경 완료',exact:true}).click();
  await page.getByRole('button',{name:'추천작',exact:true}).click();
  const missing=page.locator('.wm-collection-grid > li').filter({has:page.getByRole('button',{name:'성장하는 무림의 제자 추천 한마디 입력',exact:true})});
  assert.equal(await missing.count(),1);assert.equal(await missing.locator('.wm-collection-record').evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
  // Same recommendation icon outline/filled; the text stays outside the cover.
  assert.equal(await page.getByRole('button',{name:'마지막 한 장 추천 등록',exact:true}).getAttribute('aria-pressed'),'false');
  await page.getByRole('button',{name:'마지막 한 장 추천 등록',exact:true}).click();await page.getByRole('button',{name:'마지막 한 장 추천 해제',exact:true}).waitFor();assert.equal(order.length,6);
  const selectedBefore=await page.locator('.wm-collection-recommend-mark[aria-pressed=true]').count();
  await page.getByRole('button',{name:'마지막 한 장 추천 해제',exact:true}).click();await page.getByRole('button',{name:'마지막 한 장 추천 등록',exact:true}).waitFor();
  assert.equal(await page.locator('.wm-collection-recommend-mark[aria-pressed=true]').count(),selectedBefore-1,'an empty public response never clears other recommendation marks');
  await page.getByRole('button',{name:'마지막 한 장 추천 등록',exact:true}).click();await page.getByRole('button',{name:'마지막 한 장 추천 해제',exact:true}).waitFor();
  await page.getByRole('button',{name:'성장하는 무림의 제자 추천 한마디 입력',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});await dialog.waitFor();
  await dialog.getByLabel('작품 후기',{exact:true}).fill('새로 쓴 공개 후기');await dialog.getByRole('button',{name:'저장',exact:true}).click();await dialog.waitFor({state:'detached'});
  await page.waitForFunction(()=>!document.querySelector('.wm-collection-grid .is-comment-missing'));
  assert.equal(items.find(x=>x.canonicalWebtoonId==='collection-fixture-1').privateMemo,'친구와 함께 읽었어요. 다음 주말에 다시 보기.');
  // Multi-select recommendation changes don't remove library records.
  await page.getByRole('button',{name:'여러 작품 선택',exact:true}).click();await page.getByRole('button',{name:'마지막 한 장 선택',exact:true}).click();await page.getByRole('button',{name:'추천 해제',exact:true}).click();
  await page.getByRole('button',{name:'마지막 한 장 추천 등록',exact:true}).waitFor();assert.equal(items.length,6);assert.equal(order.length,5);
  for(const width of [320,390,540,900]){
   await page.setViewportSize({width,height:844});await page.waitForTimeout(100);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal page overflow at '+width);
   assert.equal(await page.locator('.wm-collection-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
   assert.ok(await galleryTitles.evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1)),'single-line titles at '+width);
   assert.equal(await page.locator('.wm-collection-tool-actions button').first().evaluate(el=>getComputedStyle(el).fontSize),'16px','body text is not shrunk on narrow phones');
   const empty=page.locator('.wm-collection-record .wm-work-cover--empty').first();assert.ok(await empty.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.height/r.width-1.5)<.02&&getComputedStyle(el).display==='flex';}),'missing cover fills the frame');
   await page.screenshot({path:path.join(out,`gallery-${width}.png`),fullPage:true});
   await page.getByRole('tab',{name:/진열대/}).click();await page.waitForTimeout(500);
   assert.ok(await rail.evaluate(el=>{const active=el.querySelector('[aria-current=true]'),r=active.getBoundingClientRect(),box=el.getBoundingClientRect();return Math.abs(r.x+r.width/2-(box.x+box.width/2))<2;}),'active cover is centered at '+width);
   await rail.evaluate(el=>{el.scrollLeft=2*parseFloat(getComputedStyle(el).getPropertyValue('--collection-step'));});await page.waitForTimeout(800);
   await tapNeighbour(-1);await tapNeighbour(1);
   await page.getByRole('tab',{name:/담은 작품/}).click();await page.waitForTimeout(450);
  }
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'작품 담기',exact:true}).click();assert.equal(await page.getByRole('searchbox',{name:'컬렉션에 담을 작품 검색'}).evaluate(el=>getComputedStyle(el).fontSize),'16px');await page.getByRole('searchbox',{name:'컬렉션에 담을 작품 검색'}).fill('새로');await page.getByRole('button',{name:'검색',exact:true}).click();
  await page.locator('.wm-library-search-results .wm-search-result').last().click();dialog=page.getByRole('dialog',{name:'컬렉션에 담기',exact:true});await dialog.waitFor();await dialog.getByLabel('작품 후기',{exact:true}).fill('새로운 작품 후기');await dialog.getByRole('button',{name:'내 컬렉션에 담기',exact:true}).click();await dialog.waitFor({state:'detached'});
  await page.getByRole('button',{name:'새로 담을 작품 감상 기록 수정',exact:true}).waitFor();assert.equal(items.length,7);
  await page.getByRole('button',{name:'새로 담을 작품 감상 기록 수정',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});await dialog.getByLabel('작품 후기',{exact:true}).fill('상세를 보기 전 작성 중인 후기');await dialog.locator('.wm-editor-work-title').click();await page.waitForURL('**/match/work/**');await page.goBack();
  await page.locator('.wm-collection-grid').waitFor();await page.waitForTimeout(150);
  assert.equal(await page.getByRole('tab',{name:/담은 작품/}).getAttribute('aria-selected'),'true','return from work detail restores the selected collection tab');
  assert.equal(await page.getByRole('button',{name:'추천작',exact:true}).getAttribute('aria-pressed'),'false','return also restores the recommendation filter');
  dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});await dialog.waitFor();assert.equal(await dialog.getByLabel('작품 후기',{exact:true}).inputValue(),'상세를 보기 전 작성 중인 후기','existing-record sheet reopens with unsaved edits');await dialog.getByRole('button',{name:'닫기',exact:true}).click();await dialog.getByRole('button',{name:'저장하지 않고 닫기',exact:true}).click();await dialog.waitFor({state:'detached'});
  await page.goForward();await page.waitForURL('**/match/work/**');await page.goBack();await page.locator('.wm-collection-grid').waitFor();assert.equal(await page.getByRole('dialog').count(),0,'explicitly discarded sheets stay closed on later traversal');
  await page.goto(`${base}/match/result/${profile}/recommendations`);await page.locator('.wm-collection-grid').waitFor();assert.equal(await page.getByRole('button',{name:'추천작',exact:true}).getAttribute('aria-pressed'),'true','legacy recommendation entry opens the gallery filter');
  assert.equal(await page.locator('.wm-collection-grid > li').count(),5);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,out,writes:writes.length}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
