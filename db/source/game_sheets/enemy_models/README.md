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
- 게임이 기본으로 보이는 '가시성 조각'만(손상, gib 변형 조각은 뺌). 가장 자세한 LOD(LOD0) 에서 줄임. 텍스처, UV, 뼈, 애니메이션 없음. 정점 속성은 POSITION, NORMAL 만.
- 자세: 바인드 포즈(서 있는 기본 자세, T 자세 아님).
- 압축: `KHR_draco_mesh_compression`(필수 확장). three.js 는 `GLTFLoader` 에 `DRACOLoader` 를 달아야 열린다.

## 좌표
- glTF 표준 그대로: Y 위, 앞 -Z, 단위 m, 유닛 원점.
- `적_부위위치.json` 틀(Z 위, 앞 +Y)로는: **시트(x, y, z) = glTF(x, -z, y)**. 거꾸로 glTF(x, y, z) = 시트(x, z, -y).
- three.js 에서 시트 부위 모양을 같은 장면에 그리려면 모양을 three(x, y, z) = 시트(x, z, -y) 로 놓거나, 모양을 담은 Group 을 `rotation.x = -Math.PI / 2` 로 돌린다.
- 확인한 것: glb 를 만든 원본의 스킨 관절 위치가 게임 unit 관절 목록(시트가 쓰는 것)과 3종 모든 관절에서 0.000003 m 안으로 같음.

## 부위 정보 형식
- glb 의 메시 하나가 부위마다 primitive 로 나뉘어 있고, **재질 이름 = `적_부위위치.json` 의 부위 `이름`**(구역에 들지 않은 actor 묶음 `기본_부위` 는 `default`). three.js 에서는 `gltf.scene` 아래 Mesh 하나가 부위 하나:
  ```js
  gltf.scene.traverse(o => { if (o.isMesh) zoneMeshes[o.material.name] = o; });
  ```
  레이캐스트 결과의 `object.material.name` 이 맞은 부위. 재질 색은 미리보기용 순번 색이라 사이트에서 바꿔 칠해도 된다.
- Draco 가 정점, 삼각형 순서를 바꾸므로 삼각형 번호로 잇는 따로 된 배열은 두지 않았다.
- 부위 정하는 법: **가장 가까운 부위 모양**. 줄인 메시의 삼각형 무게중심에서 부위 모양(캡슐은 정확, 볼록, 구, 메시 모양은 축 맞춤 상자로 근사)까지 거리가 가장 작은 부위. 뼈 가중치 방식은 한 관절에 부위가 여럿 붙거나(차저 몸통, 하베스터 머리 13 부위가 한 관절) actor 없는 뼈가 많아(플레시몹) 단독으로는 덜 맞아 쓰지 않았다.
- 정확도(줄인 메시 삼각형 기준, 이은 부위 모양까지 거리):

| | 차저 | 플레시몹 | 하베스터 |
|---|---|---|---|
| 모양 안 | 70.2% | 52.1% | 44.6% |
| 5 cm 안 | 76.7% | 65.4% | 51.9% |
| 25 cm 안 | 91.2% | 89.4% | 71.7% |
| 거리 중앙값 | 0.000 m | 0.000 m | 0.037 m |

  부위 모양이 표면보다 작거나 몸 안쪽에 있는 곳은 표면 삼각형이 모양 밖에 남는다(그래서 '모양 안' 이 100% 가 아님).

### `<이름>_zones.json` 칸
- `unit`, `game_build`, `적`(이 unit 을 쓰는 시트 적), `glb`, `glb_바이트`, `삼각형`, `좌표`, `부위_찾는_법`, `방법`, `정확도_줄인_메시`
- `원본`: 원본 LOD0 의 보이는/숨은 조각 수와 삼각형 수, 숨은 조각 이름(*_damaged, *_gib 등)
- `부위`: 시트 부위마다 `이름`, `삼각형`(이 glb 에서 그 부위에 붙은 수, 0 이면 primitive 없음), `모양_표면_거리_m`(원본 LOD0 표면 정점에서 그 부위 모양까지 가장 가까운 거리, 0 이하면 정점이 모양 안), `표면에서_떨어짐`(0.10 m 넘음), `추정_모양`(시트에서 ragdoll 출처라 추정인 모양), 있으면 `같은_모양_부위`, `메모`
- `부위_수`: 모양 있는 부위, 삼각형이 붙은 부위, 표면에서 떨어진 부위, 모양 없는 부위

### 주의
- **하베스터**: 시트 부위 모양 7 개가 표면에서 떨어져 있다(`표면에서_떨어짐: true`): `right_lower_leg` 2.21 m, `back_lower_leg` 2.33 m, `right_upper_leg` 1.44 m, `719717c6` 0.68 m, `back_upper_leg` 0.66 m, `eye` 0.53 m, `28644b37` 0.11 m. 그중 5 개(`eye`, `right_upper_leg`, `right_lower_leg`, `back_upper_leg`, `back_lower_leg`)는 붙은 삼각형이 0 이라 이 glb 에 primitive 가 없고, 그 부위가 있어야 할 표면은 다른 부위로 칠해졌다(`28644b37` 16, `719717c6` 58 삼각형). 원인(시트의 actor 배치)은 확인 안 함. `body_front` 는 시트에서 모양을 못 찾은 부위라 없음.
- **차저**: 다리 부위 4 쌍이 시트에서 같은 자리 모양을 가져(`0ec77f6e` = `l_back_leg`, `f6d5750b` = `r_back_leg`, `4070cbb1` = `l_middle_leg`, `adcadbfc` = `r_middle_leg`) 삼각형은 앞 부위에 붙었다(`같은_모양_부위`, 뒤 부위는 0~6 삼각형). 사이트에서 둘 중 어느 것이 맞는지(예: 다리 갑옷과 살)는 시트 부위 정보로 정할 것.
- **플레시몹**: 팔 4 부위(`21318980`, `084db213`, `9cb9d600`, `f1c49b45`)는 시트에서 ragdoll 출처 추정 모양(`추정_모양: true`).

## 크기를 정한 이유
- 2만 면 + 부위마다 primitive + Draco 로 정했다(104~118 KB). 부위 구분이 없는 2만 면 Draco 는 70~78 KB 지만, 폭발 시뮬레이터가 부위를 칠하려면 부위마다 나뉜 메시가 필요해 30~50% 늘어나는 것을 택했다. 3 종 합 330 KB.
- 2만 면은 원본 LOD0(29~46 천 면) 모양이 거의 그대로 보이는 정도(그림 비교, 빌드PC `작업공간\적3D모델_20261130\그림\`). 더 줄이려면 `--faces 5000` 으로 46~60 KB(부위 구분 포함, 2026-11-30 실측)까지 줄일 수 있다.

## 만든 방법
1. filediver CLI 0.7.66 으로 unit 을 glb 로(기본 설정: LOD0 + 가시성 조각)
2. 기본으로 보이는 조각(`default_hidden` 0)만 모아 위치+법선만 남기고 같은 자리, 같은 법선 정점을 합침
3. Blender 4.5 LTS: Decimate 수정자(Collapse, ratio = 20000 / 원래 면 수, Triangulate 켬)
4. 줄인 삼각형마다 가장 가까운 부위를 정해 부위마다 primitive(재질 이름 = 부위 이름)로 나눔
5. Blender 4.5 glTF 내보내기: Draco 켬(압축 단계 6, 위치 14 비트, 법선 10 비트), 재질 내보냄, UV, 탄젠트, 스킨, 애니메이션 안 내보냄, Y 위. 내보낸 파일을 다시 불러 재질별 삼각형 수를 셈

다시 만들기(빌드PC):
```
py -3.14 -X utf8 도구\enemy_models.py
py -3.14 -X utf8 도구\enemy_models.py --units content/fac_bugs/cha_warrior/cha_warrior --faces 20000
```
filediver, Blender, 게임 폴더, 작업 폴더, 내보낼 폴더는 `--filediver`, `--blender`, `--gamedir`, `--work`, `--out` 로 바꾼다. 같은 입력으로 세 번 돌려 glb 크기가 매번 같았다.
