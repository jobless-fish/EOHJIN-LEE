three.js 0.169.0 (MIT 라이선스, LICENSE 참고) — 길잡이 유령(3D)을 그리는 데만 쓴다. 허브는 빌드 도구가 없어서 파일을 그대로 넣었다.
출처: npm 패키지 three@0.169.0
  build/three.module.min.js                    → three.module.min.js (그대로)
  examples/jsm/loaders/GLTFLoader.js           → addons/loaders/GLTFLoader.js
  examples/jsm/utils/BufferGeometryUtils.js    → addons/utils/BufferGeometryUtils.js
바꾼 것: 두 addons 파일의 `from 'three'` 를 `from '../../three.module.min.js'` 로만 바꿈(import map 없이 불러오려고).
  examples/jsm/controls/OrbitControls.js       → addons/controls/OrbitControls.js (import 경로만 상대 경로로 바꿈, 3D 더미 탭용)
