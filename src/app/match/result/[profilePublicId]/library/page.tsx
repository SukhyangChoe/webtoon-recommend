import type {Metadata} from 'next';
import {PersonalLibrary} from '@/features/match/components/PersonalLibrary';
export const metadata:Metadata={title:'내 컬렉션 | 웹툰핏',robots:{index:false,follow:false}};
export default async function LibraryPage({params,searchParams}:{params:Promise<{profilePublicId:string}>;searchParams:Promise<{add?:string}>}){
  const {profilePublicId}=await params;
  const query=await searchParams;
  return <PersonalLibrary publicProfileId={profilePublicId} initialAddOpen={query.add==='1'}/>;
}
