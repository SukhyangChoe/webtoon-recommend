"""Human review booklet: current personal copy/art + proposed compatibility art.

Run export-data.mjs first. Generated review files stay local under output/pdf.
"""
from pathlib import Path
import json
from io import BytesIO
from html import escape
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
DATA=json.loads((ROOT/'.qa-tmp/review-booklet/review-data.json').read_text())
DEST=ROOT/'output/pdf/webtoonfit-copy-comics-review-20261113.pdf'
DEST.parent.mkdir(parents=True,exist_ok=True)
pdfmetrics.registerFont(TTFont('Body','/System/Library/Fonts/Supplemental/Arial Unicode.ttf'))
pdfmetrics.registerFont(TTFont('Heading',str(ROOT/'public/match/fonts/NanumGothic-Bold.ttf')))
W,H=595.276,841.89
M=38
INK=colors.HexColor('#193640'); TEAL=colors.HexColor('#007c92'); MUTED=colors.HexColor('#6b8792'); LINE=colors.HexColor('#d6e8ee'); PALE=colors.HexColor('#edf8fb')
pdf=canvas.Canvas(str(DEST),pagesize=(W,H),pageCompression=1)
pdf.setTitle('웹툰핏 문구·컷툰 검수본 | 개인 109편 + 궁합 33편')
pdf.setAuthor('WebtoonFit')
page=0
page_index=[]

def text(s,x,y,size=10,font='Body',color=INK):
    pdf.setFillColor(color); pdf.setFont(font,size); pdf.drawString(x,y,s)

def para(s,y,size=10.5,font='Body',color=INK,x=M,width=W-2*M,leading=None):
    style=ParagraphStyle('copy',fontName=font,fontSize=size,leading=leading or size*1.65,textColor=color,wordWrap='CJK',splitLongWords=True)
    p=Paragraph(escape(s).replace('\n','<br/>'),style)
    _,height=p.wrap(width,H); p.drawOn(pdf,x,y-height)
    return y-height

def begin(section,label,bookmark=None):
    global page
    page+=1
    pdf.setFillColor(colors.white);pdf.rect(0,0,W,H,stroke=0,fill=1)
    pdf.setStrokeColor(LINE);pdf.line(M,H-47,W-M,H-47)
    text('WEBTOONFIT  /  문구·컷툰 검수',M,H-33,9,'Heading',TEAL)
    pdf.setFont('Body',9);pdf.setFillColor(MUTED);pdf.drawRightString(W-M,H-33,label)
    text(section,M,24,8.5,color=MUTED)
    pdf.drawRightString(W-M,24,str(page))
    if bookmark:
        pdf.bookmarkPage(bookmark);pdf.addOutlineEntry(label,bookmark,level=0,closed=False)
    return H-76

def finish():pdf.showPage()

def notes(y=143):
    pdf.setStrokeColor(LINE);pdf.line(M,y+10,W-M,y+10)
    text('검수  문구',M,y-7,9,'Heading',TEAL)
    x=M+65
    for label in ['유지','수정','보류']:
        pdf.rect(x,y-10,8,8,stroke=1,fill=0);text(label,x+13,y-9,9);x+=65
    text('그림',x+5,y-7,9,'Heading',TEAL);x+=45
    for label in ['유지','수정']:
        pdf.rect(x,y-10,8,8,stroke=1,fill=0);text(label,x+13,y-9,9);x+=65
    text('어색한 표현 / 웃음 포인트 / 수정 의견',M,y-33,9,color=MUTED)
    pdf.line(M,y-55,W-M,y-55);pdf.line(M,y-78,W-M,y-78)

def picture(path,top,size):
    source=ROOT/path
    if not source.is_file():raise FileNotFoundError(source)
    with Image.open(source) as im:
        if abs(im.width/im.height-1)>.03:raise ValueError(source)
        rgb=im.convert('RGB');rgb.thumbnail((1100,1100),Image.Resampling.LANCZOS)
        encoded=BytesIO();rgb.save(encoded,format='JPEG',quality=89,optimize=True,subsampling=0);encoded.seek(0)
        pdf.drawImage(ImageReader(encoded),(W-size)/2,top-size,size,size)

y=begin('검수 안내','개인 109편 + 궁합 33편', 'intro')
text('내 취향을 닮은 이야기',M,y-32,26,'Heading')
text('문구와 컷툰, 함께 검토하기',M,y-70,20,'Heading',TEAL)
y=para('개인 결과의 현재 문구·이미지 109편과, 궁합 설명서에 연결할 새 컷툰 제안 33편을 모았습니다. PDF 목차 또는 에피소드 ID로 원하는 페이지를 찾고, 그 ID와 수정 의견을 함께 남겨주세요.',y-110,12)
for heading,copy in [
 ('01  개인 결과 / 현재 서비스에 반영된 내용','P001-P109. 제목, 대표 도입문, ‘일상 속에서는’ 원문과 현재 컷툰을 함께 확인합니다. 문구나 그림을 자동 교정하지 않은 검수본입니다.'),
 ('02  궁합 / 검토용 새 제안','C001-C033. 현재 궁합 설명서의 대화·본문·마무리 문구와 새 4컷 제안을 함께 배치했습니다. 개인 컷툰과 같은 캐릭터·그림체로 제작했으며, 궁합 화면에는 아직 적용하지 않았습니다.'),
 ('03  조합형 문구도 함께 검토','개인 설명서의 도입문은 직접 고른 취향에 따라 최대 두 문장이 조합됩니다. 각 에피소드 페이지에는 대표 조건의 예시를 넣었고, 뒤쪽에 전체 도입문·망설이는 요소 문구를 빠짐없이 실었습니다.'),
 ('검수할 때','말이 자연스러운가? 내 취향과 상황이 이어지는가? 그림 속 대사와 본문이 일치하는가? 마지막 컷에 예상이 살짝 뒤집히는 웃음 포인트가 있는가?')]:
    y-=27;text(heading,M,y,12,'Heading',TEAL);y=para(copy,y-10,11)
text('작성 기준  2026.11.13 / 개인 109편 · 궁합 제안 33편',M,65,9,color=MUTED)
finish()

# A clickable, compact index. Real page numbers are computed before writing it.
# Four index pages, two for personal and two for compatibility/copy banks.
personal_start=6
pair_types_start=personal_start+len(DATA['personal'])
pair_start=pair_types_start+2
bank_start=pair_start+len(DATA['pair'])
entries=[(j['id'],f"{j['genreLabel']} / {j['typeLabel']}",personal_start+i,j['id']) for i,j in enumerate(DATA['personal'])]
entries += [(j['id'],j['label'],pair_start+i,j['id']) for i,j in enumerate(DATA['pair'])]
for chunk_index in range(4):
    y=begin('검수 목차',f'에피소드 목차 {chunk_index+1}/4')
    text('에피소드 찾기',M,y-4,18,'Heading');y-=35
    for ident,label,number,target in entries[chunk_index*40:(chunk_index+1)*40]:
        text(ident,M,y,9,'Heading',TEAL);text(label,M+48,y,9)
        pdf.setFillColor(MUTED);pdf.setFont('Body',9);pdf.drawRightString(W-M,y,str(number))
        pdf.linkAbsolute(label,target,Rect=(M,y-4,W-M,y+11),thickness=0)
        y-=17
    finish()

for j in DATA['personal']:
    y=begin('개인 결과 · 현재 서비스',f"{j['id']}  {j['genreLabel']} / {j['typeLabel']}",j['id'])
    page_index.append({'id':j['id'],'key':j['key'],'page':page,'kind':'personal'})
    y=para(j['headline'],y,18,'Heading',leading=25)-8
    y=para(f"{j['archetype']}  |  대표 조건: {', '.join(j['condition']) or '별도 특징 선택 없음'}",y,8.5,color=MUTED)-10
    y=para(j['introduction'],y,10.5)-12
    text('일상 속에서는',M,y,10,'Heading',TEAL);y=para(j['sourceScene'],y-9,10.5)-9
    top=min(y,592)
    size=min(420,top-164)
    if size<350:raise ValueError(f"Copy too long: {j['key']}")
    picture(j['asset'],top,size)
    notes();finish()

y=begin('궁합 결과 · 현재 서비스 문구','궁합 종류 1/2','pair-types')
text('궁합 종류별 도입문',M,y,18,'Heading');y-=24
for i,j in enumerate(DATA['pairTypes'][:3]):
    y-=16;text(j['name'],M,y,14,'Heading',TEAL);y=para(j['intro'],y-14,11)-10
    y=para('공유용 소개: '+j['description'],y,10,color=MUTED)-14
    y=para('검수 메모: __________________________________________________',y,10,color=MUTED)
finish()
y=begin('궁합 결과 · 현재 서비스 문구','궁합 종류 2/2')
text('궁합 종류별 도입문',M,y,18,'Heading');y-=24
for j in DATA['pairTypes'][3:]:
    y-=16;text(j['name'],M,y,14,'Heading',TEAL);y=para(j['intro'],y-14,11)-10
    y=para('공유용 소개: '+j['description'],y,10,color=MUTED)-14
    y=para('검수 메모: __________________________________________________',y,10,color=MUTED)
y=para('비교 정보 부족 시 도입문: '+DATA['pairIntros']['unknown'],y-22,10,color=MUTED)
finish()

for j in DATA['pair']:
    y=begin('궁합 컷툰 · 검토용 제안 / 화면 미적용',f"{j['id']}  {j['label']}",j['id'])
    page_index.append({'id':j['id'],'key':j['key'],'page':page,'kind':'pair-proposal'})
    y=para('현재 궁합 설명서',y,16,'Heading')-8
    y=para('대화: '+ ' / '.join('“'+s+'”' for s in j['dialogue']),y,10.5)-7
    y=para(j['scene'],y,10.5)-7
    y=para('마무리: '+j['punchline'],y,10.5,'Heading',TEAL)-8
    top=min(y,592);size=min(420,top-164)
    if size<350:raise ValueError(f"Pair copy too long: {j['key']}")
    picture(j['path'],top,size);notes();finish()

for name,key in [('개인 도입문 전체','featureCopy'),('망설이는 요소 문구 전체','boundaryCopy')]:
    rows=DATA[key]
    for start in range(0,len(rows),8):
        y=begin('조합형 문구 원문',f'{name} {start//8+1}')
        text(name,M,y,18,'Heading');y-=30
        if key=='boundaryCopy':y=para('현재 결과 화면에서는 별도 문단으로 노출하지 않는 문구입니다. 설명서 선택의 맥락 검토를 위해 함께 수록합니다.',y,9,color=MUTED)-12
        for row in rows[start:start+8]:
            text(row['label'],M,y,10.5,'Heading',TEAL);y=para(row['copy'],y-10,10.5)-20
        finish()

y=begin('화면 검토 · 접근성 의견','오늘의 취향작 진입 방식','access')
text('가로선만 두기보다, 기능 이름을 보이게',M,y,19,'Heading');y-=35
y=para('추천안: 기존 작품 검색 플로팅 영역을 ‘오늘의 취향작 / 검색’ 두 동작으로 묶는 작은 도크로 확장합니다. 새로운 전체 폭 바를 추가하지 않고, 쓰던 위치에서 한 번 눌러 팝업을 열 수 있게 합니다.',y,11)-18
text('표시 범위',M,y,12,'Heading',TEAL);y=para('취향 테스트를 마친 내 결과·궁합·관계도·작품 상세에서 표시합니다. 홈, 테스트 중, 키보드 입력 중, 다른 팝업을 연 동안에는 숨깁니다. 추천작 관리에서는 검색·편집 흐름을 방해하지 않도록 숨기는 쪽을 권합니다.',y-12,10.5)-20
pdf.setFillColor(PALE);dock_x=W-M-300;pdf.roundRect(dock_x,y-70,300,58,18,stroke=0,fill=1)
pdf.setFillColor(TEAL);p=pdf.beginPath();p.moveTo(dock_x+22,y-34);p.lineTo(dock_x+26,y-42);p.lineTo(dock_x+22,y-50);p.lineTo(dock_x+18,y-42);p.close();pdf.drawPath(p,fill=1,stroke=0)
text('오늘의 취향작',dock_x+38,y-44,13,'Heading',TEAL)
text('|',dock_x+183,y-44,14,color=MUTED);text('작품 검색',dock_x+205,y-44,12,'Heading')
y-=98
for title,copy in [
 ('Spotify에서 참고할 점','메뉴 바 위의 Now Playing은 펼칠 대상을 이름과 상태로 보여줍니다. 웹툰핏도 손잡이만 두기보다 ‘오늘의 취향작’이라는 이름이 있어야 기능을 발견하기 쉽습니다. 음악은 연속 재생 상태가 있으므로, 항상 재생 중인 바를 그대로 복제할 필요는 없습니다.'),
 ('Apple Books에서 참고할 점','Home과 Library를 읽기 흐름의 고정 목적지로 둡니다. 장기적으로 추천 탐색의 비중이 커지면 ‘발견 / 내 취향 / 관계도’ 같은 주 내비게이션 구조를 먼저 정리하고 ‘발견’ 안에 오늘의 취향작을 두는 방향이 적합합니다.'),
 ('Pinterest에서 참고할 점','저장한 콘텐츠는 일관된 Saved 목적지에서 찾습니다. 웹툰핏도 현재 페이지에 따라 진입 위치와 이름이 바뀌기보다, 같은 작은 도크 또는 같은 내비게이션 항목에서 접근하도록 유지하는 편이 좋습니다.')]:
    text(title,M,y,11,'Heading',TEAL);y=para(copy,y-10,10)-18
text('레퍼런스 (공식 안내)',M,y,10,'Heading',TEAL);y-=17
for label,url in [('Spotify Now Playing','https://support.spotify.com/rw/article/now-playing/'),('Apple Books','https://www.apple.com/apple-books/'),('Pinterest Saved','https://help.pinterest.com/en/article/organize-your-boards')]:
    y=para(label+'  '+url,y,8.5,color=MUTED)-6
finish()

pdf.save()
index_path=ROOT/'.qa-tmp/review-booklet/page-index.json'
index_path.write_text(json.dumps({'pages':page,'episodes':page_index},ensure_ascii=False,indent=2))
print(json.dumps({'path':str(DEST),'pages':page,'personal':len(DATA['personal']),'pair':len(DATA['pair']),'bytes':DEST.stat().st_size},ensure_ascii=False))
