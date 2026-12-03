// Reader impressions belong to the reader. Never write them into catalog vectors.
export const LIBRARY_STATUSES = { reading:'읽는 중', completed:'완결까지 다 봄', caught_up:'최신화까지 봄', paused:'잠시 쉬는 중', dropped:'중단' };
export const LIBRARY_ENJOYMENT_AXES = { art:'작화', story:'스토리', characters:'캐릭터' };
export const LIBRARY_IMPRESSION_AXES = { pace:'전개 속도', relationship:'관계 중심 정도' };
export const LIBRARY_HIGHLIGHTS = ['성장 과정','전투 연출','인물 관계','감정선','세계관','반전','유머','작화'];
export function normalizeLibraryRecord(input) {
  const invalid=()=>{throw Error('INVALID_LIBRARY_RECORD');};
  if(!input||typeof input!=='object'||Array.isArray(input))invalid();
  const status=input.status??null;
  if(status!==null&&!Object.hasOwn(LIBRARY_STATUSES,status))invalid();
  const rating=input.rating??null;
  if(rating!==null&&(typeof rating!=='number'||!Number.isFinite(rating)||rating<.5||rating>5||rating*2!==Math.trunc(rating*2)))invalid();
  const episode=input.episode??null;
  if(episode!==null&&(!Number.isSafeInteger(episode)||episode<0||episode>100000))invalid();
  const privateMemo=input.privateMemo??'';
  if(typeof privateMemo!=='string'||[...privateMemo].length>1000)invalid();
  const privateMemoTitle=input.privateMemoTitle??'';
  if(typeof privateMemoTitle!=='string'||[...privateMemoTitle].length>60)invalid();
  function axes(value,keys){
    if(value===undefined||value===null)return {};
    if(typeof value!=='object'||Array.isArray(value))invalid();
    const output={};
    for(const [key,score] of Object.entries(value)) {
      if(!Object.hasOwn(keys,key)||typeof score!=='number'||!Number.isInteger(score)||score<1||score>5)invalid();
      output[key]=score;
    }
    return output;
  }
  function points(value){
    const values=value??[];
    if(!Array.isArray(values)||values.length>8||values.some(x=>!LIBRARY_HIGHLIGHTS.includes(x)))invalid();
    return [...new Set(values)];
  }
  // The total rating is explicitly independent of these optional gauges.
  return {status,rating,episode,privateMemo:privateMemo.normalize('NFC').trim(),privateMemoTitle:privateMemoTitle.normalize('NFC').trim(),
    enjoyment:axes(input.enjoyment,LIBRARY_ENJOYMENT_AXES),impressions:axes(input.impressions,LIBRARY_IMPRESSION_AXES),highlights:points(input.highlights),drawbacks:points(input.drawbacks)};
}
