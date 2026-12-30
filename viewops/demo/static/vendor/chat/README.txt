AI 대화 기록 팝업에서 대화를 마크다운으로 그릴 때 쓰는 라이브러리 (hub/static/chatmd.js 가 팝업을 처음 열 때만 불러온다)
- marked.umd.js : marked 18.4.5 (MIT) — marked-LICENSE.txt
- purify.min.js : DOMPurify 3.5.2 (Apache-2.0 로 사용) — dompurify-LICENSE.txt
- highlight.min.js : highlight.js 11.13.0 (BSD-3-Clause) — highlightjs-LICENSE.txt
구조도(mermaid)는 허브 화면이 아니라 분리된 보기 틀(/viewer) 안에서 그리므로 vendor/view 에 있다.
