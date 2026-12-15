import type { CSSProperties } from "react";

const paths = {
  check: 'm5 12 4 4L19 6',
  plus: 'M12 5v14M5 12h14',
  thumbsUp: 'M7 10H3v11h4m0-11 5-7c1-1 3 0 3 2l-1 5h5a2 2 0 0 1 2 2l-2 7a3 3 0 0 1-3 2H7V10Z',
  grip: 'M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01',
  edit: 'm4 16 11-11 4 4L8 20l-5 1 1-5ZM13 7l4 4',
  sliders: 'M3 6h5m4 0h9M3 18h9m4 0h5M8 3v6m8 6v6M3 12h10m4 0h4M13 9v6',
  warning: 'M10.3 3.8 1.8 18.5A1.7 1.7 0 0 0 3.3 21h17.4a1.7 1.7 0 0 0 1.5-2.5L13.7 3.8a2 2 0 0 0-3.4 0ZM12 9v4m0 4h.01',
  ban: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM5.6 5.6l12.8 12.8',
  search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  close: "M6 6l12 12M18 6L6 18",
  chevron: "M9 5l7 7-7 7",
  arrowRight: "M4 12h16m-6-6 6 6-6 6",
  book: "M12 6v15M12 6C9 4 5 3.5 2 4v15c3-.5 7 0 10 2 3-2 7-2.5 10-2V4c-3-.5-7 0-10 2Z",
  bookClosed: "M4 19V5a3 3 0 0 1 3-3h13v20H7a3 3 0 0 1 0-6h13",
  bookmark: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z",
  bookmarkCheck: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2ZM9 9l2 2 4-4",
  star: 'M12 3l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.92 1.06-6.2L3 9.53l6.22-.9L12 3Z',
  down: "M5 9l7 7 7-7",
  share: "M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
  link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  invite: "M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M20 8v6m-3-3h6",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8m6 10v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  eyeOff: "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.1 4M6.1 6.1A17 17 0 0 0 2 12s3 7 10 7a11 11 0 0 0 5.9-1.7",
  settings: "M9 3h6l.6 3 2.6 1.5 2.8-.9 3 5.2-2.2 2v3L24 19l-3 5.2-2.8-.9-2.6 1.5-.6 3H9l-.6-3-2.6-1.5-2.8.9L0 19l2.2-2v-3L0 11.8l3-5.2 2.8.9L8.4 6 9 3",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export function MatchIcon({ name, className = "", style }: { name: keyof typeof paths; className?: string; style?: CSSProperties }) {
  return <svg className={`wm-icon ${className}`} style={style} width="20" height="20" viewBox={name === "settings" ? "-2 1 28 28" : "0 0 24 24"} fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3.5 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name === 'bookmarkCheck' ? <><path d={paths.bookmark} fill="currentColor" /><path d="m9 9 2 2 4-4" stroke="var(--match-ui-paper, #fffefa)" strokeWidth="2" /></> : <path d={paths[name]} />}{name === "settings" ? <circle cx="12" cy="15" r="4" /> : null}</svg>;
}
