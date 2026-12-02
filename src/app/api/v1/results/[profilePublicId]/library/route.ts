import { isAnonymousId } from '@/features/match/storage/anonymousIdentity.mjs';
import { matchJson } from '@/features/match/server/apiResponse';
import { toMatchApiFailure } from '@/features/match/server/apiErrors';
import { getLibrary } from '@/features/match/server/libraryStore';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{profilePublicId:string}>}) {
  try {
    const anonymousId=request.headers.get('x-match-anonymous-id');
    if(!anonymousId||!isAnonymousId(anonymousId))throw Error('OWNER_AUTH_REQUIRED');
    const {profilePublicId}=await params;
    const query=new URL(request.url).searchParams.get('q')??'';
    if(query.length>100)throw Error('INVALID_REQUEST_BODY');
    return matchJson(request,{items:await getLibrary(profilePublicId,anonymousId,query)});
  }catch(error){const failure=toMatchApiFailure(error,'LIBRARY_LOAD_FAILED');return matchJson(request,{error:failure.error},{status:failure.status});}
}
