# 문구·컷툰 검수본

- 현재 개인 결과: 109개 에피소드. 기존 원문과 현재 서비스 이미지를 그대로 수록합니다.
- 궁합 검토안: 33개 에피소드. 기존 설명서 원문과 같은 그림체로 새로 만든 4컷 제안을 함께 수록합니다. 궁합 화면에는 아직 연결하지 않았습니다.
- PDF: `output/pdf/webtoonfit-copy-comics-review-20261113.pdf`
- 궁합 이미지: `output/pdf/review-assets/pair/*.webp`
- 궁합 대사 및 전체 생성 프롬프트: `node scripts/review-booklet/pair-comics.mjs`

이미지는 내장 ImageGen으로 에피소드별로 제작했습니다. 공통 캐릭터·그림체 참조는 `public/match/reader-comics/v1/murim-growth-v2.webp`입니다. 검수 PDF와 새 궁합 이미지 원본은 로컬 검토 자료이며 Git·Vercel 업로드 대상에서 제외합니다.

PDF 재생성:

```sh
node scripts/review-booklet/export-data.mjs
python3 scripts/review-booklet/create-pdf.py
```

Python에 reportlab과 Pillow가 필요합니다. 현재 서체는 macOS의 Arial Unicode와 저장소의 Nanum Gothic Bold를 사용합니다. 개인 도입문은 사용자 선택에 따라 조합되므로 에피소드 페이지에는 대표 예시를, 부록에는 전체 조합용 원문을 싣습니다. 피드백에는 P001-P109 또는 C001-C033 번호를 함께 남기면 됩니다.
