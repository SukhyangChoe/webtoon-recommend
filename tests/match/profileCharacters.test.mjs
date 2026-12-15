import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { PERSONA_GENRE_KEYS, PERSONA_STYLES, personaImageFor, initialPersonaStyle, characterStyleForSnapshot, isPersonaChoice } from '../../src/features/match/config/personaImages.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(relative,dependencies) {
  const filename=new URL(relative,import.meta.url),localRequire=createRequire(filename),compiled={exports:{}};
  const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  vm.runInNewContext(source,{module:compiled,exports:compiled.exports,Error,require:name=>dependencies[name]??localRequire(name)},{filename:filename.pathname});
  return compiled.exports;
}
test('all confirmed identities have a result portrait and matching SD, with safe choices',()=>{
  for(const genre of PERSONA_GENRE_KEYS)for(const style of PERSONA_STYLES)for(const use of ['sd','original']){
    const image=personaImageFor(genre,use,style);
    assert.ok(fs.existsSync(new URL('../../public'+image.src,import.meta.url)),image.src);
    if(style!=='base')assert.ok(image.src.includes(`/${genre}-${style}-`));
  }
  for(const style of ['__proto__','../../evil',null,3])assert.equal(isPersonaChoice('murim',style),false);
  assert.equal(isPersonaChoice('__proto__','a'),false);
});
test('random profile seeds assign stable initial choices, and manual choices take precedence',()=>{
  const choices=new Set();
  for(let index=0;index<100;index++){
    const snapshot={profileId:`random-profile-${index}`,displayGenres:[{genreKey:'murim'}]};
    const style=characterStyleForSnapshot(snapshot);choices.add(style);
    assert.equal(characterStyleForSnapshot({...snapshot,snapshotId:'new-test'}),style);
    assert.equal(initialPersonaStyle(snapshot.profileId,'murim'),style);
    assert.equal(characterStyleForSnapshot({...snapshot,characterChoices:{murim:'b'}}),'b');
    assert.equal(characterStyleForSnapshot({...snapshot,characterChoices:{murim:'invalid'}}),style);
  }
  assert.equal(choices.size,3);
});
test('profile edits verify ownership before updating nickname and every pinned character in one transaction',async()=>{
  for(const owned of [true,false]){
    let committed=false;const updates=[];
    const sql=async(strings,...values)=>{
      const query=strings.join('?');
      if(query.includes('select profiles.profile_id'))return owned?[{profile_id:'00000000-0000-4000-8000-000000000001'}]:[];
      if(query.includes('update '))updates.push({query,values});
      return [];
    };sql.json=value=>JSON.stringify(value);
    const store=load('../../src/features/match/server/resultStore.ts',{'./database':{getMatchDatabase:()=>({begin:async run=>{const result=await run(sql);committed=true;return result;}})},'./nickname.mjs':{sanitizeMatchNickname:value=>value}});
    if(!owned){await assert.rejects(()=>store.updateProfileNickname('public-id','anonymous-id','새이름',{genreKey:'murim',style:'b'}),/RESULT_OWNER_MISMATCH/);assert.equal(updates.length,0);assert.equal(committed,false);}
    else {
      const result=await store.updateProfileNickname('public-id','anonymous-id','새이름',{genreKey:'murim',style:'b'});
      assert.equal(result.nickname,'새이름');assert.equal(result.characterStyle,'b');assert.equal(committed,true);
      const characters=updates.find(row=>row.query.includes('characterChoices'));
      assert.ok(characters.query.includes('where profile_id='),'all snapshots owned by that profile only');
      assert.equal(characters.values[0],JSON.stringify({murim:'b'}));
      assert.equal(updates.filter(row=>row.query.includes('nickname')).length,2,'both relationship names stay synchronized');
      await assert.rejects(()=>store.updateProfileNickname('public-id','anonymous-id','새이름',{genreKey:'murim',style:'evil'}),/INVALID_CHARACTER_CHOICE/);
    }
  }
});
