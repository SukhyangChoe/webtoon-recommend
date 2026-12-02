import { isAnonymousId } from '@/features/match/storage/anonymousIdentity.mjs';
import { matchJson } from '@/features/match/server/apiResponse';
import { readMatchJson } from '@/features/match/server/requestBody';
import { toMatchApiFailure } from '@/features/match/server/apiErrors';
import { saveLibrary,removeLibrary } from '@/features/match/server/libraryStore';
import { refreshCompatibilityForProfile } from '@/features/match/server/challengeStore';
export const dynamic='force-dynamic';
type Context={params:Promise<{profilePublicId:string;canonicalWebtoonId:string}>};
async function mutate(request:Request,{params}:Context,remove=false){
  try {
    const {profilePublicId,canonicalWebtoonId}=await params;
    const body=await readMatchJson(request);
    if(!body?.anonymousId||!isAnonymousId(body.anonymousId)||!/^[\w-]{1,100}$/.test(canonicalWebtoonId))throw Error('INVALID_REQUEST_BODY');
    const identity={publicProfileId:profilePublicId,anonymousId:body.anonymousId,canonicalWebtoonId};
    const changed=remove?await removeLibrary(identity):await saveLibrary({...identity,record:body.record,recommendationComment:body.recommendationComment,lowRatingConfirmed:body.lowRatingConfirmed,removeRecommendation:body.removeRecommendation===true});
    if(changed.tasteChanged||('recommendationRemoved' in changed&&changed.recommendationRemoved))await refreshCompatibilityForProfile(changed.profileId);
    return matchJson(request,{ok:true,tasteChanged:changed.tasteChanged,...('recommendationRemoved' in changed?{recommendationRemoved:changed.recommendationRemoved}:{})});
  }catch(error){const failure=toMatchApiFailure(error,'LIBRARY_SAVE_FAILED');return matchJson(request,{error:failure.error},{status:failure.status});}
}
export const PUT=(request:Request,context:Context)=>mutate(request,context);
export const DELETE=(request:Request,context:Context)=>mutate(request,context,true);
