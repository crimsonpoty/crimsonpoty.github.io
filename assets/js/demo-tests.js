/* 통합 시험 상태 화면 시뮬레이션. 시험 이름, 수치, 기록은 모두 가상으로 지었다.
   판정 수, 진행률, 필터의 숫자는 시험 결과 행에서 계산한다. */
(function () {
  "use strict";
  var D = window.EcgDemo;
  var W = 724, H = 304;            // 제품 화면 칸의 크기
  var T0 = -2;                     // 여섯 번째 시험이 시작한 시각

  /* 시험 정의. nom: 실제 걸리는 시간(초)으로 표시할 값, d: 시연에서 보여 주는 길이(초)
     steps: [설명, [[출처, 사건], ...]]  출처: dev 가상 장치, app 제품, srv 시험 서버 */
  var TESTS = [
    { id: "FLOW-01", name: "로그인", scr: "login", nom: 9.8, steps: [["계정 입력", [["app", "로그인 창 표시"]]], ["로그인 확인", [["app", "시작 화면으로 이동"]]]], exp: "시작 화면 표시", act: "시작 화면 표시" },
    { id: "FLOW-02", name: "환자 추가", scr: "patient", nom: 11.4, steps: [["환자 정보 입력", [["app", "환자 추가 창 표시"]]], ["저장 후 목록 확인", [["app", "목록 1행 추가"]]]], exp: "목록에 환자 1명 추가", act: "목록에 환자 1명 추가" },
    { id: "FLOW-03", name: "심전도 기록 가져오기", scr: "load", nom: 12.6, steps: [["기록 파일 선택", [["app", "가져오기 시작"]]], ["분석 완료 대기", [["app", "분석 완료 신호"]]]], exp: "분석 완료, 기록 24시간", act: "분석 완료, 기록 24시간" },
    { id: "FLOW-04", name: "분석 결과 열기", scr: "open", nom: 15.1, steps: [["결과 열기", [["app", "파형 표시"]]], ["화면 이동과 값 비교", [["app", "화면 7개 표시 확인"]]]], exp: "박동 수가 기준값과 같음", act: "박동 수가 기준값과 같음" },
    { id: "FLOW-05", name: "보고서 미리보기", scr: "report", nom: 14.1, steps: [["보고서 만들기", [["app", "미리보기 표시"]]], ["PDF 저장 확인", [["app", "파일 저장 완료"]]]], exp: "보고서 6쪽 저장", act: "보고서 6쪽 저장" },
    { id: "USB-01", name: "USB 기록 다운로드", scr: "usb", nom: 21.3, d: 6, steps: [["가상 장치 연결", [["dev", "USB 장치 연결"], ["app", "장치 인식"]]], ["기록 다운로드", [["app", "다운로드 시작"], ["dev", "블록 2,912개 전송"]]], ["원본과 바이트 비교", [["app", "파일 저장 완료"]]]], exp: "저장 이미지와 바이트 일치", act: "182 MB 전부 일치" },
    { id: "USB-02", name: "다운로드 중 장치 분리", scr: "usbcut", nom: 28.7, d: 7, steps: [["다운로드 시작", [["app", "다운로드 시작"]]], ["62% 에서 장치 분리", [["dev", "USB 분리 (블록 1,805)"], ["app", "연결 끊김 감지"]]], ["안내 창 확인", [["app", "오류 안내 창 표시"]]], ["다시 연결해 이어받기", [["dev", "USB 다시 연결"], ["app", "블록 1,805 부터 이어받기"]]]], exp: "오류 안내 뒤 이어받기, 파일 일치", act: "안내 창 0.4초 뒤 표시, 파일 일치", bad: ["진행률 62% 에서 멈춤. 30초 동안 안내 창 없음", 1] },
    { id: "BLE-01", name: "실시간 연결과 파형 표시", scr: "ble", nom: 18.2, d: 5.5, steps: [["장치 검색과 연결", [["dev", "광고 시작"], ["app", "장치 연결"]]], ["실시간 파형 수신", [["dev", "합성 심전도 송신 (250 Hz)"], ["app", "파형 표시"]]], ["보낸 신호와 비교", [["app", "수신 샘플 2,500개"]]]], exp: "보낸 샘플과 표시 샘플 일치", act: "2,500개 일치, 누락 0" },
    { id: "BLE-02", name: "연결 끊김 뒤 자동 재연결", scr: "blere", nom: 31.5, d: 7, steps: [["실시간 파형 수신", [["dev", "합성 심전도 송신"]]], ["무선 연결 끊기", [["dev", "연결 강제 종료"], ["app", "신호 끊김 표시"]]], ["자동 재연결 대기", [["app", "재연결 시도 2회"], ["dev", "연결 수락"]]], ["파형 재개 확인", [["app", "파형 표시 재개"]]]], exp: "10초 안에 재연결, 끊긴 구간 표시", act: "6.2초 뒤 재연결, 끊긴 구간 표시", bad: ["재연결 뒤 시각이 끊긴 시간만큼 밀림", 3] },
    { id: "SRV-01", name: "서버 무응답 처리", scr: "server", nom: 24.0, d: 5.5, steps: [["환자 목록 요청", [["app", "목록 요청"], ["srv", "요청 수신"]]], ["서버 응답 막기", [["srv", "응답 보류"], ["app", "응답 없음 안내"]]], ["응답 재개", [["srv", "응답 재개"], ["app", "목록 갱신"]]]], exp: "안내 표시, 화면 멈춤 없음, 복구", act: "5초 뒤 안내, 조작 가능, 목록 복구" },
    { id: "REC-01", name: "손상된 기록 가져오기", scr: "corrupt", nom: 16.8, d: 4, steps: [["손상 기록 만들기", [["dev", "블록 2곳 손상"]]], ["가져오기", [["app", "손상 구간 제외 안내"]]]], exp: "손상 구간 2곳만 제외", act: "2곳 제외, 나머지 정상 분석" },
    { id: "CHK-01", name: "기대값을 바꿔 검출력 확인", scr: "mutate", nom: 12.1, d: 5, steps: [["기대값 하나를 일부러 변경", [["app", "V 박동 기대값 12 -> 13"]]], ["불합격이 나오는지 확인", [["app", "불일치 1건 검출"]]]], exp: "시험이 불일치를 찾아냄", act: "불일치 1건 검출 (기대 13, 실제 12)" }
  ];
  var FIRST = 5, at0 = T0;
  TESTS.forEach(function (x, i) { x.i = i; if (i >= FIRST) { x.t0 = at0; at0 += x.d; x.t1 = at0; } });
  var END = at0;
  function rows(ids, bad) {
    return ids.map(function (i) { var x = TESTS[i], b = bad.indexOf(i) >= 0; return { x: x, v: b ? "fail" : "pass", sec: b ? 30 + x.nom * .4 : x.nom, why: b ? x.bad[0] : "" }; });
  }
  var ALL = TESTS.map(function (x) { return x.i; });
  var HIST = [
    { no: 127, name: "전체 회차", when: "오늘 09:12", rows: rows(ALL, []) },
    { no: 126, name: "장애 재현", when: "어제 17:40", rows: rows(ALL.slice(FIRST), []) },
    { no: 125, name: "전체 회차", when: "어제 14:05", rows: rows(ALL, [8]) },
    { no: 124, name: "전체 회차", when: "그제 16:31", rows: rows(ALL, [6, 8]) },
    { no: 123, name: "핵심 흐름", when: "그제 11:20", rows: rows(ALL.slice(0, FIRST), []) }
  ];
  function count(rs) { var c = { pass: 0, fail: 0 }; rs.forEach(function (r) { c[r.v]++; }); return c; }
  function dur(s) { s = Math.round(s); return s < 60 ? s + "초" : Math.floor(s / 60) + "분 " + s % 60 + "초"; }

  /* ---- 제품 화면(일반화한 그림) ---- */
  var FONT = '"Pretendard Variable","Malgun Gothic",sans-serif', INK = "#27324a", SUB = "#7a869c", ACC = "#3f63e6";
  var BEAT = (function () { var t = [], c = [], x = .2; while (x < 40) { t.push(x); c.push(x > 4 && x < 4.8 ? 2 : 0); x += c[c.length - 1] ? 1.15 : .78; } return D.synth({ times: t, cls: c }, 0, 40 * D.FS, { seed: 3 }); })();
  function box(c, x, y, w, h, f, s, r) { c.beginPath(); r = r == null ? 8 : r; c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = 1; c.stroke(); } }
  function txt(c, s, x, y, size, col, w, al) { c.font = (w || 400) + " " + size + "px " + FONT; c.fillStyle = col || INK; c.textAlign = al || "left"; c.fillText(s, x, y); c.textAlign = "left"; }
  function btn(c, s, x, y, w, on) { box(c, x, y, w, 32, on ? ACC : "#fff", on ? null : "#c6cede", 7); txt(c, s, x + w / 2, y + 21, 14, on ? "#fff" : INK, 600, "center"); }
  function bar(c, x, y, w, p, col) { box(c, x, y, w, 12, "#e4e9f2", null, 6); if (p > .01) box(c, x, y, Math.max(12, w * p), 12, col || ACC, null, 6); }
  function click(c, x, y, p) { if (p < 0 || p > 1) return; c.beginPath(); c.arc(x, y, 8 + 16 * p, 0, 7); c.strokeStyle = "rgba(240,140,30," + (1 - p) + ")"; c.lineWidth = 3; c.stroke(); }
  function dialog(c, head, body, col) { c.fillStyle = "rgba(30,40,65,.28)"; c.fillRect(0, 0, W, H); box(c, 150, 84, 424, 136, "#fff", null, 12); box(c, 150, 84, 424, 6, col, null, 3); txt(c, head, 174, 124, 17, INK, 700); txt(c, body, 174, 152, 14, SUB); btn(c, "확인", 474, 174, 80, true); }
  function wave(c, x, y, w, h, t, from, to, col) {      // 5초 창을 덮어쓰는 파형. from..to(초)에는 신호가 없다
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
    var pxs = w / 5; D.paper(c, w, h, pxs, pxs * .4, 0, h * .62, null, "#e3e9f4");
    var cur = t % 5; c.strokeStyle = col || "#0b8f82"; c.lineWidth = 1.6; c.lineJoin = "round";
    [[0, cur, t - cur], [cur + .15, 5, t - cur - 5]].forEach(function (s) {
      var a = s[0], b = s[1]; if (s[2] + a < 0) a = -s[2]; if (b <= a) return;
      var i0 = Math.round((s[2] + a) * D.FS), n = Math.round((b - a) * D.FS), g0 = from == null ? 1e9 : Math.round(from * D.FS), g1 = from == null ? 1e9 : Math.round(to * D.FS), sub = BEAT.subarray(i0, i0 + n);
      D.trace(c, sub, a * pxs, pxs / D.FS, h * .62, pxs * .4, 0, Math.min(n, g0 - i0)); D.trace(c, sub, a * pxs, pxs / D.FS, h * .62, pxs * .4, Math.max(0, g1 - i0), n);
    });
    c.restore();
  }
  function list(c, x, y, w, items, on) { items.forEach(function (s, i) { box(c, x, y + i * 38, w, 32, i === on ? "#e7edff" : "#f6f8fc", i === on ? "#a9bcf7" : null, 6); txt(c, s, x + 12, y + i * 38 + 21, 14, INK, i === on ? 600 : 400); }); }
  function seg(p, a, b) { return Math.max(0, Math.min(1, (p - a) / (b - a))); }
  function device(c, on, s) { box(c, 24, 58, 200, 220, "#f6f8fc", "#dfe5f0", 10); box(c, 84, 82, 80, 96, on ? "#dff3ee" : "#fbe4e4", on ? "#58bda9" : "#e88a8a", 18); box(c, 108, 116, 32, 22, on ? "#58bda9" : "#e88a8a", null, 5); txt(c, "가상 장치", 124, 208, 15, INK, 700, "center"); txt(c, s, 124, 232, 13, on ? "#0b7f70" : "#c93f3f", 600, "center"); }

  var SCR = {
    login: function (c, p) { box(c, 232, 52, 260, 226, "#f6f8fc", "#dfe5f0", 12); txt(c, "로그인", 362, 92, 19, INK, 700, "center"); [["계정", "tester".slice(0, Math.floor(seg(p, 0, .3) * 7))], ["비밀번호", "••••••••".slice(0, Math.floor(seg(p, .3, .5) * 9))]].forEach(function (r, i) { box(c, 256, 110 + i * 46, 212, 34, "#fff", "#c6cede", 6); txt(c, r[1] || r[0], 268, 132 + i * 46, 14, r[1] ? INK : SUB); }); btn(c, "로그인", 256, 214, 212, true); click(c, 362, 230, seg(p, .55, .75)); if (p > .8) box(c, 0, 0, W, H, "rgba(255,255,255,.0)"); if (p > .8) { box(c, 232, 252, 260, 26, "#dff3ee", null, 6); txt(c, "로그인했습니다", 362, 270, 13, "#0b7f70", 700, "center"); } },
    patient: function (c, p) { list(c, 24, 64, 300, ["환자 01", "환자 02", "환자 03"].concat(p > .7 ? ["환자 04 (새로 추가)"] : []), p > .7 ? 3 : -1); box(c, 348, 58, 350, 220, "#f6f8fc", "#dfe5f0", 10); txt(c, "환자 추가", 370, 90, 16, INK, 700); ["이름  환자 04", "번호  ID-1004", "성별  F"].forEach(function (s, i) { box(c, 370, 106 + i * 40, 306, 32, "#fff", "#c6cede", 6); if (p > .12 + i * .12) txt(c, s, 382, 127 + i * 40, 14); }); btn(c, "저장", 586, 234, 90, true); click(c, 631, 250, seg(p, .5, .68)); },
    load: function (c, p) { txt(c, "기록 가져오기", 24, 88, 17, INK, 700); list(c, 24, 104, 676, ["record-01.dat    24시간    182 MB"], 0); txt(c, p < .95 ? "분석하는 중" : "분석 완료", 24, 184, 14, SUB, 600); bar(c, 24, 196, 676, seg(p, .1, .95), p < .95 ? ACC : "#22a06b"); txt(c, Math.round(seg(p, .1, .95) * 100) + "%", 700, 184, 14, INK, 700, "right"); },
    open: function (c, p) { box(c, 24, 58, 676, 84, "#f6f8fc", "#dfe5f0", 8); c.beginPath(); for (var i = 0; i < 660; i += 3) { var v = 108 - 22 * Math.sin(i / 105) - 9 * D.noiseAt(i); if (i) c.lineTo(32 + i, v); else c.moveTo(32, v); } c.strokeStyle = "#7f97e8"; c.lineWidth = 1.5; c.stroke(); c.fillStyle = "#f08c1e"; c.fillRect(32 + 640 * p, 62, 2, 76); wave(c, 24, 154, 676, 124, 5 + p * 4); },
    report: function (c, p) { txt(c, "보고서 미리보기", 24, 84, 17, INK, 700); for (var i = 0; i < 6; i++) { if (p < i * .1) break; var x = 24 + i * 114; box(c, x, 100, 102, 142, "#fff", "#cfd7e6", 5); box(c, x + 10, 112, 50, 7, "#9fb1ee", null, 3); for (var k = 0; k < 6; k++) box(c, x + 10, 128 + k * 9, 82 - (k * 13) % 30, 4, "#e2e7f1", null, 2); c.save(); c.beginPath(); c.rect(x + 10, 190, 82, 40); c.clip(); c.strokeStyle = "#8fa0c0"; c.lineWidth = 1; D.trace(c, BEAT.subarray(i * 900, i * 900 + 700), x + 10, .12, 218, 18); c.restore(); } if (p > .75) txt(c, "report-01.pdf 저장 완료 (6쪽)", 24, 270, 14, "#0b7f70", 700); },
    usb: function (c, p) { device(c, p > .08, p > .08 ? "USB 연결됨" : "연결 대기"); var q = seg(p, .2, .8); txt(c, "기록 다운로드", 252, 86, 17, INK, 700); txt(c, Math.round(q * 182) + " / 182 MB", 700, 86, 14, SUB, 600, "right"); bar(c, 252, 100, 448, q, q < 1 ? ACC : "#22a06b"); wave(c, 252, 130, 448, 104, 1 + p * 6); if (p > .82) { box(c, 252, 244, 448, 34, "#dff3ee", null, 7); txt(c, "저장 이미지와 바이트 비교: 전부 일치", 268, 266, 14, "#0b7f70", 700); } },
    usbcut: function (c, p, bad) {
      var on = p < .30 || p > .78 && !bad, q = p < .30 ? seg(p, .02, .30) * .62 : p > .8 && !bad ? .62 + .38 * seg(p, .8, .97) : .62;
      device(c, on, on ? (p > .5 ? "다시 연결됨" : "USB 연결됨") : "분리됨"); txt(c, "기록 다운로드", 252, 86, 17, INK, 700); txt(c, Math.round(q * 100) + "%", 700, 86, 15, on ? INK : "#c93f3f", 700, "right"); bar(c, 252, 100, 448, q, q >= 1 ? "#22a06b" : on ? ACC : "#e36a6a");
      for (var i = 0; i < 96; i++) { var k = i / 96; box(c, 252 + (i % 24) * 18.7, 134 + Math.floor(i / 24) * 26, 15, 20, k < q ? (k >= .62 ? "#7ccbb8" : "#a9bcf7") : "#e9edf5", null, 3); }
      if (p > .8 && !bad) txt(c, "블록 1,805 부터 이어받는 중", 252, 264, 14, "#0b7f70", 700);
      if (!bad && p > .45 && p < .74) { dialog(c, "장치 연결이 끊어졌습니다", "받은 구간까지 저장했습니다. 다시 연결하면 이어받습니다.", "#e5484d"); click(c, 514, 190, seg(p, .66, .74)); }
      if (bad && p > .4) { box(c, 252, 246, 448, 32, "#fdeaea", null, 7); txt(c, "30초 동안 화면 변화 없음", 268, 267, 14, "#c93f3f", 700); }
    },
    ble: function (c, p, bad, t) { list(c, 24, 64, 200, ["장치 A   -48 dBm", "장치 B   -61 dBm", "장치 C   -74 dBm"], p > .2 ? 0 : -1); click(c, 124, 80, seg(p, .12, .28)); txt(c, p > .3 ? "실시간 파형" : "연결하는 중", 252, 82, 16, INK, 700); txt(c, p > .3 ? "77 bpm" : "", 700, 82, 18, "#0b8f82", 700, "right"); if (p > .3) wave(c, 252, 96, 448, 138, 5 + (p - .3) * 7); else box(c, 252, 96, 448, 138, "#f6f8fc", "#dfe5f0"); if (p > .75) { box(c, 252, 244, 448, 34, "#dff3ee", null, 7); txt(c, "보낸 샘플 2,500 / 표시 샘플 2,500", 268, 266, 14, "#0b7f70", 700); } },
    blere: function (c, p, bad) {
      var t = 5 + p * 8, cut = 5 + .28 * 8, back = 5 + .72 * 8, lost = p > .28 && p < .72;
      txt(c, "실시간 파형", 24, 82, 16, INK, 700); txt(c, lost ? "--" : "77 bpm", 700, 82, 18, lost ? "#c98a00" : "#0b8f82", 700, "right");
      wave(c, 24, 96, 676, 138, t, cut, Math.max(cut, Math.min(back, t)));
      if (lost) { box(c, 24, 244, 676, 34, "#fff4d9", null, 7); txt(c, "신호가 끊겼습니다. 다시 연결하는 중 (" + (p < .5 ? 1 : 2) + " / 5)", 40, 266, 14, "#8a6100", 700); }
      else if (p >= .72) { box(c, 24, 244, 676, 34, bad ? "#fdeaea" : "#dff3ee", null, 7); txt(c, bad ? "재연결 뒤 표시 시각이 6.2초 늦음" : "다시 연결했습니다. 끊긴 구간 6.2초를 빈 구간으로 표시합니다", 40, 266, 14, bad ? "#c93f3f" : "#0b7f70", 700); }
    },
    server: function (c, p) { var wait = p > .15 && p < .75, back = p >= .75; txt(c, "환자 목록", 24, 84, 17, INK, 700); txt(c, back ? "방금 갱신" : wait ? "갱신하는 중" : "갱신 요청", 700, 84, 13, SUB, 600, "right"); list(c, 24, 100, 676, ["환자 01   정상", "환자 02   정상", "환자 03   " + (back ? "알람 확인 필요" : "정상")], back ? 2 : -1); if (p > .38 && !back) { box(c, 24, 226, 676, 50, "#fff4d9", null, 8); txt(c, "서버가 응답하지 않습니다", 42, 248, 15, "#8a6100", 700); txt(c, "마지막으로 받은 목록을 표시합니다. " + Math.max(1, Math.ceil((.75 - p) * 12)) + "초 뒤 다시 시도합니다.", 42, 267, 13, "#8a6100"); } if (back) { box(c, 24, 226, 676, 34, "#dff3ee", null, 8); txt(c, "서버 연결이 복구되어 목록을 갱신했습니다", 42, 248, 14, "#0b7f70", 700); } },
    corrupt: function (c, p) { txt(c, "기록 블록 검사", 24, 84, 17, INK, 700); for (var i = 0; i < 160; i++) { var b = i === 47 || i === 48 || i === 113, done = i / 160 < seg(p, .05, .7); box(c, 24 + (i % 32) * 21.2, 100 + Math.floor(i / 32) * 26, 17, 20, !done ? "#e9edf5" : b ? "#e5484d" : "#8fd3c2", null, 3); } if (p > .72) { box(c, 24, 240, 676, 36, "#fff4d9", null, 7); txt(c, "손상 구간 2곳을 제외하고 나머지를 분석했습니다", 40, 263, 14, "#8a6100", 700); } },
    mutate: function (c, p) {
      ["항목", "기대값", "실제값", "비교"].forEach(function (s, i) { txt(c, s, [40, 280, 440, 600][i], 82, 14, SUB, 600); });
      [["N 박동", "1,284", "1,284"], ["S 박동", "9", "9"], ["V 박동", p > .3 ? "13" : "12", "12"], ["평균 심박수", "76", "76"]].forEach(function (r, i) {
        var bad = i === 2 && p > .3, y = 94 + i * 38, seen = p > .5 + i * .05; box(c, 24, y, 676, 32, bad ? "#fdeaea" : "#f6f8fc", bad ? "#f0a5a5" : null, 6);
        txt(c, r[0], 40, y + 21, 14, INK, 600); txt(c, r[1], 280, y + 21, 15, bad ? "#c93f3f" : INK, 700); txt(c, r[2], 440, y + 21, 15, INK, 700); if (seen) txt(c, bad ? "불일치" : "일치", 600, y + 21, 14, bad ? "#c93f3f" : "#0b7f70", 700);
      });
      if (p > .72) txt(c, "일부러 바꾼 기대값을 시험이 찾아냈습니다", 24, 272, 14, "#0b7f70", 700);
    }
  };

  function create(root) {
    var S, now = 0, keys = {}, drawn = 0;
    root.className = "demo-app tst";
    root.innerHTML =
      '<div class="t-head"><b>통합 시험 상태</b><span class="t-sum"></span><span class="t-dev"></span></div>' +
      '<div class="t-left"><h6>진행 중</h6><div class="t-live" data-act="run" data-v="128" role="button" tabindex="0"></div><h6>실행 기록</h6><div class="t-hist"></div></div>' +
      '<div class="t-mid"><div class="t-now"></div><canvas class="t-scr"></canvas></div>' +
      '<div class="t-right"><h6>장치와 제품의 기록 대조</h6><div class="t-log"></div><div class="t-ea"></div></div>' +
      '<div class="t-res"><div class="t-fil"></div><div class="t-tab"></div></div>';
    var $ = function (s) { return root.querySelector(s); };
    function html(sel, v) { if (keys[sel] !== v) { keys[sel] = v; $(sel).innerHTML = v; } }

    function reset() { S = { run: 128, test: null, step: null, filter: "all" }; }
    function live(t) {                       // 지금 회차의 상태를 시각에서 계산한다
      var done = rows(ALL.slice(0, FIRST), []), cur = null, p = 0;
      for (var i = FIRST; i < TESTS.length; i++) {
        var x = TESTS[i];
        if (t >= x.t1) done.push({ x: x, v: "pass", sec: x.nom, why: "" });
        else if (t >= x.t0) { cur = x; p = (t - x.t0) / x.d; }
      }
      return { no: 128, name: "전체 회차", when: "방금", rows: done, cur: cur, p: p, total: TESTS.length };
    }
    function run(t) { return S.run === 128 ? live(t) : HIST.filter(function (h) { return h.no === S.run; })[0]; }
    function stepAt(x, p) { return Math.min(x.steps.length - 1, Math.floor(p * x.steps.length)); }
    function badge(v) { return '<em class="v-' + v + '">' + { pass: "합격", fail: "불합격", run: "진행 중" }[v] + "</em>"; }

    // 화면에 보일 시험, 진행 정도, 결과 행
    function focus(R) {
      var x, p = 1, row = null;
      if (S.test != null) { x = TESTS[S.test]; row = R.rows.filter(function (r) { return r.x === x; })[0] || null; }
      if (!x || !row) { if (R.cur) { x = R.cur; p = R.p; row = null; } else { row = row || R.rows.filter(function (r) { return r.v === "fail"; })[0] || R.rows[R.rows.length - 1]; x = row.x; } }
      if (row && S.step != null) p = (Math.min(S.step, x.steps.length - 1) + .93) / x.steps.length;
      else if (row && row.v === "fail") p = (x.bad[1] + .93) / x.steps.length;
      return { x: x, p: p, row: row, bad: !!row && row.v === "fail" };
    }

    function render(t, force) {
      if (force) keys = keys || {};
      var L = live(t), R = run(t), F = focus(R), x = F.x, k = stepAt(x, F.p), n = L.rows.length, c = count(L.rows), spent = 0;
      L.rows.forEach(function (r) { spent += r.sec; }); if (L.cur) spent += L.cur.nom * L.p;
      var all = HIST.map(function (h) { return count(h.rows).fail ? "fail" : "pass"; });
      html(".t-sum", (L.cur ? '<em class="v-run">진행 중 1</em>' : "") + '<em class="v-fail">불합격 ' + all.filter(function (v) { return v === "fail"; }).length + '</em><em class="v-pass">합격 ' + (all.filter(function (v) { return v === "pass"; }).length + (L.cur ? 0 : 1)) + "</em>");
      var off = { usbcut: F.p > .30 && F.p < .78, blere: F.p > .28 && F.p < .72, server: F.p > .15 && F.p < .75 };
      html(".t-dev", [["USB 가상 장치", x.scr === "usbcut" && off.usbcut], ["BLE 가상 장치", x.scr === "blere" && off.blere], ["시험 서버", x.scr === "server" && off.server]].map(function (d) { return '<span class="' + (d[1] ? "off" : "on") + '"><i></i>' + d[0] + "</span>"; }).join(""));

      html(".t-live", '<div class="t-r1">' + badge(L.cur ? "run" : "pass") + "<b>#128 전체 회차</b><span>" + n + " / " + L.total + '</span></div><div class="t-bar"><i style="width:' + Math.round((n + (L.cur ? Math.floor(L.p * 10) / 10 : 0)) / L.total * 100) + '%"></i></div><div class="t-r2">' + (L.cur ? "<b>" + L.cur.id + "</b> " + L.cur.name : "모든 시험이 끝났습니다") + "<span>" + dur(spent) + "</span></div>");
      $(".t-live").classList.toggle("on", S.run === 128);
      html(".t-hist", HIST.map(function (h) { var q = count(h.rows); return '<div class="t-run' + (S.run === h.no ? " on" : "") + '" data-act="run" data-v="' + h.no + '" role="button" tabindex="0">' + badge(q.fail ? "fail" : "pass") + "<b>#" + h.no + " " + h.name + "</b><span>" + (q.fail ? q.fail + "건 실패" : q.pass + "건 통과") + "</span><small>" + h.when + "</small></div>"; }).join(""));

      html(".t-now", '<div class="t-ttl">' + badge(F.row ? F.row.v : "run") + "<b>" + x.name + "</b><code>" + x.id + "</code>" + (S.run === 128 && L.cur && F.row ? '<button type="button" data-act="follow">진행 중인 시험 보기</button>' : "") + '</div><div class="t-steps" style="grid-template-columns:repeat(' + x.steps.length + ',1fr)">' + x.steps.map(function (s, i) {
        var st = F.bad ? (i < x.bad[1] ? "ok" : i === x.bad[1] ? "ng" : "no") : F.row ? "ok" : i < k ? "ok" : i === k ? "go" : "";
        return '<button type="button" class="' + st + (F.row && i === k ? " cur" : "") + '" data-act="step" data-v="' + i + '"><i>' + (st === "ok" ? "✓" : st === "ng" ? "!" : i + 1) + "</i><span>" + s[0] + "</span></button>";
      }).join("") + "</div>");

      // 기록은 단계 안에서 차례로 나타난다
      var ev = [], base = 0;
      x.steps.forEach(function (s, i) { s[1].forEach(function (e, j) { if ((i + (j + .3) / (s[1].length + .3)) / x.steps.length <= F.p && !(F.bad && i >= x.bad[1] && e[0] === "app")) ev.push([base + (i + j / s[1].length) / x.steps.length * x.nom, e[0], e[1]]); }); });
      html(".t-log", ev.map(function (e) { return '<div class="' + e[1] + '"><time>' + e[0].toFixed(1) + "초</time><em>" + { dev: "장치", app: "제품", srv: "서버" }[e[1]] + "</em><span>" + e[2] + "</span></div>"; }).join(""));
      html(".t-ea", '<div><small>기대 결과</small><b>' + x.exp + '</b></div><div class="' + (F.bad ? "ng" : F.row ? "ok" : "") + '"><small>실제 결과</small><b>' + (F.bad ? x.bad[0] : F.row ? x.act : "확인하는 중") + "</b></div>");

      var m = count(R.rows), shown = R.rows.filter(function (r) { return S.filter === "all" || r.v === S.filter; }), sum = 0; R.rows.forEach(function (r) { sum += r.sec; });
      html(".t-fil", "<b>#" + R.no + " 시험별 결과</b>" + [["all", "전체", R.rows.length], ["pass", "합격", m.pass], ["fail", "불합격", m.fail]].map(function (f) { return '<button type="button" data-act="filter" data-v="' + f[0] + '" aria-pressed="' + (S.filter === f[0]) + '">' + f[1] + " " + f[2] + "</button>"; }).join("") + "<span>합계 " + dur(sum) + "</span>");
      html(".t-tab", shown.map(function (r) { return '<div class="t-row' + (F.row === r || F.row && F.row.x === r.x ? " on" : "") + '" data-act="test" data-v="' + r.x.i + '" role="button" tabindex="0">' + badge(r.v) + "<code>" + r.x.id + "</code><b>" + r.x.name + "</b><span" + (r.why ? ' class="why">' + r.why : ">" + r.x.act) + "</span><time>" + r.sec.toFixed(1) + "초</time></div>"; }).join("") || '<div class="t-none">해당하는 시험이 없습니다.</div>');

      var sk = [x.i, F.bad, F.row ? F.p.toFixed(3) : t, D.pixelRatio].join();
      if (keys.scr !== sk && (force || performance.now() - drawn > 30)) {   // 움직이는 그림은 초당 30번까지만 그린다
        drawn = performance.now(); keys.scr = sk; c = D.fit($(".t-scr"), W, H); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = "#eef2f9"; c.fillRect(0, 0, W, 38);
        ["#e59a9a", "#ecd08a", "#9fd6b8"].forEach(function (q, i) { c.beginPath(); c.arc(20 + i * 18, 19, 5, 0, 7); c.fillStyle = q; c.fill(); });
        txt(c, "시험 대상 제품 (일반화한 화면)", W / 2, 24, 13, SUB, 600, "center");
        SCR[x.scr](c, Math.min(.999, F.p), F.bad, t);
      }
    }

    var act = {
      run: function (v) { S.run = +v; S.test = null; S.step = null; S.filter = "all"; },
      test: function (v) { S.test = +v; S.step = null; },
      step: function (v) { var R = run(now), F = focus(R); if (F.row) { S.test = F.x.i; S.step = +v; } },
      filter: function (v) { S.filter = v; },
      follow: function () { S.test = null; S.step = null; }
    };
    root.addEventListener("click", function (e) { var b = e.target.closest("[data-act]"); if (b) act[b.dataset.act](b.dataset.v); });
    root.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.getAttribute("role") === "button") { e.preventDefault(); e.stopPropagation(); e.target.click(); } });
    function at(sel) { return function () { return D.current.pointOf($(sel)); }; }
    return {
      setTime: function (t) { now = t; }, reset: reset, render: render, state: function () { return S; }, live: live, run: function () { return run(now); }, count: count, hist: HIST, tests: TESTS,
      steps: [
        { d: 4, ch: "실행 중", cap: "시험이 도는 동안 진행률, 지금 단계, 제품 화면을 한곳에서 확인합니다. 핵심 흐름 5개는 약 63초에 끝났습니다. (시연에서는 시간을 줄여 보여 줍니다)" },
        { d: 7, cap: "다운로드 중에 가상 장치를 분리합니다. 제품이 오류를 안내하고, 다시 연결하면 이어받는지 확인합니다." },
        { d: 5.5, cap: "가상 BLE 장치가 보낸 합성 심전도와 제품이 표시한 샘플을 비교합니다." },
        { d: 7, cap: "무선 연결을 끊고 제품이 스스로 다시 연결하는지 확인합니다." },
        { d: 5.5, cap: "시험 서버의 응답을 막아, 제품이 멈추지 않고 안내한 뒤 복구하는지 확인합니다." },
        { d: 4, cap: "일부를 손상시킨 기록을 넣어 손상 구간만 제외하는지 확인합니다." },
        { d: 5, cap: "마지막으로 기대값을 일부러 바꿔, 시험이 불일치를 실제로 찾아내는지 확인합니다." },
        { d: 5, ch: "결과 확인", cap: "회차가 끝나면 시험마다 기대 결과, 실제 결과, 장치와 제품의 기록을 다시 볼 수 있습니다.", at: at('.t-row[data-v="6"]'), on: function () { act.test(6); } },
        { d: 5, ch: "실패 분석", cap: "지난 회차 #124 는 불합격입니다. 장치를 분리한 뒤 안내 창이 뜨지 않은 결함을 이 시험이 찾았습니다.", at: at('.t-run[data-v="124"]'), on: function () { act.run(124); } },
        { d: 4, cap: "불합격만 골라 원인을 살펴봅니다.", at: at('[data-act=filter][data-v="fail"]'), on: function () { act.filter("fail"); act.test(8); } },
        { d: 5, ch: "수정 확인", cap: "결함을 고친 뒤 #127 회차에서 같은 시험이 통과했습니다.", at: at('.t-run[data-v="127"]'), on: function () { act.run(127); act.test(6); } }
      ]
    };
  }

  D.apps = D.apps || {};
  D.apps.tests = { title: "통합 시험 자동화 상태 화면", create: create };
})();
