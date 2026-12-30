[GitHub] 화면의 README 팝업에서 GitHub 와 같은 서식으로 보여 줄 때 쓰는 스타일 (hub/static/github.js 가 팝업을 열 때만 불러온다)
- github-markdown-light.css · github-markdown-dark.css : github-markdown-css 5.9.0 (MIT) — github-markdown-css-LICENSE.txt
글 자체는 GitHub 가 만든 HTML 을 받아 DOMPurify(vendor/chat)로 거른 뒤, 허브 화면과 섞이지 않게 섀도 DOM 안에 넣는다.
