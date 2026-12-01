# 철거 시설 3D 모델 (모양만)

과제 `보고서\게임조작\과제_철거물체_3D모델.md`(사용자 지시 2026-11-30). 사이트(superguide) '철거' 계산이 다루는 시설 30 곳에 짝지은 게임 물체 36 개(시설 28 곳). 게임 빌드 26568081(filediver `release/01.007.203`).
직접 고치지 말고 `도구\demolition_models.py models` 로 다시 만든다. 원본(텍스처, 뼈 포함) 파일은 빌드PC `작업공간\철거3D모델_20261130\raw\` 에만 둔다(저장소에 안 넣음).

## 목록과 짝
전체 철거 물체 목록(1,645 개, 등급, 철거력)과 사이트 시설 짝은 `..\..\철거_물체.json`(`도구\demolition_models.py list`). 철거 등급 = 게임 `generated_destruction_settings.dl_bin` 파괴 설정 +28 칸, x 10 = 필요 철거력.

| 사이트 시설 | 게임 unit(content/ 뒤) | 등급 | 사이트 철거력 | 삼각형 | KB | 짝 |
|---|---|---|---|---|---|---|
| 화물 컨테이너 | objectives/obj_common/cargo_container/cargo_container | - | 20 | 7065 | 34.9 | 추정 |
| 불법 방송탑 | objectives/obj_common/truth_transmitter/truth_transmitter_tower | 3 | 30 | 8000 | 42.1 | 맞음 |
| 불법 연구소 | objectives/obj_common/research_station/research_station | 5 | 50 | 8000 | 60.8 | 맞음 |
| 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_small_01 | 4 | 40 | 7999 | 29.8 | 맞음 |
| 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_medium_01 | 4 | 40 | 8000 | 30.2 | 맞음 |
| 타이탄 버그 구멍 | env_bugs/assets/gameplay/bug_spawner_large_01 | 4 | 40 | 8000 | 30.1 | 맞음 |
| 포자 스퓨어 | env_bugs/assets/gameplay/bug_fog_generator | 5 | 50 | 7999 | 28.6 | 맞음 |
| 슈리커 둥지 | env_bugs/assets/gameplay/bug_spawner_shrieker | 6 | 60 | 7999 | 30.1 | 맞음 |
| 인스페티드 타워 | env_bugs/assets/gameplay/city_bug_spawner_shrieker/city_bug_spawner_shrieker_base, _middle, _top | 5 | 50 | 7998, 7999, 8000 | 30.2, 29.4, 31.3 | 추정 |
| 스포어 렁 | objectives/obj_bugs/hive_world_spore_lung/hive_world_spore_lung | 5 | 50 | 8000 | 45.2 | 맞음 |
| 오토마톤 제조소 | env_cyborg/gameplay/spawner_factory/cyborg_spawner_factory | 4 | 40 | 8000 | 56.9 | 맞음 |
| 대형 제조소 | env_cyborg/gameplay/colony_cyborg_spawner/colony_cyborg_spawner | 5 | 50 | 8000 | 65.1 | 맞음 |
| 탐지 탑 | objectives/obj_cyborgs/cyborg_detector_tower/cy_detector_tower | 5 | 50 | 8000 | 51.9 | 맞음 |
| 스트라타젬 교란기 | objectives/obj_cyborgs/cyborg_strategem_blocker/cyborg_strategem_blocker_base | 5 | 50 | 8000 | 59.2 | 맞음 |
| 건십 시설 | objectives/obj_cyborgs/cyborg_gunship_spawner/cyborg_gunship_spawner | 6 | 60 | 7999 | 63.9 | 맞음 |
| 궤도 캐넌 | objectives/obj_cyborgs/cyborg_orbital_cannon/cy_orbital_cannon | 6 | 60 | 8000 | 62.3 | 맞음 |
| 연료 저장고 | env_cyborg/gameplay_structures/cy_refinery_01 | 6 | 60 | 8000 | 59.5 | 추정 |
| 바이오 프로세서 | objectives/obj_cyborgs/cyborg_chemicals_backpack/conversion_drug_distillery_01 | 4 | 40 | 8000 | 50.9 | 추정 |
| 메가팩토리 게이트 | env_cyborg/factory_cities/buildings/animated_components/kit_outerwall_gate/kit_outerwall_gate | 4 | 40 | 2568 | 14.8 | 맞음 |
| 테러리스트 기념물 | env_cyborg/factory_cities/props/statue_01, _02, _03 | 3 | 30 | 8000 | 75.6, 73.5, 61.4 | 맞음 |
| 전송 네트워크 | objectives/obj_cyborgs/cyborg_network_tower/cy_network_tower(탑), cy_network_tower_dish(송신기 판) | 3, 1 | 30 | 4178, 680 | 30.3, 5.0 | 맞음 |
| 지휘 벙커 | objectives/obj_cyborgs/cyborg_command_bunker/cyborg_command_bunker | 9 | (체력으로만) | 6994 | 42.4 | 맞음 |
| 냉각 탑 | objectives/obj_cyborgs/cyborg_cooling_structure/cyborg_cooling_structure | 5 | 50 | 8000 | 68.3 | 맞음 |
| 착륙한 워프 함선 | objectives/obj_illuminate/il_encounter_ship/il_encounter_ship_landed | 5 | 50 | 8000 | 41.4 | 맞음 |
| 워프 게이트웨이 | env_illuminate/gameplay/il_spawner | 4 | 40 | 7999 | 74.4 | 추정 |
| 번개 첨탑 | env_illuminate/gameplay/il_teslatower | **3** | **20** | 7999 | 45.3 | 맞음(값 다름) |
| 게이저 | env_illuminate/gameplay/il_turret_01(Gazer), il_turret_tactical_obj(Gazer MK2) | 2, 5 | 20 | 7917 | 41.8, 41.9 | 맞음 |
| 인지 분열기 배터리 | objectives/obj_illuminate/il_stratagem_scrambler/il_scrambler_battery | 3 | 30 | 2080 | 11.8 | 맞음 |
| 모노리스 | objectives/obj_illuminate/il_monolith/il_monolith | 6 | 60 | 8000 | 28.4 | 맞음 |
| 게이저 스파이어 | env_illuminate/gameplay/il_laser_tower | 6 | 60 | 7999 | 33.5 | 추정 |
| 스토커 둥지 | (따로 된 물체 없음) | - | 40 | - | - | 못 찾음 |

- '맞음' = 이름이 같은 시설이고 등급 x 10 = 사이트 철거력. '추정' = 이름이 덜 분명함. 근거와 메모는 `철거_물체.json` `사이트_시설`, 각 `<이름>_info.json` `메모`
- **사이트와 다른 값**: 번개 첨탑 게임 등급 3(철거력 30) 대 사이트 20(원자료 'Illuminate Tesla Tower' 체력 200 은 사이트와 같음). 게이저 MK2 는 등급 5(50)
- 화물 컨테이너는 파괴 설정에 이 unit 이름이 없어 등급을 모름
- 인스페티드 타워 받침, 메가팩토리 게이트는 filediver 이름 목록에 없어 이름 해시(`<info>.unit_해시`)로 뽑음
- 게이저 스파이어(il_laser_tower)는 위의 공이 받침에서 24 m 위에 떠 있고 가운데 몸체가 안 보임(바인드 자세, 몸체가 다른 unit 이거나 숨은 조각일 수 있음, 확인 안 함)

## 무엇이 들었나
- 게임이 기본으로 보이는 조각만(숨은 조각, 그림자, 충돌 뺌). 부서진 뒤 잔해(이름에 rubble, destroyed, debris, broken, gib)는 뺌. 본 메시(이름 g_ 로 시작)가 있으면 그것만, 없으면 이름 없는 조각 중 테두리 상자가 거의 같은 무리(LOD 사슬)에서 면이 가장 많은 하나만. 본 메시가 LOD1 뿐인 게이저 두 개는 LOD1 을 씀
- 바인드 자세(움직이는 문, 포탑도 기본 자리), 재질 하나(`body`, 미리보기 회색), 위치와 법선만, 8,000 면 목표(Blender Decimate collapse, 원본이 적으면 그대로), Draco(적, 캐릭터 모델과 같은 설정)
- 좌표: glTF 표준(Y 위, 앞 -Z), m, 유닛 원점. 버그 구멍류는 땅속 굴까지 들어 있어 y 가 -6 ~ -22 m 까지 내려감
- three.js 는 `GLTFLoader` 에 `DRACOLoader`

## 만든 방법
`py -3.14 -X utf8 도구\demolition_models.py list` 뒤 `models`(36 개 약 2 분 반). 자세 계산과 Blender 줄이기는 `도구\character_models.py`(Posed, run_blender) 를 씀.
