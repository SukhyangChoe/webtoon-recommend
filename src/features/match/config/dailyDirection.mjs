import { PLATFORM_MARKS, platformMark } from './platformMarks.mjs';

export const DAILY_DIRECTION_VERSION = 'direction-v1';
export const DAILY_DIRECTION_PLATFORMS = [
  ['naverWebtoon','네이버웹툰'],['naverSeries','네이버시리즈'],['kakaoPage','카카오페이지'],
  ['kakaoWebtoon','카카오웹툰'],['ridi','리디'],['lezhin','레진코믹스'],['bomtoon','봄툰'],['mrblue','미스터블루'],
].map(([key,label])=>({key,label}));
export const emptyDailyDirection = () => ({ anchorIds:[], platformKeys:[], lessKeys:[], onlyPlatforms:false, remember:true });
export function dailyPlatformKey(platform) {
  const mark=platformMark(platform);
  return DAILY_DIRECTION_PLATFORMS.find(item=>PLATFORM_MARKS[item.key]===mark)?.key ?? null;
}
/** @param {any} value @param {{referenceIds?:string[],allowedLessKeys?:string[],now?:Date|string|number}} [options] */
export function normalizeDailyDirection(value, { referenceIds = [], allowedLessKeys = [], now = new Date() } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.expiresAt && (!Number.isFinite(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt)<=new Date(now).getTime())) return emptyDailyDirection();
  const pick=(items,allowed,max)=>[...new Set(Array.isArray(items)?items.filter(item=>typeof item==='string'&&allowed.includes(item)):[])].sort().slice(0,max);
  const platformKeys=pick(value.platformKeys,DAILY_DIRECTION_PLATFORMS.map(item=>item.key),8);
  return {anchorIds:pick(value.anchorIds,referenceIds,2),platformKeys,lessKeys:pick(value.lessKeys,allowedLessKeys,6),onlyPlatforms:value.onlyPlatforms===true&&platformKeys.length>0,remember:value.remember!==false};
}
export function directionSelectionInput(value) {
  return {anchorIds:value.anchorIds,platformKeys:value.platformKeys,lessKeys:value.lessKeys,onlyPlatforms:value.onlyPlatforms};
}
export function hasDailyDirection(value) {return Boolean(value?.anchorIds?.length||value?.platformKeys?.length||value?.lessKeys?.length);}
export function dailyDirectionLabels(value, references, elements) {
  return [
    ...value.anchorIds.map(id=>references.find(item=>item.canonicalWebtoonId===id)?.title).filter(Boolean).map(title=>`${title} 기준`),
    ...(value.platformKeys.length?[value.platformKeys.map(key=>DAILY_DIRECTION_PLATFORMS.find(item=>item.key===key)?.label).join('·')+(value.onlyPlatforms?'만':' 우선')]:[]),
    ...(value.lessKeys.length?[value.lessKeys.map(key=>elements.find(item=>item.key===key)?.label).filter(Boolean).join('·')+' 덜']:[]),
  ];
}
