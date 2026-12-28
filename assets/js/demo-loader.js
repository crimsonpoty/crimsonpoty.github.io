/* 시뮬레이션 스크립트를 필요할 때만 불러온다. 첫 화면에는 이 파일만 읽는다.
   실행 버튼이 화면에 가까워지면 미리 받아 두고, 누르면 바로 연다. */
(function () {
  "use strict";
  var FILES = { monitoring: "demo-monitor.js", analysis: "demo-analysis.js", tests: "demo-tests.js", brain: "demo-brain.js" };
  var BASE = "assets/js/", loading = {};

  function script(name) {
    return loading[name] || (loading[name] = new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = BASE + name; s.async = false; s.onload = ok;
      s.onerror = function () { delete loading[name]; s.remove(); no(new Error(name)); };
      document.head.appendChild(s);
    }));
  }
  function style() {
    return loading.css || (loading.css = new Promise(function (ok, no) {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.href = "assets/css/demo.css"; l.onload = ok;
      l.onerror = function () { delete loading.css; l.remove(); no(new Error("demo.css")); };
      document.head.appendChild(l);
    }));
  }
  function load(kind) {                 // 엔진이 먼저 있어야 나머지가 등록된다
    return Promise.all([style(), script("demo-ecg.js").then(function () { return Promise.all([script("demo-player.js"), script(FILES[kind])]); })]);
  }
  function open(kind, opt, button) {
    if (!FILES[kind]) return;
    if (button) button.classList.add("busy");
    load(kind).then(function () { window.EcgDemo.open(kind, opt); }, function () {
      var cap = button && button.parentNode.querySelector("figcaption");
      if (cap && !cap.dataset.err) { cap.dataset.err = 1; cap.textContent += " (시뮬레이션 파일을 불러오지 못했습니다. 새로 고친 뒤 다시 눌러 주세요.)"; }
    }).then(function () { if (button) button.classList.remove("busy"); });
  }
  function idle(f) { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 1500 }); else setTimeout(f, 200); }

  window.PortfolioDemo = {
    has: function (kind) { return !!FILES[kind]; },
    open: open,
    setup: function () {
      document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-demo]");
        if (b) open(b.getAttribute("data-demo"), {}, b);
      });
      if (window.IntersectionObserver) {
        var io = new IntersectionObserver(function (list) {
          list.forEach(function (x) {
            if (!x.isIntersecting) return;
            io.unobserve(x.target);
            var kind = x.target.getAttribute("data-demo");
            idle(function () { load(kind).then(function () { var a = window.EcgDemo.apps[kind]; if (a.warm) idle(a.warm); }, function () {}); });
          });
        }, { rootMargin: "300px" });
        document.querySelectorAll("[data-demo]").forEach(function (b) { io.observe(b); });
      }
      // 주소에 ?demo=monitoring&t=20&paused=1 을 붙이면 그 시각에서 바로 연다
      var p = new URLSearchParams(location.search), k = p.get("demo");
      if (k) open(k, { t: parseFloat(p.get("t")) || 0, paused: p.get("paused") === "1" });
    }
  };
})();
