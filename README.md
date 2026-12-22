# EOHJIN-LEE

이어진(Eohjin Lee)의 이력서와 포트폴리오 페이지입니다.

https://jobless-fish.github.io/EOHJIN-LEE/

- 한 장짜리 HTML 파일(`index.html`)로 이루어져 있습니다. 이미지와 글꼴이 모두 파일 안에 들어 있습니다.
- 글꼴: [Paperlogy](https://freesentation.blog/paperlogyfont) (SIL Open Font License)
- 경력 장의 디자인·영상 작업 14개는 한 줄로 두고 ‹ › 단추나 트랙패드 좌우 밀기로 넘깁니다(위아래 휠은 평소처럼 장을 넘기고, 폰에서는 3열로 펼칩니다). 누르면 크게 봅니다. 영상 3편은 같은 창에서 유튜브 플레이어(youtube-nocookie)로 재생하고, 창을 닫거나 다음으로 넘기면 플레이어를 지워 소리도 함께 멈춥니다.
- 프로젝트 장의 도구모음, MD Editor, NewsRom : ANDI, auction-radar, DEVPOLIST, LUNA CRUENTA 카드는 마우스를 올리면 실제 화면을 작게 미리 보여 주고, 누르면 페이지 안의 창(앱 인 앱)으로 엽니다. NewsRom과 auction-radar 서버는 이 사이트에서만 iframe을 허용합니다. auction-radar는 해설 화면(`/explain.html`)으로 엽니다. 도구모음은 창 안에서 도구를 그대로 쓸 수 있게 파일 받기와 클립보드 복사를 허용합니다. MD Editor도 창 안에서 저장·복사가 되도록 같은 권한을 줍니다. MD Editor와 DEVPOLIST는 Esc를 자기 기능(목록 닫기 등)에 쓰므로 창은 × 단추나 바깥을 눌러 닫습니다.
- LUNA CRUENTA는 이 사이트와 주소가 같아서, 방문자가 페이지를 한 번이라도 누른 뒤면 iframe 설정과 상관없이 게임 음악이 저절로 납니다. 그래서 작은 미리보기만은 게임 파일을 받아 소리 출력을 0으로 낮추는 코드를 앞에 붙여 띄우고, 눌러서 연 창에서는 소리가 그대로 납니다. 게임 안을 누른 뒤에도 Esc로 창이 닫힙니다.

## 글 고치기

1. 저장소에서 `index.html`만 받아 크롬이나 엣지로 엽니다. 로컬 파일로 열거나 게시본 주소 끝에 `?edit`을 붙이면 편집이 켜집니다.
2. 인트로가 끝난 뒤 고칠 글을 더블클릭하고, 고친 다음 Enter를 누릅니다(줄바꿈은 Shift+Enter, 취소는 Esc).
3. 처음 저장할 때 한 번만 지금 열린 그 `index.html`을 고르면 그 파일에 바로 덮어씁니다. 다음부터는 고르지 않고 바로 저장됩니다.
   - 이름이 다른 파일을 고르면 저장하지 않습니다. 브라우저는 로컬 파일들의 기억을 함께 쓰므로, 예전에 다른 이름(예: `scroll bow.html`)으로 골라 둔 파일에 저장되지 않도록 파일 경로마다 따로 기억합니다.
   - 크롬·엣지가 아닌 브라우저는 파일에 바로 쓸 수 없어서, 처음 한 번 같은 파일을 골라 읽은 뒤 수정본을 `index.html`로 내려받습니다.
4. 고친 `index.html`을 저장소에 올리면(Add file → Upload files → Commit changes) 1분쯤 뒤 사이트에 반영됩니다.
   - 받은 뒤에 저장소의 `index.html`이 바뀌었다면 새로 받아서 고쳐야 그 사이의 변경이 지워지지 않습니다.
