import { normalizeDailyDirection, directionSelectionInput, hasDailyDirection, dailyPlatformKey } from '../../config/dailyDirection.mjs';
import { calculateRecommendationFit } from '../../engine/recommendationFitEngine.mjs';
import { recommendationToTasteVector } from '../../engine/tasteVectorEngine.mjs';
import { buildTasteSnapshot } from '../../engine/resultEngine.mjs';
import { applyCollectionTaste } from '../../engine/recommendationTasteEngine.mjs';
import { collectionTasteSources } from '../../config/collectionTastePolicy.mjs';

export function directionElementCatalog(tagLabels, contentLabels) {
  return [['tag',tagLabels],['content',contentLabels]].flatMap(([axis,labels])=>Object.entries(labels)
    .filter(([,label])=>typeof label==='string'&&label.trim()&&label.length<=40)
    .map(([key,label])=>({key:`${axis}:${key}`,label,axis,featureKey:key})));
}
export function usableDirectionReference(recommendation, seed) {
  return calculateRecommendationFit(recommendationToTasteVector(recommendation,seed),recommendation,seed).comparableAxes.length>=2;
}
export function currentDailyTaste(input, seed) {
  const original=input.snapshotData?.tasteVector ? input.snapshotData : buildTasteSnapshot({seed,answers:input.answers,profileId:input.profileId,snapshotId:input.snapshotId,completedAt:input.completedAt});
  return applyCollectionTaste(original,collectionTasteSources(input),seed);
}
export function effectiveDailyDirection(input, elements, now=new Date()) {
  return normalizeDailyDirection(input.directionSettings??input.direction, {
    referenceIds:(input.recommendations??[]).filter(item=>item.affectsTaste!==false).map(item=>item.canonicalWebtoonId),
    allowedLessKeys:elements.map(item=>item.key),now,
  });
}
export function suggestedDirectionElements(vector, elements, selected=[]) {
  const named=new Map();
  for(const item of elements){
    const strength=(item.axis==='tag'?vector?.tagScores:vector?.contentAxisScores)?.[item.featureKey]??0;
    if(!(strength>0))continue;
    const previous=named.get(item.label);
    if(!previous||strength>previous.strength)named.set(item.label,{...item,strength});
  }
  const top=[...named.values()].sort((a,b)=>b.strength-a.strength||a.key.localeCompare(b.key)).slice(0,6);
  return [...new Set([...top.map(item=>item.key),...selected])];
}
export function directionForSelection(input,elements,now) {
  return directionSelectionInput(effectiveDailyDirection(input,elements,now));
}
/** Existing gates and soft tiers retain precedence. These bounded adjustments
 * select a set; they never change PersonalFit, FIT display or people's vectors. */
export function directionPreferredPool(candidates,prefix,context,direction) {
  if(!hasDailyDirection(direction)||!(direction.platformKeys?.length||direction.lessKeys?.length))return {candidates,prefix};
  const decorate=candidate=>{
    const row=context.byId.get(candidate.canonicalWebtoonId);
    const original=candidate.axisFilter??{};
    const preferred=direction.platformKeys.includes(dailyPlatformKey(row?.platform));
    const fatigue=direction.lessKeys.reduce((total,compound)=>{
      const [axis,key]=compound.split(':');
      const score=(axis==='tag'?row?.recommendation?.tagScores:row?.recommendation?.contentAxisScores)?.[key];
      return Math.max(total,Number.isFinite(score)?Math.max(0,Math.min(3,score))/3:0);
    },0);
    const adjustment=(preferred ? .08 : 0)-.18*fatigue;
    return {...candidate,axisFilter:{...original,softActive:true,
      selectionScore:(original.selectionScore??candidate.candidateOverallFit)+adjustment,
      dailyDirectionAdjustment:adjustment}};
  };
  return {candidates:candidates.map(decorate),prefix:prefix.map(decorate)};
}
export function withDailyDirectionPreference(selector,context,direction,run) {
  const original=selector.select;
  selector.select=(candidates,evidence,options={})=>{
    const pool=directionPreferredPool(candidates,options.prefix??[],context,direction);
    return original(pool.candidates,evidence,{...options,prefix:pool.prefix});
  };
  try{return run();}finally{selector.select=original;}
}
