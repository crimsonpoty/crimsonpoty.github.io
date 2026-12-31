/* 심전도 분석 SW 시뮬레이션 (Regions, Full Disclosure). 모든 값은 가상 데이터다.
   하루치(24시간) 박동 목록을 만들고 추세, 통계, 스트립, 이벤트 탐색을 모두 그 목록에서 계산한다. */
(function () {
  "use strict";
  var D = window.EcgDemo, C = D.CLS, DAY = 86400;
  var DATES = ["01/05", "01/06", "01/07", "01/08", "01/09"];
  var TABS = ["Recording", "Regions", "Classes", "Events", "Note", "HR Min Max", "Full Disclosure", "Report"];
  var VT0 = 13 * 3600 + 24 * 60;      // 첫날 심실빈맥 시각. 시나리오에서 찾아간다

  // 시각별 기준 심박수(밤에 낮고 낮에 높다)
  function baseHr(t, day) {
    var h = t / 3600, v = 57 + 25 / (1 + Math.exp(-(h - 6.4) * 2.2)) - 19 / (1 + Math.exp(-(h - 22.3) * 1.8));
    v += 26 * Math.exp(-Math.pow((h - 8.1 - day * 0.4) / 0.42, 2)) + 17 * Math.exp(-Math.pow((h - 18.4 + day * 0.3) / 0.6, 2));
    v += 3.2 * Math.sin(h * 5.1 + day) + 2.4 * Math.sin(h * 13.7 + day * 2) + 2 * Math.sin(h * 41);
    return v;
  }

  function buildDay(day) {
    var r = D.rng(4200 + day * 97), times = [], cls = [], regions = [], plan = [];
    function add(t, k, n) { plan.push({ t: t, k: k, n: n || 1 }); }
    var i;
    for (i = 0; i < 230 - day * 25; i++) add(r() * DAY, "S");
    for (i = 0; i < 160 + day * 30; i++) add(r() * DAY, "V");
    for (i = 0; i < 42; i++) add(r() * DAY, "A");
    for (i = 0; i < 9; i++) add(r() * DAY, "V", 2);
    add(9 * 3600 + 720 + day * 900, "S", 14);
    add(VT0 + day * 1700, "V", 9);
    add(16 * 3600 + 300 + day * 600, "NV", 60);
    add(14 * 3600 + 2400 - day * 1300, "AF", 700);
    add(3 * 3600 + 1920 + day * 800, "PAUSE");
    plan.sort(function (a, b) { return a.t - b.t; });
    var t = 0.4, p = 0, drift = 0, af = 0;
    while (t < DAY) {
      drift = drift * 0.985 + (r() - 0.5) * 0.9;
      var rr = 60 / (baseHr(t, day) + drift * 3);
      if (af > 0) {
        times.push(t); cls.push(C.F);
        t += rr * (0.55 + r() * 0.62);
        if (--af === 0) regions[regions.length - 1].t1 = t;
        continue;
      }
      rr *= 1 + 0.03 * Math.sin(t * 1.6) + (r() - 0.5) * 0.025;
      times.push(t); cls.push(C.N);
      var e = plan[p];
      if (!e || e.t > t) { t += rr; continue; }
      p++;
      var from = t, k;
      if (e.k === "PAUSE") { t += 2.9; regions.push({ t0: from, t1: t, type: "Pause" }); continue; }
      if (e.k === "AF") { af = e.n; t += rr * 0.8; regions.push({ t0: t, t1: t, type: "AFib" }); continue; }
      if (e.k === "NV") {                              // 이단맥: V 를 앞 N 뒤 0.6 RR 에, N 을 2 RR 격자에
        for (k = 0; k < e.n; k++) { times.push(t + rr * 0.6); cls.push(C.V); t += rr * 2; if (k < e.n - 1) { times.push(t); cls.push(C.N); } }
        regions.push({ t0: from, t1: t, type: "Bigeminy" });
        continue;
      }
      var c = C[e.k], iv = e.n > 3 ? (c === C.V ? 0.40 : 0.42) : rr * (c === C.V ? 0.6 : 0.68);
      for (k = 1; k <= e.n; k++) { times.push(t + iv * k); cls.push(c); }
      if (e.n > 3) regions.push({ t0: t + iv, t1: t + iv * e.n, type: c === C.V ? "VT" : "SVT" });
      // 단일 V 는 보상 휴지, 나머지는 마지막 이소성 박동 뒤에 정상 간격 이상을 둔다
      t = e.n === 1 && c === C.V ? t + rr * 2 : t + iv * e.n + rr * 1.15;
    }
    var o = { times: Float64Array.from(times), cls: Uint8Array.from(cls), regions: regions, seed: day + 3 };
    o.cls0 = o.cls.slice();
    o.af = regions.filter(function (g) { return g.type === "AFib"; }).map(function (g) { return [g.t0, g.t1]; });
    o.trend = trend(o);
    return o;
  }

  var FIRST = null;
  function firstDay() { return FIRST || (FIRST = buildDay(0)); }   // 처음 보일 날짜는 미리 만들어 두고 다시 쓴다

  // 1분마다 심박수의 최소, 평균, 최대. 5박 평균으로 계산한다
  function trend(d) {
    var n = 1440, lo = new Float32Array(n).fill(999), hi = new Float32Array(n), sum = new Float32Array(n), cnt = new Uint16Array(n);
    for (var i = 5; i < d.times.length; i++) {
      var v = 300 / (d.times[i] - d.times[i - 5]), m = Math.min(n - 1, Math.floor(d.times[i] / 60));
      if (v < lo[m]) lo[m] = v;
      if (v > hi[m]) hi[m] = v;
      sum[m] += v; cnt[m]++;
    }
    for (i = 0; i < n; i++) sum[i] = cnt[i] ? sum[i] / cnt[i] : 0;
    return { lo: lo, hi: hi, avg: sum };
  }
  function hms(t) {
    t = Math.floor(((t % DAY) + DAY) % DAY);
    return D.pad(Math.floor(t / 3600)) + " : " + D.pad(Math.floor(t / 60) % 60) + " : " + D.pad(t % 60);
  }
  // 어두운 작업 화면의 색. COL 은 박동 분류(N, S, V, A, 심방세동의 N) 순서다
  var COL = ["#c7d2e0", "#62b6ff", "#ff8066", "#f2c94c", "#c7d2e0"];
  var REGCOL = { AFib: "#c08bff", Pause: "#f2c94c", Bigeminy: "#ff8066", VT: "#ff8066", SVT: "#62b6ff" };
  var PAL = { bg: "#1b232d", alt: "#202a36", rule: "#2c3846", line: "#3a4858", small: "#25303d", large: "#3c4b5b", text: "#dfe6ee", sub: "#8d9bab", cur: "#3ddcae", pick: "rgba(61,220,174,.14)", pickLine: "rgba(61,220,174,.65)", band: "rgba(98,182,255,.30)", avg: "#bcd4ee" };

  function create(root) {
    var cache = {}, store = {}, S, d, dirty = true, edit = 0, drawn = 0, spots = {}, seenStats = null, statKey = "";   // edit: 분류를 바꾼 횟수
    var opts = function (a, v) { return a.map(function (x) { return '<option' + (x === v ? " selected" : "") + ">" + x + "</option>"; }).join(""); };
    root.className = "demo-app ana";
    root.innerHTML =
      '<div class="a-head"><b class="a-logo">심전도 분석</b><span class="a-case">CASE-0001. 가상 환자. F.</span><span class="a-birth">1970-01-01</span><span class="a-user">User</span></div>' +
      '<div class="a-tabs">' + TABS.map(function (x) {
        var on = x === "Regions" || x === "Full Disclosure";
        return '<button type="button" data-act="' + (on ? "tab" : "none") + '" data-v="' + x + '"' + (on ? "" : ' class="na" title="이 시뮬레이션에서는 Regions 와 Full Disclosure 를 볼 수 있습니다"') + ">" + x + "</button>";
      }).join("") + '<span class="a-toast" hidden></span></div>' +
      '<div class="a-dates">' + DATES.map(function (x, i) { return '<button type="button" data-act="date" data-v="' + i + '"><i></i>' + x + "</button>"; }).join("") + "</div>" +
      '<div class="a-reg"><div class="a-side"><b>Average HR</b><span class="a-avg"></span><div class="a-bars">' +
        [["S", 1], ["V", 2], ["A", 3]].map(function (x) { return '<div><u><s data-c="' + x[1] + '"></s></u><em style="background:' + COL[x[1]] + ';color:#17202a">' + x[0] + '</em><small data-p="' + x[1] + '" style="color:' + COL[x[1]] + '"></small></div>'; }).join("") +
        '</div><small class="a-n"></small></div><canvas class="a-trend"></canvas>' +
        '<div class="a-bar"><b>Strips</b><div class="a-seg"><button type="button" data-act="len" data-v="15">15Sec</button><button type="button" data-act="len" data-v="20">20Sec</button></div></div><canvas class="a-strips"></canvas></div>' +
      '<div class="a-fd"><div class="a-vhead"><b>HR</b><b>RR<br>interval</b></div><canvas class="a-vert"></canvas>' +
        '<div class="a-vfoot"><select data-set="vlen" aria-label="HR, RR 표시 길이"><option value="1">1 h</option><option value="2">2 h</option><option value="6">6 h</option><option value="24">24 h</option></select></div>' +
        '<div class="a-bar"><b class="a-fdt"></b><span class="a-time"></span><select data-set="fgain" aria-label="진폭">' + opts([5, 10, 20], 10) + '</select>mm/mV<select data-set="fspeed" aria-label="속도">' + opts(["2.50", "5.00", "10.00"], "5.00") + '</select>mm/sec' +
        '<label><input type="checkbox" data-set="show" checked>Show events</label><span class="a-hint">휠로 이전/다음 구간 이동</span></div><canvas class="a-rows"></canvas><div class="a-scroll"><i></i></div></div>' +
      '<div class="a-bar a-dbar"><b class="a-dt"></b><span class="a-time2"></span><span>HR <strong class="a-hr"></strong> bpm</span><select data-set="gain" aria-label="진폭">' + opts([5, 10, 20], 10) + '</select>mm/mV<select data-set="speed" aria-label="속도">' + opts(["12.5", "25.0", "50.0"], "25.0") + '</select>mm/sec' +
        '<span class="a-region"></span><span class="a-hint">박동 표시(N, S, V, A)를 누르면 분류가 바뀝니다</span>' +
        '<select data-set="filter" class="a-filter" aria-label="이벤트 종류">' + opts(["All", "S", "V", "A", "AFib", "Pause", "VT", "SVT", "Bigeminy"], "All") + '</select><button type="button" data-act="prev" aria-label="이전 이벤트">‹</button><button type="button" data-act="next" aria-label="다음 이벤트">›</button></div>' +
      '<canvas class="a-detail"></canvas>';
    var $ = function (s) { return root.querySelector(s); };
    var G = { trend: [1430, 276], strips: [1600, 170], vert: [134, 424], rows: [1450, 460], detail: [1600, 214] };
    var TX = 44, TW = G.trend[0] - TX - 14, TH = 212, LX = 122, RX = 104;   // 추세 그래프와 스트립의 왼쪽 여백

    function day(i) { return cache[i] || (cache[i] = i === 0 ? firstDay() : buildDay(i)); }
    function reset() {
      if (edit) { Object.keys(cache).forEach(function (k) { cache[k].cls.set(cache[k].cls0); }); edit = 0; statKey = ""; Object.keys(store).forEach(function (k) { store[k].key = null; }); }
      S = { tab: "Regions", date: 0, cur: 9 * 3600 + 12 * 60 + 40, len: 15, gain: 10, speed: 25, fgain: 10, fspeed: 5, show: true, vlen: 1, filter: "All", fdTop: 0, toast: "" };
      d = day(0); go(S.cur); sync();
    }
    function sync() {
      root.querySelectorAll("select[data-set]").forEach(function (e) {
        var v = S[e.dataset.set];
        Array.prototype.forEach.call(e.options, function (o) { o.selected = typeof v === "number" ? parseFloat(o.value) === v : o.value === v; });
      });
      $("[data-set=show]").checked = S.show;
      dirty = true;
    }
    function rowLen() { return 300 / S.fspeed; }       // 5 mm/s 에서 60초
    function span() { return 250 / S.speed; }          // 25 mm/s 에서 10초
    function go(t) {                                   // 현재 시각을 옮기고 Full Disclosure 에서 보이게 한다
      S.cur = Math.max(5, Math.min(DAY - 5, t));
      var L = rowLen(), row = Math.floor(S.cur / L) * L;
      if (S.cur < S.fdTop || S.cur >= S.fdTop + L * 10 || S.fdTop % L) S.fdTop = row - 4 * L;
      clampTop(); dirty = true;
    }
    function clampTop() { var L = rowLen(); S.fdTop = Math.max(0, Math.min(DAY - 10 * L, Math.round(S.fdTop / L) * L)); }
    function sig(t0, sec) { return D.synth(d, t0, Math.round(sec * D.FS), { seed: d.seed, af: d.af }); }
    function regionAt(t) { for (var i = 0; i < d.regions.length; i++) if (t >= d.regions[i].t0 - 0.3 && t <= d.regions[i].t1 + 0.3) return d.regions[i]; return null; }

    // 이벤트 탐색. 박동 분류는 지금 상태(사용자가 바꾼 것 포함)를 그대로 훑는다
    function find(dir) {
      var f = S.filter, best = null;
      function near(t) { if (dir > 0 ? t > S.cur + 0.05 && (best == null || t < best) : t < S.cur - 0.05 && (best == null || t > best)) best = t; }
      if (!C[f]) d.regions.forEach(function (g) { if (f === "All" || f === g.type) near(g.t0); });
      if (f === "All" || C[f]) {
        var want = function (c) { return f === "All" ? c >= 1 && c <= 3 : c === C[f]; };
        for (var i = D.lowerBound(d.times, S.cur + (dir > 0 ? 0.05 : -0.05)) - (dir > 0 ? 0 : 1); i >= 0 && i < d.times.length; i += dir)
          if (want(d.cls[i]) && !(i > 0 && want(d.cls[i - 1]) && d.cls[i - 1] === d.cls[i])) { near(d.times[i]); break; }
      }
      if (best != null) go(best); else S.toast = "더 이상 이벤트가 없습니다.";
    }

    /* ---- 그리기 ---- */
    function colored(c, s, t0, x0, pxs, y0, pxmv, w) {   // 파형. 이소성 박동은 분류 색으로 덧칠한다
      var pp = pxs / D.FS;
      c.lineJoin = "round"; c.strokeStyle = COL[0];
      D.trace(c, s, x0, pp, y0, pxmv);
      for (var i = D.lowerBound(d.times, t0 - 0.4), e = t0 + s.length / D.FS; i < d.times.length && d.times[i] < e + 0.2; i++) {
        var k = d.cls[i];
        if (!k || k === C.F) continue;
        c.strokeStyle = COL[k];
        D.trace(c, s, x0, pp, y0, pxmv, Math.round((d.times[i] - 0.12 - t0) * D.FS), Math.round((d.times[i] + 0.36 - t0) * D.FS));
      }
    }
    function hrMarks(c, t0, len, x0, pxs, y, every) {     // 일정 간격으로 심박수를 적는다
      c.fillStyle = PAL.sub; c.textAlign = "center";
      for (var t = Math.ceil(t0 / every) * every; t < t0 + len; t += every) {
        var v = D.hrAt(d.times, t, 6), x = x0 + (t - t0) * pxs;
        if (v && x > x0 + 14) c.fillText(Math.round(v), x, y);
      }
      c.textAlign = "left";
    }
    function trendLayer(c) {
      var y = function (v) { return 10 + TH * (1 - v / 250); }, i, x;
      c.fillStyle = PAL.bg; c.fillRect(TX, 10, TW, TH);
      c.strokeStyle = PAL.rule; c.lineWidth = 1; c.beginPath();
      for (i = 0; i <= 24; i++) { c.moveTo(TX + TW * i / 24, 10); c.lineTo(TX + TW * i / 24, 10 + TH); }
      for (i = 0; i <= 250; i += 50) { c.moveTo(TX, y(i)); c.lineTo(TX + TW, y(i)); }
      c.stroke();
      c.fillStyle = PAL.sub; c.font = "12px sans-serif"; c.textAlign = "right";
      for (i = 0; i <= 250; i += 50) c.fillText(i, TX - 6, y(i) + 4);
      c.textAlign = "center";
      for (i = 0; i <= 24; i++) c.fillText(D.pad(i) + ":00", TX + TW * i / 24, 270);
      c.textAlign = "left";
      // 최소와 최대 사이를 띠로 채우고 평균을 선으로 그린다
      var px = function (i) { return TX + TW * (i + 0.5) / 1440; }, a = d.trend;
      c.beginPath();
      for (i = 0; i < 1440; i++) c.lineTo(px(i), y(Math.min(250, a.hi[i])));
      for (i = 1439; i >= 0; i--) c.lineTo(px(i), y(Math.min(250, a.lo[i])));
      c.closePath(); c.fillStyle = PAL.band; c.fill();
      c.strokeStyle = PAL.avg; c.lineWidth = 1.3; c.beginPath();
      for (i = 0; i < 1440; i++) c.lineTo(px(i), y(Math.min(250, a.avg[i])));
      c.stroke();
      c.fillStyle = PAL.alt; c.fillRect(TX, 228, TW, 26);
      d.regions.forEach(function (g) { c.globalAlpha = 0.5; c.fillStyle = REGCOL[g.type]; c.fillRect(TX + TW * g.t0 / DAY, 228, Math.max(2, TW * (g.t1 - g.t0) / DAY), 26); });
      c.globalAlpha = 0.75; c.lineWidth = 1;
      [1, 3, 2].forEach(function (k) {
        c.strokeStyle = COL[k]; c.beginPath();
        for (i = 0; i < d.cls.length; i++) if (d.cls[i] === k) { x = TX + TW * d.times[i] / DAY; c.moveTo(x, 228); c.lineTo(x, 254); }
        c.stroke();
      });
      c.globalAlpha = 1;
    }
    function drawTrend() {
      var c = D.paste($(".a-trend"), G.trend[0], G.trend[1], D.layer(store, "trend", G.trend[0], G.trend[1], S.date + "/" + edit, trendLayer));
      var cx = TX + TW * S.cur / DAY;
      c.strokeStyle = PAL.cur; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, 10); c.lineTo(cx, 254); c.stroke();
      c.fillStyle = PAL.cur; c.beginPath(); c.arc(cx, 10, 5, 0, 7); c.fill();
    }
    function drawStrips() {
      var w = G.strips[0], c = D.fit($(".a-strips"), w, G.strips[1]), L = S.len, h = 34, pxs = (w - LX) / L, t0 = S.cur - L * 2.5;
      c.font = "11px sans-serif";
      for (var i = 0; i < 5; i++) {
        var a = t0 + i * L, y = i * h;
        c.fillStyle = i % 2 ? PAL.alt : PAL.bg; c.fillRect(0, y, w, h);
        c.save(); c.beginPath(); c.rect(LX, y, w - LX, h); c.clip(); c.translate(0, y);
        c.beginPath(); c.strokeStyle = PAL.rule; c.lineWidth = 1;
        for (var g = Math.ceil(a); g < a + L; g++) { c.moveTo(LX + (g - a) * pxs, 0); c.lineTo(LX + (g - a) * pxs, h); }
        c.stroke(); c.lineWidth = 1;
        if (i === 2) { var bw = Math.min(L, span()) * pxs, bx = LX + (S.cur - a) * pxs; c.fillStyle = PAL.pick; c.fillRect(bx - bw / 2, 0, bw, h); c.strokeStyle = PAL.pickLine; c.strokeRect(bx - bw / 2, 1, bw, h - 2); }
        colored(c, sig(a, L), a, LX, pxs, 21, 15);
        hrMarks(c, a, L, LX, pxs, h - 3, 5);
        if (i === 2) { c.strokeStyle = PAL.cur; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx, h); c.stroke(); }
        c.restore();
        c.fillStyle = i === 2 ? PAL.text : PAL.sub; c.font = "13px sans-serif"; c.fillText(hms(a), 28, y + 22); c.font = "11px sans-serif";
      }
    }
    function drawDetail() {
      var w = G.detail[0], h = G.detail[1], c = D.fit($(".a-detail"), w, h), L = span(), t0 = S.cur - L / 2;
      var pxs = w / L, mm = pxs / S.speed, pxmv = mm * S.gain, y0 = 116;
      c.fillStyle = PAL.bg; c.fillRect(0, 0, w, h);
      D.paper(c, w, h, mm * 25, mm * 10, w / 2, y0, PAL.small, PAL.large);
      c.lineWidth = 1.3;
      colored(c, sig(t0 - 0.02, L + 0.04), t0 - 0.02, 0, pxs, y0, pxmv);
      S.marks = [];
      c.textAlign = "center"; c.font = "bold 12px sans-serif";
      for (var i = Math.max(1, D.lowerBound(d.times, t0)); i < d.times.length && d.times[i] < t0 + L; i++) {
        var x = (d.times[i] - t0) * pxs, k = d.cls[i], prev = (d.times[i - 1] - t0) * pxs;
        c.fillStyle = k && k !== C.F ? COL[k] : PAL.line; c.fillRect(x - 11, 8, 22, 20);
        c.fillStyle = k && k !== C.F ? "#17202a" : PAL.text; c.fillText(D.LETTER[k], x, 22.5);
        S.marks.push({ i: i, x: x });
        if ((x + prev) / 2 > 12) { c.font = "12px sans-serif"; c.fillStyle = PAL.sub; c.fillText(Math.round(60 / (d.times[i] - d.times[i - 1])), (x + prev) / 2, h - 12); c.font = "bold 12px sans-serif"; }
      }
      c.textAlign = "left";
      d.regions.forEach(function (g) {
        if (g.t1 < t0 || g.t0 > t0 + L) return;
        var a = Math.max(0, (g.t0 - t0) * pxs), b = Math.min(w, (g.t1 - t0) * pxs);
        c.fillStyle = REGCOL[g.type]; c.fillRect(a, h - 4, Math.max(3, b - a), 4);
      });
      c.strokeStyle = PAL.cur; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 32); c.lineTo(w / 2, h); c.stroke();
      // 0.5 mV, 200 ms 눈금
      c.strokeStyle = PAL.sub; c.lineWidth = 1.2; c.beginPath();
      c.moveTo(10, h - 28 - pxmv * 0.5); c.lineTo(10, h - 28); c.lineTo(10 + pxs * 0.2, h - 28); c.stroke();
      c.fillStyle = PAL.sub; c.font = "11px sans-serif"; c.fillText("0.50 mV", 15, h - 32 - pxmv * 0.2); c.fillText("200 ms", 10, h - 15);
    }
    function rowsLayer(c) {
      var w = G.rows[0], L = rowLen(), h = 46, pxs = (w - RX) / L, pxmv = 17 * S.fgain / 10, sh = S.show;
      for (var i = 0; i < 10; i++) {
        var a = S.fdTop + i * L, y = i * h, g;
        c.fillStyle = i % 2 ? PAL.alt : PAL.bg; c.fillRect(0, y, w, h);
        c.save(); c.beginPath(); c.rect(RX, y, w - RX, h); c.clip(); c.translate(0, y);
        for (var u = 0; u < 2; u++) {        // 1초 간격은 옅게, 5초 간격은 진하게
          c.beginPath(); c.strokeStyle = u ? PAL.line : PAL.rule; c.lineWidth = u ? 1 : 0.6;
          for (g = 0; g <= L; g += u ? 5 : 1) { c.moveTo(RX + g * pxs, 0); c.lineTo(RX + g * pxs, h); }
          c.stroke();
        }
        c.lineWidth = 1; c.font = "11px sans-serif";
        var s = sig(a, L);
        if (sh) colored(c, s, a, RX, pxs, 28, pxmv); else { c.strokeStyle = COL[0]; D.trace(c, s, RX, pxs / D.FS, 28, pxmv); }
        hrMarks(c, a, L, RX, pxs, h - 4, L / 3);
        if (sh) d.regions.forEach(function (r) {
          if (r.t1 < a || r.t0 > a + L) return;
          var x0 = RX + Math.max(0, r.t0 - a) * pxs, x1 = RX + Math.min(L, r.t1 - a) * pxs;
          c.fillStyle = REGCOL[r.type]; c.fillRect(x0, h - 3, Math.max(3, x1 - x0), 3);
          if (r.t0 >= a) { c.font = "bold 11px sans-serif"; c.fillText(r.type, x0 + 2, 11); c.font = "11px sans-serif"; }
        });
        c.restore();
        c.fillStyle = PAL.sub; c.textAlign = "center"; c.font = "13px sans-serif"; c.fillText(hms(a), RX / 2, y + 28); c.textAlign = "left";
      }
    }
    function drawRows() {
      var L = rowLen(), h = 46, pxs = (G.rows[0] - RX) / L, i = Math.floor((S.cur - S.fdTop) / L);
      var c = D.paste($(".a-rows"), G.rows[0], G.rows[1], D.layer(store, "rows", G.rows[0], G.rows[1], [S.date, edit, S.fdTop, S.fspeed, S.fgain, S.show].join("/"), rowsLayer));
      if (i >= 0 && i < 10) {
        var bx = RX + (S.cur - S.fdTop - i * L) * pxs, bw = span() * pxs, x0 = Math.max(RX, bx - bw / 2);
        c.fillStyle = PAL.pick; c.fillRect(x0, i * h, bx + bw / 2 - x0, h);
        c.strokeStyle = PAL.cur; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, i * h); c.lineTo(bx, i * h + h); c.stroke();
      }
      $(".a-scroll i").style.top = (S.fdTop / DAY * 100) + "%";
      $(".a-scroll i").style.height = Math.max(4, L * 10 / DAY * 100) + "%";
    }
    function vertTop() { var L = S.vlen * 3600; return Math.min(DAY - L, Math.floor(S.cur / L) * L); }
    function vertLayer(c) {
      var w = G.vert[0], h = G.vert[1], L = S.vlen * 3600, a = vertTop(), y, i, m = w / 2;
      c.fillStyle = PAL.bg; c.fillRect(0, 0, w, h);
      c.strokeStyle = PAL.rule; c.lineWidth = 1; c.beginPath();
      for (i = 0; i <= 6; i++) { y = h * i / 6; c.moveTo(0, y); c.lineTo(w, y); }
      c.moveTo(m, 0); c.lineTo(m, h); c.stroke();
      c.strokeStyle = PAL.avg; c.lineWidth = 1.3; c.beginPath();
      for (y = 0; y <= h; y += 1.5) { var v = D.hrAt(d.times, a + 5 + y / h * L, 6) || 0; c.lineTo(4 + Math.min(200, v) / 200 * (m - 8), y); }
      c.stroke();
      var j = Math.max(1, D.lowerBound(d.times, a)), e = D.lowerBound(d.times, a + L), step = Math.max(1, Math.floor((e - j) / 9000));
      for (; j < e; j += step) {
        var rr = Math.min(2, d.times[j] - d.times[j - 1]), k = d.cls[j], hot = k && k !== C.F, z = hot ? 2.6 : 1.4;
        c.fillStyle = hot && S.show ? COL[k] : COL[0];
        c.fillRect(m + 4 + rr / 2 * (m - 8) - z / 2, (d.times[j] - a) / L * h - z / 2, z, z);
      }
    }
    function drawVert() {
      var a = vertTop(), c = D.paste($(".a-vert"), G.vert[0], G.vert[1], D.layer(store, "vert", G.vert[0], G.vert[1], [S.date, edit, a, S.vlen, S.show].join("/"), vertLayer));
      var y = (S.cur - a) / (S.vlen * 3600) * G.vert[1];
      c.strokeStyle = PAL.cur; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, y); c.lineTo(G.vert[0], y); c.stroke();
    }

    function stats() {                                 // 분류나 날짜가 바뀔 때만 다시 센다
      var key = S.date + "/" + edit; if (statKey === key) return seenStats;
      var n = [0, 0, 0, 0, 0], i;
      for (i = 0; i < d.cls.length; i++) n[d.cls[i]]++;
      statKey = key;
      return seenStats = { n: n, total: d.cls.length, avg: Math.round(60 / ((d.times[d.times.length - 1] - d.times[0]) / (d.times.length - 1))) };
    }
    function render(t, force) {
      if (!dirty && !force) return;
      var at0 = performance.now();
      if (!force && at0 - drawn < 30) return;          // 끌거나 이어서 움직일 때는 초당 30번까지만 그린다
      drawn = at0; dirty = false;
      var fd = S.tab === "Full Disclosure";
      root.classList.toggle("fd", fd);
      root.querySelectorAll(".a-tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === S.tab)); });
      root.querySelectorAll(".a-dates button").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === S.date)); });
      root.querySelectorAll(".a-seg button").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.v === S.len)); });
      $(".a-toast").hidden = !S.toast; $(".a-toast").textContent = S.toast;
      if (fd) {
        $(".a-fdt").textContent = rowLen() + " Seconds Strips"; $(".a-time").textContent = hms(S.cur);
        drawVert(); drawRows();
      } else {
        var st = stats();
        $(".a-avg").textContent = st.avg + " bpm"; $(".a-n").textContent = st.total.toLocaleString("en-US") + " beats";
        [1, 2, 3].forEach(function (k) {
          var p = st.n[k] / st.total * 100;
          $('[data-c="' + k + '"]').style.height = Math.min(100, p * 100) + "%";   // 막대는 1% 를 끝으로 본다
          $('[data-c="' + k + '"]').style.background = COL[k];
          $('[data-p="' + k + '"]').textContent = p.toFixed(2) + "%"; $('[data-p="' + k + '"]').title = st.n[k] + " beats";
        });
        drawTrend(); drawStrips();
      }
      $(".a-dt").textContent = span() + " Seconds Strip"; $(".a-time2").textContent = hms(S.cur);
      $(".a-hr").textContent = Math.round(D.hrAt(d.times, S.cur, 6) || 0);
      var g = regionAt(S.cur); $(".a-region").textContent = g ? g.type : ""; $(".a-region").style.background = g ? REGCOL[g.type] : "transparent";
      drawDetail();
    }

    /* ---- 조작 ---- */
    var act = {
      tab: function (v) { S.tab = v; },
      none: function (v) { S.toast = v + " 탭은 이 시뮬레이션에 없습니다."; },
      date: function (v) { S.date = +v; d = day(S.date); go(S.cur); },
      len: function (v) { S.len = +v; },
      prev: function () { find(-1); }, next: function () { find(1); }
    };
    function pos(e, cv, g) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * g[0], y: (e.clientY - r.top) / r.height * g[1] }; }
    function relabel(m) { edit++; d.cls[m.i] = (d.cls[m.i] === C.F ? 1 : (d.cls[m.i] + 1) % 4); }
    function onCanvas(e) {
      var cv = e.target, p, L;
      if (cv.matches(".a-trend")) { p = pos(e, cv, G.trend); go((p.x - TX) / TW * DAY); }
      else if (cv.matches(".a-strips")) { p = pos(e, cv, G.strips); L = S.len; if (p.x > LX) go(S.cur + (Math.floor(p.y / 34) - 2.5) * L + (p.x - LX) / (G.strips[0] - LX) * L); }
      else if (cv.matches(".a-rows")) { p = pos(e, cv, G.rows); L = rowLen(); if (p.x > RX) go(S.fdTop + Math.floor(p.y / 46) * L + (p.x - RX) / (G.rows[0] - RX) * L); }
      else if (cv.matches(".a-vert")) { p = pos(e, cv, G.vert); go(vertTop() + p.y / G.vert[1] * S.vlen * 3600); }
      else if (cv.matches(".a-detail")) {
        p = pos(e, cv, G.detail);
        var hit = p.y < 34 && S.marks.filter(function (m) { return Math.abs(m.x - p.x) < 14; })[0];
        if (hit) relabel(hit); else go(S.cur + (p.x / G.detail[0] - 0.5) * span());
      }
    }
    var drag = false;
    root.addEventListener("pointerdown", function (e) { drag = e.target.matches(".a-trend, .a-vert"); if (drag) { try { e.target.setPointerCapture(e.pointerId); } catch (x) {} } });
    root.addEventListener("pointermove", function (e) { if (drag && e.buttons) { onCanvas(e); render(0, false); D.current.kick(80); } });
    root.addEventListener("pointerup", function () { drag = false; });
    root.addEventListener("click", function (e) {
      S.toast = ""; dirty = true;
      var b = e.target.closest("[data-act]");
      if (b) act[b.dataset.act](b.dataset.v);
      else if (e.target.tagName === "CANVAS") onCanvas(e);
      else if (e.target.closest(".a-scroll")) { var r = $(".a-scroll").getBoundingClientRect(); S.fdTop = (e.clientY - r.top) / r.height * DAY; clampTop(); }
    });
    root.addEventListener("change", function (e) {
      var k = e.target.dataset.set; if (!k) return;
      S[k] = k === "show" ? e.target.checked : k === "filter" ? e.target.value : parseFloat(e.target.value);
      if (k === "fspeed") { S.fdTop = -1; go(S.cur); }
      dirty = true;
    });
    root.addEventListener("wheel", function (e) {
      var s = e.deltaY > 0 ? 1 : -1;
      if (e.target.matches(".a-rows, .a-scroll, .a-vert")) { S.fdTop += s * rowLen() * 3; clampTop(); }
      else if (e.target.matches(".a-detail")) go(S.cur + s * span() / 5);
      else if (e.target.matches(".a-strips")) go(S.cur + s * S.len);
      dirty = true;
    }, { passive: true });

    function at(sel) { return function () { return D.current.pointOf($(sel)); }; }
    function on(sel, g, f) {        // canvas 안의 한 점
      return function () {
        var key = sel + D.current.scale, r = spots[key] || (spots[key] = D.current.pointOf($(sel))), p = f();
        return { x: r.x - g[0] / 2 + p.x, y: r.y - g[1] / 2 + p.y };
      };
    }
    function trendAt(f) { return on(".a-trend", G.trend, function () { return { x: TX + TW * f() / DAY, y: 120 }; }); }
    function set(k, v) { return function () { S[k] = v; sync(); }; }
    var A = 9 * 3600 + 760, B = VT0 + 2, firstV = null;
    return {
      setTime: function () {},
      reset: reset, render: render, state: function () { return S; }, day: function () { return d; }, stats: stats,
      steps: [
        { d: 5, ch: "Regions", cap: "24시간 심박수 추세와 이벤트 분포를 한눈에 확인합니다. 파형과 통계는 약 10만 박의 가상 박동 목록에서 계산합니다." },
        { d: 5, cap: "추세 그래프에서 시각을 옮기면 아래 스트립이 그 시각의 파형으로 바뀝니다.", at: trendAt(function () { return S.cur; }), tween: function (p) { p = Math.min(1, p * 1.25); p = p * p * (3 - 2 * p); go(A + (B - A) * p); } },
        { d: 5, cap: "13시 24분에 나타난 심실빈맥(VT) 구간입니다. V 박동은 빨간색으로 표시합니다." },
        { d: 3, cap: "이벤트 종류를 V 로 고르고 다음 이벤트로 이동합니다.", at: at("[data-act=next]"), on: function () { S.filter = "V"; sync(); act.next(); } },
        { d: 3, cap: "이동할 때마다 추세, 스트립, 10초 파형이 같은 시각을 가리킵니다.", at: at("[data-act=next]"), on: function () { act.next(); } },
        { d: 5, cap: "박동 표시를 누르면 분류를 고칠 수 있고, 통계에 바로 반영됩니다.",
          at: on(".a-detail", G.detail, function () { var m = firstV != null && S.marks && S.marks.filter(function (q) { return q.i === firstV; })[0]; return { x: m ? m.x : G.detail[0] / 2, y: 18 }; }),
          on: function () { firstV = D.lowerBound(d.times, S.cur - 0.001); relabel({ i: firstV }); dirty = true; } },
        { d: 4, cap: "진폭을 20 mm/mV 로 바꿔 작은 파형까지 확인합니다. 격자의 큰 칸은 0.2초, 이 진폭에서는 0.25 mV 입니다.", at: at("[data-set=gain]"), on: set("gain", 20) },
        { d: 6, ch: "Full Disclosure", cap: "Full Disclosure 에서는 기록 전체를 60초씩 이어서 검토합니다. 왼쪽은 심박수와 RR 간격입니다.", at: at('[data-v="Full Disclosure"]'), on: function () { S.gain = 10; S.tab = "Full Disclosure"; sync(); } },
        { d: 5, cap: "이단맥(Bigeminy) 구간으로 이동했습니다. 이벤트 구간은 아래쪽 선과 이름으로 표시합니다.", at: at("[data-act=next]"), on: function () { S.filter = "Bigeminy"; sync(); act.next(); } },
        { d: 5, cap: "줄의 한 지점을 누르면 아래에서 그 시각을 10초 파형으로 확대합니다.", at: on(".a-rows", G.rows, function () { return { x: 900, y: 46 * 5.5 }; }), on: function () { go(S.fdTop + 5 * 60 + (900 - RX) / (G.rows[0] - RX) * 60); } },
        { d: 5, cap: "속도를 10 mm/sec 로 바꾸면 한 줄이 30초가 됩니다.", at: at("[data-set=fspeed]"), on: function () { S.fspeed = 10; S.fdTop = -1; go(S.cur); sync(); } },
        { d: 6, cap: "심방세동(AFib) 구간입니다. P 파가 없고 RR 간격이 불규칙합니다.", at: at("[data-act=prev]"), on: function () { S.filter = "AFib"; S.fspeed = 5; S.fdTop = -1; act.prev(); go(S.cur + 6); sync(); } }
      ]
    };
  }

  D.apps = D.apps || {};
  D.apps.analysis = { title: "심전도 분석 SW", create: create, warm: function () { firstDay(); } };
})();
