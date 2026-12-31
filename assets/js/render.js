/* 데이터(window.PORTFOLIO)를 읽어 한 페이지 포트폴리오를 그린다. 빌드 없음. */
(function () {
  "use strict";
  var P = window.PORTFOLIO;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function li(items) { return (items || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join(""); }
  function tags(ts) { return (ts || []).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join(""); }
  function el(id) { return document.getElementById(id); }

  if (!P) {
    document.addEventListener("DOMContentLoaded", function () {
      (document.querySelector("main") || document.body).insertAdjacentHTML("afterbegin",
        '<div class="banner">데이터를 불러오지 못했습니다. data 스크립트 경로를 확인하세요.</div>');
    });
    return;
  }

  function calloutHTML(p) {
    var rows = "";
    if (p.ai_use) rows += '<div class="row"><span class="lab">AI 활용</span><p>' + esc(p.ai_use) + "</p></div>";
    if (p.verify) rows += '<div class="row"><span class="lab">검증</span><p>' + esc(p.verify) + "</p></div>";
    return rows ? '<div class="callout">' + rows + "</div>" : "";
  }

  function figureHTML(im) {
    var cap = im.caption ? "<figcaption>" + esc(im.caption) + "</figcaption>" : "";
    if (im.pair && im.pair.length) {
      var imgs = im.pair.map(function (s) { return '<img src="' + esc(s) + '" alt="" loading="lazy">'; }).join("");
      return '<figure class="shot compare"><div class="pair">' + imgs + "</div>" + cap + "</figure>";
    }
    if (im.src && im.demo && window.PortfolioDemo && window.PortfolioDemo.has(im.demo)) {   // 누르면 시뮬레이션을 여는 이미지
      return '<figure class="shot"><button type="button" class="demo-shot" data-demo="' + esc(im.demo) + '" aria-haspopup="dialog">' +
        '<img src="' + esc(im.src) + '" alt="" loading="lazy"><span class="demo-run">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>시뮬레이션 실행</span></button>' + cap + "</figure>";
    }
    if (im.src) return '<figure class="shot"><img src="' + esc(im.src) + '" alt="" loading="lazy">' + cap + "</figure>";
    return "";
  }
  function imagesHTML(p) {
    if (!p.images || !p.images.length) return "";
    return p.images.map(figureHTML).join("");
  }

  // 왼쪽 메타: 다중 통계(stats)가 있으면 그것을, 없으면 대표 수치(metric)를 그린다.
  function asideMetricHTML(p) {
    if (p.stats && p.stats.length) {
      return '<div class="statlist">' + p.stats.map(function (st) {
        return '<div class="stat"><span class="v">' + esc(st.v) + '</span><span class="l">' + esc(st.l) + "</span></div>";
      }).join("") + "</div>";
    }
    var m = p.metric;
    if (m && m.v) return '<div class="bigmetric"><span class="v">' + esc(m.v) + '</span><span class="l">' + esc(m.l) + "</span></div>";
    return "";
  }

  function linksHTML(p) {
    if (!p.links || !p.links.length) return "";
    return '<div class="btnrow">' + p.links.map(function (lk) {
      return '<a class="btn" href="' + esc(lk.href) + '">' + esc(lk.label) + "</a>";
    }).join("") + "</div>";
  }

  function tableHTML(t) {
    if (!t || !t.rows) return "";
    var head = (t.cols || []).map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("");
    var body = t.rows.map(function (r) {
      return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>";
    }).join("");
    var cap = t.caption ? "<figcaption>" + esc(t.caption) + "</figcaption>" : "";
    return '<figure class="tablewrap">' + cap + "<table><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></figure>";
  }

  function stepsHTML(st) {
    if (!st || !st.items) return "";
    var head = st.head ? '<div class="label">' + esc(st.head) + "</div>" : "";
    return head + "<ol class=\"steps\">" + li(st.items) + "</ol>";
  }

  function codeHTML(c) {
    if (!c || !c.text) return "";
    var cap = c.caption ? "<figcaption>" + esc(c.caption) + "</figcaption>" : "";
    return '<figure class="codewrap">' + cap + "<pre><code>" + esc(c.text) + "</code></pre></figure>";
  }

  // 하나 또는 여러 개(배열). items 가 있으면 본문 아래에 목록으로 붙인다
  function detailsHTML(d) {
    if (Array.isArray(d)) return d.map(detailsHTML).join("");
    if (!d || !d.summary) return "";
    return "<details class=\"more\"><summary>" + esc(d.summary) + "</summary>" + (d.body ? "<p>" + esc(d.body) + "</p>" : "") +
      timingHTML(d.timing) + (d.items ? "<ul>" + li(d.items) + "</ul>" : "") + "</details>";
  }

  function timingHTML(t) {
    if (!t) return "";
    var max = Math.max(t.before, t.after);
    return '<figure class="timing">' +
      '<div>개선 전' + meterHTML({ value: t.before, max: max, prefix: "약 ", suffix: "초" }) + "</div>" +
      '<div>개선 후' + meterHTML({ value: t.after, max: max, suffix: "초" }) + "</div>" +
      "<figcaption>" + esc(t.condition) + "</figcaption></figure>";
  }

  function meterHTML(m) {
    if (!m || typeof m.value !== "number") return "";
    var max = m.max || 100, pct = Math.max(0, Math.min(100, m.value / max * 100));
    var head = m.label ? '<div class="label">' + esc(m.label) + "</div>" : "";
    return head + '<div class="meter"><div class="bar"><span style="width:' + pct.toFixed(1) + '%"></span></div>' +
      '<span class="val">' + esc((m.prefix || "") + m.value + (m.suffix || "")) + "</span></div>";
  }

  function factsHTML(f) {
    if (!f || !f.items) return "";
    var head = f.head ? '<div class="label">' + esc(f.head) + "</div>" : "";
    var rows = f.items.map(function (it) {
      return '<div class="fact"><dt>' + esc(it.k) + "</dt><dd>" + esc(it.v) + "</dd></div>";
    }).join("");
    return head + '<dl class="facts">' + rows + "</dl>";
  }

  function sparkHTML(s) {
    if (!s || !s.points || s.points.length < 2) return "";
    var pts = s.points, n = pts.length, w = 160, h = 40, pad = 3;
    var max = Math.max.apply(null, pts), min = Math.min.apply(null, pts), rng = (max - min) || 1;
    var xs = function (i) { return pad + i * (w - 2 * pad) / (n - 1); };
    var ys = function (v) { return pad + (h - 2 * pad) * (1 - (v - min) / rng); };
    var d = pts.map(function (v, i) { return (i ? "L" : "M") + xs(i).toFixed(1) + " " + ys(v).toFixed(1); }).join(" ");
    var area = d + " L" + xs(n - 1).toFixed(1) + " " + (h - pad) + " L" + xs(0).toFixed(1) + " " + (h - pad) + " Z";
    var lx = xs(n - 1).toFixed(1), ly = ys(pts[n - 1]).toFixed(1);
    var head = s.label ? '<div class="label">' + esc(s.label) + "</div>" : "";
    return head + '<div class="spark"><svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h +
      '" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="area" d="' + area + '"/><path class="line" d="' + d + '"/>' +
      '<circle class="dot" cx="' + lx + '" cy="' + ly + '" r="2.5"/></svg>' +
      '<span class="sparklast">' + esc(s.last != null ? s.last : pts[n - 1]) + "</span></div>";
  }

  function notesHTML(arr) {
    if (!arr || !arr.length) return "";
    return '<div class="notes">' + arr.map(function (nt) {
      var kind = (nt.kind === "warn" || nt.kind === "success") ? nt.kind : "info";
      return '<div class="box ' + kind + '">' +
        (nt.title ? '<strong>' + esc(nt.title) + "</strong> " : "") + esc(nt.body || "") + "</div>";
    }).join("") + "</div>";
  }

  // 개념도 (이미지가 아니라 테마에 맞춰 그리는 HTML 흐름도)
  function diagramHTML(d) {
    if (!d || !d.nodes || !d.nodes.length) return "";
    var arrow = '<div class="dg-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h14M13 6l6 6-6 6"/></svg></div>';
    var nodes = d.nodes.map(function (n, i) {
      return '<div class="dg-node"><div class="dg-badge">' + (i + 1) + "</div>" +
        '<div class="dg-t">' + esc(n.t) + "</div>" +
        '<p class="dg-b">' + esc(n.b) + "</p>" +
        (n.tag ? '<span class="dg-tag">' + esc(n.tag) + "</span>" : "") + "</div>";
    }).join(arrow);
    var lab = d.label ? '<span class="dg-eyebrow">' + esc(d.label) + "</span>" : "";
    var note = d.note ? '<div class="dg-note"><span class="dg-check" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></span>' +
      "<p>" + esc(d.note) + "</p></div>" : "";
    return '<div class="diagram">' + lab + '<div class="dg-flow">' + nodes + "</div>" + note + "</div>";
  }

  function caseHTML(p) {
    return '<article class="case">' +
      '<aside>' +
        '<div class="role">' + esc(p.role) + "</div>" +
        asideMetricHTML(p) +
        '<div class="tags">' + tags(p.tags) + "</div>" +
      "</aside>" +
      '<div class="body">' +
        "<h4>" + esc(p.title) + "</h4>" +
        '<p class="purpose">' + esc(p.purpose) + "</p>" +
        linksHTML(p) +
        '<ul class="results">' + li(p.results) + "</ul>" +
        notesHTML(p.notes) +
        codeHTML(p.code) +
        sparkHTML(p.spark) +
        meterHTML(p.meter) +
        factsHTML(p.facts) +
        stepsHTML(p.steps) +
        tableHTML(p.table) +
        imagesHTML(p) +
        diagramHTML(p.diagram) +
        detailsHTML(p.details) +
        calloutHTML(p) +
      "</div></article>";
  }

  function compactHTML(p) {
    return '<div class="crow"><span class="ct">' + esc(p.title) + '</span>' +
      '<span class="cr">' + esc(p.role) + '</span>' +
      '<span class="cres">' + esc(p.short || (p.results && p.results[0]) || "") + "</span></div>";
  }

  function setupTheme() {
    var btn = el("themebtn");
    function cur() { return document.documentElement.getAttribute("data-theme"); }
    function apply(t) {
      if (t) document.documentElement.setAttribute("data-theme", t);
      else document.documentElement.removeAttribute("data-theme");
      try { if (t) localStorage.setItem("theme", t); else localStorage.removeItem("theme"); } catch (e) {}
      if (btn) btn.textContent = (t === "dark") ? "라이트" : "다크";
    }
    if (btn) {
      var sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      var shown = cur() || (sysDark ? "dark" : "light");
      btn.textContent = (shown === "dark") ? "라이트" : "다크";
      btn.addEventListener("click", function () {
        var now = cur() || (sysDark ? "dark" : "light");
        apply(now === "dark" ? "light" : "dark");
      });
    }
  }

  function setupNavigation() {
    var nav = document.querySelector(".nav");
    function updateOffset() {
      document.documentElement.style.setProperty("--nav-height", Math.ceil(nav.getBoundingClientRect().height) + "px");
    }
    updateOffset();
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(updateOffset).observe(nav);
    }

    var menu = el("project-menu");
    var toggle = menu.querySelector("summary");
    document.addEventListener("click", function (e) {
      if (menu.open && (!menu.contains(e.target) || e.target.closest("a"))) menu.open = false;
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.open) {
        menu.open = false;
        toggle.focus({ preventScroll: true });
      }
    });
  }

  function setupTop() {
    var t = el("totop");
    if (!t) return;
    window.addEventListener("scroll", function () {
      t.classList.toggle("show", window.scrollY > 600);
    }, { passive: true });
    t.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  }

  function timelineHTML(tl) {
    if (!tl || !tl.items) return "";
    return tl.items.map(function (it) {
      var pts = (it.points || []).map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("");
      return '<div class="tl-item' + (it.mark ? " mark" : "") + '">' +
        '<div class="tl-when">' + esc(it.when) + "</div>" +
        '<div class="tl-title">' + esc(it.title) + "</div>" +
        '<p class="tl-body">' + esc(it.body) + "</p>" +
        (pts ? '<ul class="tl-points">' + pts + "</ul>" : "") +
      "</div>";
    }).join("");
  }

  function fill(id, text) { var e = el(id); if (e) e.textContent = text; }
  function set(id, html) { var e = el(id); if (e) e.innerHTML = html; }

  window.renderPortfolio = function () {
    var s = P.site;
    if (el("brand")) el("brand").textContent = s.handle;
    if (el("foot")) el("foot").textContent = s.handle + " / 일반화 예시 데이터";
    if (el("contacts") && s.contacts) {
      set("contacts", s.contacts.map(function (c) {
        return '<a href="' + esc(c.href) + '">' + esc(c.label) + "</a>";
      }).join(""));
    }

    el("headline").textContent = s.headline;
    el("tagline").textContent = s.tagline;
    el("intro").textContent = s.intro;
    el("note").textContent = s.note;
    el("caps").innerHTML = P.capabilities.map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("");
    el("metrics").innerHTML = P.metrics.map(function (m) {
      return '<div class="metric"><div class="v">' + esc(m.v) + '</div><div class="l">' + esc(m.l) + "</div></div>";
    }).join("");

    if (P.timeline && el("tl-head")) {
      el("tl-head").textContent = P.timeline.head;
      el("tl-intro").textContent = P.timeline.intro;
      el("timeline").innerHTML = timelineHTML(P.timeline);
    }

    var a = P.ai_approach;
    el("ai-intro").textContent = a.intro;
    el("ai-items").innerHTML = a.items.map(function (it) {
      return '<div class="ai-item"><h3>' + esc(it.title) + "</h3><p>" + esc(it.body) + "</p></div>";
    }).join("");
    el("patterns-head").textContent = a.patterns_head;
    el("patterns").innerHTML = a.patterns.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    el("ai-note").textContent = a.note;

    if (P.stack && el("stack-head")) {
      fill("stack-head", P.stack.head);
      set("stack", P.stack.groups.map(function (g) {
        return '<div class="stackgroup"><div class="label">' + esc(g.group) + "</div><div class=\"tags\">" +
          g.items.map(function (it) { return '<span class="tag">' + esc(it) + "</span>"; }).join("") + "</div></div>";
      }).join(""));
    }

    var featured = P.projects.filter(function (p) { return p.featured; });
    var rest = P.projects.filter(function (p) { return !p.featured; });
    if (el("cases")) el("cases").innerHTML = featured.map(caseHTML).join("");
    if (el("compact")) el("compact").innerHTML = rest.map(compactHTML).join("");

    if (P.company_projects) {
      set("cases-imedisin", caseHTML(P.company_projects.imedisin));
      set("cases-kaon", caseHTML(P.company_projects.kaon));
    }

    if (P.gallery && el("gallery-head")) {
      fill("gallery-head", P.gallery.head);
      fill("gallery-intro", P.gallery.intro || "");
      set("gallery", P.gallery.items.map(function (im) {
        return '<figure class="thumb"><img src="' + esc(im.src) + '" alt="" loading="lazy">' +
          (im.caption ? "<figcaption>" + esc(im.caption) + "</figcaption>" : "") + "</figure>";
      }).join(""));
    }

    if (P.quote && el("quote")) {
      set("quote", "<blockquote>" + esc(P.quote.text) +
        (P.quote.who ? "<cite>" + esc(P.quote.who) + "</cite>" : "") + "</blockquote>");
    }

    setupTheme();
    setupNavigation();
    setupTop();
    if (window.PortfolioDemo) window.PortfolioDemo.setup();
  };
})();
