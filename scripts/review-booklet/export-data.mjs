import fs from 'node:fs/promises';
import { COMIC_JOBS } from '../reader-comics/jobs.mjs';
import { PAIR_COMIC_JOBS } from './pair-comics.mjs';
import { READER_FEATURE_COPY, READER_BOUNDARY_COPY, READER_SCENE_RULES } from '../../src/features/match/config/readerExplanationCopy.mjs';
import { PAIR_READING_INTROS, PAIR_READING_RULES, PAIR_READING_CONTRASTS } from '../../src/features/match/config/pairReadingCopy.mjs';
import { buildReaderExplanation } from '../../src/features/match/engine/readerExplanationEngine.mjs';
import { personalArchetypeFor, pairArchetypeFor } from '../../src/features/match/share/shareArchetypes.mjs';

const genres={fantasy:'판타지',murim:'무협',romance:'로맨스',ropan:'로판',action:'액션',thriller_horror:'스릴러·공포',drama_daily:'드라마·일상',comedy:'코미디',sports:'스포츠',other:'공통'};
const types={growth:'성장·노력',strategy:'전략·운영',payoff:'사이다·반격',slow_chemistry:'관계 쌓기 + 감정 소모 회피',mystery_clear:'미스터리 + 복잡한 설정 회피',reveal:'반전·숨겨진 실력',bond:'동료·감정선',chemistry:'관계·케미',world:'세계관·배경',comedy:'유머',visual:'그림체 장벽',fallback:'장르 기본 장면'};
const personal=COMIC_JOBS.map((job,index)=>{
 const rule=READER_SCENE_RULES.find(r=>r.key===job.type);
 const choices=rule?.preferAll??rule?.any.slice(0,1)??[];
 const avoidance=(rule?.avoidAny??[]).slice(0,1);
 const explanation=buildReaderExplanation({displayGenres:job.genre==='other'?[]:[{genreKey:job.genre,stars:5}],answers:{appeal:choices.filter(k=>k.startsWith('appeal_')),characterRelationship:choices.filter(k=>/^(character_|relationship_)/.test(k)),setting:{selected:choices.filter(k=>k.startsWith('setting_'))},avoidance}});
 if(explanation.sceneKey!==job.key)throw Error(`Example does not select ${job.key}: ${explanation.sceneKey}`);
 return {...job,id:`P${String(index+1).padStart(3,'0')}`,genreLabel:genres[job.genre],typeLabel:types[job.type],archetype:personalArchetypeFor(job.genre).name,headline:explanation.headline,introduction:explanation.introduction,condition:choices.map(k=>READER_FEATURE_COPY[k][0]).concat(avoidance.map(k=>`${READER_BOUNDARY_COPY[k][0]} 회피`)),asset:'public'+job.src};
});
const pairTypes=[95,85,75,60,45,20].map(score=>({...pairArchetypeFor(score),intro:PAIR_READING_INTROS[pairArchetypeFor(score).key]}));
const data={generatedDate:'2026-11-13',personal,pair:PAIR_COMIC_JOBS,pairTypes,pairIntros:PAIR_READING_INTROS,featureCopy:Object.entries(READER_FEATURE_COPY).map(([key,[label,copy]])=>({key,label,copy})),boundaryCopy:Object.entries(READER_BOUNDARY_COPY).map(([key,[label,copy]])=>({key,label,copy})),readerRules:READER_SCENE_RULES,pairRules:PAIR_READING_RULES,pairContrasts:PAIR_READING_CONTRASTS};
await fs.mkdir('.qa-tmp/review-booklet',{recursive:true});
await fs.writeFile('.qa-tmp/review-booklet/review-data.json',JSON.stringify(data,null,2));
console.log(JSON.stringify({personal:personal.length,pair:PAIR_COMIC_JOBS.length,pairTypes:pairTypes.length}));
