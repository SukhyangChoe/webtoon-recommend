import * as collectionTastePolicy from '../../src/features/match/config/collectionTastePolicy.mjs';
import * as libraryHighlights from '../../src/features/match/config/libraryHighlights.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {normalizeLibraryRecord} from '../../src/features/match/config/libraryPolicy.mjs';
import {normalizeRecommendationComment} from '../../src/features/match/config/recommendationPolicy.mjs';
import {safeWorkCoverUrl} from '../../src/features/match/config/recommendationPresentation.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(file,deps){const compiledModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:compiledModule,exports:compiledModule.exports,Error,Map,Set,URL,require:name=>name==='server-only'?{}:name==='../config/collectionTastePolicy.mjs'?collectionTastePolicy:name==='../config/libraryHighlights.mjs'?libraryHighlights:deps[name]??require(name)});return compiledModule.exports;}
function fixture({isOwner=true,inLibrary=true,rating=4.5}={}){
 const queries=[],comments=[],state={record:null,review:'이전 후기',recommended:true};
 const sql=async(parts,...values)=>{
  const query=parts.join('?');queries.push({query,values});
  if(query.includes('for update of p'))return isOwner?[{profile_id:'owner'}]:[];
  if(query.includes('from public.match_library_entries')&&query.includes('left join'))return [{canonical_webtoon_id:'work',title:'작품',platform:'네이버웹툰',main_genre:'murim',highlight_recommendation:{tagScores:{growth:5,action_catharsis:4}},rating:'4.5',reading_status:'reading',private_memo:'나만의 비밀',private_memo_title:'비공개 제목',body:state.review,recommended:state.recommended,enjoyment:{art:1},impressions:{pace:5},highlights:['성장 과정']}];
  if(query.includes('select rating from public.match_library_entries'))return inLibrary?[{rating}]:[];
  if(query.includes('select l.rating,exists'))return inLibrary?[{rating,recommended:state.recommended}]:[];
  if(query.includes('select body from'))return [{body:state.review}];
  if(query.includes('lock_personal_recommendation_catalog'))return [{recommendation_registration_blocked:false}];
  if(query.includes('from public.match_profile_recommendations')&&query.includes('order by'))return [];
  if(query.includes('insert into public.match_library_entries'))state.record=values;
  if(query.includes('delete from public.match_profile_recommendations')){state.recommended=false;return [{canonical_webtoon_id:'work'}];}
  return [];
 };
 sql.json=value=>JSON.stringify(value);
 const database={begin:async callback=>callback(sql)};
 const deps={'./database':{getMatchDatabase:()=>database},'../config/libraryPolicy.mjs':{normalizeLibraryRecord},'../config/recommendationPolicy.mjs':{normalizeRecommendationComment},'../config/recommendationPresentation.mjs':{safeWorkCoverUrl},'./recommendationCommentStore':{writeRecommendationComment:async(...args)=>{comments.push(args.slice(1));if(args[3]!==undefined)state.review=args[3];}}};
 return {store:load('../../src/features/match/server/libraryStore.ts',deps),edit:load('../../src/features/match/server/recommendationEditStore.ts',deps),queries,comments,state};
}
const input={publicProfileId:'public',anonymousId:'anonymous',canonicalWebtoonId:'work'};
test('reader rating is optional, in half stars, independent of optional enjoyment/impressions',()=>{
 const empty=normalizeLibraryRecord({privateMemo:'혼자 읽음'});assert.equal(empty.rating,null);assert.deepEqual(empty.enjoyment,{});assert.equal(empty.privateMemoTitle,'');assert.equal(normalizeLibraryRecord({privateMemoTitle:'  주말에 다시 보기  '}).privateMemoTitle,'주말에 다시 보기');
 const record=normalizeLibraryRecord({rating:5,enjoyment:{art:1,story:2},impressions:{pace:5},status:'caught_up',episode:42});
 assert.equal(record.rating,5);assert.equal(record.enjoyment.art,1);assert.equal(record.impressions.pace,5);
 for(const rating of [0,6,4.25,'4',NaN,Infinity])assert.throws(()=>normalizeLibraryRecord({rating}),/INVALID_LIBRARY_RECORD/);
 for(const input of [{episode:-1},{episode:1.5},{status:'fake'},{enjoyment:{quality:5}},{impressions:{pace:6}},{highlights:['fake']},{drawbacks:['fake']},{drawbacks:'작화'},{privateMemo:'x'.repeat(1001)},{privateMemoTitle:'x'.repeat(61)},{privateMemoTitle:7}])assert.throws(()=>normalizeLibraryRecord(input));
});
test('library reads authenticate ownership before selecting any private notes',async()=>{
 const denied=fixture({isOwner:false});await assert.rejects(()=>denied.store.getLibrary('p','wrong'),/RESULT_OWNER_MISMATCH/);assert.equal(denied.queries.length,1);
 const {store}=fixture();const [item]=await store.getLibrary('p','owner');assert.equal(item.rating,4.5);assert.equal(item.privateMemo,'나만의 비밀');assert.equal(item.privateMemoTitle,'비공개 제목');assert.equal(item.recommendationComment,'이전 후기');assert.deepEqual([...item.highlightOptions],['성장 과정','전투 연출','작화']);assert.equal(Object.hasOwn(item,'highlight_recommendation'),false);assert.equal(Object.hasOwn(item,'recommendationVector'),false);
});
test('collection search ignores commas just like catalog search and keeps owner scoping',async()=>{
 const {store,queries}=fixture();
 await store.getLibrary('p','owner',' 언니， 이번 ');
 const search=queries.find(({query})=>query.includes('from public.match_library_entries')&&query.includes('left join'));
 assert.match(search.query,/l\.profile_id=\?::uuid/);
 assert.match(search.query,/regexp_replace\(lower\(w\.title\),'\[\[:space:\],，、\]','','g'\)/);
 assert.deepEqual(search.values.slice(-2),['언니이번','언니이번']);
 assert.match(search.query,/\?<>''/,'punctuation-only queries cannot match every collection entry');
});
test('library saves share the canonical public review and never send private memo into recommendation comments',async()=>{
 const {store,comments,queries}=fixture();await store.saveLibrary({...input,record:{rating:4,privateMemo:'누구에게도 공개하지 않을 메모',privateMemoTitle:'비공개 제목',enjoyment:{story:1}},recommendationComment:'공개 후기'});
 assert.equal(comments.length,1);assert.deepEqual(comments[0],['owner','work','공개 후기']);
 const mirror=queries.find(x=>x.query.includes('update public.match_profile_recommendations'));assert.ok(mirror);assert.ok(!mirror.values.includes('누구에게도 공개하지 않을 메모'));assert.ok(!mirror.values.includes('비공개 제목'));const saved=queries.find(x=>x.query.includes('insert into public.match_library_entries'));assert.ok(saved.values.includes('비공개 제목'));assert.ok(saved.query.includes('case when'));assert.equal(saved.values.at(-2),true);assert.equal(saved.values.at(-1),false,'older clients do not clear separately recorded drawbacks');
 assert.ok(queries.every(x=>!x.query.includes('update public.webtoons')),'reader impressions never overwrite catalog vectors');
});
test('single-work recommendation registration rejects works outside library, including old clients',async()=>{
 const {edit,queries}=fixture({inLibrary:false});await assert.rejects(()=>edit.editProfileRecommendation({...input,action:'add',recommendationComment:'hi'}),/LIBRARY_ENTRY_REQUIRED/);
 assert.ok(!queries.some(x=>x.query.includes('insert into public.match_profile_recommendations')));
});
test('quick recommendation uses latest stored review without overwriting it with stale client text',async()=>{
 const {edit,queries}=fixture();await edit.editProfileRecommendation({...input,action:'add'});
 const insert=queries.find(x=>x.query.includes('insert into public.match_profile_recommendations'));assert.ok(insert.values.includes('이전 후기'));
});
test('removing recommendation only preserves library; explicit library deletion hides review and removes recommendation',async()=>{
 const {store,queries,comments}=fixture();const changed=await store.removeLibrary(input);assert.equal(changed.membershipChanged,true);
 assert.ok(queries.some(x=>x.query.includes('delete from public.match_profile_recommendations')));assert.deepEqual(comments[0],['owner','work',null]);assert.ok(queries.some(x=>x.query.includes('delete from public.match_library_entries')));
});

test('owner-only library API refuses anonymous/public reads and never echoes notes in write responses',async()=>{
 let reads=0,writes=0;
 const deps={
  '@/features/match/storage/anonymousIdentity.mjs':{isAnonymousId:id=>id==='valid'},
  '@/features/match/server/apiResponse':{matchJson:(_r,body,init)=>Response.json(body,init)},
  '@/features/match/server/requestBody':{readMatchJson:r=>r.json()},
  '@/features/match/server/apiErrors':{toMatchApiFailure:e=>({error:e.message,status:e.message==='OWNER_AUTH_REQUIRED'?403:400})},
  '@/features/match/server/libraryStore':{getLibrary:async()=>{reads++;return [{privateMemo:'owner-only'}];},saveLibrary:async()=>{writes++;return {profileId:'p',tasteChanged:true};},removeLibrary:async()=>({membershipChanged:false})},
  '@/features/match/server/challengeStore':{refreshCompatibilityForProfile:async()=>{}},
 };
 // Standard web objects are passed explicitly to the VM through dependency
 // wrapper methods; no live database or Next.js server is needed.
 const api=load('../../src/app/api/v1/results/[profilePublicId]/library/route.ts',deps);
 const ctx={params:Promise.resolve({profilePublicId:'p'})};
 const request=(headers={})=>({headers:new Headers(headers),url:'https://example.test/api/v1/results/p/library'});
 const missing=await api.GET(request(),ctx);assert.equal(missing.status,403);assert.equal(reads,0);
 const wrong=await api.GET(request({'x-match-anonymous-id':'invalid'}),ctx);assert.equal(wrong.status,403);assert.equal(reads,0);
 const own=await api.GET(request({'x-match-anonymous-id':'valid'}),ctx);assert.equal(own.status,200);assert.equal(reads,1);
 const mutation=load('../../src/app/api/v1/results/[profilePublicId]/library/[canonicalWebtoonId]/route.ts',deps);
 const saved=await mutation.PUT({json:async()=>({anonymousId:'valid',record:{privateMemo:'do-not-echo'},recommendationComment:'공개'})},{params:Promise.resolve({profilePublicId:'p',canonicalWebtoonId:'work'})});
 assert.deepEqual(await saved.json(),{ok:true,tasteChanged:true});assert.equal(writes,1);
});

test('low-rated registration requires confirmation of the exact current rating, without changing the stored rating',async()=>{
 const h=fixture({rating:2.5});
 await assert.rejects(()=>h.edit.editProfileRecommendation({...input,action:'add'}),/LOW_RATING_CONFIRMATION_REQUIRED/);
 await assert.rejects(()=>h.edit.editProfileRecommendation({...input,action:'add',lowRatingConfirmed:2}),/LOW_RATING_CONFIRMATION_REQUIRED/);
 assert.ok(!h.queries.some(x=>x.query.includes('insert into public.match_profile_recommendations')));
 await h.edit.editProfileRecommendation({...input,action:'add',lowRatingConfirmed:2.5});
 assert.ok(h.queries.some(x=>x.query.includes('insert into public.match_profile_recommendations')));
 assert.ok(!h.queries.some(x=>x.query.includes('update public.match_library_entries')));
});
test('lowering an existing recommendation requires confirmation; explicitly removing recommendation is atomic instead',async()=>{
 const h=fixture();
 const save={...input,record:{rating:2.5},recommendationComment:'후기'};
 await assert.rejects(()=>h.store.saveLibrary(save),/LOW_RATING_CONFIRMATION_REQUIRED/);
 assert.ok(!h.queries.some(x=>x.query.includes('insert into public.match_library_entries')));
 await h.store.saveLibrary({...save,lowRatingConfirmed:2.5});
 const removed=await h.store.saveLibrary({...save,removeRecommendation:true});
 assert.equal(removed.recommendationRemoved,true);assert.equal(h.state.recommended,false);
});

test('positive and negative feedback remain independent when rating changes and are stored privately',async()=>{
 const record=normalizeLibraryRecord({rating:1,highlights:['성장 과정'],drawbacks:['작화','작화']});
 assert.deepEqual(record.highlights,['성장 과정']);assert.deepEqual(record.drawbacks,['작화']);
 assert.deepEqual(normalizeLibraryRecord({...record,rating:5}).drawbacks,['작화'],'rating never changes the meaning of recorded impressions');
 const {store,queries}=fixture({rating:1});await store.saveLibrary({...input,record,recommendationComment:'공개 후기'});
 const saved=queries.find(x=>x.query.includes('insert into public.match_library_entries'));
 assert.ok(saved.values.includes('["성장 과정"]'));assert.ok(saved.values.includes('["작화"]'));assert.equal(saved.values.at(-1),true);
 const mirror=queries.find(x=>x.query.includes('update public.match_profile_recommendations'));
 assert.ok(!mirror.values.includes('["작화"]'),'negative impressions are not injected into public reviews');
});
