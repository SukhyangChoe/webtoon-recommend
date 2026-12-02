/** Small official site icons. Source URLs are kept for asset maintenance. */
export const PLATFORM_MARKS = {
  naverWebtoon:{src:'/match/platforms/naverWebtoon.ico',source:'https://shared-comic.pstatic.net/favicon/favicon_96x96.ico'},
  naverSeries:{src:'/match/platforms/naverSeries.ico',source:'https://ssl.pstatic.net/static/nstore/series_favicon_152.ico'},
  kakaoPage:{src:'/match/platforms/kakaoPage.ico',source:'https://page.kakao.com/favicon.ico'},
  kakaoWebtoon:{src:'/match/platforms/kakaoWebtoon.png',source:'https://webtoon.kakao.com/ico/icon76_210521.png'},
  lezhin:{src:'/match/platforms/lezhin.ico',source:'https://ccdn.lezhin.com/files/assets/img/favicon.ico'},
  ridi:{src:'/match/platforms/ridi.ico',source:'https://ridibooks.com/favicon.ico'},
  bomtoon:{src:'/match/platforms/bomtoon.ico',source:'https://www.bomtoon.com/favicon.ico'},
  mrblue:{src:'/match/platforms/mrblue.ico',source:'https://www.mrblue.com/favicon.ico'},
  millie:{src:'/match/platforms/millie.png',source:'https://www.millie.co.kr/favicon.ico'},
  webtoon:{src:'/match/platforms/webtoon.ico',source:'https://webtoons-static.pstatic.net/image/favicon/favicon.ico?dt=2017082301'},
};

export function platformMark(platform, officialUrl) {
  let host='';try{host=new URL(officialUrl).hostname.toLowerCase();}catch{}
  const byHost=[['comic.naver.com','naverWebtoon'],['series.naver.com','naverSeries'],['page.kakao.com','kakaoPage'],['webtoon.kakao.com','kakaoWebtoon'],['lezhin.com','lezhin'],['ridibooks.com','ridi'],['bomtoon.com','bomtoon'],['mrblue.com','mrblue'],['millie.co.kr','millie'],['webtoons.com','webtoon']];
  const hostKey=byHost.find(([domain])=>host===domain||host.endsWith('.'+domain))?.[1];
  const byName=[['네이버웹툰','naverWebtoon'],['네이버시리즈','naverSeries'],['카카오페이지','kakaoPage'],['카카오웹툰','kakaoWebtoon'],['레진','lezhin'],['리디','ridi'],['봄툰','bomtoon'],['MrBlue','mrblue'],['밀리','millie'],['LINE WEBTOON','webtoon']];
  const nameKey=byName.find(([name])=>String(platform).startsWith(name))?.[1];
  return PLATFORM_MARKS[hostKey??nameKey]??null;
}
