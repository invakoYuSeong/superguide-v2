# 적 3D 모델 (모양만, 부위 정보 포함)

superguide 편지 `20261130_1537_적_3D모델_추출_가능여부.md`, `20261130_1604_적_3D모델_넘겨주기.md` 로 만든 사이트용 적 모델. 게임 빌드 26568081(filediver 가 읽은 판 `release/01.007.203`), 부위는 같은 빌드의 `소스\자료\게임시트\적_부위위치.json`.
직접 고치지 말고 `도구\enemy_models.py` 로 다시 만든다. 원본(텍스처, 뼈, 모든 LOD 포함) 파일은 빌드PC `작업공간\적3D모델_20261130\` 에만 둔다(저장소에 안 넣음).

## 파일
| 파일 | unit(시트 적) | 삼각형 | glb 크기 | 원본 LOD0 보이는 삼각형 | 부위(primitive) 수 |
|---|---|---|---|---|---|
| `cha_charger.glb` | `content/fac_bugs/cha_charger/cha_charger` (Charger) | 19,999 | 104,072 B | 33,604 | 15 |
| `cha_meatglue.glb` | `content/fac_illuminate/cha_meatglue/cha_meatglue` (Fleshmob) | 19,999 | 107,372 B | 46,469 | 14 |
| `cha_tripod.glb` | `content/fac_illuminate/cha_tripod/cha_tripod` (Harvester, `cha_tripod_tier_2` 도 같은 unit) | 19,999 | 118,080 B | 29,102 | 29 |

`<이름>_zones.json`(4~8 KB) 은 같은 이름 glb 의 부위 목록과 정확도.

## 무엇이 들었나
- 게임이 기본으로 보이는 '가시성 조각'만(손상, gib 변형 조각은 뺌. 2026-12-01 부터 일부 적은 장갑 아래 살 조각을 숨김 노드로 넣음, 아래 '조각 이름, 숨은 손상 조각'). 가장 자세한 LOD(LOD0) 에서 줄임. 텍스처, UV, 뼈, 애니메이션 없음. 정점 속성은 POSITION, NORMAL 만.
- 자세: 바인드 포즈(서 있는 기본 자세, T 자세 아님).
- 압축: `KHR_draco_mesh_compression`(필수 확장). three.js 는 `GLTFLoader` 에 `DRACOLoader` 를 달아야 열린다.

## 좌표
- glTF 표준 그대로: Y 위, 앞 -Z, 단위 m, 유닛 원점.
- `적_부위위치.json` 틀(Z 위, 앞 +Y)로는: **시트(x, y, z) = glTF(x, -z, y)**. 거꾸로 glTF(x, y, z) = 시트(x, z, -y).
- three.js 에서 시트 부위 모양을 같은 장면에 그리려면 모양을 three(x, y, z) = 시트(x, z, -y) 로 놓거나, 모양을 담은 Group 을 `rotation.x = -Math.PI / 2` 로 돌린다.
- 확인한 것: glb 를 만든 원본의 스킨 관절 위치가 게임 unit 관절 목록(시트가 쓰는 것)과 3종 모든 관절에서 0.000003 m 안으로 같음.

## 부위 정보 형식
- **재질 이름 = `적_부위위치.json` 의 부위 `이름`**(구역에 들지 않은 actor 묶음 `기본_부위` 는 `default`). 2026-12-01 다시 굽기(편지 1805)부터 glb 는 게임 메시 조각마다 노드 하나이고(아래 '조각 이름, 숨은 손상 조각'), 그 안 primitive 가 부위마다. 그래서 한 부위가 여러 Mesh 에 나뉜다. three.js 에서는 부위마다 Mesh 배열로 모음:
  ```js
  gltf.scene.traverse(o => { if (o.isMesh) (zoneMeshes[o.material.name] ??= []).push(o); });
  ```
  레이캐스트 결과의 `object.material.name` 이 맞은 부위, 그 조각은 `object.parent.userData.piece`(primitive 가 여럿인 노드는 Group 아래 Mesh, 하나면 노드 자신이 Mesh 라 `object.userData.piece`). 재질 색은 미리보기용 순번 색이라 사이트에서 바꿔 칠해도 된다.
- Draco 가 정점, 삼각형 순서를 바꾸므로 삼각형 번호로 잇는 따로 된 배열은 두지 않았다.
- 부위 정하는 법(2026-12-01 부터, `도구\model_color.py` zone_split, superguide 편지 20261201_0937): **게임 연결**. 줄이기 전 고화질판의 면마다 원본 메시(.blend)의 가장 가까운 면 -> 정점 가중치가 가장 큰 뼈 -> (부위 actor 가 없으면 부모 뼈로 거슬러) 적_부위위치.json 부위 actor 의 `관절`. 한 관절에 부위가 여럿이면(차저 몸통, 하베스터 머리) 그중 가까운 부위 모양, 연결이 없으면 가장 가까운 부위 모양(캡슐은 정확, 볼록, 구, 메시 모양은 축 맞춤 상자). 그다음 게임 메시 조각이 85% 이상 한 부위면 조각 전체를 그 부위로, 작은 섬(면 max(15, 0.3%) 미만)은 둘레의 다수 부위로, 부위 경계 모서리를 갈라 줄인 뒤(경계 보존) 다시 붙임. 수는 `_zones.json` `정확도_줄인_메시`. 그 전 판은 줄인 삼각형마다 가장 가까운 부위 모양이라 경계가 삼각형 단위로 들쭉날쭉했다
- 정확도(줄인 메시 삼각형 기준, 이은 부위 모양까지 거리):

| | 차저 | 플레시몹 | 하베스터 |
|---|---|---|---|
| 모양 안 | 70.2% | 52.1% | 44.6% |
| 5 cm 안 | 76.7% | 65.4% | 51.9% |
| 25 cm 안 | 91.2% | 89.4% | 71.7% |
| 거리 중앙값 | 0.000 m | 0.000 m | 0.037 m |

  부위 모양이 표면보다 작거나 몸 안쪽에 있는 곳은 표면 삼각형이 모양 밖에 남는다(그래서 '모양 안' 이 100% 가 아님).

### 조각 이름, 숨은 손상 조각 (2026-12-01 superguide 편지 1805 2, 3)
- 노드 = 게임 메시 조각: 노드 이름과 mesh 이름이 조각 이름(원본 glb 노드 `extras.name`, 예 `head`, `side_left`, `butt`, `leg_left_front`, 하베스터처럼 이름 없는 조각은 `0x...` 해시), 노드 `extras.piece` 도 같은 값(three.js `userData.piece`). 이름이 겹치면 둘째부터 `_2`
- 숨은 손상 조각: 노드 `extras.hidden = true`(three.js `userData.hidden`). 게임이 기본으로 숨긴 조각(장갑이 벗겨진 뒤 드러나는 살, 오버시어 갑옷 아래 팔다리 등)이라 **사이트가 불러올 때 `visible = false` 로 두고 '장갑 아래 살' 행에서만 켠다**:
  ```js
  gltf.scene.traverse(o => { if (o.userData.hidden) o.visible = false; });
  ```
  넣은 모델(이름 앞부분, `도구\model_color.py` DAMAGED_FLESH_MODELS): `cha_charger`(차저, 베헤모스 `cha_charger_bull`, 럽처 `cha_charger_burrower`, `cha_charger_acid`), `cha_strider`(바일 타이탄, 스포어 버스트 `cha_strider_gloom`), `cha_impaler`, `cha_tripod`(하베스터), `cha_illuminate_guy_staff`(오버시어, `_fake`), `cha_jet_champion`(고위 오버시어), `cha_beamer_champion`(크레센트 오버시어). 조각은 그 모델의 기본 숨김 조각 중 이름에 gib, destroyed, debris, rubble, broken 이 없는 것(터진 조각, 파괴 상태판은 정상 메시와 겹쳐 뺌). 다른 모델의 `*_damaged`(탱크, 드롭십, 헐크, 포탑 등의 파괴 상태판)는 넣지 않음
- 숨은 조각의 부위(재질)도 같은 규칙(게임 연결)으로 정함. 색은 굽는 동안 숨은 조각을 1000 m 떼어 두고 구워 바깥 갑옷 색이 살에 묻지 않음. 면 수는 보이는 조각 줄이기 비율의 절반(합은 보이는 면 한도의 절반까지)
- `_zones.json` `조각.목록`: 조각마다 `이름`, `숨김`, `삼각형`, `부위`(부위마다 면 수). `부위[].삼각형` 은 숨은 조각 몫을 포함
- 조립(`조립\`)도 같음: 몸 조각 노드 + 장비마다 노드 하나(이름 = 장비 재질 `:` 앞, 예 `cyborg_tank_turret_cannon`, `cha_conscript_탑승자`), info `조각.목록` 에서 장비는 `조립_장비: true`

### 부위 나누기 보탬 (2026-12-01 편지 1805 4~6, 8)
- 모양 없는 `default`: 시트 `기본_부위` 에 모양이 없는 적(벌레 대부분, 오토마톤 보병 등)은 게임 연결이 없는 면이 모든 부위 모양에서 5 cm 넘게 떨어지면 `default`(벌레 배가 가까운 다리 모양으로 칠해지던 것)
- 떨어진 섬: 부위를 정한 뒤 같은 부위끼리 이어진 섬의 중심이 자기 부위 모양보다 다른 부위 모양에 0.15 m 넘게 가까우면 그 부위로 옮김(superguide 점검과 같은 기준, 볼록은 범위 상자). 줄인 뒤에도 한 번 더 같은 기준으로 옮기고, 남은 것은 `정확도_줄인_메시.떨어진_섬_남음`
- 작은 부위 지킴: 게임 조각 다수결(85%)에서 그 부위 면의 절반 이상을 가진 조각이면 그 부위 면은 그대로, 작은 섬 흡수에서 그 부위 면의 절반 이상을 가진 섬은 흡수하지 않고, 고르게 줄이면 24 면 밑이 될 부위는 줄이지 않음(보이는 조각, 숨은 조각 따로, `정확도_줄인_메시.줄이기.줄이지_않은_작은_부위`).
- 모양이 가장 센 근거: 자기 부위 모양 5 cm 안 면은 다수결에서 뒤집지 않고, 면 절반 이상이 자기 모양 안인 섬은 흡수도 떨어진 섬 옮김도 하지 않음(굽은 조각은 섬 중심이 모양 밖이라 하베스터 오른쪽 윗다리가 통째로 옆 부위가 됐었음). 섬 흡수로 부위가 흡수 전 절반 밑이 되면 멈춤
- 같은 이름 부위(2026-12-03 편지 1933 2): 시트에 같은 이름 부위가 둘 이상이면 첫째(부위 순서가 앞선 것) 재질은 이름 그대로, 둘째부터 `<이름>#<부위 번호>`(번호 = `적.json`, `적_부위위치.json` 부위 순서 0 부터. 예 베라시터 `back_leg`(23, 뒤 엉덩이 c_hip_back) / `back_leg#24`(뒷다리 c_leg_back_1~3), 데버스테이터 `right_hip` / `right_hip#9`(actor l_hip), 스캐빈저 `hitzone_limbs_right` / `hitzone_limbs_right#2`, 임페일러 `3d0088eb` / `3d0088eb#22`, 오버시어 `964546a2` / `964546a2#15`, 트루퍼 `left_arm` / `left_arm#2`). `_zones.json` 부위 칸은 체력 표 순서 그대로이고 이름이 바뀐 칸에만 `재질`. 조립 장비 재질 `<장비>:<부위>` 도 같은 규칙. 전에는 재질 하나로 합침(`model_color.zone_mat_names`, `site_zones`)
- 점검: `도구\zone_qc.py`(부위별 면, 떨어진 섬, 좌우 짝 불균형, 숨은 조각에만 칠해진 겉면 부위, 시트 모양 거리, 8 방향 그림. 사용법 `도구\사용법.md`) 단계별 면 수는 `부위별_줄이기_전_면`([연결 뒤, 다수결 뒤, 섬 뒤])
- 같은 unit 의 시트 행이 여럿이면(엔티티마다 한 행) 부위가 가장 많은 행을 씀. 전에는 첫 행이라 `cyborg_tank_turret_cannon`(첫 행 `cyborg_tank_turret_base` 가 부위 없음) 몸 모델과 조립 탱크 포탑이 `default` 하나였음

### `<이름>_zones.json` 칸
- `unit`, `game_build`, `적`(이 unit 을 쓰는 시트 적), `glb`, `glb_바이트`, `삼각형`, `좌표`, `부위_찾는_법`, `방법`, `정확도_줄인_메시`
- `원본`: 원본 LOD0 의 보이는/숨은 조각 수와 삼각형 수, 숨은 조각 이름(*_damaged, *_gib 등)
- `부위`: 시트 부위마다 `이름`, `삼각형`(이 glb 에서 그 부위에 붙은 수, 0 이면 primitive 없음), `모양_표면_거리_m`(원본 LOD0 표면 정점에서 그 부위 모양까지 가장 가까운 거리, 0 이하면 정점이 모양 안), `표면에서_떨어짐`(0.10 m 넘음), `추정_모양`(시트에서 ragdoll 출처라 추정인 모양), 있으면 `같은_모양_부위`, `메모`
- `부위_수`: 모양 있는 부위, 삼각형이 붙은 부위, 표면에서 떨어진 부위, 모양 없는 부위

### 주의
- **하베스터**: 시트 부위 모양 7 개가 표면에서 떨어져 있다(`표면에서_떨어짐: true`): `right_lower_leg` 2.21 m, `back_lower_leg` 2.33 m, `right_upper_leg` 1.44 m, `719717c6` 0.68 m, `back_upper_leg` 0.66 m, `eye` 0.53 m, `28644b37` 0.11 m. 그중 5 개(`eye`, `right_upper_leg`, `right_lower_leg`, `back_upper_leg`, `back_lower_leg`)는 붙은 삼각형이 0 이라 이 glb 에 primitive 가 없고, 그 부위가 있어야 할 표면은 다른 부위로 칠해졌다(`28644b37` 16, `719717c6` 58 삼각형). 원인(시트의 actor 배치)은 확인 안 함. `body_front` 는 시트에서 모양을 못 찾은 부위라 없음. → 2026-12-01 시트에서 고침(`enemy_zones.py`: compound actor 에 배치 행렬을 두 번 곱함, 7 부위 모두 표면 거리 0). 이 폴더 glb, `_zones.json` 은 다시 굽기 전이라 위 값 그대로.
- **차저**: 다리 부위 4 쌍이 시트에서 같은 자리 모양을 가져(`0ec77f6e` = `l_back_leg`, `f6d5750b` = `r_back_leg`, `4070cbb1` = `l_middle_leg`, `adcadbfc` = `r_middle_leg`) 삼각형은 앞 부위에 붙었다(`같은_모양_부위`, 뒤 부위는 0~6 삼각형). 사이트에서 둘 중 어느 것이 맞는지(예: 다리 갑옷과 살)는 시트 부위 정보로 정할 것.
- **플레시몹**: 팔 4 부위(`21318980`, `084db213`, `9cb9d600`, `f1c49b45`)는 시트에서 ragdoll 출처 추정 모양(`추정_모양: true`).

## 크기를 정한 이유
- 2만 면 + 부위마다 primitive + Draco 로 정했다(104~118 KB). 부위 구분이 없는 2만 면 Draco 는 70~78 KB 지만, 폭발 시뮬레이터가 부위를 칠하려면 부위마다 나뉜 메시가 필요해 30~50% 늘어나는 것을 택했다. 3 종 합 330 KB.
- 2만 면은 원본 LOD0(29~46 천 면) 모양이 거의 그대로 보이는 정도(그림 비교, 빌드PC `작업공간\적3D모델_20261130\그림\`). 더 줄이려면 `--faces 5000` 으로 46~60 KB(부위 구분 포함, 2026-11-30 실측)까지 줄일 수 있다.

## 만든 방법
1. filediver CLI 0.7.66 으로 unit 을 glb 로(기본 설정: LOD0 + 가시성 조각)
2. 기본으로 보이는 조각(`default_hidden` 0)만 모아 위치+법선만 남기고 같은 자리, 같은 법선 정점을 합침
3. Blender 4.5 LTS: Decimate 수정자(Collapse, ratio = 20000 / 원래 면 수, Triangulate 켬)
4. 부위마다 primitive(재질 이름 = 부위 이름)로 나눔. 지금 사이트판은 `도구\model_color.py` 가 색을 구우며 위 '부위 정하는 법'(게임 연결)으로 다시 정함. 이 도구(enemy_models.py) 단독으로는 옛 규칙(가장 가까운 부위 모양)
5. Blender 4.5 glTF 내보내기: Draco 켬(압축 단계 6, 위치 14 비트, 법선 10 비트), 재질 내보냄, UV, 탄젠트, 스킨, 애니메이션 안 내보냄, Y 위. 내보낸 파일을 다시 불러 재질별 삼각형 수를 셈

다시 만들기(빌드PC):
```
py -3.14 -X utf8 도구\enemy_models.py
py -3.14 -X utf8 도구\enemy_models.py --units content/fac_bugs/cha_warrior/cha_warrior --faces 20000
```
filediver, Blender, 게임 폴더, 작업 폴더, 내보낼 폴더는 `--filediver`, `--blender`, `--gamedir`, `--work`, `--out` 로 바꾼다. 같은 입력으로 세 번 돌려 glb 크기가 매번 같았다.

## 조립(`조립\`)
몸 + `장비_붙이기.json` 의 모든 장비(탱크 포탑, 스트라이더 무기, 들고 있는 총과 방패, 배낭 등)를 붙인 자리에 둔 완성 모델(2026-12-01, `도구\assembly_models.py`).
이 폴더의 적 glb 는 몸만이라 장비가 따로 된 unit 인 적(탱크, 공장 스트라이더, 데바스테이터 등)은 여기 것을 쓰면 완성된 모습이 된다.
- `조립\<조립>.glb`: 바인드 자세(장비도 바인드). 형식은 몸 모델과 같음: Draco, 1024 px JPEG 색 텍스처 한 장을 모든 재질이 같이 씀, 색만
- 재질: 몸은 부위 이름(몸 `_zones.json` 의 부위, 같은 게임 연결 규칙), 장비는 `<장비>:<부위>`(장비 unit 이 `적_부위위치.json` 에 부위 모양이 있으면 가장 가까운 부위,
  예 `cyborg_tank_turret_autocannons:front`, `soldier_shield:main`), 부위가 없는 장비는 `<장비>`. 같은 장비 둘째는 `<장비>_2`. info 의 `재질별_삼각형` 에 전부
- 삼각형: 몸은 몸 모델과 같은 1만, 장비는 하나에 4천까지(원본이 더 적으면 원본)
- `조립\<조립>_info.json`: 몸, 조립, 부모_엔티티, 엔티티_스킨, 붙인_장비(unit, 노드, 행렬, 재질, 삼각형), 못_붙인_장비, 삼각형, glb_바이트, 크기_m, game_build, 같은_모양_조립, 부위_정확도_몸
- `조립\조립_목록.json`: 조립 이름 -> glb. 몸, 장비, 엔티티 스킨이 모두 같은 조립은 glb 하나를 같이 쓴다(예 징집병 기본, tier_1, tier_2, 정찰병 등)
- 장비 없는 스킨 변형(2026-12-03): `조립\cha_prowler`(프레데터 스토커, 몸 cha_stalker), `조립\cha_warrior_tier_2_guard`(알파 워리어, 몸 cha_warrior). 몸 모델과 같은 메시, 같은 부위 배정(부위 이름, 부위별 삼각형이 같음)에 엔티티 재질만 바꿈(`도구\model_color.py` skin_variants). info 는 몸 `_zones.json` 칸(부위, 부위_수, 정확도_줄인_메시 등) + 조립 칸(조립, 몸, 부모_엔티티, 엔티티_스킨, 빈 붙인_장비)
- 스카우트 스트라이더: 탑승 트루퍼를 바인드 자세로 붙임(2D 와 같은 attach_pilot 자리). 중기관총 gun_pitch 뼈는 바인드에서 turret 과 같은 자리(0)라 상자 아래에 묻혔음: 서 있는 동작(0x00ca3a101dd7cc34 첫 프레임)의 turret 기준 자리(앞 0.53 m, 위 0.31 m)로 옮김(info 붙인_장비 `보정`, `노드_바인드`). 강화형도 같음
- 오버시어(`cha_illuminate_guy_staff`): 한 자세에 지팡이와 방패 중 하나만 들어 둘로 나눔. `조립\cha_illuminate_guy_staff` = 지팡이, `조립\cha_illuminate_guy_staff_shield` = 방패(바인드 자세). 2D 는 지팡이 판 대기 자세, 방패 판 막는 자세(상태 shield_activate 의 동작 0xfbd9d1a98fa47c4b, 가운데 프레임. 2026-12-02 나무위키 overseer.gif 대조로 방패를 attach_l_shield 뼈 틀에 바로 두어 몸 앞 가슴 높이에 세움, `model_render2d.GEAR_NODE_FRAME`). 방패(`il_champion_shield` 노드)는 게임 방패 메시(둥근 팔각형 판)가 위키 화면 윤곽과 달라, 나무위키 overseer.gif 를 따라 그린 새 막 메시(네 잎 결정, 높이 1.75 m, 너비 1.3 m, 게임 방패와 같은 붙이기 틀, `도구\model_shield.py`)로 바꿈. 노드 `extras.효과` = `"액티브"`(사이트 기본 끔), 재질 `il_champion_shield:il_shield_champion` = 밝은 하늘색 바탕 알파 0.5(BLEND, 양면) + 발광 무늬 그림(emissiveTexture, 판 테와 등줄기가 밝음, 아래 끝 보랏빛, numpy 근사) x KHR_materials_emissive_strength 2. 이 재질만 몸과 같은 한 장 텍스처를 쓰지 않음. 2D 방패 판은 세 벌(기본 = 막 끔, `_off_`, `_active_` = 막 켬, `도구\model_shield.py --three`)
- 발광(2026-12-02): 조립 glb 에도 몸 모델과 같은 규칙의 발광 그림(emissiveTexture x KHR_materials_emissive_strength 2, 발광 재질 `extras.효과` = `"패시브"`)이 든다(몸 안광, 장비 발광: 오버시어 지팡이 파랑 고리와 창끝, 일루미닛 무기 파랑 띠 등). 전에는 조립에 발광이 없었음. info `발광`
- 장비 효과 노드(2026-12-02, `도구\equipment_fx.py`): 장비 게임 효과의 메시 입자를 실제 효과 메시 그대로 노드 `fx_eq_<키>`(extras `효과`, `기본_보임`, `근거`)로 붙임. 지금은 탱크 자동포 포탑(Fusion Autocannon, 공식 한국어 이름 확인 불가) 뒤 방열판 주황 발광(`fx_eq_tank_vent`, 패시브, 조립 `cyborg_tank_autocannons` 와 단독 `cyborg_tank_turret_autocannons`), 헐크 등 방열판 주황 발광(`fx_eq_hulk_vent`, 패시브, 몸 엔티티 효과, 헐크 조립 8 과 단독 `cha_lieutenant`, `cha_lieutenant_assault`). 재질 알파 0.7 BLEND(게임은 더하기 섞기라 핀 무늬가 비침). info `효과.장비_효과_노드`. 매칭 표 `보고서\게임조작\실제리소스_장비_매칭_20261202.md`
- 넣지 않은 것: 대기 자세. 이름에 iron_fleet 이 든 조립(모델_제외.json).
  메시 없는 장비 unit(스퓨어, 헌터, 드래곤로치, 하이브 로드의 분사, 조준 보조 `0xd30eba409246af45`, `0xd697c8a5c45e1a0e`, 스팅레이 포탑 `illuminate_attack_ship_turret` 은 자리표시 cube 뿐,
  건십 로켓 포드 `0x9ff6afd33975861f` 는 뼈대뿐)만 붙는 조립 9 개와 워프 함선(착륙 보호막만, 몸을 덮어 굽기를 가려 뺌)은 몸 모델과 같아 만들지 않음
- 거치포 받침(2026-12-01 사용자 '벙커 포탑, 대공 거치포, 박격포 거치포 ... 받침대 부분이 없으니 찾아서 결합'): 포탑 unit 은 몸 모델에 있고 받침은 장착 표, 프리팹에 없이
  게임 레벨이 따로 놓음. `enemy_equipment.py` 표 PLACED 가 모든 레벨에서 포탑 아래 받침의 상대 자리 중 가장 흔한 것을 장비 줄로 넣음(노드 없음, 자리_이름 '받침(레벨 배치)',
  근거 문장은 `장비_붙이기.json` 의 `자리.근거`). 받침은 셋 다 위키 정보 그림(Front/Side/Vent)의 낮은 틀 상자 `cyborg_turret_aa_base`(3.7 m 정사각, 높이 2.2 m, 땅에 묻히는 부분 없음,
  12-01 사용자 '추천대로'): `조립\cyborg_turret_small_autocannon`(벙커 포탑), `조립\cyborg_turret_autocannons`(대공 거치포), `조립\cyborg_turret_mortar`(박격포 거치포).
  자리는 이 받침 위 포탑 11 곳(벙커 포탑 9, 대공 2)에서 가장 흔한 것(5 곳, 포탑 아래 1.6 m, 받침 180 도 돎). 재질은 포탑 부위(`back` = 위키 Vent/Heatsink, `default`,
  대공은 `front` 도) + `cyborg_turret_aa_base`. 방열판은 포탑 unit 의 뒤쪽 `back` 부위라 따로 된 unit 이 없음.
  주의: 레벨에서 가장 많이 쓰는 받침은 이것이 아니라 경사 상자 `cyborg_turret_base`(5.7 m, 땅속 벽 포함 7.2 m. 벙커 포탑 20 곳 중 9, 대공 62 곳 중 55, 박격포 34 곳 중 32. 박격포는 작은 틀 위 0 곳).
  높은 탑 `cyborg_turret_tall`(7.6 m 아래) 위도 대공 9, 박격포 2, 벙커 포탑 2 곳. 게임 화면 모습은 대개 경사 상자 위
- 헐크 왼팔 무기 `0x08886d27a6f6db8c` 는 filediver 기본 추출에서 본 메시가 LOD 로 분류돼 빠짐: `--model-include-lods` 로 다시 뽑은 원본을 씀(enemy_models.NEED_LODS)
- 61 개(2026-12-01, 오버시어 방패 판 포함), 같은 모양으로 묶인 줄 포함 76 이름. 삼각형 10,712~28,469, glb 260~607 KB(몸 모델보다 평균 74 KB 큼)
- 확인 그림: `보고서\게임조작\그림\조립_사이트모델_20261201.png`(각 칸 왼쪽 이 glb, 오른쪽 2D 조립 그림), 위키 대조 `조립_위키비교_20261201_1~3.png`

## 발광(emissive)

게임 발광이 있는 모델은 glb 에 `emissiveTexture` + `KHR_materials_emissive_strength` 가 들었다(2026-12-01, `도구\model_glow.py`). 형식, 값 근거, 블룸, 입구/환풍구 재질은 `..\철거_모델\README.md` '발광(emissive), 입구, 환풍구'. 모델별 근거는 info json `발광` 칸
- 적: 재질 이름은 지금처럼 피격 부위. 발광은 모든 부위 재질이 같은 발광 그림을 씀. 약점, 환풍구, 눈, 엔진, 등짐 부위(`model_glow.PROTECT_ZONE`)는 부위 나누기의 조각 다수결, 작은 섬 흡수에서 지켜 이웃 부위에 먹히지 않게 함(2026-12-01 전에는 15 부위가 삼각형 0)
- 버레이시터(cha_exomech_melee), 게이트키퍼(cha_exomech_ranged) 조종석 막(부위 `shield`): 깨끗한 푸른 유리(2026-12-02 사용자 '조종석 효과가 너무 과한것 같으니 깨끗한 푸른색 유리 느낌으로'). glb 재질 `shield` = `alphaMode` BLEND, `baseColorFactor` [0.5, 0.6, 1.0, 0.3](게임 막 색 (0, 0.01, 0.05) 의 색상만 쓰고 흰색과 반씩), 거칠기 0.05, 그림 없음, 발광 색 x 0.15(희미하게), `extras.효과` = '유리_막'. 게임 막은 에너지 막 셰이더(불투명 0.633, 가장자리 지수 7.2)라 유리 값은 근사. `model_color.py` 가 사이트 glb 를 쓴 뒤 `model_glow.after_bake` 로 자동 적용(다시 구워도 유지, 손으로는 `도구\model_glow.py --glass`). 2D 도 같은 색상의 유리(가운데 불투명 0.15, 가장자리 0.55, 가장자리만 희미한 발광), 막 안 조종사, 좌석 메시(`GLASS_INNER` pilot, cockpit)의 발광만 사이트 3D 눈금(100 -> 1.96)으로 낮춤(팔, 머리 발광은 그대로)
- 와처(cha_observer): 눈 렌즈 가운데를 지나는 가로 보라 띠를 약하게 더함(2026-12-02 사용자 '가로줄 형태의 보라색 안광 효과를 약하게'). 와처 재질 발광은 파랑 (0, 0.521, 1) 뿐이라 [근사]: 색 = 일루미닛 게임 보라(번개 첨탑 재질 (0.41, 0.15, 1)), 세기 1.5(glb 그림 값 0.43), 자리 = 렌즈 가운데 높이 -0.03 m, 반폭 0.012 m(`model_glow.EYE_BAND`). glb 발광 그림과 2D 에 같이 들어감
- 오토마톤 눈(바탕 그림 없는 bot_emissive: 버서커, 돌격 워커, 드롭십 등): 색 = 같은 진영 눈 재질 placeholder_red_emissive 의 게임 값 (1, 0.0196, 0.0922)(`model_glow.BOT_EYE_RED`, 12-02 전에는 이름 근사 (1, 0.08, 0.04)). 게임 bot_emissive 재질은 EmissiveMask 텍스처와 세기 칸뿐이고 색이 셰이더 안에 있음. 출처 점검 `보고서\게임조작\발광_출처_점검_20261202.md`
- 크러셔(cha_bodyhorror_helmetguy): 게임 발광(머리 눈, 목, (0, 0.521, 1) x50)은 glb 그림에 있지만 바인드 자세에서 그 면이 투구(helmet_whole, 3 cm 안쪽 구멍 하나 말고 닫힌 껍질) 안에 완전히 갇혀 어느 방향에서도 안 보임(면마다 반구 광선 0 개 빠져나감, 12-02). 게임 값으로는 보일 자리가 없어 바꾸지 않음
- 워프 함선(비행, illuminate_dropship): 착륙한 워프 함선과 같은 재질, 같은 발광 그림(0xcf1a9402b8edb31f_emissive, 게임 (0, 0.5, 1) x100). glb 발광은 전부터 있었고 2D 블룸만 빠졌었음(발광 근거 목록이 LOD1 이름 메시를 빼서, 12-02 고침). 비행판 physics 에 문 actor 가 없어 착륙판의 좌우 문(`입구`) 발광은 넣지 않음
