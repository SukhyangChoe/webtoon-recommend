import type { Metadata } from "next";
import { MatchAnalyticsTransport } from "@/features/match/components/MatchAnalyticsTransport";
import "./match.css";
import "./cyan-ui.css";
import "./test-ui.css";
import "./result-ui.css";
import "./action-bar.css";
import "./relationship-ui.css";
import "./pair-ui.css";
import "./work-ui.css";
import "./search-ui.css";
import "./insight-ui.css";
import "./daily-picks-ui.css";
import "./daily-direction-ui.css";
import "./avoidance-ui.css";
import "./share-ui.css";
import "./manager-ui.css";
import "./typography-ui.css";
import "./library-ui.css";
import "./collection-ui.css";
import "./profile-ui.css";
import { Suspense, type CSSProperties } from "react";
import { MatchScreenHeader } from "@/features/match/components/MatchScreenHeader";
import { MATCH_UI_THEME } from "@/features/match/config/uiTheme.mjs";
import { MatchFloatingTools } from '@/features/match/components/MatchFloatingTools';
import { WorkReturnRestoration } from '@/features/match/components/WorkReturnRestoration';
import { CollectionCountsProvider } from '@/features/match/components/CollectionCounts';

export const metadata: Metadata = {
  title: "웹툰궁합",
  description: "웹툰 취향으로 알아보는 우리 둘의 웹툰궁합",
  robots: { index: false, follow: false },
};

export default function MatchLayout({ children }: { children: React.ReactNode }) {
  const theme = Object.fromEntries(Object.entries(MATCH_UI_THEME).map(([key, value]) => [`--match-ui-${key}`, value])) as CSSProperties;
  return <div className="match-module match-cyan" style={theme}><CollectionCountsProvider><MatchAnalyticsTransport /><Suspense fallback={<div className="match-header-placeholder" />}><MatchScreenHeader /></Suspense>{children}<Suspense fallback={null}><WorkReturnRestoration /><MatchFloatingTools /></Suspense></CollectionCountsProvider></div>;
}
