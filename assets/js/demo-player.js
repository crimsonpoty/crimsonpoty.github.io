/* 시뮬레이션 재생기. 1600x900 화면을 dialog 안에 맞춰 축소하고, 시나리오를 재생하거나 멈춘다.
   앱(demo-monitor.js, demo-analysis.js)은 D.apps 에 create(root) 를 등록한다.
   create 가 돌려주는 것: { duration, steps, reset(), render(t, force) }
   steps: [{ d: 길이(초), ch: 장 이름, cap: 설명, on(): 시작할 때 할 일, at(): 커서 위치, tween(p): 진행 중 할 일 }]
   스크립트를 불러오고 여는 일은 demo-loader.js 가 맡는다. */
(function () {
  "use strict";
  var D = window.EcgDemo;
  var W = 1600, H = 900, LEAD = 0.9;   // LEAD: 다음 동작 전에 커서가 움직이는 시간(초)
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>',
    again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg>'
  };
  D.apps = D.apps || {};

  function open(kind, opt) {
    if (!D.apps[kind]) return;
    if (D.current) { if (D.current.isOpen()) return; D.current.finish(); }   // 닫는 중이면 정리를 먼저 끝낸다
    opt = opt || {};
    var meta = D.apps[kind];
    var opener = document.activeElement;
    var dlg = document.createElement("dialog");
    dlg.className = "demo";
    dlg.setAttribute("aria-label", meta.title + " 시뮬레이션");
    dlg.innerHTML =
      '<div class="demo-bar"><strong>' + meta.title + '</strong><span class="demo-tag">가상 데이터</span>' +
        '<button type="button" class="demo-x" aria-label="시뮬레이션 닫기">닫기</button></div>' +
      '<div class="demo-view"><div class="demo-stage"><div class="demo-app"></div>' +
        '<div class="demo-cursor" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 2.5l14 9.2-6.3 1.2 3.6 7-3 1.5-3.5-7.1L5 18.6z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg><i></i></div>' +
      "</div></div>" +
      '<div class="demo-ctl"><div class="demo-btns">' +
        '<button type="button" class="demo-play"></button>' +
        '<button type="button" class="demo-again" aria-label="처음부터 재생">' + ICON.again + "</button></div>" +
        '<div class="demo-line"><input type="range" class="demo-seek" min="0" step="0.1" aria-label="재생 위치"><div class="demo-chs"></div></div>' +
        '<p class="demo-cap" aria-live="polite"></p></div>';
    document.body.appendChild(dlg);

    var q = function (s) { return dlg.querySelector(s); };
    var view = q(".demo-view"), stage = q(".demo-stage"), root = q(".demo-app"), cursor = q(".demo-cursor");
    var playBtn = q(".demo-play"), seekBar = q(".demo-seek"), chs = q(".demo-chs"), capEl = q(".demo-cap");
    var app = meta.create(root), steps = app.steps, starts = [], total = 0;
    steps.forEach(function (s) { starts.push(total); total += s.d; });

    var P = D.current = { kind: kind, app: app, t: 0, step: -1, playing: false, touched: false, frames: 0, duration: total, scale: 1 };
    var raf = 0, last = 0;

    seekBar.max = total.toFixed(1);
    steps.forEach(function (s, i) {
      if (!s.ch) return;
      var b = document.createElement("button");
      b.type = "button"; b.textContent = s.ch; b.dataset.step = i;
      b.addEventListener("click", function () { seek(starts[i] + 0.01); });
      chs.appendChild(b);
    });

    function runTo(t) {
      while (P.step + 1 < steps.length && starts[P.step + 1] <= t) {
        if (P.step >= 0 && steps[P.step].tween) steps[P.step].tween(1);
        P.step++;
        app.setTime(starts[P.step]);   // 동작이 일어난 시각은 그 단계의 시작 시각이다
        if (steps[P.step].on) steps[P.step].on();
      }
      app.setTime(t);
      var s = steps[P.step];
      if (s.tween) s.tween(Math.min(1, (t - starts[P.step]) / s.d));
    }
    function seek(t) {
      P.t = Math.max(0, Math.min(total - 0.01, t));
      P.step = -1; P.touched = false;
      app.reset(); runTo(P.t);
      paint(true);
    }
    function point(i) {
      for (; i >= 0; i--) if (steps[i].at) { var p = steps[i].at(); if (p) return p; }
      return { x: W * 0.5, y: H * 0.55 };
    }
    P.pointOf = function (el) {   // 화면 요소의 가운데를 1600x900 좌표로
      if (!el) return null;
      var r = el.getBoundingClientRect(), o = root.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - o.left) / P.scale, y: (r.top + r.height / 2 - o.top) / P.scale };
    };
    function paintCursor() {
      var i = P.step, left = starts[i] + steps[i].d - P.t, since = P.t - starts[i], c;
      cursor.hidden = !P.playing;
      if (!P.playing) return;
      if (steps[i].tween && steps[i].at) c = steps[i].at();
      else c = P.last || point(i);
      if (i + 1 < steps.length && steps[i + 1].at && left < LEAD) {
        // 다음 목표의 위치는 한 번만 구한다. 매 프레임 물으면 브라우저가 배치를 다시 계산한다
        if (!P.aim || P.aim.i !== i || P.aim.s !== P.scale) P.aim = { i: i, s: P.scale, p: steps[i + 1].at() };
        var to = P.aim.p;
        if (to) { var k = 1 - left / LEAD; k = k * k * (3 - 2 * k); c = { x: c.x + (to.x - c.x) * k, y: c.y + (to.y - c.y) * k }; }
      } else P.last = c;
      cursor.style.transform = "scale(" + P.scale + ") translate(" + c.x + "px," + c.y + "px)";
      // 좁은 화면에서는 커서가 보이도록 옆으로 따라간다
      var room = P.room;
      if (room > 1 && P.step > 0) view.scrollLeft += (Math.max(0, Math.min(room, c.x * P.scale - view.clientWidth / 2)) - view.scrollLeft) * 0.15;
      cursor.classList.toggle("hit", !!steps[i].at && since < 0.45);
    }
    function paint(force) {
      app.render(P.t, force);
      paintCursor();
      var pos = P.t.toFixed(1);
      if (pos !== P.pos) { P.pos = pos; seekBar.value = pos; }
      var cap = P.playing ? steps[P.step].cap : "일시정지했습니다. 화면의 버튼과 파형을 직접 눌러 볼 수 있습니다. 재생하면 멈춘 곳부터 이어집니다.";
      if (P.cap !== cap) { P.cap = cap; capEl.textContent = cap; }
      if (P.shown === P.step) return;
      P.shown = P.step;
      var cur = -1;
      steps.forEach(function (s, i) { if (s.ch && i <= P.step) cur = i; });
      for (var n = 0; n < chs.children.length; n++) chs.children[n].setAttribute("aria-current", String(+chs.children[n].dataset.step === cur));
    }
    var idleUntil = 0;
    // 멈춘 동안에는 시간을 흘리지 않고, 시점 이동 같은 짧은 전환만 그린다
    function kick(ms) {
      idleUntil = performance.now() + ms;
      if (!P.playing && !raf) raf = requestAnimationFrame(frame);
    }
    function frame(now) {
      raf = 0;
      if (!P.playing) {
        if (D.current !== P || now > idleUntil) return;
        app.render(P.t, false);
        if (app.moving && !app.moving()) return;
        raf = requestAnimationFrame(frame);
        return;
      }
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      P.t += dt; P.frames++;
      if (P.t >= total) { P.last = null; seek(0); }
      else { var s0 = P.step; runTo(P.t); if (P.step !== s0) P.last = steps[P.step].at ? steps[P.step].at() : P.last; paint(false); }
      raf = requestAnimationFrame(frame);
    }
    function button() {
      playBtn.innerHTML = (P.playing ? ICON.pause : ICON.play) + "<span>" + (P.playing ? "일시정지" : "재생") + "</span>";
      dlg.classList.toggle("paused", !P.playing);
    }
    function play() {
      if (P.playing) return;
      if (P.touched) seek(P.t);      // 직접 조작한 상태를 시나리오 상태로 되돌린다
      P.playing = true; P.last = null; last = performance.now();
      button(); paint(true);
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function pause() {
      if (!P.playing) return;
      P.playing = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      button(); paint(true);
    }

    // 창 크기에 맞춘다. 좁은 화면에서는 글자가 너무 작아지므로 최소 비율을 두고 가로로 밀어 본다
    function resize() {
      var s = Math.min(view.clientWidth / W, view.clientHeight / H);
      if (view.clientWidth < 700) s = Math.max(s, Math.min(0.5, view.clientHeight / H));
      s = Math.max(0.2, s);
      P.scale = s; P.aim = null;
      stage.style.width = W * s + "px"; stage.style.height = H * s + "px";
      root.style.transform = "scale(" + s + ")";
      P.room = view.scrollWidth - view.clientWidth;
      D.pixelRatio = Math.max(0.6, Math.min(2.5, s * (window.devicePixelRatio || 1)));
      if (P.step >= 0) paint(true);
    }

    // 화면을 누르면 멈추고, 누른 동작은 그대로 처리한다
    function touch() { P.touched = true; pause(); }
    root.addEventListener("pointerdown", touch, true);
    root.addEventListener("wheel", touch, { capture: true, passive: true });
    root.addEventListener("click", function () { touch(); }, true);
    root.addEventListener("click", function () { if (D.current) paint(true); });
    root.addEventListener("change", function () { touch(); if (D.current) paint(true); });
    root.addEventListener("wheel", function () { if (D.current) paint(true); }, { passive: true });

    playBtn.addEventListener("click", function () { if (P.playing) pause(); else play(); });
    q(".demo-again").addEventListener("click", function () { P.last = null; seek(0); play(); });
    seekBar.addEventListener("input", function () { P.last = null; seek(parseFloat(seekBar.value)); });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === " " && !/^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName)) { e.preventDefault(); if (P.playing) pause(); else play(); }
    });
    q(".demo-x").addEventListener("click", function () { dlg.close(); });
    var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(view); else window.addEventListener("resize", resize);
    P.isOpen = function () { return dlg.open; };
    P.finish = function () {
      if (D.current !== P) return;
      P.playing = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (ro) ro.disconnect(); else window.removeEventListener("resize", resize);
      document.documentElement.classList.remove("demo-open");
      if (app.dispose) app.dispose();
      dlg.remove();
      D.current = null;
      if (opener && opener.focus) opener.focus({ preventScroll: true });
    };
    dlg.addEventListener("close", P.finish);

    P.kick = kick; P.seek = seek; P.play = play; P.pause = pause; P.repaint = function () { paint(true); };
    document.documentElement.classList.add("demo-open");
    dlg.showModal();
    resize();
    seek(opt.t || 0);
    button();
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!opt.paused && !still) play(); else paint(true);
    playBtn.focus({ preventScroll: true });
  }
  D.open = open;

})();
