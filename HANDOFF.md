# 인수인계

2026-12-14 · Codex · [초안 PR #35](https://github.com/modocracy/superguide-v2/pull/35) · `codex/warbond-count-reload-review`. 사용자 요청에 따라 병합하지 않는다.

## 끝난 일

- 크러셔의 장갑 설명에서 관통만으로 파괴 발수를 단정한 문장을 한영 모두 삭제했다. 헬멧 체력 300과 장갑 4, 파괴 후 노출되는 머리와 나머지 부위의 장갑 1을 안내한다. 계산식과 부위 수치는 그대로다.
- README 스토어의 전쟁 채권 보상 수를 638칸으로 고쳤다. 출시 27종 619칸과 사막 군단병 19칸을 합친 값이다. `scripts/test-warbonds.mjs`에서 페이지별 보상으로 각 채권의 합과 README를 검사한다. 12월 13일 점검표는 당시 기록을 유지한다.
- [기존 재장전 표시 기준](docs/guide-decisions.md)에 따라 세 값은 유지한다. `scripts/test-attachments.mjs`에서 장비 상세의 빈 탄창과 전술 재장전을 한영 모두 확인한다.
- 리버레이터 카빈 전술 1.6초는 [기본 확장 탄창](https://helldivers.wiki.gg/wiki/Extended_Magazine?oldid=142118)과 같다. [레프리맨드](https://helldivers.wiki.gg/wiki/SMG-32_Reprimand?oldid=141941)는 빈 탄창이 원문에 3.5초와 3.55초로 중복되고 화면에는 3.55초가 나온다. [미스트](https://helldivers.wiki.gg/wiki/P-44_Mist?oldid=143771) 전술은 1.35초다. 사이트의 3.5초와 1.5초는 종전 동작 종료 기준이다.

## 남은 일

- [8.0.0](https://store.steampowered.com/news/app/553850/view/1851095567590636)과 [8.0.1](https://store.steampowered.com/news/app/553850/view/1851729137114402) 공지에 세 시간의 변경은 명시되지 않았다. 레프리맨드와 미스트는 현행 빌드에서 같은 조건의 동작 종료 시간이 확보되면 다시 비교한다.
- 위키·게임 시트가 다른 임무 장비 5개의 재사용 대기시간과 통신 릴레이 코드는 미확인이다. 기준을 확인하기 전에는 덮어쓰지 않는다. LAS-17과 방어막 파쇄기 등 보류 사유는 [점검 보고서](docs/maintenance-audit-2026-12-13.md)에 있다.
- 사막 군단병은 12월 15일 출시 후 19칸의 배치·가격과 한국어 이름 3개를 확인한다.
- [게임 시트 대조표](db/source/game_sheets/diff.md)의 부위 45행은 모델 이름과 실제 피해 부위 연결을 재확인한다.
- '발사 후 대기'(멈춘 뒤 식기 시작까지)는 라스건 0.5초만 있다. 나머지 무기는 HD2 빌드PC에 요청했다(게임 자료에 칸이 없음). 값이 오면 `personal-display.mjs` `COOL_DELAY`에 넣는다.
- 하이브월드 게이트는 게임 이름이 없어 사용자가 지은 이름이다.
- 철거 그림·적 그림 스크립트(`structure-renders.py`, `enemy-render-portraits.py`)는 대상 전부를 다시 만든다. 요청받은 것만 남기고 나머지는 되돌린다(인지 분열기 배터리 썸네일이 매번 바뀐다).

## 사용자가 정한 것

- [기능별 결정과 자료 갱신](docs/guide-decisions.md)을 따른다. 난이도 10과 게임 공식 한국어가 기준이다. 사이트와 PR에는 값의 출처·측정 수단·정확도를 쓰지 않는다. PR 본문은 변경 전후와 영향 범위를 자세히 적는다.
- 채권 칭호 SVG 18개는 사용자 요청대로 그대로 두고 커밋에서 제외한다. 검증을 마친 관련 변경만 커밋하고 원격 반영과 배포는 명시 요청이 있을 때만 한다.
