/* Every API request is mocked; no service records are written. */
const {chromium}=require('playwright');const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{const out=fs.mkdtempSync(path.join(os.tmpdir(),'webtoon-personal-library-'));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
try{const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});const page=await context.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGEERROR',e.message);});page.setDefaultTimeout(12000);
const profile='library-new-fixture',base=process.env.MATCH_TEST_BASE_URL||'http://localhost:3000';const works=[{canonicalWebtoonId:'library-new-1',title:'일타강사 백사부',platform:'네이버웹툰',mainGenre:'murim',coverUrl:null,introduction:'동료들과 성장하는 이야기'},{canonicalWebtoonId:'library-new-2',title:'함께 읽은 작품',platform:'네이버웹툰',mainGenre:'fantasy',coverUrl:'/match/covers/wt_fantasy_081.webp'}];const books=new Map(),reviews=new Map(),selected=new Set(),writes=[];
await context.route('**/api/v1/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname,method=req.method(),body=method==='GET'?null:req.postDataJSON(),reply=(json,status=200)=>route.fulfill({json,status});if(p.includes('match-events'))return reply({accepted:true},202);
if(p.endsWith('/library')){assert.ok(req.headers()['x-match-anonymous-id']);const q=url.searchParams.get('q')||'';return reply({items:[...books.values()].filter(x=>x.title.includes(q)).map(x=>({...x,recommendationComment:reviews.get(x.canonicalWebtoonId)||null,recommended:selected.has(x.canonicalWebtoonId)}))});}
if(p.includes('/library/')){const id=p.split('/').at(-1);assert.ok(body.anonymousId);writes.push({method,p,body});if(method==='DELETE'){books.delete(id);selected.delete(id);reviews.delete(id);}else{books.set(id,{...works.find(x=>x.canonicalWebtoonId===id),...body.record});reviews.set(id,body.recommendationComment.trim());}return reply({ok:true});}
if(p.includes('/recommendation-comments/'))return reply({recommendationComment:reviews.get(p.split('/').at(-1))??null});
if(p.includes('/recommendations/')){const id=p.split('/').at(-1);writes.push({method,p,body});assert.ok(books.has(id),'recommendation must already belong to library');assert.equal(body.record,undefined,'no private records in recommendation mutation');if(method==='DELETE')selected.delete(id);else{selected.add(id);if(body.recommendationComment!==undefined)reviews.set(id,body.recommendationComment);}return reply({items:[...selected].map(id=>({...works.find(x=>x.canonicalWebtoonId===id),recommendationComment:reviews.get(id)||null,likeCount:7,commentId:'stable-review'}))});}
if(p.endsWith('/recommendations'))return reply({items:[...selected].map(id=>({...works.find(x=>x.canonicalWebtoonId===id),recommendationComment:reviews.get(id)||null,likeCount:7}))});
if(p.includes('/webtoons/search'))return reply({items:works});if(p.endsWith('/daily-picks'))return reply({mode:'personalized',items:[]});
if(p==='/api/v1/results/'+profile)return reply({publicProfileId:profile,nickname:'서재독자',canManage:true,activeChallengeCode:null,displayGenres:[{genreKey:'murim',displayLabel:'무협',stars:8}],topGenres:[{genreKey:'murim',displayLabel:'무협',stars:8}],wellMatchedLabels:['성장'],lessMatchedLabels:[]});
return reply({items:[]});});
const href=base+'/match/result/'+profile;await page.goto(href+'/library');await page.getByRole('tab',{name:/담은 작품/}).click();await page.getByText('내가 읽은 이야기를 모아보세요',{exact:true}).waitFor();
await page.getByRole('button',{name:'작품 담기',exact:true}).click();await page.getByRole('dialog',{name:'컬렉션에 작품 담기',exact:true}).waitFor();
await page.getByRole('searchbox',{name:'컬렉션에 담을 작품 검색'}).fill('일타');await page.getByRole('button',{name:'검색',exact:true}).click();await page.locator('[data-search-work]').count();for(const width of [320,390,540]){await page.setViewportSize({width,height:844});await page.waitForFunction(width=>document.querySelector('.wm-search-result > .wm-work-cover')?.getBoundingClientRect().width===(width<=360?60:72),width);const cover=page.locator('.wm-search-result > .wm-work-cover').first();assert.ok(await cover.evaluate((el,width)=>{const r=el.getBoundingClientRect();return r.width===(width<=360?60:72)&&r.height===r.width*1.5;},width),'search cover is enlarged at '+width);await page.screenshot({path:path.join(out,'search-'+width+'.png')});}await page.setViewportSize({width:390,height:844});await page.locator('.wm-search-result').first().click();let dialog=page.getByRole('dialog',{name:'컬렉션에 담기',exact:true});await dialog.waitFor();
for(const width of [320,390,540,900]){
 await page.setViewportSize({width,height:844});
 assert.ok(await dialog.locator('.wm-library-editor').evaluate(el=>{
  const r=el.getBoundingClientRect(),title=el.querySelector('.wm-editor-work').getBoundingClientRect(),field=el.querySelector('.wm-collection-status-pills').getBoundingClientRect(),cover=el.querySelector('.wm-editor-work .wm-work-cover'),c=cover.getBoundingClientRect();
  return title.left-r.left>=17&&field.left-r.left>=17&&r.right-field.right>=17&&getComputedStyle(cover).display==='flex'&&c.width===62&&c.height===93&&[...cover.children].every(child=>{const b=child.getBoundingClientRect();return b.left>=c.left&&b.right<=c.right&&b.top>=c.top&&b.bottom<=c.bottom;});
 }),'editor content and missing cover fit at '+width);
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'sheet has no horizontal overflow');
 assert.equal(await dialog.locator('#wm-library-review').evaluate(el=>getComputedStyle(el).fontSize),'16px','review matches the shared body size');
 assert.equal(await dialog.locator('.wm-collection-field-heading').first().evaluate(el=>getComputedStyle(el).fontSize),'16px','record labels match the shared body size');
}
await page.setViewportSize({width:390,height:844});
assert.equal(await dialog.locator('h2').evaluate(el=>el.closest('header').classList.contains('wm-sr-only')),true,'new-record title is only an accessible dialog label');
assert.ok(await dialog.evaluate(el=>Boolean(el.querySelector('.wm-collection-record-recommend').compareDocumentPosition(el.querySelector('.wm-collection-status-pills')) & Node.DOCUMENT_POSITION_FOLLOWING)),'recommend switch precedes reading status');
await dialog.getByRole('button',{name:'선택 해제',exact:true}).click();assert.equal(await dialog.getByLabel('읽은 회차',{exact:true}).count(),0);
await dialog.getByRole('button',{name:'읽는 중',exact:true}).click();
await dialog.getByLabel('읽은 회차',{exact:true}).fill('42');
assert.ok(await dialog.getByLabel('읽은 회차',{exact:true}).evaluate(el=>{const css=getComputedStyle(el);return el.getBoundingClientRect().width<=80&&el.getBoundingClientRect().height<=36&&css.borderTopWidth==='0px'&&css.borderBottomWidth==='1px';}),'episode is a compact underline field');
assert.equal(await dialog.locator('.wm-collection-episode label').evaluate(el=>getComputedStyle(el).fontSize),'14px');
const episodeStart=await dialog.locator('.wm-collection-episode label').evaluate(el=>el.getBoundingClientRect().left);
await dialog.locator('.wm-collection-status-pills').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'status-rating-390.png')});
await dialog.getByRole('button',{name:'다 봄',exact:true}).click();assert.equal(await dialog.getByLabel('읽은 회차',{exact:true}).count(),0);assert.equal(await dialog.locator('.wm-collection-finish-scope button').first().evaluate(el=>el.getBoundingClientRect().left),episodeStart,'finished scope aligns with episode row');
await dialog.getByRole('button',{name:'읽는 중',exact:true}).click();assert.equal(await dialog.getByLabel('읽은 회차',{exact:true}).inputValue(),'42','status switching retains episode draft');
assert.equal(await dialog.getByRole('group',{name:'특히 좋았던 점',exact:true}).isVisible(),true,'highlights are visible without opening detail scores');
await dialog.getByRole('group',{name:'특히 좋았던 점',exact:true}).getByRole('button').first().click();
assert.ok(await dialog.evaluate(el=>Boolean(el.querySelector('.wm-record-highlights').compareDocumentPosition(el.querySelector('#wm-library-review')) & Node.DOCUMENT_POSITION_FOLLOWING)),'highlights precede public review');
const rating=dialog.getByRole('slider',{name:'내 별점',exact:true});
const unratedBarWidth=await rating.evaluate(el=>el.getBoundingClientRect().width);
assert.equal(await rating.getAttribute('aria-valuetext'),'미기록');assert.equal(await dialog.getByRole('button',{name:'별점 지우기',exact:true}).count(),0);
await rating.press('Enter');assert.equal(await rating.getAttribute('aria-valuetext'),'3.0점');assert.equal(await rating.evaluate(el=>el.getBoundingClientRect().width),unratedBarWidth,'recording a rating does not shorten the rail');assert.equal(await dialog.locator('.wm-record-rating-heading').getByRole('button',{name:'별점 지우기',exact:true}).count(),1,'rating reset stays in the existing heading row');
await rating.press('Home');assert.equal(await rating.getAttribute('aria-valuetext'),'0.5점');
let negative=dialog.getByRole('group',{name:'특히 안 좋았던 점',exact:true});await negative.waitFor();
assert.equal(await negative.getByRole('button').first().getAttribute('aria-pressed'),'false','positive choices are not silently flipped into negative ones');
await negative.getByRole('button').first().click();assert.equal(await negative.getByRole('button').first().getAttribute('aria-pressed'),'true');
await page.waitForFunction(()=>getComputedStyle(document.querySelector('.wm-record-highlights.is-negative button[aria-pressed=true]')).backgroundColor==='rgb(251, 232, 237)');
await dialog.locator('.wm-record-highlights').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'negative-points-390.png')});
await rating.press('End');assert.equal(await dialog.getByRole('group',{name:'특히 좋았던 점',exact:true}).getByRole('button').first().getAttribute('aria-pressed'),'true','returning to a high rating restores positive choices');
await rating.press('Home');assert.equal(await negative.getByRole('button').first().getAttribute('aria-pressed'),'true','negative draft survives a rating round trip');
await rating.press('End');await rating.press('ArrowLeft');assert.equal(await rating.getAttribute('aria-valuetext'),'4.5점','half-step rating remains independent from detail gauges');
await dialog.getByRole('button',{name:'다 봄',exact:true}).click();await dialog.getByRole('button',{name:'최신화까지',exact:true}).click();
await dialog.getByLabel('작품 후기',{exact:true}).fill('수련과 동료들의 이야기가 좋아요');
await dialog.getByRole('button',{name:'나만의 메모 등록하기 비공개',exact:true}).click();await dialog.getByLabel('메모 제목',{exact:true}).fill('다시 읽고 싶은 장면');await dialog.getByLabel('나만의 메모',{exact:true}).fill('나만의 비공개 메모');
await dialog.locator('.wm-record-memo-disclosure > button').click();assert.equal(await dialog.locator('#wm-record-memo-panel').count(),0);await dialog.locator('.wm-record-memo-disclosure > button').click();assert.equal(await dialog.getByLabel('메모 제목',{exact:true}).inputValue(),'다시 읽고 싶은 장면');assert.equal(await dialog.getByLabel('나만의 메모',{exact:true}).inputValue(),'나만의 비공개 메모');
await dialog.getByRole('switch',{name:'이 작품 추천하기',exact:true}).click();
await dialog.getByRole('button',{name:'세부 감상 매기기',exact:true}).click();
assert.equal(await dialog.locator('#wm-record-detail-panel h3').first().evaluate(el=>getComputedStyle(el).fontSize),'20px','detail subheadings use the shared item heading scale');
const character=dialog.getByLabel('캐릭터',{exact:true}),characterRow=dialog.locator('.wm-shelf-gauge').filter({has:page.locator('#wm-enjoyment-characters')});
assert.equal(await characterRow.locator('.wm-shelf-gauge-value').innerText(),'선택 안 함');await character.press('Enter');await characterRow.getByRole('button',{name:'캐릭터 값 지우기'}).click();assert.equal(await characterRow.locator('.wm-shelf-gauge-value').innerText(),'선택 안 함');
await dialog.getByLabel('스토리',{exact:true}).press('Home');assert.equal(await rating.getAttribute('aria-valuetext'),'4.5점');
await dialog.getByLabel('전개 속도',{exact:true}).click();assert.equal(await dialog.getByLabel('전개 속도',{exact:true}).getAttribute('aria-valuetext'),'3/5');
await dialog.getByRole('button',{name:'세부 감상 접기',exact:true}).click();assert.equal(await dialog.locator('#wm-record-detail-panel').isVisible(),false);await dialog.getByRole('button',{name:'세부 감상 매기기',exact:true}).click();assert.equal(await dialog.getByLabel('읽은 회차',{exact:true}).count(),0,'episode is not inside detailed ratings');assert.equal(await dialog.getByLabel('전개 속도',{exact:true}).getAttribute('aria-valuetext'),'3/5');
for(const width of [320,390]){await page.setViewportSize({width,height:844});await dialog.locator('#wm-record-detail-panel').scrollIntoViewIfNeeded();assert.ok(await dialog.locator('#wm-record-detail-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'detail panel fits '+width);assert.ok(await dialog.locator('.wm-shelf-gauge-value.is-recorded').evaluateAll(rows=>rows.every(row=>{const clear=row.querySelector('button').getBoundingClientRect(),score=row.querySelector('span').getBoundingClientRect();return clear.right<score.left&&Math.abs((clear.top+clear.height/2)-(score.top+score.height/2))<1;})),'clear controls stay left of scores on one line at '+width);assert.equal(await dialog.locator('#wm-record-detail-panel h3').first().evaluate(el=>getComputedStyle(el).fontSize),width<=360?'18px':'20px');await page.screenshot({path:path.join(out,'detail-'+width+'.png')});}

const writesBeforeDetail=writes.length;
await dialog.locator('.wm-editor-work-title').click();await page.waitForURL('**/match/work/**');
assert.ok(!page.url().includes(encodeURIComponent('나만의 비공개 메모')),'private draft stays out of the work URL');
await page.goBack();dialog=page.getByRole('dialog',{name:'컬렉션에 담기',exact:true});await dialog.waitFor();
assert.equal(await dialog.getByLabel('작품 후기',{exact:true}).inputValue(),'수련과 동료들의 이야기가 좋아요','new unsaved review returns with the sheet');
assert.equal(await dialog.getByLabel('메모 제목',{exact:true}).inputValue(),'다시 읽고 싶은 장면');
assert.equal(await dialog.getByLabel('나만의 메모',{exact:true}).inputValue(),'나만의 비공개 메모');
assert.equal(await dialog.getByRole('slider',{name:'내 별점',exact:true}).getAttribute('aria-valuetext'),'4.5점');
assert.equal(await dialog.getByRole('switch',{name:'이 작품 추천하기',exact:true}).getAttribute('aria-checked'),'true');
assert.equal(await dialog.locator('#wm-record-detail-panel').isVisible(),true,'expanded detail scores return too');
assert.equal(await dialog.getByLabel('전개 속도',{exact:true}).getAttribute('aria-valuetext'),'3/5');
assert.equal(writes.length,writesBeforeDetail,'work navigation never auto-saves a draft');
const body=dialog.locator('.wm-collection-record-body');
await body.evaluate(el=>{el.scrollTop=el.scrollHeight;});
const bounds=()=>dialog.evaluate(el=>{const heading=el.querySelector('.wm-dialog-top').getBoundingClientRect(),footer=el.querySelector('footer').getBoundingClientRect(),r=el.getBoundingClientRect();return {heading:heading.top,footer:footer.bottom,top:r.top,bottom:r.bottom};});
const bottomBounds=await bounds();assert.ok(bottomBounds.heading>=bottomBounds.top&&bottomBounds.footer<=bottomBounds.bottom+1,'title and save stay on screen');
await dialog.getByRole('button',{name:'닫기',exact:true}).click();const discard=dialog.locator('.wm-editor-discard');await discard.waitFor();
assert.ok(await discard.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.closest('.wm-collection-record-body').getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1;}),'discard confirmation is revealed inside the body');
await discard.getByRole('button',{name:'계속 작성',exact:true}).click();assert.equal(await dialog.getByLabel('작품 후기',{exact:true}).inputValue(),'수련과 동료들의 이야기가 좋아요');
await dialog.getByRole('button',{name:'내 컬렉션에 담기',exact:true}).click();await dialog.waitFor({state:'detached'});
assert.equal(books.get(works[0].canonicalWebtoonId).episode,42);assert.equal(books.get(works[0].canonicalWebtoonId).highlights.length,1);assert.equal(books.get(works[0].canonicalWebtoonId).drawbacks.length,1);assert.equal(books.get(works[0].canonicalWebtoonId).rating,4.5);assert.equal(books.get(works[0].canonicalWebtoonId).privateMemo,'나만의 비공개 메모');assert.equal(books.get(works[0].canonicalWebtoonId).privateMemoTitle,'다시 읽고 싶은 장면');assert.equal(books.get(works[0].canonicalWebtoonId).status,'caught_up');assert.ok(selected.has(works[0].canonicalWebtoonId));
assert.equal(writes.at(-1).body.record,undefined,'recommendation API never receives private memo');assert.equal(writes.at(-1).body.recommendationComment,undefined,'recommendation uses the newly saved shared review');
await page.getByRole('button',{name:'일타강사 백사부 감상 기록 수정',exact:true}).click();dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});
assert.equal(await dialog.getByLabel('작품 후기',{exact:true}).inputValue(),'수련과 동료들의 이야기가 좋아요');assert.equal(await dialog.getByLabel('나만의 메모',{exact:true}).inputValue(),'나만의 비공개 메모');assert.equal(await dialog.getByLabel('메모 제목',{exact:true}).inputValue(),'다시 읽고 싶은 장면');
await dialog.locator('.wm-record-review-card').evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:path.join(out,'review-390.png')});await dialog.locator('.wm-record-memo-disclosure').evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(out,'record-390.png')});
for(const width of [320,540,900]){await page.setViewportSize({width,height:844});await page.screenshot({path:path.join(out,'record-'+width+'.png')});assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));}
await page.setViewportSize({width:390,height:844});
await dialog.getByRole('switch',{name:'이 작품 추천하기',exact:true}).click();await dialog.getByRole('button',{name:'저장',exact:true}).click();await dialog.waitFor({state:'detached'});
assert.equal(selected.size,0,'switch removes only the recommendation');assert.equal(books.size,1,'the library record is preserved');assert.equal(reviews.get(works[0].canonicalWebtoonId),'수련과 동료들의 이야기가 좋아요');
await page.getByRole('button',{name:'일타강사 백사부 감상 기록 수정',exact:true}).click();dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});
await dialog.getByRole('button',{name:'별점 지우기',exact:true}).click();assert.equal(await dialog.getByRole('slider',{name:'내 별점',exact:true}).getAttribute('aria-valuetext'),'미기록');
await dialog.getByRole('button',{name:'닫기',exact:true}).click();await dialog.getByRole('button',{name:'저장하지 않고 닫기',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(books.get(works[0].canonicalWebtoonId).rating,4.5);
// Low ratings require an explicit confirmation for quick recommendation and for lowering an existing recommendation's rating.
await page.getByRole('button',{name:'일타강사 백사부 감상 기록 수정',exact:true}).click();dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});
await dialog.getByRole('slider',{name:'내 별점',exact:true}).press('Home');for(let i=0;i<4;i++)await dialog.getByRole('slider',{name:'내 별점',exact:true}).press('ArrowRight');await dialog.getByRole('button',{name:'저장',exact:true}).click();await dialog.waitFor({state:'detached'});
const countBeforeConfirm=writes.length;
await page.getByRole('button',{name:'일타강사 백사부 추천 등록',exact:true}).click();let confirmation=page.getByRole('dialog',{name:'낮은 별점의 작품도 추천할까요?',exact:true});await confirmation.waitFor();await page.screenshot({path:path.join(out,'low-rating-confirmation-390.png')});assert.equal(writes.length,countBeforeConfirm);await confirmation.getByRole('button',{name:'돌아가기',exact:true}).click();assert.equal(selected.size,0);
await page.getByRole('button',{name:'일타강사 백사부 추천 등록',exact:true}).click();await confirmation.getByRole('button',{name:'그래도 추천하기',exact:true}).click();await page.getByRole('button',{name:'일타강사 백사부 추천 해제',exact:true}).waitFor();assert.equal(writes.at(-1).body.lowRatingConfirmed,2.5);assert.equal(books.get(works[0].canonicalWebtoonId).rating,2.5);
await page.getByRole('button',{name:'일타강사 백사부 감상 기록 수정',exact:true}).click();dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});await dialog.getByRole('slider',{name:'내 별점',exact:true}).press('Home');await dialog.getByRole('button',{name:'저장',exact:true}).click();await confirmation.waitFor();const beforeCancel=writes.length;await confirmation.getByRole('button',{name:'돌아가기',exact:true}).click();assert.equal(writes.length,beforeCancel);await dialog.getByRole('button',{name:'저장',exact:true}).click();await confirmation.getByRole('button',{name:'그래도 추천하기',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).body.lowRatingConfirmed,.5);assert.equal(selected.size,1);
await page.getByRole('button',{name:'일타강사 백사부 감상 기록 수정',exact:true}).click();dialog=page.getByRole('dialog',{name:'나의 기록',exact:true});await dialog.getByRole('button',{name:'기록 삭제',exact:true}).click();await dialog.getByRole('button',{name:'컬렉션에서 삭제',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(books.size,0);
assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,out,writes:writes.length}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
