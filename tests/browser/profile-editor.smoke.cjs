const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const output=process.env.MATCH_QA_OUTPUT||'/private/tmp/webtoon-profile-editor';
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,reducedMotion:'reduce'});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let nickname='무협으로다시',characterStyle='a',fail=false,patches=0,owner=true;
  await page.route('**/api/v1/**',async route=>{
   const request=route.request(),url=new URL(request.url());
   const reply=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(url.pathname.endsWith('/profile')){
    assert.equal(request.method(),'PATCH');patches++;
    if(fail)return reply({error:'FAIL'},500);
    const body=request.postDataJSON();assert.equal(body.genreKey,'murim');
    nickname=body.nickname;characterStyle=body.characterStyle;return reply({nickname,characterStyle});
   }
   if(url.pathname.includes('match-events'))return reply({ok:true});
   assert.equal(request.method(),'GET');
   if(url.pathname==='/api/v1/results/profile-preview')return reply({publicProfileId:'profile-preview',nickname,characterStyle,canManage:owner,activeChallengeCode:null,topGenres:[{genreKey:'murim',displayLabel:'무협',stars:5},{genreKey:'fantasy',displayLabel:'판타지',stars:3}],displayGenres:[{genreKey:'murim',displayLabel:'무협',stars:5},{genreKey:'fantasy',displayLabel:'판타지',stars:3}],wellMatchedLabels:['성장','몰입감'],lessMatchedLabels:[]});
   if(url.pathname.endsWith('/recommendations'))return reply({items:[]});
   return reply({error:'NOT_FOUND'},404);
  });
  const base=process.env.MATCH_TEST_BASE_URL||'http://localhost:3000';
  await page.goto(base+'/match/result/profile-preview');
  const entry=page.getByRole('button',{name:'내 프로필 편집',exact:true});
  await entry.waitFor();await page.addStyleTag({content:'nextjs-portal{display:none!important}'});await page.locator('.wm-persona-image').evaluate(img=>img.decode());await page.evaluate(()=>document.fonts.ready);
  assert.ok((await page.locator('.wm-persona-image').getAttribute('src')).includes('murim-a-portrait'));
  await page.screenshot({path:output+'/result-entry.png',clip:{x:0,y:0,width:390,height:580}});
  await entry.click();const dialog=page.getByRole('dialog');await dialog.waitFor();
  for(const width of [320,390,540]){
   await page.setViewportSize({width,height:844});await page.evaluate(()=>document.fonts.ready);
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no horizontal overflow');
   const save=dialog.getByRole('button',{name:'이 프로필로 저장'});const box=await save.boundingBox();assert.ok(box.y+box.height<=844,'save remains in viewport');
  }
  await page.setViewportSize({width:390,height:844});await dialog.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));await page.screenshot({path:output+'/profile-editor.png'});
  await dialog.getByLabel('닉네임',{exact:true}).fill('수정 취소');await dialog.getByRole('button',{name:'스타일 B'}).click();
  assert.ok((await dialog.locator('.wm-profile-pair img').getAttribute('src')).includes('murim-b-sd'));
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(patches,0);assert.equal(await entry.locator('span').innerText(),nickname);
  await entry.click();assert.equal(await dialog.getByLabel('닉네임',{exact:true}).inputValue(),nickname);
  await dialog.getByRole('button',{name:'스타일 B'}).click();await dialog.getByLabel('닉네임',{exact:true}).fill('새로운 독자');
  fail=true;await dialog.getByRole('button',{name:'이 프로필로 저장'}).click();await dialog.getByRole('alert').waitFor();assert.equal(await entry.locator('span').innerText(),'무협으로다시');
  fail=false;await dialog.getByRole('button',{name:'이 프로필로 저장'}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(await entry.locator('span').innerText(),'새로운 독자');assert.ok((await page.locator('.wm-persona-image').getAttribute('src')).includes('murim-b-portrait'));
  await page.reload();await entry.waitFor();assert.ok((await page.locator('.wm-persona-image').getAttribute('src')).includes('murim-b-portrait'));
  owner=false;await page.reload();await page.locator('.wm-persona-image').waitFor();await entry.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,checks:['paired preview','320/390/540px','cancel','failed save','atomic save','reload','visitor cannot edit'],output}));
 }finally{await browser.close();}
})();
