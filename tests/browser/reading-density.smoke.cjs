/* Synthetic public fixtures; all service API writes are intercepted. */
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const base=process.env.MATCH_TEST_BASE_URL||'http://127.0.0.1:3000',out=fs.mkdtempSync(path.join(os.tmpdir(),'webtoon-reading-density-'));
(async()=>{
 const {sharedFitReasons}=await import('../../src/features/match/config/workDetailPresentation.mjs');
 const vector={tagScores:{growth:3,story_immersion:3,humor_comedy:2},contentAxisScores:{martial_training:3}};
 const reasons=sharedFitReasons(vector,vector,{growth:'성장',story_immersion:'몰입감',humor_comedy:'유쾌함'},{},{limit:3,descriptions:true,concise:true});
 const {recommendationFitEvidence}=await import('../../src/features/match/engine/recommendationFitEngine.mjs');
 const seed=JSON.parse(fs.readFileSync(path.join(__dirname,'../../src/features/match/data/questionSeed.v0.4.json'),'utf8'));
 const axisEvidence=recommendationFitEvidence({typeScores:{murim:{murim_growth_training:3,murim_absolute_power:1}}},{typeScores:{murim:{murim_growth_training:1,murim_absolute_power:3}}},seed,{typeScores:{'murim.murim_growth_training':'초식 수련자','murim.murim_absolute_power':'천하 군림자'}}).typeScores;
 const zeroEvidence=recommendationFitEvidence({contentAxisScores:{survival:3}},{contentAxisScores:{academy_magic:3}},seed,{contentAxisScores:{survival:'생존',academy_magic:'마법 아카데미'}}).contentAxisScores;
 const works=Array.from({length:4},(_,i)=>({canonicalWebtoonId:'density-'+i,title:'추천 작품 '+(i+1),mainGenre:'murim',mainGenreLabel:'무협',platform:'네이버웹툰',coverUrl:'/match/covers/'+['wt_murim_011','wt_murim_017','wt_fantasy_081','wt_romance_ropan_016'][i]+'.webp',commentId:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),recommendationComment:i%2?'':'좋아하는 작품이에요.',recommendationCommentEdited:i===2,likeCount:i+3}));
 let selected=[...works],reorders=0;
 const picks={publicProfileId:'density-self',mode:'personalized',selectionVersion:'fixture',expiresAt:new Date(Date.now()+86400000).toISOString(),items:works.slice(0,3).map((work,i)=>({...work,canonicalWebtoonId:'pick-'+i,title:i===1?'아주 긴 작품 제목도 잘 보이는 오늘의 이야기':'오늘의 작품 '+(i+1),officialUrl:'https://example.com/work',keywords:['무공 수련','성장','무림 복수'],matchReason:{version:3,summary:'내 추천작과 성장·관계성의 구성이 닮았어요.',labels:['성장'],referenceWork:{canonicalWebtoonId:works[0].canonicalWebtoonId,title:works[0].title,labels:['성장'],similarityScore:87}}}))};
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(12000);
  await context.route('**/api/v1/**',async route=>{
   const req=route.request(),p=new URL(req.url()).pathname,reply=(json,status=200)=>route.fulfill({json,status});
   if(p.includes('match-events'))return reply({ok:true});
   if(p==='/api/v1/results/density-self')return reply({publicProfileId:'density-self',nickname:'독자',canManage:true,activeChallengeCode:null,topGenres:[],displayGenres:[],wellMatchedLabels:[],lessMatchedLabels:[]});
   if(p.endsWith('/daily-picks'))return reply(picks);
   if(p==='/api/v1/webtoons/search'||p.endsWith('/library'))return reply({items:works});
   if(p.includes('/recommendation-comments/'))return reply({recommendationComment:works.find(item=>item.canonicalWebtoonId===p.split('/').at(-1))?.recommendationComment??null});
   if(p.includes('/recommendations/')&&req.method()==='POST'){const item=works.find(item=>item.canonicalWebtoonId===p.split('/').at(-1));selected.push({...item,recommendationComment:req.postDataJSON().recommendationComment});return reply({items:selected});}
   if(p.includes('/recommendations/')&&req.method()==='PATCH'){selected=selected.map(item=>item.canonicalWebtoonId===p.split('/').at(-1)?{...item,recommendationComment:req.postDataJSON().recommendationComment,recommendationCommentEdited:true}:item);return reply({items:selected});}
   if(p.endsWith('/recommendation-order')){assert.equal(req.method(),'PATCH');const ids=req.postDataJSON().canonicalWebtoonIds;assert.deepEqual([...ids].sort(),selected.map(item=>item.canonicalWebtoonId).sort());selected=ids.map(id=>selected.find(item=>item.canonicalWebtoonId===id));reorders++;return reply({items:selected});}
   if(p.endsWith('/recommendations'))return reply({items:selected});
   if(p.startsWith('/api/v1/webtoons/')){
    const id=p.split('/')[4],work=picks.items.find(item=>item.canonicalWebtoonId===id)||works.find(item=>item.canonicalWebtoonId===id)||picks.items[0];
    const fit={rawScore:.64,displayScore:80,percent:64,highlighted:true,reasons,axes:[{key:'typeScores',label:'장르별 이야기 유형',score:75,evidence:axisEvidence},{key:'tagScores',label:'이야기 요소',score:70},{key:'contentAxisScores',label:'소재·전개',score:0,evidence:zeroEvidence},{key:'artStyleScores',label:'작화·분위기',score:null}]};
    return reply(p.endsWith('/fit')?{fitStatus:'ready',fit,avoidanceWarnings:[]}:{...work,creators:[],wellMade:true,officialUrl:'https://example.com/work',statusLabel:'연재 중',ageRating:'15세 이용가',introduction:'인물이 경험을 쌓으며 새로운 길을 찾아가는 이야기예요.',introductionKind:'editorial',contentLabels:[{key:'martial_training',label:'무공 수련'}],artStyles:[{key:'detailed_rendering',label:'섬세한 묘사',category:'묘사',icon:'pen'}],fit:null,fitStatus:'pending'});
   }
   assert.ok(['GET','HEAD'].includes(req.method()),'no unexpected mutation');return reply({items:[]});
  });
  await page.goto(base+'/match/result/density-self');const preview=page.locator('.wm-daily-preview');await page.waitForFunction(()=>document.querySelector('.wm-daily-preview')?.getAttribute('aria-busy')==='false');
  for(const width of [280,320,390]) {await page.setViewportSize({width,height:844});const action=page.locator('.wm-relationship-action');assert.equal((await action.innerText()).trim(),'관계도 만들기');assert.ok(await action.locator('.wm-action-label').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'relationship action is readable without ellipsis');}
  await page.setViewportSize({width:390,height:844});
  const resultBackground = await page.locator('.match-module').evaluate(el => getComputedStyle(el).backgroundColor);
  assert.ok((await preview.boundingBox()).height<150,'completed recommendation preview is compact');
  assert.equal(await page.locator('.wm-recommendation-card.is-comment-missing').count(),2);
  const warningFrame = await page.locator('.wm-recommendation-card.is-comment-missing .wm-pair-work-artwork').first().evaluate(el => {
    const border = getComputedStyle(el, '::before');
    return { inset: border.inset, width: border.borderTopWidth, color: border.borderTopColor, outline: getComputedStyle(el).outlineStyle };
  });
  assert.deepEqual(warningFrame, { inset: '0px', width: '2px', color: 'rgb(217, 102, 125)', outline: 'none' });
  assert.equal(await page.locator('.wm-comment-edited').count(),1);
  const editedCard=page.locator('.wm-recommendation-card').first(),commentId=await editedCard.locator('[data-comment-id]').getAttribute('data-comment-id');
  await editedCard.locator('.wm-recommendation-edit').click();const commentEditor=page.getByRole('dialog',{name:'추천 한마디 수정',exact:true});
  await commentEditor.locator('textarea').fill('문구를 바꿔도 좋아요는 그대로예요.');await commentEditor.getByRole('button',{name:'저장',exact:true}).click();await commentEditor.waitFor({state:'hidden'});
  assert.equal(await editedCard.locator('[data-comment-id]').getAttribute('data-comment-id'),commentId);assert.equal(await editedCard.locator('.wm-comment-edited').innerText(),'수정됨');assert.match(await editedCard.locator('.wm-pair-work-like-count').innerText(),/3/);
  await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await page.locator('.wm-recommendation-card.is-comment-missing .wm-pair-work-artwork').first().evaluate(el=>getComputedStyle(el,'::before').animationName),'none');await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('.wm-personal-carousel').screenshot({path:path.join(out,'result-edited-comments.png')});
  await preview.click();const sheet=page.getByRole('dialog',{name:'오늘의 취향작',exact:true}),body=sheet.locator('.wm-daily-sheet-body');await sheet.waitFor();
  const headerY=(await sheet.locator('.wm-daily-sheet-heading').boundingBox()).y;
  await body.evaluate(el=>{el.scrollTop=300;});assert.ok(await body.evaluate(el=>el.scrollTop>0));
  assert.equal((await sheet.locator('.wm-daily-sheet-heading').boundingBox()).y,headerY,'title stays fixed while list scrolls');
  await body.evaluate(el=>{el.scrollTop=0;});
  for(const width of [280,320,390,540,900]) {
   await page.setViewportSize({width,height:844});await page.waitForTimeout(100);
   const layout=await sheet.locator('.wm-daily-work').evaluateAll(rows=>rows.map(row=>{
    const artwork=row.querySelector('.wm-daily-artwork').getBoundingClientRect(),cover=row.querySelector('.wm-daily-cover-link').getBoundingClientRect(),copy=row.querySelector('.wm-daily-work-copy').getBoundingClientRect(),genre=row.querySelector('.wm-daily-genre').getBoundingClientRect(),logo=row.querySelector('.wm-work-platform').getBoundingClientRect(),score=row.querySelector('.wm-daily-similarity').getBoundingClientRect(),title=row.querySelector('h3').getBoundingClientRect(),reference=row.querySelector('.wm-daily-match-reason').getBoundingClientRect(),keywords=row.querySelector('.wm-daily-keywords').getBoundingClientRect();
    return {centered:Math.abs((score.top+keywords.bottom)/2-(artwork.top+artwork.bottom)/2)<1,balancedTitleGaps:Math.abs((title.top-score.bottom)-(reference.top-title.bottom))<1,brandCyan:getComputedStyle(row.querySelector('.wm-daily-similarity')).color==='rgb(0, 200, 234)',noWatch:row.querySelector('.wm-daily-watch')===null,heightAligned:Math.abs(artwork.height-copy.height)<1,largeCover:artwork.width>=111&&artwork.height>=179,coverAligned:Math.abs(cover.height-artwork.height)<1&&Math.abs(cover.width-artwork.width)<1,noOverlap:artwork.right<=copy.left,genreInset:genre.left-artwork.left>=5&&genre.top-artwork.top>=5,genreClear:genre.right<logo.left,logoFlush:Math.abs(logo.top-artwork.top)<1&&Math.abs(logo.right-artwork.right)<1,scoreAbove:score.bottom<title.top,titleLink:row.querySelector('.wm-daily-title-link > .wm-icon')!==null,underline:getComputedStyle(row.querySelector('.wm-daily-title-link > span')).textDecorationLine};
   }));
   assert.ok(layout.every(row=>row.centered&&row.balancedTitleGaps&&row.brandCyan&&row.noWatch&&row.heightAligned&&row.largeCover&&row.coverAligned&&row.noOverlap&&row.genreInset&&row.genreClear&&row.logoFlush&&row.scoreAbove&&row.titleLink&&row.underline==='none'),JSON.stringify({width,layout}));
   assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1));const heights=await sheet.locator('.wm-daily-list > li').evaluateAll(rows=>rows.map(row=>row.getBoundingClientRect().height));assert.ok(heights.every(height=>height<(width<300?310:265)),JSON.stringify({width,heights}));
  }
  assert.equal(await sheet.locator('.wm-daily-similarity').first().getByText('취향 87%',{exact:true}).count(),1);assert.equal(await sheet.getByText('내 추천작과 성장·관계성의 구성이 닮았어요.',{exact:true}).count(),0);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);await body.evaluate(el=>el.scrollTop=0);assert.ok(await sheet.locator('.wm-daily-list > li').nth(1).evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('dialog').getBoundingClientRect().bottom),'the second recommendation is visible without scrolling at a normal mobile height');assert.equal(await sheet.locator('.wm-daily-work-copy .wm-daily-work-actions').count(),0);assert.equal(await sheet.locator('.wm-daily-work-copy .wm-daily-match-reason').count(),3);assert.ok(await sheet.locator('.wm-daily-work').evaluateAll(rows=>rows.every(row=>{const box=row.querySelector('.wm-daily-match-reason').getBoundingClientRect(),cover=row.querySelector('.wm-daily-cover-link').getBoundingClientRect(),keywords=row.querySelector('.wm-daily-keywords').getBoundingClientRect();return box.left>=cover.right&&box.top>=row.querySelector('h3').getBoundingClientRect().bottom&&keywords.top>=box.bottom&&getComputedStyle(row.querySelector('.wm-daily-match-reason')).backgroundColor==='rgba(0, 0, 0, 0)';})),'reference and keywords follow the centered title, without a watch action');assert.ok((await sheet.locator('.wm-daily-list > li').first().boundingBox()).height<250,'right-hand reference box reduces each work footprint');const grip=sheet.locator('.wm-daily-sheet-grab'),fixedHeight=(await sheet.boundingBox()).height;
  await grip.click();await grip.click();assert.equal((await sheet.boundingBox()).height,fixedHeight,'clicking the decorative bar never enlarges the sheet');
  const point=await grip.boundingBox();await page.mouse.move(point.x+point.width/2,point.y+point.height/2);await page.mouse.down();await page.mouse.move(point.x+point.width/2,point.y-100,{steps:8});await page.mouse.up();assert.equal((await sheet.boundingBox()).height,fixedHeight,'dragging cannot resize the fixed-height sheet');
  assert.equal(await sheet.getByRole('button',{name:'취향작 팝업 크기 조절'}).count(),0,'a decorative bar is not a misleading keyboard control');
  assert.equal(await sheet.locator('.wm-daily-reference').count(),3);assert.equal(await sheet.getByText('더 알아보기',{exact:true}).count(),0,'the title replaces the standalone details action');assert.equal(await sheet.locator('.wm-daily-watch').count(),0,'watch action is removed');assert.ok(await sheet.locator('.wm-daily-match-reason').evaluateAll(boxes=>boxes.every(el=>{return /.+[과와] 닮았어요$/.test(el.textContent.trim());})),'reference work is presented as a single comparison sentence');
  await page.addStyleTag({content:'nextjs-portal{display:none!important}'});await page.screenshot({path:path.join(out,'daily-sheet.png')});
  await sheet.getByRole('link',{name:'오늘의 작품 1 표지로 더 알아보기',exact:true}).click();await page.waitForURL('**/match/work/pick-0?*');
  await page.getByRole('button',{name:'핏 점수 안내'}).waitFor();
  assert.match(await page.locator('.wm-work-summary .wm-work-badge--taste').innerText(),/취향/);assert.match(await page.locator('.wm-work-summary .wm-work-badge--quality').innerText(),/웰메이드/);
  assert.equal(await page.locator('.wm-work-summary .wm-work-title-line .wm-work-platform img').count(),1);assert.equal(await page.locator('.wm-work-title-meta .wm-work-platform').count(),0);
  await page.locator('.wm-work-open').click();await page.locator('.wm-work-reading').waitFor();
  await page.waitForFunction(()=>document.querySelector('.wm-work-page')?.dataset.stage==='reasons'&&!document.querySelector('.wm-work-page')?.hasAttribute('data-morph'));
  assert.equal(await page.getByRole('tab').count(),0);assert.equal(await page.locator('.wm-work-sheet-header .wm-work-fit').count(),1);
  assert.equal(await page.locator('.wm-work-sheet-header .wm-fit-help > span').innerText(),'?');
  assert.equal(await page.locator('.wm-work-axis-fits > div').count(),4);assert.equal(await page.locator('.wm-work-axis-track').count(),3);assert.ok((await page.locator('.wm-work-axis-fits').innerText()).includes('비교 정보 부족'));
  const axisTypography=await page.locator('.wm-work-axis-fits > div').evaluateAll(rows=>rows.map(row=>{const label=getComputedStyle(row.querySelector('.wm-work-axis-heading')),score=getComputedStyle(row.querySelector('strong'));return [label.fontWeight,label.fontSize,score.fontWeight,score.fontSize];}));assert.ok(axisTypography.every(styles=>JSON.stringify(styles)===JSON.stringify(['600','16px','600','16px'])),'all axis titles and scores have matching size and weight, including missing data');
  const colors=await page.locator('.wm-work-axis-track > span').evaluateAll(els=>els.map(el=>getComputedStyle(el).backgroundImage));assert.notEqual(colors[1],colors[2],'different score bands use different colors');
  for(const width of [280,320,390,540]) {
   await page.setViewportSize({width,height:844});await page.waitForTimeout(120);
   const badge=await page.locator('.wm-work-sheet-header .wm-work-taste-seal').boundingBox(),fitBox=await page.locator('.wm-work-sheet-header .wm-work-fit').boundingBox();
   assert.ok(badge.x+badge.width<=fitBox.x&&badge.height<fitBox.height,`taste seal is smaller and left of FIT: ${JSON.stringify({width,badge,fitBox})}`);
   assert.ok(await page.locator('.wm-work-sheet-header').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'work title and score fit narrow screens');
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'장르별 이야기 유형 75점 근거 보기',exact:true}).click();
  const evidence=page.getByRole('dialog',{name:'장르별 이야기 유형 점수 근거',exact:true});await evidence.waitFor();
  const calculation=evidence.locator('.wm-fit-calculation'),details=calculation.locator('details');
  assert.equal(await calculation.getByRole('meter').count(),2);
  const primary=calculation.getByRole('meter',{name:'주요 취향 일치',exact:true}),overlap=calculation.getByRole('meter',{name:'전체 비중 겹침',exact:true});
  assert.ok(Math.abs(Number(await primary.getAttribute('aria-valuenow'))-60)<.00001);assert.equal(Number(await overlap.getAttribute('aria-valuenow')),50);
  assert.equal(await calculation.getByText('반영 70%',{exact:true}).count(),1);assert.equal(await calculation.getByText('반영 30%',{exact:true}).count(),1);
  assert.equal(await details.getAttribute('open'),null);assert.equal(await details.locator('ul').isVisible(),false,'matching elements are collapsed at first');
  assert.equal(await evidence.locator('.wm-fit-priority,.wm-fit-dot-chart').count(),0,'top-three common counts are no longer presented as score evidence');
  for(const width of [280,320,390,540]) {
   await page.setViewportSize({width,height:844});await page.waitForTimeout(100);assert.ok(await evidence.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   const fills=await calculation.locator('.wm-fit-calculation-track > span').evaluateAll(bars=>bars.map(el=>el.getBoundingClientRect().width/el.parentElement.getBoundingClientRect().width));assert.ok(Math.abs(fills[0]-.6)<.002&&Math.abs(fills[1]-.5)<.002,'gauge widths equal the actual calculation values');
  }
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(160);await page.screenshot({path:path.join(out,'axis-calculation.png')});
  await details.locator('summary').focus();await page.keyboard.press('Enter');assert.notEqual(await details.getAttribute('open'),null);
  assert.deepEqual((await details.locator('li').allTextContents()).sort(),['초식 수련자','천하 군림자'].sort());
  await page.screenshot({path:path.join(out,'axis-calculation-expanded.png')});
  await details.locator('summary').click();assert.equal(await details.locator('ul').isVisible(),false);
  await page.locator('.wm-dialog-backdrop').click({position:{x:5,y:5}});await evidence.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'장르별 이야기 유형 75점 근거 보기',exact:true}).click();await evidence.waitFor();assert.equal(await details.getAttribute('open'),null);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'소재·전개 0점 근거 보기',exact:true}).click();
  const zeroDialog=page.getByRole('dialog',{name:'소재·전개 점수 근거',exact:true});assert.ok(await zeroDialog.locator('.wm-fit-calculation-track').evaluateAll(els=>els.every(el=>el.getAttribute('aria-valuenow')==='0')));
  await zeroDialog.locator('summary').click();await zeroDialog.getByText('이 축에서 함께 나타나는 요소가 없어요.',{exact:true}).waitFor();await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'작화·분위기 비교 정보 부족 근거 보기',exact:true}).click();
  await page.getByRole('dialog',{name:'작화·분위기 점수 근거',exact:true}).getByText('전체 핏점수에서는 이 축을 제외했어요.',{exact:false}).waitFor();await page.keyboard.press('Escape');
  assert.equal(await page.locator('.wm-work-reason').count(),3);assert.ok(await page.locator('.wm-work-reason p').evaluateAll(els=>els.every(el=>el.textContent.length<100)));
  assert.equal(await page.getByRole('heading',{name:'주요 소재',exact:true}).count(),0);assert.equal(await page.getByRole('heading',{name:'작화 스타일',exact:true}).count(),0);
  await page.screenshot({path:path.join(out,'work-detail.png')});
  await page.getByRole('button',{name:'이전 화면으로 돌아가기'}).click();await sheet.waitFor();
  await sheet.getByRole('link',{name:'오늘의 작품 1 제목으로 더 알아보기',exact:true}).click();await page.waitForURL('**/match/work/pick-0?*').catch(async error=>{await page.screenshot({path:path.join(out,'navigation-failure.png')});console.error(JSON.stringify({url:page.url(),out}));throw error;});await page.getByRole('button',{name:'이전 화면으로 돌아가기'}).click();await sheet.waitFor();
  await sheet.getByRole('button',{name:'오늘의 취향작 닫기'}).click();await sheet.waitFor({state:'hidden'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await preview.click();await sheet.waitFor();
  assert.ok(await sheet.evaluate(el=>el.getAnimations().some(animation=>animation.playState==='running')),'opening visibly animates up from the bottom');
  await page.waitForTimeout(350);
  assert.equal(await sheet.evaluate(el=>getComputedStyle(el).transform),'none');
  await sheet.getByRole('button',{name:'오늘의 취향작 닫기'}).click();await sheet.waitFor({state:'hidden'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({ width: 390, height: 600 });
  await page.getByRole('link', { name: '내 컬렉션', exact: true }).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  assert.ok(await page.evaluate(() => scrollY > 0), 'the result is scrolled before opening the manager');
  selected=[];
  await page.getByRole('link', { name: '내 컬렉션', exact: true }).click();
  await page.locator('.wm-library-manager').waitFor();
  assert.equal(await page.evaluate(() => scrollY), 0, 'a fresh manager visit starts at the top');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('searchbox',{name:'추천할 웹툰 검색'}).fill('추천');await page.getByRole('button',{name:'검색',exact:true}).click();
  await page.addStyleTag({content:'.match-module .wm-library-manager { min-height:1200px; }'});
  for(const work of works){
   await page.getByRole('searchbox',{name:'추천할 웹툰 검색'}).click();await page.getByRole('button',{name:`${work.title} 추천작 담기`,exact:true}).click();
   const editor=page.getByRole('dialog',{name:'추천작 담기',exact:true});await editor.locator('textarea').focus();await page.evaluate(()=>window.scrollTo(0,100));assert.ok(await page.evaluate(()=>scrollY>0),'registration begins with a scrolled background');await editor.getByRole('button',{name:'저장',exact:true}).click();await editor.waitFor({state:'hidden'});await page.waitForFunction(()=>scrollY===0);assert.equal(await page.getByRole('searchbox',{name:'추천할 웹툰 검색'}).evaluate(el=>document.activeElement===el),false,'saving does not reopen mobile search keyboard');
   const gap=await page.locator('.wm-library-grid').evaluate(el=>el.getBoundingClientRect().top-document.querySelector('.wm-library-toolbar').getBoundingClientRect().bottom);assert.ok(gap>=15,'covers stay clear of the sticky divider');
  }
  const grid=page.locator('.wm-library-grid');await grid.locator('li').nth(3).waitFor();
  assert.equal(await grid.locator('.is-comment-missing').count(),2);
  const managerFrame = await grid.locator('.is-comment-missing .wm-work-cover').first().evaluate(el => {
    const style = getComputedStyle(el);
    return { sizing: style.boxSizing, width: style.borderTopWidth, color: style.borderTopColor, outline: style.outlineStyle };
  });
  assert.deepEqual(managerFrame, { sizing: 'border-box', width: '2px', color: 'rgb(217, 102, 125)', outline: 'none' });
  assert.ok(await grid.locator('li').evaluateAll(rows=>rows.every(row=>{const handle=row.querySelector('[data-reorder-handle]').getBoundingClientRect(),cover=row.querySelector('.wm-work-cover').getBoundingClientRect(),title=row.querySelector('.wm-library-title-edit').getBoundingClientRect();return handle.top>=cover.bottom&&handle.left>=title.right-1&&handle.right<=row.getBoundingClientRect().right+4;})),'dot handle sits to the right of the title, clear of the cover');
  assert.ok(await grid.locator('[data-reorder-handle]').evaluateAll(handles=>handles.every(el=>!el.textContent.trim()&&getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'&&el.getBoundingClientRect().width<=36&&el.getBoundingClientRect().height>=40)),'icon-only handles have no text or button fill');
  const firstId=selected[0].canonicalWebtoonId,first=await grid.locator('[data-reorder-handle]').first().boundingBox(),last=await grid.locator('li').last().boundingBox();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.mouse.move(first.x+first.width/2,first.y+first.height/2);await page.mouse.down();
  await page.locator('.wm-library-drag-preview').waitFor();
  const liftFrames=await page.evaluate(()=>{
   const preview=document.querySelector('.wm-library-drag-preview'),source=document.querySelector('.wm-library-grid li .wm-work-cover').getBoundingClientRect(),animation=preview.getAnimations()[0];
   animation.pause();animation.currentTime=0;const start=preview.getBoundingClientRect();animation.currentTime=100;const middle=preview.getBoundingClientRect();animation.finish();const end=preview.getBoundingClientRect();
   return {source:{left:source.left,top:source.top,width:source.width},start:{left:start.left,top:start.top,width:start.width},middle:middle.width,end:end.width};
  });
  assert.ok(Math.abs(liftFrames.start.left-liftFrames.source.left)<1&&Math.abs(liftFrames.start.top-liftFrames.source.top)<1&&Math.abs(liftFrames.start.width-liftFrames.source.width)<1,'drag preview starts exactly on the real cover');
  assert.ok(liftFrames.start.width>liftFrames.middle&&liftFrames.middle>liftFrames.end,'cover shrinks through visible intermediate sizes');assert.ok(Math.abs(liftFrames.end-94)<1);
  await page.mouse.move(last.x+last.width/2,last.y+60,{steps:14});await page.mouse.up();
  await page.waitForFunction(()=>!document.querySelector('.wm-library-drag-preview'));

  await page.waitForFunction(()=>document.querySelector('.wm-library-grid')?.getAttribute('aria-busy')==='false');assert.equal(reorders,1);assert.equal(selected.at(-1).canonicalWebtoonId,firstId);assert.equal(await page.locator('.wm-recommendation-editor').count(),0,'drag never opens the editor');
  await grid.locator('[data-reorder-handle]').first().click();await page.waitForFunction(()=>!document.querySelector('.wm-library-drag-preview'));assert.equal(reorders,1,'a quick handle tap restores the cover without saving or opening the editor');assert.equal(await page.locator('.wm-recommendation-editor').count(),0);
  await grid.locator('[data-reorder-handle]').last().press('ArrowLeft');await page.waitForFunction(()=>document.querySelector('.wm-library-grid')?.getAttribute('aria-busy')==='false');assert.equal(reorders,2);
  // A physical touch long-press on the cover, rather than a synthetic HTML drag.
  const beforeTouch=selected.map(item=>item.canonicalWebtoonId),source=await grid.locator('li button:not([data-reorder-handle])').first().boundingBox(),target=await grid.locator('li').nth(1).boundingBox(),cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:source.x+25,y:source.y+60}]});await page.waitForTimeout(450);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:target.x+target.width/2,y:target.y+60}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(250);assert.equal(reorders,3);assert.notDeepEqual(selected.map(item=>item.canonicalWebtoonId),beforeTouch);
  await page.screenshot({path:path.join(out,'manager-reorder.png')});
  await page.setViewportSize({ width: 390, height: 600 });
  // The mocked saves populate client state only. Keep the returning fixture scrollable when it remounts with an empty server list.
  await page.addStyleTag({ content: '.match-module .wm-library-manager { min-height: 1000px; }' });
  await page.evaluate(() => { history.scrollRestoration = 'manual'; });
  await grid.locator('li button:not([data-reorder-handle])').last().click();
  const managerPosition = await page.evaluate(() => scrollY);
  assert.ok(managerPosition > 0, 'detail is opened from a scrolled manager');
  const detailLink = page.getByRole('dialog', { name: '추천 한마디 수정' }).getByRole('link', { name: /작품 상세 보기/ });
  await detailLink.click();
  await page.waitForURL('**/match/work/*?*');
  await page.getByRole('button', { name: '이전 화면으로 돌아가기' }).click();
  await page.locator('.wm-library-manager').waitFor();
  await page.waitForFunction(top => Math.abs(scrollY - top) < 2, managerPosition);
  await page.evaluate(() => { history.scrollRestoration = 'auto'; });
  await page.locator('.wm-library-manager .wm-local-nav a').click();
  await page.waitForURL('**/match/result/density-self');
  await page.goBack();
  await page.locator('.wm-library-manager').waitFor();
  await page.waitForFunction(() => scrollY === 0);
  assert.equal(resultBackground, 'rgb(243, 250, 252)');
  await page.goto(base+'/');
  await page.locator('.match-home-page').waitFor();
  assert.equal(await page.locator('.match-module').evaluate(el => getComputedStyle(el).backgroundColor), resultBackground);
  assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), resultBackground);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,out,reorders,checks:['compact preview','fixed daily title','fixed-height sheet','cover and title navigation','reference work link','compact work header without tabs','four genuine axis slots','missing-comment red outlines','pointer/touch/keyboard reorder; writes mocked']}));await context.close();
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
