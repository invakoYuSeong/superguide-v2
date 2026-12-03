# 캐릭터 3D 모델 (색 텍스처, 크기 비교용)

superguide 편지 `20261130_1706_캐릭터_3D모델_헬다이버_SEAF.md` 로 만든 사이트용 캐릭터 모델. 게임 빌드 26568081(filediver 가 읽은 판 `release/01.007.203`). 적 모델(`..\적_모델\`)과 같은 형식(Draco glb, 위치, 법선, UV, 색 텍스처 1 장).
glb 와 `<이름>_info.json` 은 직접 고치지 말고 `도구\model_color.py` 로 다시 만든다(헬다이버는 갑옷 조각으로, SEAF 는 직군별 가시성 마스크와 기본 장비로). 이 README 는 도구가 만들지 않으므로 다시 만든 뒤 손으로 맞춘다(마지막 대조 2026-12-02 분석PC, glb 12 개와 512 판 12 개). 원본(텍스처, 뼈, 애니메이션 포함, 헬다이버 376 MB)은 빌드PC `작업공간\캐릭터3D모델_20261130\`, 고화질판(4096 px)은 `작업공간\고화질모델_20261130\glb\캐릭터\`(둘 다 저장소에 안 넣음, 고화질판은 `도구\local_sync.py` 로 분석PC 에).

## 파일
| 파일 | 무엇 | 삼각형(재질별) | glb 크기 | 원본 보이는 삼각형 | 자세 |
|---|---|---|---|---|---|
| `avatar_helldiver.glb` | 기본 헬다이버: `content/fac_helldivers/cha_avatar/avatar_helldiver` 뼈에 B-01 Tactical 갑옷(키트 `61b31723`, 헬멧 `261c4a52`) + 망토 Foesmasher(`4657cfb3`, `medium_cape`, 2026-12-02 사용자 지정, 옛 값 Unblemished Allegiance `a5a700cb`) + 무기 `content/fac_helldivers/equipment/primary_weapons/assault_rifle/assault_rifle` | 19,999(armor 13,195, cape 987, weapon 5,817) | 357,264 B | armor 50,612, cape 6,518, weapon 12,627 | 서서 소총을 가슴 앞에 든 자세 |
| `avatar_helldiver_b27.glb` | 갑옷만 B-27 Fortified Commando(키트 `d2c578e1`, `d11da85b`), 망토는 기본 헬다이버와 같은 Foesmasher(`4657cfb3`, 12-02 다시 구움), 무기는 기본 헬다이버와 같음 | 5,000(armor 3,702, cape 234, weapon 1,064) | 236,160 B | armor 41,913, cape 6,518, weapon 12,627 | 기본 헬다이버와 같음 |
| `avatar_helldiver_sc30.glb` | 갑옷만 SC-30 Trailblazer Scout(키트 `756159e4`, `7fa29b61`), 망토는 기본 헬다이버와 같은 Foesmasher(`4657cfb3`, 12-02 다시 구움), 무기는 기본 헬다이버와 같음 | 4,999(armor 3,671, cape 241, weapon 1,087) | 229,312 B | armor 51,286, cape 6,518, weapon 12,627 | 기본 헬다이버와 같음 |
| `cha_battlefront_seaf.glb` | SEAF 기본 병사(엔티티 `cha_battlefront_seaf`, `_3`, `_4`) + 주무기 `assault_rifle` | 5,000(body 3,386, weapon 1,614) | 262,992 B | body 27,339(보이는 조각 8: 몸통 2, 두 팔, 두 다리, 손전등, `0x89bb0f3f`), weapon 12,627 | 서서 무기를 낮게 든 대기 자세 |
| `cha_battlefront_seaf_cargo_backpack.glb` | 화물 배낭 병사(`cha_battlefront_seaf_2`) + `assault_rifle` + 배낭 `content/fac_super_earth/cha_seaf/equipment/cargo_backpack/cargo_backpack` | 5,000(body 2,375, weapon 1,031, backpack 1,594) | 299,360 B | body 27,339, weapon 12,627, backpack 9,156 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_leader.glb` | 지휘관(`cha_battlefront_seaf_leader`, `_leader_2`) + `assault_rifle` + 배낭 `.../equipment/radio_backpack/seaf_radio_backpack` | 5,000(body 2,516, weapon 1,104, backpack 1,380) | 280,872 B | body 26,588, weapon 12,627, backpack 7,296 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_medic.glb` | 의무병(`cha_battlefront_seaf_medic`, `_medic_2`, `_medic_3`) + 주무기 `.../primary_weapons/personal_defense_weapon/personal_defense_weapon` + 배낭 `.../equipment/medic_backpack/medic_backpack` | 5,000(body 2,665, weapon 619, backpack 1,716) | 299,948 B | body 26,983, weapon 3,477, backpack 8,737 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_specialist.glb` | 특기병(`cha_battlefront_seaf_specialist`, `_specialist_2`) + 주무기 `.../support_weapons/machinegun/machinegun` | 5,000(body 3,123, weapon 1,877) | 283,456 B | body 29,877, weapon 16,678 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_camo.glb` | 기본 병사의 올리브 위장 스킨(`cha_battlefront_seaf_3`, `_4`) | 기본 병사와 같음 | 245,160 B | 기본 병사와 같음 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_leader_camo.glb` | 지휘관의 올리브 위장 스킨(`_leader_2`) | 지휘관과 같음 | 265,464 B | 지휘관과 같음 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_medic_camo.glb` | 의무병의 올리브 위장 스킨(`_medic_2`, `_medic_3`) | 의무병과 같음 | 324,528 B | 의무병과 같음 | SEAF 기본과 같음 |
| `cha_battlefront_seaf_specialist_camo.glb` | 특기병의 올리브 위장 스킨(`_specialist_2`) | 특기병과 같음 | 262,464 B | 특기병과 같음 | SEAF 기본과 같음 |

- 화물 배낭 병사는 위장판이 없다
- `<이름>_info.json`(2~11 KB) 은 같은 이름 glb 의 자세, 높이, 크기, 무기와 배낭 붙인 결과, 갑옷 조각, 색 굽기, 고화질판 경로
- `512\<이름>.glb`: 같은 모델의 텍스처를 512 px JPEG 로 줄인 판(`도구\glb_webp.py --format jpeg --quality 85 --max-px 512`, 기하는 같음). 헬다이버 3 종과 SEAF 9 종(위장판 4 포함), 12 개. 헬다이버 3 종 512 판은 1024 판과 같은 판(망토 Foesmasher 4657cfb3, 발광 그림 있음, 2026-12-02 최종판에서 다시 만듦).

## 무엇이 들었나
- 게임이 기본으로 보이는 조각만(손상, gib 조각 뺌). SEAF 직군의 마스크, 바이저, 배낭은 그 엔티티의 가시성 마스크와 기본 장비대로. 텍스처, UV 는 있고 뼈, 애니메이션은 없다. 정점 속성은 POSITION, NORMAL, TEXCOORD_0.
- 색: 원본 .blend 재질(filediver '정확한 HD2 셰이더')이 내는 색을 텍스처 한 장(JPEG 1024 px, `baseColorTexture`)에 구움. 모든 재질이 이 한 장을 같이 쓴다. 광택, 금속감, 투명 구멍 무늬(격자 등), 실시간 데칼은 빠지고 색만.
- 발광: 기본 헬다이버(1024 판)만 `emissiveTexture`(JPEG 1024 px, 모든 재질 같이 씀) x `KHR_materials_emissive_strength` 2 가 들었다(`도구\model_glow.py`, 발광 화소 799 = 0.076%). 형식과 값 근거는 `..\철거_모델\README.md` '발광(emissive), 입구, 환풍구', 모델 근거는 info json `발광` 칸. 나머지 11 종은 발광 없음.
- **헬다이버 갑옷**(재질 `armor`): 아바타 몸 메시 대신 갑옷 키트의 조각 unit(몸통, 두 팔, 두 어깨, 엉덩이, 두 다리, 각 속옷, 헬멧, 15 조각)을 아바타 뼈에 붙임. 조각 색은 키트가 지정한 그림(material_lut, pattern_lut)으로 바꿔 구움. 망토(재질 `cape`)도 키트 그림(cape_lut, cape_gradient, cape_scalar_fields, decal_sheet)으로.
- 무기(재질 `weapon`): 헬다이버와 SEAF 기본, 배낭, 지휘관은 AR-23 리버레이터 **몸통(receiver) unit 만**. 탄창, 조준경, 총구 같은 부착물은 따로 된 unit 이라 넣지 않았다. 오른손 부착 뼈 `attach_hand_r` 에 붙임: 헬다이버는 무기의 손 자리 뼈(IK_right, IK_left)가 몸의 r_hand, l_hand 와 3.6 cm, 4.5 cm 안(다른 후보 `attach_weapon` 은 46~60 cm 떨어져 안 씀), SEAF 는 1.3 cm, 5.9 cm 안(의무병 4.4, 2.7 cm, 특기병 3.4, 18.1 cm).
- 배낭(재질 `backpack`): SEAF 배낭 병사, 지휘관, 의무병의 기본 장비 배낭.
- 압축: `KHR_draco_mesh_compression`(필수 확장). three.js 는 `GLTFLoader` 에 `DRACOLoader` 를 달아야 열린다(적 모델과 같음).
- 재질 이름으로 나눠 칠하거나 숨기려면:
  ```js
  gltf.scene.traverse(o => { if (o.isMesh) parts[o.material.name] = o; });  // armor, cape, weapon / body, weapon, backpack
  ```

## 자세
- 바인드 포즈는 T 자세(손 x ±0.75 m)라 쓰지 않고, 게임 애니메이션 한 프레임으로 뼈를 굽혀(선형 스키닝) 뽑았다.
- 헬다이버(3 종 같음): 애니메이션 `0x2f665ea6f2c6e5eb`(이름 없는 해시) 0 프레임. 상태 머신(`avatar_helldiver.state_machine`) 층 2 상태 69 는 무기 쥔 자세 15 개를 변수 14 `weapon_selected` 로 고르는 Blend 이고, 이것은 그 변수의 기본값 10 에 맞는 칸. 1 프레임짜리 자세라 다리는 곧게 선 바인드 그대로, 윗몸만 무기를 든 모양.
- SEAF(10 종 같음): 애니메이션 `0x1089ed24ee35a6eb` 0 프레임. 상태 머신 층 0 기본 상태(대기 4 개 중 첫째, 5.25 초 반복). 무기를 낮게 든 대기 자세.

## 높이, 크기 (m, glTF 좌표)
| | 헬다이버(B-01) | SEAF 기본 |
|---|---|---|
| `head_tip` 관절, 바인드 | **1.8710**(시트 `시스템.json` `헬다이버_조작.관절_높이_m.head_tip` 1.871 과 같음) | 1.8775 |
| `head_tip` 관절, 이 자세 | 1.8677 | 1.8357 |
| 메시 꼭대기(헬멧 끝, 무기 뺌), 이 자세 | 1.8724 | 1.8362 |
| x(좌우) | -0.407 ~ 0.458 | -0.319 ~ 0.389 |
| z(앞 -, 뒤 +) | -0.546(총구) ~ 0.590(망토) | -0.465(총구) ~ 0.179 |
| 바닥 y | -0.020 | -0.005 |

- 시트의 1.871 은 메시 꼭대기가 아니라 `head_tip` 관절 높이. 메시 꼭대기는 같은 자세의 이 관절보다 약 0.5 cm 위(B-01 헬멧).
- 다른 갑옷의 메시 꼭대기: B-27 1.8691, SC-30 1.8727. SEAF 지휘관은 무전기 배낭 안테나로 꼭대기 2.163, 특기병은 기관총이 길어 z 앞 끝 -0.709. 그 밖의 크기는 각 info json `크기_m`.
- 앞 방향 확인(5,000 면 첫 판에서 잼): 헬다이버 무기 정점 평균 z -0.32, 망토 +0.22.

## 좌표
- glTF 표준: Y 위, 앞 -Z, 단위 m, 유닛 원점(발 밑 땅). 적 모델과 같다. 시트(Z 위, 앞 +Y)로는 시트(x, y, z) = glTF(x, -z, y).

## 만든 방법
1. filediver CLI 0.7.66 로 unit 을 glb 로(`--model-enable-animations`, 헬다이버 애니메이션 3180 개, SEAF 557 개). 애니메이션 이름은 해시라 `--animation-format json` 으로 뽑은 상태 머신의 상태 이름, Blend 변수로 골랐다(`도구\character_models.py`).
2. 고른 애니메이션 0 프레임의 노드 값으로 뼈 월드 행렬을 만들고, 기본으로 보이는 조각(헬다이버는 갑옷 키트 조각)을 선형 스키닝(정점마다 뼈 가중치로 섞은 행렬)으로 굽힘. 법선도 같은 행렬로.
3. 무기, 배낭 unit 은 `몸의 뼈 월드 행렬 x 무기 StingrayEntityRoot 역행렬` 로 옮김(두 glb 모두 Z 위 -> Y 위 회전이 루트에 있음).
4. `도구\model_color.py`: 원본 재질 색을 4096 px 고화질판에 구운 뒤, 고화질판 전체를 Blender 4.5 Decimate(collapse) 한 비율로 줄이고(헬다이버 19,999 / 69,757 = 28.7%, 나머지 5,000 면) 고화질판 색을 1024 px 텍스처에 다시 구움. 한 비율이라도 재질마다 남는 몫은 다르다: 기본 헬다이버는 armor 26%, cape 15%, weapon 46% 가 남아 무기가 전체 면의 29%. Draco(압축 6, 위치 14 비트, 법선 10 비트, 적 모델과 같은 설정) + JPEG 85 로 내보낸 뒤 다시 불러 재질별 삼각형을 셈.
