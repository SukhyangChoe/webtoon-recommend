import type { Metadata } from "next";
import { PersonalLibrary } from "@/features/match/components/PersonalLibrary";

export const metadata: Metadata = { title: "추천 모아보기 | 내 컬렉션", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MatchRecommendationsPage({ params, searchParams }: { params: Promise<{ profilePublicId: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { profilePublicId } = await params;
  const query = await searchParams;
  return <PersonalLibrary publicProfileId={profilePublicId} initialView="gallery" initialRecommendationsOnly returnTo={typeof query.returnTo === 'string' ? query.returnTo : undefined} />;
}
