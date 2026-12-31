/* 환자 모니터링 SW 시뮬레이션 (Monitoring, Summary). 모든 값은 가상 데이터다. */
(function () {
  "use strict";
  var D = window.EcgDemo;
  var T = 58, T0 = -20, SWEEP = 8;           // 시나리오 길이, 신호 시작 시각, 한 칸에 보이는 시간(초)
  var PXS = 620 / SWEEP, PXMV = PXS * 0.4;   // 25 mm/s 와 10 mm/mV 의 비율(0.2초 = 0.5 mV)
  var BASE = Date.UTC(2026, 0, 5, 10, 50, 0);
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var RED = { Tachycardia: 1, Bradycardia: 1, AFib: 1 };
  var CW = 620, CH = 78, Y0 = 44, AXIS = 70;      // 파형 칸의 크기, 기준선, 3축 선의 높이
  var PAL = { grid: "#dde6ee", ecg: "#0a8f83", axis: "#b9a4e6", off: "#b3bfca", lost: "#e08a8a", paper: ["#edf2f8", "#cfdbe8"], strip: "#17324d", note: "#7b8b9b" };

  /* hr: [[시각, bpm], ...] 사이는 직선으로 잇는다. v: V 박동 비율, noise: [시작, 끝], off: 연결 상태 */
  var SPEC = [
    { hr: 64, sp: 98, bp: [119, 78] },
    { hr: 72, off: "Disconnected" },
    { hr: 92, sp: 97, bp: [134, 78], noise: [7, 21], n: 2 },
    { hr: [[0, 96], [9, 104], [16, 162], [40, 158], [50, 118]], sp: 96, bp: [120, 80], n: 1 },
    { hr: 171, sp: 95, bp: [126, 66], n: 4 },
    { hr: 80, off: "BLE Error" },
    { hr: 82, sp: 99, bp: [134, 65], v: 0.09 },
    { hr: 43, sp: [[0, 94], [18, 94], [27, 87], [44, 88], [52, 93]], bp: [98, 57], n: 3 },
    { hr: 118, sp: 97, bp: [114, 68] },
    { hr: 88, sp: 96, bp: [118, 76], af: true, n: 1 },
    { hr: 77, sp: 97, bp: [147, 86] },
    { hr: 72, sp: 98, bp: [134, 76], v: 0.05 },
    { hr: 75, sp: 97, bp: [116, 75] }, { hr: 68, sp: 98, bp: [122, 79] },
    { hr: 84, sp: 96, bp: [128, 82], noise: [28, 44], n: 1 }, { hr: 79, sp: 97, bp: [113, 72] },
    { hr: 91, sp: 95, bp: [131, 84] }, { hr: 66, off: "Disconnected" },
    { hr: [[0, 62], [26, 60], [34, 44], [58, 43]], sp: 96, bp: [104, 63] }, { hr: 73, sp: 98, bp: [117, 74] },
    { hr: 102, sp: 97, bp: [125, 77], v: 0.07 }, { hr: 70, sp: 99, bp: [112, 71] },
    { hr: 87, sp: 96, bp: [138, 88] }, { hr: 76, sp: 98, bp: [120, 76] }
  ];

  function interp(v, t) {
    if (typeof v === "number") return v;
    if (t <= v[0][0]) return v[0][1];
    for (var i = 1; i < v.length; i++) if (t <= v[i][0]) {
      var a = v[i - 1], b = v[i];
      return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
    }
    return v[v.length - 1][1];
  }

  function makePatient(s, i) {
    var r = D.rng(7100 + i * 131), times = [], cls = [], t = T0 + r() * 0.8, skip = 0;
    while (t < T + 2) {
      var rr = 60 / interp(s.hr, t);
      rr *= s.af ? 0.72 + r() * 0.56 : 1 + (r() - 0.5) * 0.05;
      times.push(t); cls.push(s.af ? D.CLS.F : D.CLS.N);
      if (s.v && skip-- <= 0 && r() < s.v) {        // 조기 V 와 보상 휴지
        times.push(t + rr * 0.6); cls.push(D.CLS.V); t += rr * 2; skip = 3;
      } else t += rr;
    }
    var p = {
      id: i, bed: "Bed-" + D.pad(i + 1), name: "환자 " + D.pad(i + 1), sex: "MF"[(i * 7 + 1) % 3 % 2], pid: "ID-" + (1001 + i), dev: "DEV-" + D.pad(i + 1),
      spec: s, beats: { times: times, cls: cls }, lo: 50, hi: 150, pr: Math.round(interp(s.hr, -5)) + i % 4 - 1      // 혈압을 잰 때의 맥박
    };
    return p;
  }
  function signal(p) {            // 파형은 처음 보일 때 만든다
    return p.sig || (p.sig = D.synth(p.beats, T0, Math.round((T + 2 - T0) * D.FS), {
      seed: p.id + 1, af: p.spec.af ? [[T0, T + 2]] : null, noise: p.spec.noise ? [p.spec.noise[0], p.spec.noise[1], 0.42] : null
    }));
  }

  function hrOf(p, t) {
    if (p.spec.off || condition(p, t, true) === "Noise") return null;
    return Math.round(D.hrAt(p.beats.times, t, 8));
  }
  // 그 시각의 상태. 심박수는 파형과 같은 박동 목록에서 계산한 값으로 판정한다
  function condition(p, t, noiseOnly) {
    var n = p.spec.noise;
    if (p.spec.off) return "";
    if (n && t >= n[0] + 1 && t < n[1] + 1) return "Noise";
    if (noiseOnly) return "";
    var hr = D.hrAt(p.beats.times, t, 8);
    if (hr > p.hi) return "Tachycardia";
    if (hr < p.lo) return "Bradycardia";
    return p.spec.af ? "AFib" : "";
  }
  function spo2(p, t) { return p.spec.off ? null : Math.round(interp(p.spec.sp, t)); }
  function events(p) {      // 상태가 바뀐 시각의 목록. 한도를 바꾸면 다시 계산한다
    var key = p.lo + "/" + p.hi;
    if (p.evKey !== key) {
      p.evKey = key; p.ev = [];
      for (var t = -8, was = null; t <= T; t += 0.5) {
        var c = condition(p, t);
        if (c && c !== was) p.ev.push({ t: t, type: c, p: p });
        was = c;
      }
    }
    return p.ev;
  }

  function clock(sec, withDate) {
    var d = new Date(BASE + Math.floor(sec) * 1000), h = d.getUTCHours();
    var hm = D.pad(h) + ":" + D.pad(d.getUTCMinutes()) + ":" + D.pad(d.getUTCSeconds());
    return withDate ? DAYS[d.getUTCDay()] + ", Jan " + D.pad(d.getUTCDate()) + ", " + d.getUTCFullYear() + " " + (h < 12 ? "AM " : "PM ") + hm : hm;
  }
  var BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4.5L4 17h16l-2-3.5V9a6 6 0 0 0-6-6zm-2.4 15.4a2.5 2.5 0 0 0 4.8 0z" fill="currentColor"/></svg>';
  var LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';

  // 환자 자료는 한 번 만들어 다시 쓴다. 버튼이 보일 때 첫 화면에 필요한 파형까지 미리 만든다
  var PTS = null;
  function patients() { return PTS || (PTS = SPEC.map(makePatient)); }
  function warm() { patients().slice(0, 12).forEach(signal); }

  function create(root) {
    var pts = patients(), S, now = 0, alarmPage = [false, false];
    root.className = "demo-app mon";
    root.innerHTML =
      '<div class="mon-head"><b class="mon-logo">환자 모니터링</b>' +
        '<div class="mon-seg"><button type="button" data-act="view" data-v="monitoring">Monitoring</button><button type="button" data-act="view" data-v="summary">Summary</button></div>' +
        '<button type="button" class="mon-hbtn" data-act="reset">' + BELL + 'All Alarm Reset</button><button type="button" class="mon-hbtn" data-act="list">' + BELL + 'View All Alarm</button>' +
        '<div class="mon-pages"><button type="button" data-act="page" data-v="0" aria-label="1 페이지">1</button><button type="button" data-act="page" data-v="1" aria-label="2 페이지">2</button></div>' +
        '<span class="mon-user">User</span><span class="mon-clock"></span></div>' +
      '<div class="mon-body"></div><div class="mon-pop" hidden></div>';
    var body = root.querySelector(".mon-body"), pop = root.querySelector(".mon-pop"), clockEl = root.querySelector(".mon-clock");
    var cells = [], built = "", tick = {};

    function reset() {
      S = { view: "monitoring", page: 0, pop: null, ack: {}, gain: 10, note: "" };
      pts.forEach(function (p) { p.lo = 50; p.hi = 150; });
      built = "";
    }
    function txt(el, v) { v = String(v); if (el.textContent !== v) el.textContent = v; }
    function cls(el, c) { if (el.className !== c) el.className = c; }

    function build() {
      var key = S.view + S.page;
      if (built === key) return false;
      built = key; cells = [];
      var list = S.view === "summary" ? pts : pts.slice(S.page * 12, S.page * 12 + 12);
      body.className = "mon-body " + S.view;
      body.innerHTML = list.map(function (p) {
        var att = ' data-act="bed" data-v="' + p.id + '" role="button" tabindex="0" aria-label="' + p.bed + ' 상세 열기"';
        if (S.view === "summary") return '<div class="sum"' + att + '><div class="s-id"><span>' + p.pid + "</span><span>" + p.dev + '</span></div><div class="s-lab"></div>' +
          '<div class="s-bed"><i>' + (p.id + 1) + "</i><b>" + p.bed + "</b><span>" + p.name + '</span></div><div class="s-cnt">' + BELL + '<span></span></div><div class="s-ht">♥ HR (bpm)</div>' +
          '<div class="s-hr"></div><div class="s-lim"><span class="hi"></span><span class="lo"></span></div>' +
          '<div class="s-sp"><em>SpO2 (%)</em><b></b></div><div class="s-bp"><em>NIBP (mmHg)</em><b></b><small></small></div><div class="s-st"></div></div>';
        return '<div class="cell"' + att + '><div class="c-top"><i>' + (p.id + 1) + "</i><b>" + p.bed + "</b><span>" + p.name + "</span><span>" + p.sex + "</span><span>" + p.pid + '</span><small>' + p.dev + "</small></div>" +
          '<div class="c-cnt">' + BELL + '<span></span></div><em class="c-ecg">ECG</em><canvas class="c-grid"></canvas><canvas class="c-sig"></canvas>' +
          '<div class="c-ax">3 Axis</div><div class="c-sp"><em>SpO2 (%)</em><b></b></div><div class="c-bp"><em>NIBP (mmHg)</em><small></small><b></b></div>' +
          '<div class="c-lab"></div><div class="c-hr"></div><div class="c-lim"></div><div class="c-st"></div></div>';
      }).join("");
      list.forEach(function (p, i) {
        var el = body.children[i], pre = S.view === "summary" ? ".s-" : ".c-", o = { p: p, el: el };
        ["cnt", "lab", "hr", "lim", "sp", "bp", "st"].forEach(function (k) { o[k] = el.querySelector(pre + k); });
        o.spv = o.sp.querySelector("b"); o.bpv = o.bp.querySelector("b"); o.bps = o.bp.querySelector("small");
        o.cv = el.querySelector(".c-sig"); o.grid = el.querySelector(".c-grid");
        cells.push(o);
      });
      return true;
    }

    // 알람 상태: 해제(ack)한 뒤 새로 생긴 것만 표시한다
    function alarm(p, t) {
      var ack = S.ack[p.id], c = condition(p, t), ev = events(p), n = ack == null ? (p.spec.n || 0) : 0, fresh = ack == null;
      for (var i = 0; i < ev.length; i++) if (ev[i].t <= t && (ack == null || ev[i].t > ack)) { if (ev[i].t >= 0) n++; fresh = true; }
      return { type: c && fresh ? c : "", count: n };
    }

    /* 파형은 새로 지나간 구간만 이어 그린다. 격자는 뒤쪽 canvas 에 한 번만 그린다.
       처음 그리거나, 시각이 되돌아가거나, 크기가 바뀌었을 때만 전체를 그린다 */
    function drawSweep(o, t, force) {
      var p = o.p, k = D.pixelRatio, c;
      if (o.k !== k) { o.k = k; o.last = null; D.paper(D.fit(o.grid, CW, CH), CW, CH, PXS, PXMV, 0, Y0, null, PAL.grid); }
      if (p.spec.off) {
        if (o.last != null) return;
        o.last = t; c = D.fit(o.cv, CW, CH); c.strokeStyle = p.spec.off === "Disconnected" ? PAL.lost : PAL.off; c.lineWidth = 1.6;
        c.setLineDash([6, 5]); c.beginPath(); c.moveTo(0, Y0); c.lineTo(CW, Y0); c.stroke(); c.setLineDash([]);
        return;
      }
      var gap = 0.22, cur = ((t % SWEEP) + SWEEP) % SWEEP, from = o.last;
      if (force || from == null || t < from || t - from > 0.5) {
        c = D.fit(o.cv, CW, CH);
        part(c, p, 0, cur, t - cur); part(c, p, cur + gap, SWEEP, t - cur - SWEEP);
      } else if (t > from) {
        c = o.cv.getContext("2d");
        var a = ((from % SWEEP) + SWEEP) % SWEEP;
        if (a > cur) { step(c, p, a, SWEEP, from - a, 0); a = 0; }
        step(c, p, a, cur, t - cur, gap);
      }
      o.last = t;
    }
    function step(c, p, a, b, base, gap) {        // 앞쪽 틈을 지우고 a..b 를 잇는다
      c.clearRect(a * PXS + 0.6, 0, (b - a + gap) * PXS + 1, CH);
      if (gap && b + gap > SWEEP) c.clearRect(0, 0, (b + gap - SWEEP) * PXS, CH);
      part(c, p, Math.max(0, a - 1.5 / D.FS), b, base);
    }
    function part(c, p, from, to, base) {         // 화면 시간 from..to 에 base + from.. 의 신호를 그린다
      if (to <= from) return;
      var i0 = Math.floor((base + from - T0) * D.FS), i1 = Math.floor((base + to - T0) * D.FS);
      if (i0 < 0) i0 = 0;
      if (i1 - i0 < 1) return;
      c.lineJoin = "round"; c.lineWidth = 1.7; c.strokeStyle = PAL.ecg;
      D.trace(c, signal(p).subarray(i0, i1 + 1), (i0 / D.FS + T0 - base) * PXS, PXS / D.FS, Y0, PXMV);
      c.lineWidth = 1.4; c.strokeStyle = PAL.axis; c.beginPath();
      for (var x = Math.floor(from * 10) / 10; ; x += 0.1) {
        var q = Math.max(from, Math.min(to, x)), u = base + q, y = AXIS + 1.4 * Math.sin(u * 0.9 + p.id) + (p.id % 5 === 2 ? 2 * Math.sin(u * 2.7) : 0);
        if (q === from) c.moveTo(q * PXS, y); else c.lineTo(q * PXS, y);
        if (x >= to) break;
      }
      c.stroke();
    }

    function fill(o, t) {
      var p = o.p, off = p.spec.off, a = alarm(p, t), hr = hrOf(p, t), sp = spo2(p, t), low = sp != null && sp < 90;
      var kind = a.type ? (RED[a.type] ? " red" : " yel") : "", blink = a.type && t % 1 < 0.5 ? " blink" : "";
      cls(o.el, (S.view === "summary" ? "sum" : "cell") + kind + blink + (off ? " off" : ""));
      txt(o.lab, a.type || (S.view === "summary" ? "" : "♥ HR (bpm)"));
      o.cnt.hidden = !a.count;
      txt(o.cnt.lastChild, a.count);
      txt(o.hr, off ? "" : hr == null ? "--" : hr);
      if (S.view === "summary") { txt(o.lim.firstChild, p.hi); txt(o.lim.lastChild, p.lo); } else txt(o.lim, "Limit " + p.lo + " | " + p.hi);
      txt(o.spv, sp == null ? "" : sp); o.sp.classList.toggle("low", low);
      var bp = p.spec.bp;
      txt(o.bpv, bp && !off ? bp[0] + "/" + bp[1] + (S.view === "summary" ? "" : " (" + p.pr + ")") : "");
      txt(o.bps, !bp || off ? "" : S.view === "summary" ? "(" + p.pr + ")" : "10:" + D.pad(44 - p.id % 12) + ":" + D.pad(p.id * 7 % 60));
      var st = off || "Connected";
      if (o.stv !== st) { o.stv = st; o.st.innerHTML = (off === "BLE Error" ? "" : LINK) + st; o.st.dataset.s = st; }
    }

    /* ---- 창: 알람 목록과 환자 상세 ---- */
    function popup(t, force) {
      var k = S.pop;
      pop.hidden = !k;
      if (!k) { pop.dataset.k = ""; return; }
      var key = k.type + (k.bed == null ? "" : k.bed);
      if (pop.dataset.k !== key) {
        pop.dataset.k = key;
        pop.className = "mon-pop " + k.type;
        if (k.type === "list") pop.innerHTML = '<div class="p-head"><b>All Alarm</b><button type="button" data-act="close" aria-label="창 닫기">✕</button></div><div class="p-rows"></div>';
        else {
          var p = pts[k.bed];
          pop.innerHTML = '<div class="p-head"><b>' + p.bed + "</b><span>" + p.name + " / " + p.pid + '</span><button type="button" data-act="close" aria-label="창 닫기">✕</button></div>' +
            '<div class="p-tools"><b>15 seconds strips</b><span>HR <strong class="p-hr"></strong> bpm</span><span class="p-gain">Gain <button type="button" data-act="gain" data-v="5">5</button><button type="button" data-act="gain" data-v="10">10</button><button type="button" data-act="gain" data-v="20">20</button> mm/mV</span>' +
            '<span class="p-lims">HR Limit <button type="button" data-act="lo" data-v="-5" aria-label="하한 내리기">-</button><strong class="p-lo"></strong><button type="button" data-act="lo" data-v="5" aria-label="하한 올리기">+</button> / ' +
            '<button type="button" data-act="hi" data-v="-5" aria-label="상한 내리기">-</button><strong class="p-hi"></strong><button type="button" data-act="hi" data-v="5" aria-label="상한 올리기">+</button> bpm</span></div>' +
            '<canvas class="p-strip"></canvas><div class="p-sub"><b>Event</b><div class="p-rows"></div></div>';
        }
        pop._rows = null;
      }
      var list = [];
      if (k.type === "list") pts.forEach(function (x) { if (!x.spec.off) list = list.concat(events(x).filter(function (e) { return e.t <= t && !(S.ack[x.id] >= e.t); })); });
      else list = pts[k.bed].spec.off ? [] : events(pts[k.bed]).filter(function (e) { return e.t <= t; });
      list.sort(function (a, b) { return b.t - a.t; });
      var html = list.slice(0, k.type === "list" ? 13 : 5).map(function (e) {
        return '<div class="p-row"' + (k.type === "list" ? ' data-act="bed" data-v="' + e.p.id + '" role="button" tabindex="0"' : "") + "><span>" + clock(e.t) + "</span><b>" + e.p.bed + "</b><span>" + e.p.name + '</span><em class="' + (RED[e.type] ? "red" : "yel") + '">' + e.type + "</em></div>";
      }).join("") || '<div class="p-none">표시할 알람이 없습니다.</div>';
      if (pop._rows !== html) { pop._rows = html; pop.querySelector(".p-rows").innerHTML = html; }
      if (k.type !== "bed") return;
      var q = pts[k.bed], hr = hrOf(q, t);
      txt(pop.querySelector(".p-hr"), hr == null ? "--" : hr); txt(pop.querySelector(".p-lo"), q.lo); txt(pop.querySelector(".p-hi"), q.hi);
      pop.querySelectorAll("[data-act=gain]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.v === S.gain)); });
      var w = 1240, h = 260, pxs = w / 15, pxmv = pxs * 0.4 * S.gain / 10, c = D.fit(pop.querySelector(".p-strip"), w, h), y0 = 150;
      D.paper(c, w, h, pxs, pxs * 0.4, w - (((t % 0.2) + 0.2) % 0.2) * pxs, y0, PAL.paper[0], PAL.paper[1]);
      c.strokeStyle = PAL.strip; c.lineWidth = 1.3; c.lineJoin = "round";
      if (q.spec.off) { c.beginPath(); c.moveTo(0, y0); c.lineTo(w, y0); c.stroke(); return; }
      var i0 = Math.round((t - 15 - T0) * D.FS);
      D.trace(c, signal(q).subarray(i0, i0 + 15 * D.FS), 0, pxs / D.FS, y0, pxmv);
      c.fillStyle = PAL.note; c.font = "15px sans-serif"; c.fillText("25.0 mm/s   " + S.gain + " mm/mV", 12, h - 12);
    }

    function render(t, force) {
      now = t;
      if (build()) force = true;
      cells.forEach(function (o) { if (o.cv) drawSweep(o, t, force); });
      // 수치와 알람은 초당 5번만 갱신한다. 상세 창의 파형은 초당 20번 그린다
      var slow = Math.floor(t * 5), fast = Math.floor(t * 20);
      if (S.pop && S.pop.type === "bed" && (force || fast !== tick.fast)) { tick.fast = fast; popup(t, force); }
      if (!force && slow === tick.slow) return;
      tick.slow = slow;
      cells.forEach(function (o) { fill(o, t); });
      for (var pg = 0; pg < 2; pg++) alarmPage[pg] = pts.slice(pg * 12, pg * 12 + 12).some(function (p) { return RED[alarm(p, t).type]; });
      root.querySelectorAll(".mon-seg button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === S.view)); });
      root.querySelector(".mon-pages").style.visibility = S.view === "summary" ? "hidden" : "visible";
      root.querySelectorAll(".mon-pages button").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === S.page)); b.classList.toggle("al", i !== S.page && alarmPage[i]); });
      txt(clockEl, clock(t, true));
      if (!S.pop || S.pop.type !== "bed") popup(t, force);
    }

    var act = {
      view: function (v) { S.view = v; S.pop = null; },
      page: function (v) { S.page = +v; S.pop = null; },
      reset: function () { pts.forEach(function (p) { S.ack[p.id] = now; }); },
      list: function () { S.pop = S.pop && S.pop.type === "list" ? null : { type: "list" }; },
      bed: function (v) { S.pop = { type: "bed", bed: +v }; },
      close: function () { S.pop = null; },
      gain: function (v) { S.gain = +v; },
      lo: function (v) { var p = pts[S.pop.bed]; p.lo = Math.max(30, Math.min(100, p.lo + +v)); },
      hi: function (v) { var p = pts[S.pop.bed]; p.hi = Math.max(105, Math.min(220, p.hi + +v)); }
    };
    function handle(e) {
      var b = e.target.closest("[data-act]");
      if (b && act[b.dataset.act]) act[b.dataset.act](b.dataset.v);
    }
    root.addEventListener("click", handle);
    root.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && e.target.getAttribute("role") === "button") {
        e.preventDefault(); e.stopPropagation(); e.target.click();
      }
    });

    function at(sel) { return function () { return D.current.pointOf(root.querySelector(sel)); }; }
    return {
      setTime: function (t) { now = t; },
      reset: reset, render: render,
      state: function () { return S; }, patients: pts, hrOf: hrOf, alarm: alarm, condition: condition,
      steps: [
        { d: 7, ch: "Monitoring", cap: "환자 12명의 심전도와 생체신호를 한 화면에서 확인합니다. 파형과 심박수는 같은 박동 데이터에서 계산합니다." },
        { d: 6, cap: "Bed-03 에 잡음이 들어오면 심박수를 -- 로 표시하고 Noise 알람을 띄웁니다." },
        { d: 6, cap: "Bed-04 의 심박수가 상한 150 bpm 을 넘으면 Tachycardia 알람이 발생합니다." },
        { d: 7, cap: "침상을 누르면 최근 15초 파형을 심전도 용지 격자 위에서 확인할 수 있습니다.", at: at('[data-act=bed][data-v="3"]'), on: function () { act.bed(3); } },
        { d: 2, cap: "상세 창을 닫고 전체 화면으로 돌아갑니다.", at: at("[data-act=close]") , on: function () { act.close(); } },
        { d: 8, ch: "Summary", cap: "Summary 에서는 24명의 상태를 수치 중심으로 요약합니다. SpO2 가 90% 아래로 내려간 Bed-08 도 바로 보입니다.", at: at('[data-v="summary"]'), on: function () { act.view("summary"); } },
        { d: 5, cap: "전체 알람 목록에서 발생 시각과 종류를 확인합니다.", at: at("[data-act=list]"), on: function () { act.list(); } },
        { d: 4, cap: "All Alarm Reset 으로 확인한 알람을 한 번에 해제합니다.", at: at("[data-act=reset]"), on: function () { act.close(); act.reset(); } },
        { d: 6, ch: "2 페이지", cap: "Monitoring 으로 돌아와 다음 페이지의 환자를 확인합니다.", at: at('[data-v="monitoring"]'), on: function () { act.view("monitoring"); act.page(0); } },
        { d: 7, cap: "2 페이지에는 Bed-13 부터 Bed-24 까지 표시됩니다.", at: at('.mon-pages [data-v="1"]'), on: function () { act.page(1); } }
      ]
    };
  }

  D.apps = D.apps || {};
  D.apps.monitoring = { title: "실시간 환자 모니터링 SW", create: create, warm: warm };
})();
