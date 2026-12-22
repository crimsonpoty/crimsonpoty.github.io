# crimsonpoty 포트폴리오

빌드 없는 정적 사이트다. 로컬에서 `index.html` 을 더블클릭하면 그대로 뜨고, GitHub Pages 에 올리면 같은 화면이 된다.

## 구조

```
index.html              한 페이지 포트폴리오(히어로, 지표, AI 섹션, 케이스, 목록)
assets/css/style.css    공용 스타일(라이트/다크 자동, Pretendard 보강)
assets/js/render.js     데이터를 읽어 그리는 로직
data/portfolio.generalized.js   내용 데이터(일반화, 공개용) <- 레이아웃과 분리된 유일한 내용 파일
assets/img/             이미지(현재는 자리표시, 공개 전 실제 화면으로 교체하고 비식별)
.nojekyll               GitHub Pages 의 Jekyll 처리 끄기
```

테마는 `index.html?theme=light` 또는 `?theme=dark` 로 강제할 수 있다. 값이 없으면 시스템 설정을 따른다.

## 핵심 설계: 데이터와 표현 분리

- 내용은 `data/portfolio.generalized.js` 하나에 모았다. 레이아웃은 이 파일을 읽어 그린다.
- 실제 정보 버전은 `data/portfolio.real.js` 로 따로 만든다. 같은 구조로 `window.PORTFOLIO` 를 채우고, HTML 의 data 스크립트 경로만 real 파일로 바꾸면 된다.
- `data/portfolio.real.js` 는 `.gitignore` 에 있어 공개 저장소에 올라가지 않는다. 집에서만 만들고 로컬에만 둔다.

## 로컬 확인

1. `index.html` 더블클릭. 브라우저에서 그대로 뜬다(서버 불필요).
2. 케이스, 이미지, AI 섹션, 목록이 모두 보이는지 본다.
3. 라이트와 다크 양쪽을 본다(`?theme=light`, `?theme=dark`).

## GitHub Pages 올리기 (공개)

1. 저장소 이름을 `crimsonpoty.github.io` 로 만든다(사용자 사이트, 계정당 하나).
2. 첫 커밋 전에 git 신원을 맞춘다: `git config user.name "crimsonpoty"` / `git config user.email "crimson_88@naver.com"`.
3. 이 폴더 전체를 push 한다. `data/portfolio.real.js` 는 올라가지 않는지 확인한다.
4. 저장소 Settings -> Pages 에서 소스를 main 브랜치 루트로 켠다.
5. 몇 분 뒤 `https://crimsonpoty.github.io/` 에서 로컬과 같은 화면이 나오는지 확인한다.

## 로컬이 Pages 에서 깨지는 함정 세 가지

- 대소문자: Pages 는 파일명 대소문자를 구분한다. 링크의 철자를 파일명과 똑같이 맞춘다.
- 경로: 절대경로(`/assets/...`) 대신 상대경로(`assets/...`, `../assets/...`)를 쓴다. 이 scaffold 는 이미 상대경로다.
- Jekyll: `_` 로 시작하는 파일이 무시된다. `.nojekyll` 로 껐다.

## 실제 정보 버전 (집에서)

- `data/portfolio.generalized.js` 를 복사해 `data/portfolio.real.js` 로 만들고, codex 로 실제 회사/제품/수치를 채운다.
- 실제 화면 이미지는 민감 부분을 블러한 뒤 넣는다(아래).
- real 파일과 실제 이미지는 공개 저장소에 올리지 않는다(`.gitignore` 로 차단됨).

## 이미지 블러

`tools/blur_regions.py` 로 표시한 영역을 가린다.
1. 원본 이미지를 복사한다.
2. 사본에서 가릴 곳을 형광 마젠타(`#FF00FF`)로 꽉 채워 칠하고 `*.marked.png` 로 저장한다.
3. 실행: `python -I tools/blur_regions.py --original 원본.png --marked 사본.marked.png --out 결과.png --mode mosaic`
   - mode: `blur`(가우시안) / `mosaic`(모자이크) / `fill`(검정채움). 민감 텍스트는 mosaic 또는 fill 권장.
