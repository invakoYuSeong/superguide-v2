# 캐릭터 3D 모델 (모양만, 크기 비교용)

superguide 편지 `20261130_1706_캐릭터_3D모델_헬다이버_SEAF.md` 로 만든 사이트용 캐릭터 모델. 게임 빌드 26568081(filediver 가 읽은 판 `release/01.007.203`). 적 모델(`..\적_모델\`)과 같은 형식(Draco glb, 위치와 법선만).
직접 고치지 말고 `도구\character_models.py` 로 다시 만든다. 원본(텍스처, 뼈, 애니메이션 포함, 헬다이버 376 MB) 파일은 빌드PC `작업공간\캐릭터3D모델_20261130\` 에만 둔다(저장소에 안 넣음).

## 파일
| 파일 | unit | 삼각형(재질별) | glb 크기 | 원본 보이는 삼각형 | 자세 |
|---|---|---|---|---|---|
| `avatar_helldiver.glb` | `content/fac_helldivers/cha_avatar/avatar_helldiver` + 무기 `content/fac_helldivers/equipment/primary_weapons/assault_rifle/assault_rifle` | 5,000(armor 3,789, cape 222, weapon 989) | 36,880 B | armor 41,165, cape 1,755, weapon 12,627 | 서서 소총을 가슴 앞에 든 자세 |
| `cha_battlefront_seaf.glb` | `content/fac_super_earth/cha_seaf/cha_battlefront_seaf` | 5,000(body) | 30,592 B | body 27,339(보이는 조각 8: 몸통 2, 두 팔, 두 다리, 손전등, `0x89bb0f3f`) | 서서 두 손을 허리 앞에 모은 대기 자세(무기 없음) |

`<이름>_info.json`(1~2 KB) 은 같은 이름 glb 의 자세, 높이, 크기, 무기 붙인 결과.

## 무엇이 들었나
- 게임이 기본으로 보이는 조각만(손상, gib 조각, SEAF 특기병/의무병/지휘관 마스크와 바이저는 기본 숨김이라 뺌). 가장 자세한 LOD(LOD0) 에서 줄임. 텍스처, UV, 뼈, 애니메이션 없음. 정점 속성은 POSITION, NORMAL 만.
- **헬다이버 몸 메시(`g_body`)에 기본 갑옷과 헬멧이 이미 들어 있다**(재질 이름 `armor`). 망토는 `g_cape_standard_display`(재질 `cape`). 갑옷 세트별 모양(다른 갑옷, 헬멧)은 따로 된 unit 이 아니라 이 모델에는 없다.
- 무기(재질 `weapon`): AR-23 리버레이터의 **몸통(receiver) unit 만**. 탄창, 조준경, 총구 같은 부착물은 따로 된 unit 이라 넣지 않았다. 오른손 부착 뼈 `attach_hand_r` 에 붙임: 무기의 손 자리 뼈(IK_right, IK_left)가 몸의 r_hand, l_hand 와 3.6 cm, 4.5 cm 안(다른 후보 `attach_weapon` 은 46~60 cm 떨어져 안 씀).
- SEAF 는 무기를 넣지 않았다: SEAF 병사가 드는 무기 unit 을 이름이 풀린 파일 목록에서 찾지 못함. 손은 무기를 쥔 모양 그대로.
- 압축: `KHR_draco_mesh_compression`(필수 확장). three.js 는 `GLTFLoader` 에 `DRACOLoader` 를 달아야 열린다(적 모델과 같음).
- 재질 색은 미리보기용(갑옷 회색, 망토 노랑, 무기 진회색, SEAF 초록빛 회색). 사이트에서 한 가지로 칠해도 된다. 재질 이름으로 나눠 칠하려면:
  ```js
  gltf.scene.traverse(o => { if (o.isMesh) parts[o.material.name] = o; });  // armor, cape, weapon / body
  ```

## 자세
- 바인드 포즈는 T 자세(손 x ±0.75 m)라 쓰지 않고, 게임 애니메이션 한 프레임으로 뼈를 굽혀(선형 스키닝) 뽑았다.
- 헬다이버: 애니메이션 `0x2f665ea6f2c6e5eb`(이름 없는 해시) 0 프레임. 상태 머신(`avatar_helldiver.state_machine`) 층 2 상태 69 는 무기 쥔 자세 15 개를 변수 14 `weapon_selected` 로 고르는 Blend 이고, 이것은 그 변수의 기본값 10 에 맞는 칸. 1 프레임짜리 자세라 다리는 곧게 선 바인드 그대로, 윗몸만 무기를 든 모양.
- SEAF: 애니메이션 `0x1089ed24ee35a6eb` 0 프레임. 상태 머신 층 0 기본 상태(대기 4 개 중 첫째, 5.25 초 반복). 무기를 낮게 든 대기 자세.

## 높이, 크기 (m, glTF 좌표)
| | 헬다이버 | SEAF |
|---|---|---|
| `head_tip` 관절, 바인드 | **1.8710**(시트 `시스템.json` `헬다이버_조작.관절_높이_m.head_tip` 1.871 과 같음) | 1.8775 |
| `head_tip` 관절, 이 자세 | 1.8677 | 1.8357 |
| 메시 꼭대기(헬멧 끝), 이 자세 | 1.8812 | 1.8362 |
| x(좌우) | -0.311 ~ 0.496 | -0.319 ~ 0.389 |
| z(앞 -, 뒤 +) | -0.546(총구) ~ 0.399(망토) | -0.364 ~ 0.179 |
| 바닥 y | -0.023 | -0.005 |

- 시트의 1.871 은 메시 꼭대기가 아니라 `head_tip` 관절 높이. 메시 꼭대기는 이 관절보다 약 1.3 cm 위(헬멧).
- 앞 방향 확인: 헬다이버 무기 정점 평균 z -0.32, 망토 +0.22.

## 좌표
- glTF 표준: Y 위, 앞 -Z, 단위 m, 유닛 원점(발 밑 땅). 적 모델과 같다. 시트(Z 위, 앞 +Y)로는 시트(x, y, z) = glTF(x, -z, y).

## 만든 방법
1. filediver CLI 0.7.66 로 unit 을 glb 로(`--model-enable-animations`, 헬다이버 애니메이션 3180 개, SEAF 557 개). 애니메이션 이름은 해시라 `--animation-format json` 으로 뽑은 상태 머신의 상태 이름, Blend 변수로 골랐다.
2. 고른 애니메이션 0 프레임의 노드 값으로 뼈 월드 행렬을 만들고, 기본으로 보이는 조각을 선형 스키닝(정점마다 뼈 가중치로 섞은 행렬)으로 굽힘. 법선도 같은 행렬로.
3. 무기 unit 은 `몸의 뼈 월드 행렬 x 무기 StingrayEntityRoot 역행렬` 로 옮김(두 glb 모두 Z 위 -> Y 위 회전이 루트에 있음).
4. 재질마다 primitive 로 써서 Blender 4.5 Decimate(collapse, 전체 5000 면 비율)로 줄이고 Draco(압축 6, 위치 14 비트, 법선 10 비트, 적 모델과 같은 설정)로 내보낸 뒤 다시 불러 재질별 삼각형을 셈.
