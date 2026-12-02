# 철거 시설 3D 모델 (모양만)

과제 `보고서\게임조작\과제_철거물체_3D모델.md`(사용자 지시 2026-11-30). 사이트(superguide) '철거' 계산이 다루는 시설 30 곳에 짝지은 모델 34 개(시설 29 곳, 2026-12-01 조립 3 곳 반영). 게임 빌드 26568081(filediver `release/01.007.203`).
직접 고치지 말고 `도구\demolition_models.py models` 로 다시 만든다. 원본(텍스처, 뼈 포함) 파일은 빌드PC `작업공간\철거3D모델_20261130\raw\` 에만 둔다(저장소에 안 넣음).

## 목록과 짝
전체 철거 물체 목록(1,645 개, 등급, 철거력)과 사이트 시설 짝은 `..\..\철거_물체.json`(`도구\demolition_models.py list`). 철거 등급 = 게임 `generated_destruction_settings.dl_bin` 파괴 설정 +28 칸, x 10 = 필요 철거력.

| 사이트 시설 | 게임 unit(content/ 뒤) | 등급 | 사이트 철거력 | 삼각형 | KB | 짝 |
|---|---|---|---|---|---|---|
| 화물 컨테이너 | env_super_earth/habs/containers/smuggler_cache | 2 | 20 | 2128 | 152.8 | 맞음 |
| 불법 방송탑 | objectives/obj_common/truth_transmitter/truth_transmitter_tower **조립**(+ 화면 6, 스피커 12, 단말기) | 3 | 30 | 7999 | 357.2 | 맞음 |
| 불법 연구소 | objectives/obj_common/research_station/research_station | 5 | 50 | 8000 | 60.8 | 맞음 |
| 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_small_01 | 4 | 40 | 7999 | 29.8 | 맞음 |
| 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_medium_01 | 4 | 40 | 8000 | 30.2 | 맞음 |
| 타이탄 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_large_01 | 4 | 40 | 8000 | 30.1 | 맞음 |
| 포자 스퓨어 | env_bugs/assets/gameplay/bug_fog_generator | 5 | 50 | 7999 | 28.6 | 맞음 |
| 슈리커 둥지 | env_bugs/assets/gameplay/bug_spawner_shrieker | 6 | 60 | 7999 | 30.1 | 맞음 |
| 인스페티드 타워 | env_bugs/assets/gameplay/city_bug_spawner_shrieker/city_bug_spawner_shrieker **조립**(받침 3, 가운데 6, 꼭대기, 전구 34, 빌딩 조각 28x16_slice 6) | 5 | 50 | 19999 | 540.3 | 맞음 |
| 스포어 렁 | objectives/obj_bugs/hive_world_spore_lung/hive_world_spore_lung | 5 | 50 | 8000 | 45.2 | 맞음 |
| 오토마톤 제조소 | env_cyborg/gameplay/spawner_factory/cyborg_spawner_factory | 4 | 40 | 8000 | 56.9 | 맞음 |
| 대형 제조소 | env_cyborg/gameplay/colony_cyborg_spawner/colony_cyborg_spawner | 5 | 50 | 8000 | 65.1 | 맞음 |
| 탐지 탑 | objectives/obj_cyborgs/cyborg_detector_tower/cy_detector_tower | 5 | 50 | 8000 | 51.9 | 맞음 |
| 스트라타젬 교란기 | objectives/obj_cyborgs/cyborg_strategem_blocker/cyborg_strategem_blocker_base | 5 | 50 | 8000 | 59.2 | 맞음 |
| 건십 시설 | objectives/obj_cyborgs/cyborg_gunship_spawner/cyborg_gunship_spawner | 6 | 60 | 7999 | 63.9 | 맞음 |
| 궤도 캐넌 | objectives/obj_cyborgs/cyborg_orbital_cannon/cy_orbital_cannon | 6 | 60 | 8000 | 62.3 | 맞음 |
| 연료 저장고 | objectives/obj_cyborgs/cyborg_uranium_silo/cy_uranium_silo | 6 | 60 | 7998 | 285.4 | 맞음 |
| 바이오 프로세서 | objectives/obj_cyborgs/cyborg_chemicals_backpack/conversion_drug_distillery_01 | 4 | 40 | 8000 | 50.9 | 추정 |
| 메가팩토리 게이트 | env_cyborg/factory_cities/buildings/animated_components/kit_outerwall_gate/kit_outerwall_gate | 4 | 40 | 2568 | 14.8 | 맞음 |
| 테러리스트 기념물 | env_cyborg/factory_cities/props/statue_01, _02, _03 | 3 | 30 | 8000 | 75.6, 73.5, 61.4 | 맞음 |
| 전송 네트워크 | objectives/obj_cyborgs/cyborg_network_tower/cy_network_tower **조립**(+ 송신기 판 cy_network_tower_dish 4, 받침 cyborg_turret_base) | 3 (판 1) | 30 | 7999 | 324.5 | 맞음 |
| 지휘 벙커 | objectives/obj_cyborgs/cyborg_command_bunker/cyborg_command_bunker **조립**(+ 옆 탑 4, 벙커 포탑 4, 작은 기관포 포탑 4) | 9 | (체력으로만) | 8000 | 317.7 | 맞음 |
| 냉각 탑 | objectives/obj_cyborgs/cyborg_cooling_structure/cyborg_cooling_structure | 5 | 50 | 8000 | 68.3 | 맞음 |
| 착륙한 워프 함선 | objectives/obj_illuminate/il_encounter_ship/il_encounter_ship_landed | 5 | 50 | 8000 | 41.4 | 맞음 |
| 워프 게이트웨이 | env_illuminate/gameplay/il_spawner | 4 | 40 | 7999 | 74.4 | 추정 |
| 번개 첨탑 | env_illuminate/gameplay/il_teslatower | **3** | **20** | 7999 | 45.3 | 맞음(값 다름) |
| 게이저 | env_illuminate/gameplay/il_turret_01(Gazer), il_turret_tactical_obj(Gazer MK2) | 2, 5 | 20 | 7917 | 41.8, 41.9 | 맞음 |
| 인지 분열기 배터리 | objectives/obj_illuminate/il_stratagem_scrambler/il_scrambler_battery | 3 | 30 | 2080 | 11.8 | 맞음 |
| 모노리스 | objectives/obj_illuminate/il_monolith/il_monolith | 6 | 60 | 8000 | 28.4 | 맞음 |
| 게이저 스파이어 | env_illuminate/gameplay/il_laser_tower | 6 | 60 | 7999 | 33.5 | 추정 |
| 스토커 둥지 | (따로 된 물체 없음) | - | 40 | - | - | 못 찾음 |
| 보이드 블로섬 | objectives/obj_illuminate/il_corrupted_growth/rift_spores_obj | 2 | (사이트에 없음) | 5203 | 272.0 | 맞음 |
| 엑소스파이어 | objectives/obj_illuminate/il_raise_building_01/il_raise_building_02 (탑만) | 6 | (사이트에 없음) | 7999 | 293.4 | 맞음 |
| 엑소스파이어 코어 | objectives/obj_illuminate/il_harvester/il_harvester | 5 | (사이트에 없음) | 7999 | 313.6 | 추정 |
| (다크 플루이드 셀, 공식 이름 확인 불가) | objectives/obj_illuminate/il_destroy_weather_device/il_weather_device_battery | 2 | (사이트에 없음) | 2700 | 287.6 | 맞음 |
| 액세스 노드 | env_illuminate/modules/il_module_base **조립**(+ 장착 표 위쪽 il_module_shield) | - (위쪽 3) | (사이트에 없음) | 7999 | 303.6 | 추정 |

- '맞음' = 이름이 같은 시설이고 등급 x 10 = 사이트 철거력. '추정' = 이름이 덜 분명함. 근거와 메모는 `철거_물체.json` `사이트_시설`, 각 `<이름>_info.json` `메모`
- **사이트와 다른 값**: 번개 첨탑 게임 등급 3(철거력 30) 대 사이트 20(원자료 'Illuminate Tesla Tower' 체력 200 은 사이트와 같음). 게이저 MK2 는 등급 5(50)
- 12-01 바꾼 줄(superguide 편지 1051): 위 표의 그 줄 KB 는 색 입힌 판 크기(다른 줄은 11-30 색 넣기 전 값). 근거는 `철거_물체.json` `사이트_시설` 메모와 각 info `메모`
  - 화물 컨테이너: 지도 관심 지점의 잠긴 컨테이너 = 프리팹 `env_super_earth/prefabs/smugglers_cache` 의 `smuggler_cache`(주황, 같은 자리 변형 `smuggler_cache_02` 파랑). 옛 짝 `obj_common/cargo_container` 는 임무 물건
  - 연료 저장고: 위키 그림 Automaton Fuel Silo 와 같은 `cy_uranium_silo`(옛 짝 `cy_refinery_01` 정유 시설, 후보 `cy_resource_silo_01` 원통 셋 묶음은 다름). 비교 그림 `보고서\게임조작\그림\철거_후보_20261201.png`
  - 불법 방송탑: unit 은 그대로(위키 Illegal Broadcast Tower 와 같음, 따로 된 반체제 탑 없음), 화면, 스피커, 단말기를 붙여 조립
- **조립 모델**(info `조합`, `조합_배치`, `배치_근거`): 조각은 탑의 노드나 엔티티 장착이 아니라 게임 레벨(.level)이 따로 놓음. `도구\demolition_models.py` LAYOUT 표가 filediver 레벨 json(`작업공간\철거3D모델_20261130\level_json\`, git 밖)에서 배치를 읽어 한 모델로 합침
  - `조합_배치[i].행렬` = 조각 glb 좌표 -> 이 모델 좌표(glTF, 4x4 row-major). 원점: 방송탑, 전송 네트워크는 탑 원점, 인스페티드 타워는 레벨 원점(지형 스탬프 자리)
  - 전송 네트워크: 판 수가 레벨마다 2~4 라 판 4 인 배치(레벨 0x2dde116ca98b39fa), 그 탑이 서 있는 오토마톤 포탑 받침(철거 대상 아님)까지. 탑 원점 아래로 받침이 6.6 m 내려감
  - 인스페티드 타워: 레벨 셋(꼭대기 60.7 / 73.7 / 108.2 m) 중 가장 작은 0xb1eb4708c042f80b. 둘레 장식(포자 덩이, 바위, 거미줄, 시체, 차)은 뺌. 원본 298,387 면을 20,000 면으로 줄임(info `면_한도`, 12-01 위키 대조: 8,000 면이면 위쪽 넓은 갓이 뭉개짐. 2D 그림은 원본 .blend 로 그림)
  - 지휘 벙커(12-01 위키 대조로 더함): 레벨이 아니라 게임 장착 표(MountComponentData, `작업공간\고화질모델_20261130\mount_table.json`)대로 옆 탑 `cyborg_command_bunker_side` 4(각 위 벙커 포탑 `cyborg_turret_command_bunker_hmg`) + 가운데 생성기 `cyborg_command_bunker_spawner`(작은 기관포 포탑 `cyborg_turret_small_autocannon` 4)를 부모 노드에 붙임(LAYOUT `mount`). 원점은 벙커 원점, `배치_근거.붙인_노드` 에 노드 이름
- **위키 문서 순회로 더한 5 개**(2026-12-01, 'Blitz: Suppress Toxic Pollination', 'Destroy Exospire' 갤러리. 사이트 시설 표에 없어 `사이트_철거력` null, 경위 `보고서\게임조작\구조물_보강_위키대조_20261201.md`):
  - 엑소스파이어는 레벨(il_destroy_weather_tower_01)에서 바위 받침 `weather_tower_mountain_01~03` 위 92.9 m 에 선 탑. 받침은 행성 지형 셰이더(Rock Triplanar, 바탕색을 생물군계가 줌)라 색을 못 구워 검정이 되므로 탑만(높이 149 m)
  - 액세스 노드는 위키 'Disrupt Shield Generator'(본체 + Top) 짝으로 봄: 엔티티 `il_obj_asset_hijack_tech_hub_nexus_machine` 받침 + 장착 표 위쪽(LAYOUT `mount`). 엑소스파이어 레벨 밖이라 추정
  - 코어 입구 아치 `il_raise_building_01/il_gate` 는 철거 대상이 아니라 안 넣음
- 옛 판 6 개(`cargo_container`, `cy_refinery_01`, `cy_network_tower_dish`, `city_bug_spawner_shrieker_base`, `_middle`, `_top`)는 교체, 조립으로 안 쓰게 되어 glb, info, 512 판, 2D 그림을 지움(2026-12-01 사용자 확인, git 기록에 남음)
- 메가팩토리 게이트와 인스페티드 타워 조각 일부는 filediver 이름 목록에 없어 이름 해시로 뽑음
- 게이저 스파이어(il_laser_tower)는 위의 공이 받침에서 24 m 위에 떠 있고 가운데 몸체가 안 보임(바인드 자세, 몸체가 다른 unit 이거나 숨은 조각일 수 있음, 확인 안 함)

## 무엇이 들었나
- 게임이 기본으로 보이는 조각만(숨은 조각, 그림자, 충돌 뺌). 부서진 뒤 잔해(이름에 rubble, destroyed, debris, broken, gib)는 뺌. 본 메시(이름 g_ 로 시작)가 있으면 그것만, 없으면 이름 없는 조각 중 테두리 상자가 거의 같은 무리(LOD 사슬)에서 면이 가장 많은 하나만. 본 메시가 LOD1 뿐인 게이저 두 개는 LOD1 을 씀
- 바인드 자세(움직이는 문, 포탑도 기본 자리), 재질 하나(`body`, 미리보기 회색), 위치와 법선만, 8,000 면 목표(Blender Decimate collapse, 원본이 적으면 그대로), Draco(적, 캐릭터 모델과 같은 설정)
- 좌표: glTF 표준(Y 위, 앞 -Z), m, 유닛 원점. 버그 구멍류는 땅속 굴까지 들어 있어 y 가 -6 ~ -22 m 까지 내려감
- three.js 는 `GLTFLoader` 에 `DRACOLoader`

## 만든 방법
`py -3.14 -X utf8 도구\demolition_models.py list` 뒤 `models`(36 개 약 2 분 반). 자세 계산과 Blender 줄이기는 `도구\character_models.py`(Posed, run_blender) 를 씀.

## 발광(emissive), 입구, 환풍구

2026-12-01 사용자 '3D 및 2D 이미지에서는 발광 효과를 추가 할 수 없는거야?', '버그 구멍과 봇 제조소 같은경우에는 입구,환풍구에 명확한 가시성'. 만드는 곳 `도구\model_glow.py`(model_color.py 가 부름).

- **glb 발광 칸**: 게임 발광이 있는 모델만 `emissiveTexture`(JPEG, baseColor 와 같은 UV, 모든 재질이 같이 씀, 1024 px, 대부분 검정이라 늘어난 크기 수 KB~수십 KB) x `emissiveFactor` [1, 1, 1] x `KHR_materials_emissive_strength` 2. 발광이 없는 모델은 그대로(칸 없음). three.js GLTFLoader 가 그대로 그림
- **값 근거**(게임 값 먼저): 셰이더 템플릿 발광(Bake_Emissive, 머티리얼 LUT), filediver 가 넣은 Principled 발광, filediver 가 못 넣은 게임 머티리얼 변수(emissive_*_01, basecoloremissive_intensity 등). 그림 값 = 선형 발광 색 / (최대 채널 + 2): 색상은 그대로, 밝기만 넘침 없이 눌러 담음(사이트용 대응 규칙, 게임 값 아님). 모델별 근거는 `<이름>_info.json` `발광` 칸
- **빛 번짐(블룸)은 glb 에 없음**: 사이트 후처리(UnrealBloomPass 등, 문턱 ~1, 세기 약하게)로 더함. 2D 그림은 Blender 합성기 블룸(문턱 1, 세기 0.6)을 이미 입힘
- **입구, 환풍구 재질**: 사이트가 이름으로 강조할 수 있게 그 삼각형만 재질 이름이 `입구`, `환풍구`(색 그림은 같음). 발광이 있으면 그 재질만 `emissiveFactor` = 게임 색(그림 없음). 규칙과 게임 근거 `..\입구_환풍구.json`(`도구\model_glow.py --parts` 가 physics actor 볼록 모양을 읽어 만듦)
  - 버그 구멍(작은, 중간, 큰, 타이탄 구멍 colony_bug_spawner_01): 땅속 굴은 사이트판에서 잘라 냄(2D 와 같은 규칙, info `발광.굴_자름_m`). `입구` = 남은 구멍 목(모양 규칙), 발광 색 = 구멍 효과 f6562a12 점 조명 (1, 0.4, 0), 세기 1.2(주황이 하얗게 날리지 않게)
  - 오토마톤 제조소: `환풍구` = physics 피해 구역 c_damage_zone_01 의 경사 통로 둘 중 **입 안쪽만**, 발광 빨강(유닛 조명 색, 게임) 세기 2. `입구` = 문 뼈 door_l/door_r(재질 이름만, 발광 없음: 2026-12-01 사용자 '문 부분은 붉게 칠하지 않아도 괜찮아. 중요한건 상단 환풍구')
  - 대형 제조소: `환풍구` = physics actor `vents`(게임 이름)의 메시 모양 넷(앞뒤 빨간 판 아래 좌우 네모 입) 중 입 안쪽만, 발광 빨강(대형 제조소 유닛 조명 light, light1 색 (1, 0, 0), 게임) 세기 2(12-02 사용자 '대형 제조소는 환풍구 발광을 추가'). `입구` = 앞뒤 문 뼈(발광 없음, 문을 비추는 유닛 조명도 뺌). 건십 시설: `입구` = 지붕 출격문 뼈(발광 없음)
  - 입 안쪽만(`입구_환풍구.json` 부분 칸 `안쪽만`, 기본 0.05 m, 12-02): 볼록 모양의 **모든 경계 평면에서 이만큼 안쪽**인 면만 고름. 모양 경계에 놓인 통로 벽, 앞 턱, 덮개 테두리는 빠지고 입 안쪽 창살, 안쪽 판만 남음(사용자 '소형 제조소는 환풍구 영역을 넘어서까지 붉게': 전에는 통로 전체와 위 덮개 앞까지 빨갛게 됐음, 정면 초록 칸 = 덮개 아래 가로 틈). 2D 환풍구 안 점 조명은 부분 칸 `점_조명_W`(기본 250 W, 오토마톤 제조소 0: 통로 안 빛이 위 덮개 안쪽 창살까지 빨갛게 비췄음). 옆면 빨간 줄 등은 셰이더 템플릿 발광(머티리얼 LUT, 게임 값)이라 그대로
  - 착륙한 워프 함선: `입구` = 좌우 문(physics actor 997cebd4 의 좌우 볼록 둘), 발광 파랑 (0, 0.5, 1)(함선 발광 재질 값, 게임) 세기 1.6
  - 구멍 면은 굴을 자른 뒤 줄이기 **전** 메시에서 골라 면 속성으로 줄이기를 건넘(줄인 뒤 고르면 씨앗 면이 사라져 0 면, 12-02 큰 구멍). 고르는 규칙(12-02): 굴 반경 안 단면에서 시작해 굴 축을 향하고 트이지 않은 면(반구 광선 가림 0.5 이상)으로 번진 뒤, 지붕 덮인 굴(바로 위 광선이 맞고 가림 0.6 이상)로 한 번 더 번짐. 큰 구멍은 굴이 위가 막힌 방으로 넓어져 옆 입(+Y, 2D 앞)으로 열려서 둘째 번짐이 있어야 밖에서 보임. 하늘로 트인 분화구 사면, 바깥 벽(타이탄 구멍 앞 띠)은 들지 않음. 건십 시설 지붕 문은 g_ 아닌 메시라 대상 메시에 넣음(`demolition_models.ALL_MESH_UNITS`)
  - 규칙이 있는데 0 면이면 info `입구_환풍구` 의 `삼각형` 0 이고 glb 에 그 재질이 없음: `model_color.py` 가 굽기 기록에 `!! PARTS_ZERO` 로 알리고 끝 코드 2, `model_qc.py` 는 '입구_환풍구 빠짐'(심각)
- 게이저(il_turret_01, il_turret_tactical_obj): 눈동자, 받침 줄, 케이블 발광은 게임 값(건물 셰이더 발광 그림 x (0, 0.366, 1) x 16, 케이블 (0, 0.365, 1) x 10)이 glb 에 이미 있음. 2D 는 12-02 부터 블룸을 켜고(발광 근거 목록이 LOD1 이름 메시를 빼서 꺼져 있었음) 세기를 사이트 3D 와 같은 눈금(2 x I / (I + 2))으로 눌러 눈동자가 흰 원판이 아니라 위키 게임 화면처럼 하늘색 원판으로 보임(12-02 사용자 '게이저의 눈에 발광 효과', '안광 등을 개선'). 게이저 스파이어(il_laser_tower)는 다른 재질(m_il_laser_tower)이라 이 규칙 밖
- 전송 네트워크(cy_network_tower), 스트라타젬 교란기(cyborg_strategem_blocker_base): 12-02 `KEEP_LIGHTS` 에 넣음(사용자 '적절한 발광효과를 넣어줘'). 교란기는 게임 빨간 점 조명 7(1884~471 W)이 2D 와 3D 발광 그림에 들어감. 전송 네트워크는 안테나 끝 발광 재질(Vehicle Lights (1, 0, 0) x 64)과 안테나 스폿(게임 120578 W, 위로)이 2D 에 들어감(레벨 배치 조립이라 조각의 유닛 조명과 블룸이 빠졌던 것을 `model_render2d.bl_attach` 가 들이게 고침, 2D 스폿 상한 6000 W `UNIT_LIGHT_2D_MAX_BY`). 3D 는 조립 굽기에 조각 조명이 없어 안테나 끝 발광만. 탐지 탑 눈은 전부터 게임 빨강 발광(Vehicle Lights x 64)이라 그대로
- 발광 재질 패시브 표시(12-02, 설계 `보고서\게임조작\설계_효과_패시브액티브_20261202.md`): 사이트 glb 의 발광 재질(발광 그림이나 0 아닌 emissiveFactor)에 `extras.효과 = "패시브"`. `model_color.py` 가 glb 를 쓴 뒤 `model_glow.after_bake` 가 자동으로(유리 막도 같은 단계), 이미 구운 것은 `model_glow.py --passive`
- 유닛 조명이 있는 시설(제조소, 포자 스퓨어, 슈리커 둥지 등 `model_glow.KEEP_LIGHTS`)은 그 조명(게임 색, 세기)이 비춘 직접광 x 0.15 도 발광 그림에 구워 넣음 [근사]
- 벌레 구조물(버그 구멍, 슈리커 둥지, 포자 스퓨어 등) 바위는 채도 x0.75, 명도 x0.6(바위 셰이더 세부 그림의 밝은 노란 맥이 게임 화면보다 강했음 [근사]). 고리 혹 발광 = 바탕 그림 x 게임 발광색(금빛 주황)
- 하이브 월드 스포어 렁(hive_world_spore_lung): 게임 변수 Subsurface_color (1, 0.22, 0) x 0.5 를 바탕색에 곱함(분홍 -> 주황, model_glow.bl_game_tint), 알파로 잘린 덩굴 판(게임에서 투명, 알파 < 0.1)은 사이트판에서 지움(model_glow.ALPHA_CUT_MODELS). 천장에 매달린 몸통만 남음
- **효과 켬 판**(`<이름>_fx.glb`, `<이름>_fx_info.json`, 2D `<이름>_fx_<방향>`): 게임에서 입자 효과로 보이는 것을 정지 근사 메시로 더한 판(`도구\model_fx.py`). 게이저 스파이어(il_laser_tower) 번개와 빛기둥, 모노리스(il_monolith) 푸른 기운 줄기(게임 효과 0x4f27d13d07951202 의 껍질 메시 두 겹 + 고리 둘레 자홍 겹)와 보라 고리 4, 번개 첨탑(il_teslatower) 구슬(게임 효과 0x1124561ef4ab8019: 부드러운 흰 심, 구 겉을 기는 가는 번개, 옅은 빛무리. 기본 판은 구슬 없음), 워프 게이트웨이(il_spawner) 포털 면, (인지 분열기 배터리 il_scrambler_battery 는 효과 뺌: 품질, 사용자 2026-12-02 '퀄리티가 안 나오면 off 버전만'), 착륙한 워프 함선(il_encounter_ship_landed) 외곽 보호막(게임 막 메시). 적_모델(워프 함선, 하베스터. 와처 탐지 빛은 사용자 2026-12-02 'Off버전만 유지' 로 뺌)과 중립_모델(인지 분열기)의 효과 켬 판도 같은 꼴. 효과 노드 `extras.효과` = 패시브/액티브(`보고서\게임조작\설계_효과_패시브액티브_20261202.md`, 나중에 기본 glb 하나로 합침). 기본 판은 그대로. 효과 재질 이름은 '효과:...', 무늬 그림(줄기, 고리, 번개 무늬)은 glb 안 PNG(알파)로 numpy 가 만듦(게임 텍스처 아님). 효과가 기본 그림 틀 밖으로 나가면 2D `_fx_` 그림은 같은 픽셀당 m 로 틀을 넓힘(기본 그림과 크기가 다를 수 있음). 근거는 `<이름>_fx_info.json` '근거'
- **효과 패시브/액티브, glb 하나로**(2026-12-02 사용자 '패시브 ... 액티브 이펙트 ... 구분해서 On,Off', 설계 `보고서\게임조작\설계_효과_패시브액티브_20261202.md`): `도구\model_fxstate.py merge` 가 `<이름>_fx.glb` 의 효과 노드를 기본 `<이름>.glb` 에 붙임(기본 몸은 바이트 그대로). 효과 노드(이름 `fx_...`, 재질 '효과:...') extras `효과` = `"패시브"`(늘 보임: 모노리스 기운, 인지 분열기, 워프 게이트웨이 포털 등) 또는 `"액티브"`(행동할 때만: 번개 첨탑 구슬과 번개, 게이저 스파이어 번개, 보호막 등), `기본_보임` = 패시브 true / 액티브 false. glb 안 노드는 모두 visible 이고 사이트가 extras 로 켜고 끔(기본: 패시브 켬, 액티브 끔). 장면 extras.효과 = 설명, 근거, 노드별 구분. 몸 메시 발광(안광, LED, 발광 그림)은 재질 extras `효과` = `"패시브"`(model_glow, 사이트가 emissiveIntensity 0 으로 끔). 합친 모델: il_monolith(패시브 7 노드), il_teslatower(액티브 26 노드)(12-02 시범, `_fx` 판은 아직 둠, 나머지는 효과 작업 뒤). 합친 뒤 `_fx` glb, info 는 작업공간 `fx_src\` 로 옮기고 지움(옮긴 목록 `fx_src\지운_목록.json`). 기본 glb 를 다시 구우면 효과 노드가 빠지므로 merge 를 다시 돌림. 2D 는 세 벌: `<이름>_<보기>`(기본), `<이름>_off_<보기>`(모두 끔), `<이름>_active_<보기>`(모두 켬, 액티브가 있을 때만), 목록은 `..\2D_그림\그림_목록.json` 의 `방향`, `방향_off`, `방향_active`, `효과`
- **오토마톤 효과는 뺌**(2026-12-02 사용자 '오토마톤 제조소, 대형 제조소, 탐지 탑, 와처, 배터리 모두 마음에 안드니 그냥 Off버전만 유지해줘 (기본 발광은 유지)'): 기본 glb 에서 효과 노드를 빼 몸만 남김(환풍구 입 발광, 빨간 눈 등 몸 발광은 그대로). 지운 효과 판과 `model_fx.py` 코드 원문은 `작업공간\고화질모델_20261130\fx_removed_20261202\`, 게임 값은 `..\효과_목록.json`(품질_판정 '뺌: 사용자(2026-12-02)'). 아래는 만들었던 내용(기록)
  - 오토마톤 제조소(cyborg_spawner_factory), 대형 제조소(colony_cyborg_spawner) = **패시브**(뺌): 환풍구마다 입 빛 원판(흰 주황 심 -> 빨강) + 분홍빛 빨간 빛 번짐 공, 붉은 열기 관(뿜는 쪽으로 나와 위로 굽는 불꽃 혀 무늬), 불티 6, 부드러운 연기 공 14(아래 붉게 물든 연기 -> 옅은 회색 -> 위 짙은 회색, 가장자리 흐림, 한쪽으로 흐름, 12-02 검토 2차). 노드 `fx_vent_*`(제조소 46, 대형 제조소 92). 자리와 뿜는 쪽 = 게임 unit 뼈 `fx_vent_l/r`, `fx_vent_1~4`(뼈 +Y 축), 효과와 뼈의 짝 = 엔티티 효과 목록(generated_entities.dl_bin 604434c9, 칸 +32 뼈 이름 murmur32), 효과 수명 1e10(늘 켜짐). 색 = 게임 색 곡선(환풍구 빛 0x0fdce00a5d240614 / 0x84ab6705c64213e1, 열기 0xe421ca56eea7d3ce, 대형 제조소 연기 0xeb95f93275d0584e). 대형 제조소는 환풍구 위 벽이 나와 있어 열기가 2.8 m 밖으로 나가 입 바로 위까지만 오르고(정면에서 빨간 판을 덮지 않게), 연기는 지붕선(z 21 m) 벽 바로 바깥에서 시작해 위로 오름(붉은 단 없음, 12-02 검토 3차). 크기, 연기 높이는 위키 Automaton_Fabricator.png 비례 [근사]
  - 탐지 탑(cy_detector_tower) = **액티브**(뺌): 눈 앞(뼈 Bone_e14129c8)에서 수평으로 뻗는 빨간 탐조등 원뿔(게임 메시 unit 0xfaebb0afafa039a6 그대로, 길이 18 m, 반지름 x 1.5 = ConeRadiusAdjust, 가운데 밝고 가장자리 부드럽게, 길이로 이어 옅어짐, 옅은 먼지 결. 12-02 검토 2차에서 고리 무늬 주사선은 뺌) + 눈의 뜨거운 점과 빛 번짐. 노드 `fx_search_cone`, `fx_search_flare`, `fx_search_halo`. 효과 0x27649958c6ff5819 / 0xccd5ded3bd7e0f92(수명 1e10)지만 탐지 동작이라 액티브. 방향은 게임 yaw 뼈가 훑는 한 순간(+X 에서 -30 도, 2D 네 보기에서 옆모습이 보이게) [근사]
  - 대조 그림 `보고서\게임조작\그림\오토마톤_효과_20261202.png`(위키 | 기본 | 효과), 사이트 셰이더 값 `..\효과_목록.json`(환풍구_열기, 환풍구_연기, 탐조등, '사이트_움직임' 칸)
- 일루미닛 계열 복합 효과(에너지 막, 흐르는 발광, 포털, 화면)의 게임 값은 `..\효과_목록.json`(형식 `보고서\게임조작\검토_일루미닛_복합효과_20261201.md`)
