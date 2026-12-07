import { matchJson } from '@/features/match/server/apiResponse';
import { toMatchApiFailure } from '@/features/match/server/apiErrors';
import { readMatchJson } from '@/features/match/server/requestBody';
import { isTasteResultOwner } from '@/features/match/server/resultStore';
import { isAnonymousId } from '@/features/match/storage/anonymousIdentity.mjs';
import { getDailyDirectionOptions, saveDailyDirection } from '@/features/match/server/dailyDirectionStore';
export const dynamic='force-dynamic';
export const runtime='nodejs';
type Context={params:Promise<{profilePublicId:string}>};
async function handle(request:Request,context:Context,write:boolean){
  try{
    const {profilePublicId}=await context.params, anonymousId=request.headers.get('x-match-anonymous-id');
    if(!anonymousId||!isAnonymousId(anonymousId)||!await isTasteResultOwner(profilePublicId,anonymousId))return matchJson(request,{error:'RESULT_OWNER_MISMATCH'},{status:403});
    const body=write?await readMatchJson(request,8*1024):null;
    const result=write?await saveDailyDirection({publicProfileId:profilePublicId,anonymousId,preferences:body?.preferences,revision:body?.revision}):await getDailyDirectionOptions(profilePublicId);
    return matchJson(request,result,{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){const failure=toMatchApiFailure(error,'DAILY_DIRECTION_FAILED');return matchJson(request,{error:failure.error},{status:failure.status});}
}
export const GET=(request:Request,context:Context)=>handle(request,context,false);
export const PUT=(request:Request,context:Context)=>handle(request,context,true);
