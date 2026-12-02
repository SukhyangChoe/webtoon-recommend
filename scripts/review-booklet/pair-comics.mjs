import { PAIR_READING_SCENES } from '../../src/features/match/config/pairReadingCopy.mjs';

// Review-only proposals. These never change the live compatibility copy or score.
export const PAIR_STORYBOARDS = {
  murim_growth: ['경지 하나만 더 보고 자자.', '아직 수련 중이네.', '드디어 벽을 넘었다!', '우린 기상 시간을 넘었다.'],
  fantasy_growth: ['레벨 1부터 다시라고?', '이 허름한 검, 기억해둬.', '우리 애가 이렇게 컸어…', '보호자 서명은 두 분 다요.'],
  sports_growth: ['이번엔 이기겠지?', '연습하던 그 자세다!', '첫 득점이다!', '뛴 건 쟨데 왜 우리가 목말라?'],
  romance_slow: ['오늘 둘이 이름 불렀어.', '손도 살짝 스쳤어!', '방금 장면만 다시 보자.', '3초짜리 장면에 회의 30분.'],
  ropan_strategy: ['오늘 고백하나?', '잠깐. 좌석 배치부터 봐.', '저 집안은 왜 저쪽이지?', '독자 둘, 인사팀으로 전직.'],
  thriller_reveal: ['범인 알 것 같아.', '그 말 벌써 네 번째야.', '저 엑스트라도 수상한데…', '출연 여섯, 용의자 열둘.'],
  shared_bond: ['혼자 두고 갈 줄 알았냐.', '야, 너도 지금 울어?', '나 안 울어. 하품한 거야.', '휴지 통은 왜 같이 잡는데.'],
  shared_growth: ['처음엔 이것도 못했잖아.', '그때부터 봤다니까.', '드디어 해냈다!', '둘 다 보호자 상담 시작.'],
  shared_slow: ['오늘은 가까워졌네.', '의자 하나 덜 떨어졌어.', '이 날은 기념해야 해.', '당사자들은 아직 초면.'],
  shared_payoff: ['이번에도 참으면 진짜…', '왔다. 드디어 말한다.', '악역 말문이 막혔다!', '대신 우리 말문이 터졌다.'],
  shared_strategy: ['이것까지 계획이었어?', '처음부터 다시 보자.', '저 대사도 증거였네!', '한 화 읽고 감사 보고서 완성.'],
  shared_reveal: ['아까 그 장면이…!', '나도 거기 다시 보는 중.', '이 단서도 연결됐네!', '다음 화: 왜 나만 안 눌러줘?'],
  shared_comedy: ['그 장면 봤어?', '말하지 마. 또 웃겨.', '…', '옆 사람만 웃음 비밀번호 모름.'],
  shared_healing: ['해결된 건 없는데 좋다.', '그냥 옆에 있어줬잖아.', '감상 한마디씩 할까?', '감상회 첫 순서: 같이 침묵.'],
  shared_world: ['세계 규칙이 뭐였지?', '내가 정리한 거 보내줄게.', '이건 여기랑 연결돼.', '가볍게 읽다가 공동 집필 중.'],
  contrast_slow_direct: ['이젠 고백 좀 해라.', '눈 피한 게 고백이야.', '둘이 오늘도 인사만 했네.', '한쪽은 청첩장, 한쪽은 기념일.'],
  contrast_strategy_action: ['일단 문부터 부수자.', '문을 열게 만든 이유가…', '잠깐, 작전부터 쓰자!', '회의록 첫 줄 쓰다 문이 사라짐.'],
  genre_murim: ['이름이 뭐였지?', '그때 그 검 쓰던 사람.', '정체를 잘 숨기네.', '우리가 이름을 몰라서 더 안전.'],
  genre_fantasy: ['스킬 설명 읽었어?', '일단 써봐야 알겠어.', '이세계 입국 완료!', '튜토리얼 닫는 법은 어디 있지?'],
  genre_romance: ['방금 왜 웃었지?', '너도 그 표정 봤지?', '당사자한테 물어보고 싶다.', '한 번 웃고 인터뷰 요청 받음.'],
  genre_ropan: ['그 공작 말고 다른 공작.', '어제 파혼한 쪽?', '황궁 소식은 다 아네.', '직원증만 없는 내부자 둘.'],
  genre_action: ['방금 어떻게 피했지?', '멋있으니까 한 번 더.', '우와! 다시 한 번!', '주인공보다 우리가 더 앞으로.'],
  genre_thriller_horror: ['너 아직 보고 있어?', '응. 너도 안 잤지?', '무서우면 같이 보자.', '이제 둘 다 못 잔다.'],
  genre_drama_daily: ['이 사람도 이해돼.', '저 사람 입장도 들어봐.', '일단 밥부터 먹자.', '인물은 다 먹었고 우린 아직 회의.'],
  genre_comedy: ['어디가 웃긴데?', '설명해줄게. 그러니까…', '아, 내가 먼저 웃겨!', '아 일단 봐봐.'],
  genre_sports: ['한 점만. 제발 한 점.', '너 지금 숨 안 쉬어.', '타임아웃이다!', '선수는 쉬는데 독자는 계속 경기 중.'],
  fallback_co_owned_favorites: ['너도 좋아할 것 같아서.', '나도 이거 보내려 했어.', '추천 두 개 받았다!', '열어보니 같은 한 편.'],
  fallback_all_night_binge_mates: ['딱 세 화만 보고 자자.', '세 화마다 다시 얘기하자.', '다 봤다. 끝!', '해산 표결은 둘 다 반대.'],
  fallback_recommendation_guarantee: ['딱 네 생각나서 보냈어.', '그 말 하니까 궁금하네.', '링크는 한 줄이었는데…', '감상 답장은 논문이 됐다.'],
  fallback_genre_exchange_party: ['내가 이런 것도 볼까?', '입구까지만 같이 가보자.', '구경만 한다고 했지?', '찜 목록만 이삿짐 됐다.'],
  fallback_taste_showdown_rivals: ['여기가 제일 재밌지?', '난 앞 장면이 더 좋던데.', '별점 회의는 끝!', '감상 발표 2부 시작합니다.'],
  fallback_opposite_shelf_guide: ['네 서가엔 이런 것도 있어?', '각자 딱 한 편만 소개하자.', '준비됐어?', '둘 다 발표 자료부터 꺼냄.'],
  fallback_unknown: ['뭐부터 같이 볼까?', '한 편씩 가져와보자.', '감상회 이름은 정했어!', '첫 상영작은 아직 회의 중.'],
};

const PAIR_TITLES = {
  murim_growth:'무협 / 수련과 성장',fantasy_growth:'판타지 / 작은 주인공의 성장',sports_growth:'스포츠 / 연습과 첫 득점',romance_slow:'로맨스 / 느리게 가까워지는 관계',ropan_strategy:'로판 / 사교계의 판 읽기',thriller_reveal:'스릴러 / 용의자 찾기',
  shared_bond:'함께 좋아하는 동료애',shared_growth:'함께 지켜본 성장',shared_slow:'함께 찾는 관계의 변화',shared_payoff:'함께 기다린 반격',shared_strategy:'함께 되짚는 전략',shared_reveal:'함께 찾아낸 반전',shared_comedy:'둘만 아는 웃음 포인트',shared_healing:'말없이 함께 머무는 치유',shared_world:'함께 정리하는 세계관',
  contrast_slow_direct:'느린 관계파와 직진파',contrast_strategy_action:'작전파와 액션파',genre_murim:'무협 / 이름과 별호',genre_fantasy:'판타지 / 낯선 세계 입장',genre_romance:'로맨스 / 표정 하나의 의미',genre_ropan:'로판 / 황궁 소식통',genre_action:'액션 / 멋진 한 컷',genre_thriller_horror:'스릴러·공포 / 서로 생존 확인',genre_drama_daily:'드라마·일상 / 서로 다른 입장',genre_comedy:'코미디 / 설명보다 직접 보기',genre_sports:'스포츠 / 함께 긴장하는 순간',
  fallback_co_owned_favorites:'최애작 공동명의 / 같은 링크',fallback_all_night_binge_mates:'밤샘 정주행 메이트 / 해산 거부',fallback_recommendation_guarantee:'추천 적중 보증수표 / 장문의 감상',fallback_genre_exchange_party:'장르 교환 원정대 / 늘어난 찜 목록',fallback_taste_showdown_rivals:'취향 맞다이 라이벌 / 감상회 2부',fallback_opposite_shelf_guide:'반대편 서가 안내자 / 각자의 발표',fallback_unknown:'비교 정보 부족 / 첫 상영작 찾기',
};
export const PAIR_COMIC_JOBS = Object.entries(PAIR_READING_SCENES).map(([key, copy], index) => {
  const panels = PAIR_STORYBOARDS[key];
  if (panels?.length !== 4) throw Error(`Missing storyboard: ${key}`);
  return { key, label:PAIR_TITLES[key], id: `C${String(index + 1).padStart(3, '0')}`, ...copy, panels, path: `output/pdf/review-assets/pair/${key}.webp` };
});

export function pairComicPrompt(job) {
  return `Use case: illustration-story. Create one original Korean FOUR-PANEL comic for a WebtoonFit compatibility review booklet. REFERENCE IMAGE 1 is ONLY the approved drawing-style and character reference, not the episode to copy. Keep the same tiny white bean creature with two curved hair tufts, dot eyes, tiny w mouth, short round limbs and pale peach cheeks. Its reading buddy is the same bean species with ONE curved tuft, so the TWO main friends are easily distinguishable and remain consistent in all four panels. No gender stereotypes or clothes. Square 2x2 equally sized panels, reading order top left, top right, bottom left, bottom right. Slightly rough BLACK hand-drawn rectangular frames, narrow white gutters, WHITE backgrounds, sparse simple black pen props. ONLY white, black and tiny peach cheek blush. No filled colors, gradients, 3D, realistic hair or anatomy, title, logo, watermark, footer or text outside the four panels.
Original explanation that this comic must evoke: ${job.scene}
Original punchline: ${job.punchline}
Make a warm funny buddy gag from exactly this situation. Use visually varied framing and concrete actions: setup in panel 1, development in panel 2, expectation in panel 3, then a VISIBLE little reversal or absurd consequence in panel 4. Do not merely illustrate two people saying generic explanations. Let the last image carry the joke with deadpan expressions, a surprising prop/reveal or exaggerated mundane aftermath. The two bean buddies must be the protagonists, not two floating avatars beside an infographic. A tiny imagined webtoon protagonist is okay ONLY if this specific explanation requires it, drawn in the same simple bean style. Scene props must make the original situation unambiguous. Do not reuse the reference episode's presentation or plush toys unless this episode actually involves a presentation. No invented UI statistics or chart decorations.
Exact Korean text, one short speech bubble or handwritten caption per panel; no other words. If a supplied line describes the consequence, show it visually and use it as a small handwritten caption, without a narrator lecturing about personality. Text must be clearly readable at mobile size. Panel 1: ${JSON.stringify(job.panels[0])}. Panel 2: ${JSON.stringify(job.panels[1])}. Panel 3: ${JSON.stringify(job.panels[2])}. Panel 4: ${JSON.stringify(job.panels[3])}.
Keep the character design and hand-drawn line weight of the reference. Do not copy its plot or poses. Ensure every panel is distinct and the final beat is a joke, not a summary of the preference. No panel numbers or episode identifiers.`;
}

if (process.argv[1]?.endsWith('/pair-comics.mjs')) console.log(JSON.stringify(PAIR_COMIC_JOBS.map(job => ({ ...job, prompt: pairComicPrompt(job) }))));
