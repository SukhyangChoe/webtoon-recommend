import * as collectionTastePolicy from '../../src/features/match/config/collectionTastePolicy.mjs';
import * as libraryHighlights from '../../src/features/match/config/libraryHighlights.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {normalizeRecommendationComment} from '../../src/features/match/config/recommendationPolicy.mjs';
import {safeWorkCoverUrl} from '../../src/features/match/config/recommendationPresentation.mjs';
import {CATALOG_ACCESS_POLICY_VERSION} from '../../src/features/match/config/catalogAgePolicy.mjs';
import {platformMark} from '../../src/features/match/config/platformMarks.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(relative,deps){const file=new URL(relative,import.meta.url),compiledModule={exports:{}};const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(source,{module:compiledModule,exports:compiledModule.exports,Error,Map,Set,require:name=>name==='server-only'?{}:name==='../config/collectionTastePolicy.mjs'?collectionTastePolicy:name==='../config/libraryHighlights.mjs'?libraryHighlights:deps[name]??require(name)});return compiledModule.exports;}

test('editing a nonempty recommendation uses an in-place upsert and never deletes likes or replaces the comment id',async()=>{
 const queries=[];const sql=async(parts,...values)=>{queries.push({query:parts.join('?'),values});return [];};
 const {writeRecommendationComment}=load('../../src/features/match/server/recommendationCommentStore.ts',{'./database':{getMatchDatabase:()=>({})}});
 await writeRecommendationComment(sql,'author','work','새로운 추천 한마디');
 assert.equal(queries.length,1);const {query,values}=queries[0];
 assert.match(query,/on conflict\(author_profile_id,canonical_webtoon_id\).*do update/s);
 assert.match(query,/set body=excluded.body,updated_at=now\(\)/);
 assert.match(query,/body is distinct from excluded.body/,'unchanged saves do not create an edited marker');
 assert.doesNotMatch(query,/\bdelete\b|match_recommendation_comment_likes|set comment_id/i);
 assert.deepEqual(values,['author','work','새로운 추천 한마디']);
});

test('personal and pair recommendation reads expose edited state alongside the same comment id and existing like count',async()=>{
 const row={profile_id:'p',canonical_webtoon_id:'work',title:'추천작',platform:'네이버웹툰',main_genre:'murim',official_url:null,sort_order:1,comment_id:'stable-comment',recommendation_comment:'수정한 문구',comment_edited:true,like_count:7,liked_by_viewer:true,raw_data:{recommendation:{}}};
 const sql=async()=>[row];
 const store=load('../../src/features/match/server/webtoonCatalogStore.ts',{
  './database':{getMatchDatabase:()=>sql},'../config/recommendationPolicy.mjs':{normalizeRecommendationComment},'../config/recommendationPresentation.mjs':{safeWorkCoverUrl},'../config/catalogAgePolicy.mjs':{CATALOG_ACCESS_POLICY_VERSION},'./recommendationCommentStore':{},
 });
 const personal=await store.getProfileRecommendations('public');const pair=await store.getRecommendationsForProfiles(['p']);
 for(const item of [personal[0],pair.p[0]]){assert.equal(item.commentId,'stable-comment');assert.equal(item.likeCount,7);assert.equal(item.recommendationCommentEdited,true);}
 row.comment_edited=null;assert.equal((await store.getProfileRecommendations('public'))[0].recommendationCommentEdited,false);
});

test('platform icons use official host precedence, recognizable names, and a neutral fallback for unknown platforms',()=>{
 assert.equal(platformMark('카카오웹툰/카카오페이지','https://page.kakao.com/content/1').src,'/match/platforms/kakaoPage.ico');
 assert.equal(platformMark('네이버웹툰',null).src,'/match/platforms/naverWebtoon.ico');
 assert.equal(platformMark('미등록 플랫폼','https://comic.naver.com.evil.example/a'),null);
 assert.equal(platformMark('알 수 없음','javascript:alert(1)'),null);
});
