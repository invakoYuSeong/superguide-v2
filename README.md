# HD2 필드 가이드 v2

헬다이버즈 2 비공식 팬 가이드입니다. 한국어와 영어로 장비 획득처와 수치를 비교하고, 적 대응과 시설 철거에 필요한 장비를 찾아볼 수 있습니다.

**[사이트 열기](https://modocracy.github.io/superguide-v2/)** · **[English](https://modocracy.github.io/superguide-v2/?lang=en)** · [2026년 12월 13일 전체 점검과 남은 과제](docs/maintenance-audit-2026-12-13.md)

> An unofficial Helldivers 2 field guide for gear, Warbonds, enemy encounters, demolition and loadout planning. Choose **언어** in the header or open the English link above.

## 화면별 기능

| 화면 | 확인할 수 있는 내용 |
| --- | --- |
| 스토어 | 전쟁 채권 28종의 해금 조건과 보상 638칸, 슈퍼 스토어 27쪽의 상품 118개. 출시 예정 채권도 집계에 포함하지만 최신 출시 배너에서는 제외합니다. |
| 스트라타젬 | 122종의 분류와 호출 정보, 함선 모듈 적용 전후의 차이, 탈것 부위와 장비 비교. 한 번에 3개까지 비교합니다. |
| 장비 | 개인 장비 111종, 부착물, 방어구 117종과 패시브 33종, 부스터 23종. 로드아웃 점검에서 진영별 대응을 확인하고 조합을 무작위로 뽑거나 저장할 수 있습니다. |
| 적 대응 | 적 90종의 부위 표, 사진·모델, 공격 정보, 장비별 예상 횟수와 계산 과정. 계산을 지원하지 않는 경우에는 이유를 표시합니다. |
| 철거 | 시설 39곳을 기준으로 장비를 찾거나 장비가 대응할 수 있는 시설을 확인합니다. 전초기지 탭에는 최상급 둥지와 요새 지도 9종이 있습니다. |
| 팩션 추천 | 세 진영과 변종별 안내 18개에서 주요 적과 장비를 확인합니다. 전술 문서의 횟수와 부위별 계산 결과를 구분합니다. |
| 행성 | 환경 조건, 작전 제한과 이벤트, 환경 위험 20종, 생물군계 28종, 플레이 가능 행성 260곳과 상태 이상 7종을 살펴봅니다. |

## 검색과 공유

- `/` 또는 `Ctrl+K`로 통합 검색을 엽니다. 먼저 이름으로 찾고, 결과가 없으면 본문까지 검색합니다. 초성 검색과 글자 순서를 섞은 검색도 지원합니다.
- 상세 주소가 있는 항목은 주소를 복사해 공유할 수 있습니다. 로드아웃은 방어구만 선택해도 저장하거나 공유할 수 있습니다. 저장 목록과 화면 설정은 사용 중인 브라우저에 보관합니다.
- 머리글의 **언어** 또는 **Language** 버튼으로 언어를 바꿉니다. 영어 링크는 주소에 `?lang=en`이 붙습니다. 화면 밝기도 머리글에서 바꿀 수 있습니다.

## 자료와 계산 기준

[Helldivers Wiki](https://helldivers.wiki.gg/)와 게임 자료를 대조해 갱신합니다. 패치가 실시간으로 반영되지는 않습니다. 한국어 이름은 게임 공식 문장표를 우선합니다. 수치는 최고 난이도 10을 우선하며, 선택한 거리·부위·명중 조건에 따라 계산 결과가 달라집니다. 수치나 근거가 부족할 때는 ‘미확인’ 또는 ‘계산 보류’로 표시합니다.

[전체 점검 보고서](docs/maintenance-audit-2026-12-13.md)에서 수정 사항과 보류 이유를 확인할 수 있습니다. [한영 항목별 점검표](docs/guide-items-2026-12-13.csv), [위키 판본 대조표](docs/wiki-items-2026-12-13.csv)와 [전쟁 채권 보상표](docs/warbond-items-2026-12-13.csv)는 항목별로 검색할 수 있습니다.

## 로컬 실행과 검사

Node.js 20 이상에서 별도 설치 없이 실행됩니다. Windows PowerShell에서는 `npm` 대신 `npm.cmd`를 사용하세요.

```sh
npm start
```

[로컬 미리보기](http://127.0.0.1:4173/)에서 확인할 수 있습니다. 데이터나 코드를 수정한 뒤에는 다음 검사를 실행합니다.

```sh
npm run check
node scripts/check-weapons.mjs
node scripts/version-assets.mjs --dry-run
```

- [무기 DB와 생성 방법](db/README.md) · [게임 자료 관리](db/GAME_DATA.md) · [표시·계산 기준과 갱신 순서](docs/guide-decisions.md) · [프로젝트 현황](HANDOFF.md)
- `dist/data/`의 한국어 표시 문구를 바꾸면 `dist/i18n/en/`의 영어 사전이나 원본의 짝이 되는 영어 문구도 함께 수정합니다. 이름·본문·그림 경로를 바꾼 뒤에는 `node scripts/build-search-data.mjs`로 검색 자료를 갱신합니다.
- 위키에서 가져온 그림과 아이콘은 Helldivers Wiki 기여자들의 작업입니다. [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)에 따라 일부는 WebP로 변환·축소했으며 원본 링크를 기록합니다. 게임에서 가져온 이름과 그림의 권리는 각 권리자에게 있습니다.

Arrowhead Game Studios, Sony Interactive Entertainment와 관계없는 팬 사이트입니다.
