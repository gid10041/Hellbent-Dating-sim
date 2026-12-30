# 인수인계 (새 채팅용)

## 작업 규칙 (사용자 요청)
- 답변은 한국어, 간결하게.
- 코드 전에 설계를 정리하고 사용자 확인을 받는다. 설계가 바뀌면 DESIGN.md를 먼저 갱신한다.
- 기능은 단위별로 나눈다. 기능을 넣을 때 테스트를 같이 추가하고, 전체 테스트 통과 후 전달한다.
- 전달은 바뀐 파일만 zip으로 묶고 CHANGES.txt를 함께 준다. 전체 zip은 사용자가 요청할 때만.
- zip은 채팅창에 파일 카드로 보낸다 (present_files).
- 브라우저 확인은 사용자가 한다. 오류는 콘솔 문구를 받는다.
- 설정값은 js/config.js에 둔다. 상태 변경은 State.update로만 한다.
- 테스트: 프로젝트 루트에서 `node tests/run_all.js` (가짜 DOM + vm, 브라우저 불필요). 현재 36개 파일, 검사 1216개 통과.
- 작업 시작 전에 zip을 풀고 테스트가 통과하는지 먼저 확인한다.

## 프로젝트 개요
- 웹 미연시 "두근두근 헬벤트". 순수 HTML/CSS/JS, 빌드 도구 없음. index.html의 스크립트 순서가 중요하다 (모듈은 window.Game에 붙는다).
- AI 대화: Claude는 사용자 API 키로 브라우저에서 직접 호출, GPT-6 Luna는 중계기 경유.
- 기준 문서: DESIGN.md (설계, 장 번호로 참조). 이 파일은 현재 상태 요약이다.
- 세이브: localStorage 자동저장 1칸 + 수동 10칸. version 5 (새 필드는 기본값 보정으로 처리: state.normalize).

## 완료된 단계
- 0~6: 기준선, 난입 제거, 시간대·대화, 장소·출현, 홈 지도, 장소 화면, 대화 화면 (DESIGN.md 1~15장).
- 7 돈·아이템·채집 (DESIGN.md 4, 21~24장)
  - 7-1: 돈과 아이템 기반 (economy.js). 돈은 맵·장소 화면 헤더 왼쪽 끝.
  - 7-0: 행동은 장소당 하나. 사물을 누르면 같은 배경 위 패널 (16장, 장면 패널 = ScenePanel, 화면 팝업 = Popup).
  - 7-2 풀 수색 (gather.js, gather_view.js): 무리형 반짝임 9개, 빛 원 끌기, 2초 꾹 누르기 확대 (장면 전체를 같은 비율로), 좌우 화살표 슬라이드, 튜토리얼 (다시 보지 않기 = prefs.gatherTutorialHidden). 반짝임은 확대한 상태에서만 보이고, 누르는 순간 수집.
  - 7-3 낚시 (fishing.js, fishing_view.js): 화면 전체가 호수 배경, 아래쪽 타이밍 바와 캐치! 버튼이 떠 있음. 정확/보통/놓침. 3번 던지기 (제안값). 성공 문구 "잡았다!", 금빛 물고기 "월척이다!" + 빵빠레. 층 순서: 빵빠레 < 빛 < 물고기 < 물방울 < 글자.
  - 7-4 거래 (trade.js, trade_view.js): 상점가 구매·판매, 옷가게 구매 (옷 없음), 바 사기만 (술 없음). 창 제목은 장소 이름. 보유 돈 표시 없음. 품목은 2열 카드 (이름, 가격/소유, 이미지, 알약 버튼). 이미지 경로는 config.itemArt. 거래는 행동 횟수를 쓰지 않는다.
- 공통 설계 (7단계 이전 작업): 테마 (css/theme-dell96.css, config.theme 'clay' 기본), 글꼴 (css/fonts.css: 넥슨 Lv.2 고딕 전체, 와일드각체 제목, ImcreSoojin 호감도), 호감도 변화 숫자 (흰 글씨 검은 테두리, 원래 애니메이션), 발언권 (focus.js: 호명 → 대화 상대 유지 → 연속 발언 상한 4턴 연성 / 5턴 경성).

## 주요 설계 결정 (세부는 DESIGN.md)
- 호감도: 시작 30, 0~100. 대화 한 번에 상승 최대 +5, 하락 최대 -10. 상승은 확률 반영.
- 시간대: 장소는 항상 열려 있다 (피겔 가 제외, 파시아 호감도 50 이상).
- 인원 확률표, 파시아 형태 (천악계 kid, 림보 base, 천상계 agent). 파일 규칙은 DESIGN.md 15.4와 26.1.
- 대리인 SD는 neutral과 walk만 있고, 걷기는 좌우로만 움직인다 (위아래 뛰기 없음, 26.1).
- 돈 시작값 0. 구매가 = 판매가 × 1.5 (소수점 버림). 판매는 1개씩.
- 풀 수색 튜토리얼 문구: 1. 밝은 곳을 찾아보자 / 2. 꾹 눌러보자 / 3. 반짝이를 클릭해서 수집!

## 남은 단계 (순서)
8. 청소 (DESIGN.md 26장 확정, 26.6 참고)
   - 8-1 청소 로직: 완료 (js/cleaning.js, tests/test_25_cleaning.js). 돈 반영은 8-2.
   - 8-4 풀 수색 화살표: 완료 (slideSpeed 200px/초).
   - 8-2 청소 대사·조건·튜토리얼: 구현 완료 (js/clean_script.js, js/clean_flow.js, js/clean_view.js, css/clean.css, tests/test_26_clean_flow.js). 브라우저 확인 전.
   - 남은 것: 대리인 SD 규칙 (26.1), 먼지·그림 파일 연결, 화면 실제 확인.
   - 큰 저택 (듀크 동생 사물): 보수 50~80. 제안: 25초, 먼지 20개, 두꺼운 먼지 15%.
   - 피겔 가 (프리뭄 사물): 보수 80~120. 입장 조건 파시아 호감도 50 이상. 더 어렵게. 제안: 20초, 먼지 28개, 두꺼운 먼지 40%.
   - 일반 먼지는 탭 한 번. 두꺼운 먼지는 문질러서 2~3번 (먼지마다 무작위) 닳아야 없어진다.
   - 보수 = 범위 안 무작위 × (0.5 + 털어낸 비율), 10 단위.
   - 단위: 8-1 로직, 8-2 장소 연결, 8-3 화면·튜토리얼·그림 경로, 8-4 풀 수색 화살표 속도 조정.
   - 8-4 대기 항목: 풀 수색 화살표 슬라이드가 느리다는 피드백. config.minigames.gather.slideSpeed (현재 140px/초)를 8단계와 함께 올린다. 값은 사용자 확인.
9. 고정 이벤트: 느낌표, 컷씬, 조건 기록, 조연 루이스 (큰 초상화만, sd 없음).
10. 테르티우스: 해금, 폭력·비네팅·시간 스킵, 프리뭄·세콘도 (피겔 가 조연, 큰 초상화만), day 15·22·30, 골목길 출현.
11. 선물: 선물함, 선호 반응, 술버릇.
12. 옷과 상점: 옷가게 구매, 입히기, 의상별 이미지. (옷 목록이 생기면 config.shops.clothes_shop.buy에 추가)
13. 애착과 약속: 대화 내용에 따른 출현 변화.
14. 엔딩: 호감도 100 도달, 연출, 이어하기 방식.

## 대기 중인 것
- 사용자가 직접 수정해 둔 값 (덮어쓰지 말 것): config.cast.desktop.heightRatio = 0.9, css/chat.css --dialog-h = clamp(120px, 12cqw, 160px).
- 그림 파일 (사용자가 그려서 넣을 예정, 경로만 정해져 있음):
  - 풀 수색: minigame/gather/field.png, field_zoom.png, sparkle_grass.png, sparkle_flower.png, sparkle_silver_grass.png, sparkle_four_leaf_grass.png
  - 낚시: minigame/fishing/lake.png, fish.png, fish_rare.png
  - 거래 품목: item/{id}.png (grass, silver_grass, four_leaf_grass, flower, fish, rare_fish)
  - 청소 (8단계에서 경로 확정): minigame/cleaning/dust.png, dust_thick.png
- 장소 배경 bg/{장소 id}_{day|night}_{desktop|mobile}_{sky|floor}.png, SD 걷기 sd/*_sd_walk.png: 아직 없음.
- 대리인 SD 파일 (neutral, walk) 아직 없음: sd/d_agent_sd_neutral.png, sd/d_agent_sd_walk.png.
- 맵 그림 정리: map/heaven.png, map/hell.png는 옛 파일 (연결되지 않음). 새 규칙은 heaven_day/night, hell_day/night, 림보는 map/limbo.png.
- 글꼴 파일: fonts/NEXON-Lv2-Gothic.woff2 또는 .ttf (넥슨 Lv.2 고딕)는 아직 없을 수 있음. 나머지 글꼴 파일은 fonts/ 폴더에 있다.
- 모바일 실기기 확인 대기: 상단 바, 풀 수색 빛 끌기, 낚시 화면, 거래 카드, 튜토리얼 창.
- 실기기 확인 대기 (이전 단계): 대화 흐름, 다음 날 흐름, 기록, 세이브, 맵 전체.
- 디버그 기능 (테스트 후 삭제): js/debug.js, tests/test_r_debug.js, index.html의 [임시 디버그] 스크립트 줄, js/chat.js의 [임시 디버그] 한 줄. 사용법: 대화 입력창에 `/호감 레이시 70`.
- 종족이 호감도 시작값과 프롬프트 외 게임 규칙에 주는 영향: 보류 (DESIGN.md 14.4).
- 세이브 정책: version 5 유지 + 기본값 보정. version을 올릴지 확정 필요.
- 선호 아이템, 엔딩, 도서관 글귀: 비어 있다. 9/11/12/14 단계 전에 채운다.
- 옷가게 판매 여부 (지금은 구매만), 바와 옷가게 품목 (config.shops).
- 낚시 시도 횟수 3번 (제안값, config.minigames.fish.attempts).

## 새 채팅 첫 작업
1. 첨부된 전체 프로젝트 zip을 풀고 `node tests/run_all.js`로 통과를 확인한다.
2. 8단계 (청소) 설계를 DESIGN.md 26장 기준으로 확인받고, 8-1부터 진행한다.
