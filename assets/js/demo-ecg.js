/* 시뮬레이션용 합성 심전도 엔진.
   박동 목록(시각, 분류) 하나에서 파형, 심박수, 알람, 통계를 모두 계산한다.
   실제 환자 기록은 쓰지 않는다. 파형은 가우스 함수의 합이고 난수는 시드로 고정한다. */
(function () {
  "use strict";
  var D = window.EcgDemo = window.EcgDemo || {};
  var FS = 250;                       // 샘플/초
  var PRE = 0.32, POST = 0.62;        // 박동 하나가 차지하는 범위(R 기준 초)
  var CLS = { N: 0, S: 1, V: 2, A: 3, F: 4 };   // F 는 P 파가 없는 정상 박동(심방세동 구간)

  // [R 기준 중심(초), 진폭(mV), 폭(초)]
  var QRST = [[-0.020, -0.15, 0.008], [0, 1.0, 0.010], [0.025, -0.25, 0.012], [0.220, 0.30, 0.055]];
  var SHAPES = [];
  SHAPES[CLS.N] = [[-0.130, 0.12, 0.025]].concat(QRST);
  SHAPES[CLS.S] = SHAPES[CLS.N];      // 상심실성 조기박동은 모양이 같고 시각만 빠르다
  SHAPES[CLS.V] = [[-0.035, 0.22, 0.022], [0.012, 1.25, 0.030], [0.090, -0.62, 0.040], [0.270, -0.36, 0.070]];
  SHAPES[CLS.A] = [[-0.130, 0.12, 0.025], [-0.018, -0.12, 0.010], [0.004, 0.78, 0.015], [0.055, -0.48, 0.024], [0.240, 0.26, 0.060]];
  SHAPES[CLS.F] = QRST;

  var TPL = SHAPES.map(function (g) {
    var n = Math.round((PRE + POST) * FS), a = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = i / FS - PRE, v = 0;
      for (var k = 0; k < g.length; k++) { var z = (x - g[k][0]) / g[k][2]; v += g[k][1] * Math.exp(-0.5 * z * z); }
      a[i] = v;
    }
    return a;
  });

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 같은 시각이면 늘 같은 값이 나오도록 잡음은 표에서 읽는다
  var NOISE = (function () {
    var r = rng(20260105), a = new Float32Array(8192), p = 0;
    for (var i = 0; i < a.length; i++) { p = p * 0.55 + (r() * 2 - 1) * 0.45; a[i] = p; }
    return a;
  })();
  function noiseAt(i) { return NOISE[((i % 8192) + 8192) % 8192]; }

  // times 에서 t 이상인 첫 위치
  function lowerBound(times, t) {
    var lo = 0, hi = times.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (times[m] < t) lo = m + 1; else hi = m; }
    return lo;
  }

  /* t0 부터 n 개 샘플(mV). beats = {times, cls}
     opt.noise: [시작, 끝, 크기 mV], opt.af: 심방세동 구간 [[시작, 끝], ...], opt.seed: 잡음 위상 */
  function synth(beats, t0, n, opt) {
    opt = opt || {};
    var out = new Float32Array(n), i0 = Math.round(t0 * FS), ph = opt.seed || 0;
    for (var b = lowerBound(beats.times, t0 - POST); b < beats.times.length; b++) {
      var s = Math.round(beats.times[b] * FS) - Math.round(PRE * FS) - i0;
      if (s >= n) break;
      var tp = TPL[beats.cls[b]];
      for (var k = Math.max(0, -s), e = Math.min(tp.length, n - s); k < e; k++) out[s + k] += tp[k];
    }
    // 느린 흔들림 두 개와 작은 잡음. 사인은 샘플마다 부르지 않고 회전으로 이어서 구한다
    var a = i0 / FS * 1.55 + ph, b2 = i0 / FS * 0.53 + ph * 2;
    var s1 = Math.sin(a), c1 = Math.cos(a), ds1 = Math.sin(1.55 / FS), dc1 = Math.cos(1.55 / FS), s2 = Math.sin(b2), c2 = Math.cos(b2), ds2 = Math.sin(0.53 / FS), dc2 = Math.cos(0.53 / FS), q;
    var nz = (((i0 + ph * 977) % 8192) + 8192) % 8192;
    for (var i = 0; i < n; i++) {
      out[i] += 0.022 * s1 + 0.014 * s2 + 0.016 * NOISE[(nz + i) & 8191];
      q = s1 * dc1 + c1 * ds1; c1 = c1 * dc1 - s1 * ds1; s1 = q;
      q = s2 * dc2 + c2 * ds2; c2 = c2 * dc2 - s2 * ds2; s2 = q;
    }
    function part(a, b, f) {       // 구간에 걸친 샘플에만 더한다
      for (var i = Math.max(0, Math.ceil(a * FS) - i0), e = Math.min(n, Math.ceil(b * FS) - i0); i < e; i++) out[i] += f((i0 + i) / FS, i0 + i);
    }
    (opt.af || []).forEach(function (g) {
      if (g[1] > t0 && g[0] < t0 + n / FS) part(g[0], g[1], function (t) { return 0.045 * Math.sin(t * 38 + 2 * Math.sin(t * 3.1)) + 0.02 * Math.sin(t * 51); });
    });
    if (opt.noise) part(opt.noise[0], opt.noise[1], function (t, k) { return opt.noise[2] * (noiseAt(k * 3 + 11) * 1.6 + 0.5 * Math.sin(t * 9 + 3 * Math.sin(t * 2.3))); });
    return out;
  }

  // t 직전 박동들의 평균 RR 로 계산한 심박수. 최근 박동이 없으면 null
  function hrAt(times, t, count) {
    var j = lowerBound(times, t + 1e-9) - 1, n = Math.min(count || 8, j);
    if (n < 2 || t - times[j] > 4) return null;
    return 60 / ((times[j] - times[j - n]) / n);
  }

  D.FS = FS;
  D.CLS = CLS;
  D.LETTER = ["N", "S", "V", "A", "N"];
  D.rng = rng;
  D.noiseAt = noiseAt;
  D.lowerBound = lowerBound;
  D.synth = synth;
  D.hrAt = hrAt;

  /* ---- 화면 공통 도우미 ---- */
  D.pixelRatio = 1;   // 재생기가 축소 비율과 화면 배율에 맞춰 바꾼다
  D.fit = function (cv, w, h) {
    var k = D.pixelRatio, W = Math.round(w * k), H = Math.round(h * k);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var c = cv.getContext("2d");
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, w, h);
    return c;
  };
  /* 자주 바뀌지 않는 그림을 따로 그려 두는 층. key 가 같으면 다시 그리지 않는다 */
  D.layer = function (store, name, w, h, key, draw) {
    var o = store[name] || (store[name] = { cv: document.createElement("canvas"), key: null });
    key += "|" + D.pixelRatio;
    if (o.key !== key) { o.key = key; draw(D.fit(o.cv, w, h)); }
    return o.cv;
  };
  D.paste = function (cv, w, h, layer) {
    var c = D.fit(cv, w, h);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(layer, 0, 0); c.setTransform(D.pixelRatio, 0, 0, D.pixelRatio, 0, 0);
    return c;
  };
  /* 심전도 용지 격자. 작은 칸 1 mm(0.04초, 0.1 mV), 큰 칸 5 mm(0.2초, 0.5 mV).
     pxs: 1초의 px, pxmv: 1 mV 의 px, ox/oy: 큰 칸 선이 지나는 기준점 */
  D.paper = function (c, w, h, pxs, pxmv, ox, oy, small, large) {
    function lines(dx, dy, color, lw) {
      c.beginPath(); c.strokeStyle = color; c.lineWidth = lw;
      for (var x = ox % dx; x <= w; x += dx) { c.moveTo(x, 0); c.lineTo(x, h); }
      for (var y = oy % dy; y <= h; y += dy) { c.moveTo(0, y); c.lineTo(w, y); }
      c.stroke();
    }
    if (small && pxs * 0.04 >= 3) lines(pxs * 0.04, pxmv * 0.1, small, 0.6);
    if (large) lines(pxs * 0.2, pxmv * 0.5, large, 0.9);
  };
  // 샘플 열을 선으로 그린다. 한 픽셀에 샘플이 여럿이면 최솟값과 최댓값을 잇는다
  D.trace = function (c, sig, x0, pxPerSample, y0, pxmv, i0, i1) {
    i0 = Math.max(0, i0 || 0); i1 = i1 == null ? sig.length : Math.min(sig.length, i1);
    c.beginPath();
    var i;
    if (pxPerSample >= 0.6) {
      for (i = i0; i < i1; i++) {
        if (i === i0) c.moveTo(x0 + i * pxPerSample, y0 - sig[i] * pxmv);
        else c.lineTo(x0 + i * pxPerSample, y0 - sig[i] * pxmv);
      }
    } else {
      var step = Math.max(1, Math.floor(0.6 / pxPerSample)), first = true;
      for (i = i0; i < i1; i += step) {
        var lo = Infinity, hi = -Infinity, li = i, hj = i;
        for (var k = i; k < Math.min(i + step, i1); k++) {
          if (sig[k] < lo) { lo = sig[k]; li = k; }
          if (sig[k] > hi) { hi = sig[k]; hj = k; }
        }
        var x = x0 + i * pxPerSample, a = li < hj ? lo : hi, b = li < hj ? hi : lo;
        if (first) { c.moveTo(x, y0 - a * pxmv); first = false; } else c.lineTo(x, y0 - a * pxmv);
        c.lineTo(x, y0 - b * pxmv);
      }
    }
    c.stroke();
  };
  D.pad = function (n) { return (n < 10 ? "0" : "") + n; };
})();
