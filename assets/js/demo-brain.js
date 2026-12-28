/* 3D 뇌 시뮬레이션 (표면 컬러맵, 커넥티비티). 라이브러리 없이 WebGL 로 그린다.
   뇌 모양은 수식으로 만든다. 실제 뇌 영상, 측정값, 외부 모델 파일은 쓰지 않는다.
   표면의 색, 노드의 색, 연결선은 모두 영역별 z-score 표(Z)에서 나온다. */
(function () {
  "use strict";
  var D = window.EcgDemo;
  var LIM = 1.96, BANDS = ["Delta", "Theta", "Alpha", "Beta", "Gamma"];
  var HZ = ["1-4 Hz", "4-8 Hz", "8-13 Hz", "13-30 Hz", "30-45 Hz"];
  var GW = 960, GH = 836;                 // 3D 화면 크기(1600x900 좌표)

  /* 영역 이름과 반구 안의 방향(x 바깥쪽, y 앞쪽, z 위쪽) */
  var ROI = [
    ["Frontal Pole", .25, .95, -.05], ["Superior Frontal", .25, .55, .80], ["Rostral Middle Frontal", .60, .72, .35], ["Caudal Middle Frontal", .55, .25, .80],
    ["Pars Opercularis", .88, .38, .20], ["Pars Triangularis", .80, .58, .12], ["Pars Orbitalis", .68, .70, -.12], ["Lateral Orbitofrontal", .45, .75, -.45],
    ["Medial Orbitofrontal", -.30, .80, -.45], ["Precentral", .62, .02, .78], ["Paracentral", -.50, -.12, .85], ["Rostral Anterior Cingulate", -.75, .62, .15],
    ["Caudal Anterior Cingulate", -.90, .30, .35], ["Temporal Pole", .60, .62, -.60], ["Superior Temporal", .93, .10, -.14], ["Middle Temporal", .90, -.08, -.40],
    ["Inferior Temporal", .75, -.12, -.64], ["Transverse Temporal", .92, -.10, .10], ["Banks of Superior Temporal Sulcus", .90, -.36, -.06], ["Fusiform", .30, -.30, -.90],
    ["Entorhinal", .18, .30, -.92], ["Parahippocampal", -.10, -.05, -.95], ["Insula", .90, .22, .02], ["Postcentral", .70, -.20, .70],
    ["Superior Parietal", .42, -.55, .72], ["Inferior Parietal", .72, -.62, .30], ["Supramarginal", .84, -.34, .42], ["Precuneus", -.60, -.60, .55],
    ["Posterior Cingulate", -.90, -.22, .30], ["Isthmus Cingulate", -.85, -.48, .05], ["Lateral Occipital", .55, -.82, -.10], ["Cuneus", -.35, -.88, .30],
    ["Pericalcarine", -.40, -.92, .02], ["Lingual", -.15, -.75, -.55]
  ].map(function (r) { var n = Math.hypot(r[1], r[2], r[3]); return { name: r[0], d: [r[1] / n, r[2] / n, r[3] / n] }; });
  var NR = ROI.length, NN = NR * 2;       // 0..33 왼쪽, 34..67 오른쪽
  function label(i) { return ROI[i % NR].name + (i < NR ? " (좌)" : " (우)"); }

  /* ---- 영역별 z-score 와 연결 ---- */
  // 대역마다 [영역 방향 x, y, z, 왼쪽 세기, 오른쪽 세기]
  var BLOB = [
    [[.3, .9, .2, -1.7, -1.3], [.7, -.6, .3, .9, 1.1]],
    [[.7, .65, .25, 2.3, .9], [.9, 0, -.2, 1.3, .3], [.2, -.9, .1, -1.1, -.9]],
    [[.3, -.9, .1, 2.0, 2.3], [.5, -.5, .7, 1.1, 1.4], [.4, .8, .3, -1.2, -1.0]],
    [[.65, 0, .75, 1.9, 1.5], [.85, .4, .2, 1.0, .6], [.4, -.85, 0, -1.5, -1.2]],
    [[.9, .05, -.2, 1.0, 2.1], [.8, -.35, .4, .4, 1.7], [.3, .7, .7, -1.4, -.7]]
  ];
  var Z = BLOB.map(function (bl, b) {
    var r = D.rng(900 + b), a = new Float32Array(NN);
    for (var i = 0; i < NN; i++) {
      var d = ROI[i % NR].d, v = (r() - .5) * .9;
      bl.forEach(function (q) { var x = d[0] - q[0], y = d[1] - q[1], z = d[2] - q[2]; v += q[i < NR ? 3 : 4] * Math.exp(-(x * x + y * y + z * z) / .38); });
      a[i] = Math.max(-2.3, Math.min(2.3, v));
    }
    return a;
  });
  var EDGE = Z.map(function (z, b) {      // 두 끝 영역의 z 가 함께 크거나 작을수록 연결이 강하다
    var r = D.rng(300 + b * 7), e = [];
    for (var i = 0; i < NN; i++) for (var j = i + 1; j < NN; j++) {
      var u = r(); if (u > .16) continue;
      var w = (z[i] + z[j]) * .62 + (r() - .5) * .9;
      if (Math.abs(w) > .75) e.push({ i: i, j: j, w: Math.max(-2.6, Math.min(2.6, w)) });
    }
    return e.sort(function (p, q) { return Math.abs(q.w) - Math.abs(p.w); }).slice(0, 64);
  });

  // 파랑 - 하늘 - 초록 - 노랑 - 빨강
  var RAMP = [[.27, .40, .86], [.25, .74, .90], [.55, .84, .62], [.97, .83, .40], [.95, .36, .36]];
  function ramp(v) {
    var x = (Math.max(-LIM, Math.min(LIM, v)) / LIM + 1) * 2, i = Math.min(3, Math.floor(x)), f = x - i, a = RAMP[i], b = RAMP[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  function css(v, al) { var c = ramp(v); return "rgba(" + c.map(function (x) { return Math.round(x * 255); }).join(",") + "," + (al == null ? 1 : al) + ")"; }

  /* ---- 뇌 모양 만들기 ---- */
  // 파장이 같은 파동을 여러 방향으로 겹치면 굵기가 고른 미로 무늬가 된다. 값이 0 인 곳을 고랑으로 쓴다
  function waves(seed, count, k) {
    var r = D.rng(seed), a = new Float32Array(count * 4);
    for (var i = 0; i < count; i++) {
      var z = r() * 2 - 1, t = r() * 2 * Math.PI, q = Math.sqrt(1 - z * z), f = k * (.92 + r() * .16);
      a[i * 4] = q * Math.cos(t) * f; a[i * 4 + 1] = q * Math.sin(t) * f; a[i * 4 + 2] = z * f; a[i * 4 + 3] = r() * 2 * Math.PI;
    }
    return function (x, y, z) {
      var v = 0;
      for (var i = 0; i < a.length; i += 4) v += Math.cos(a[i] * x + a[i + 1] * y + a[i + 2] * z + a[i + 3]);
      return v / Math.sqrt(count / 2);
    };
  }
  var FOLD = [0, 1].map(function (h) { return { a: waves(41 + h, 18, 30), b: waves(61 + h, 10, 52) }; });
  function sphere(level) {                // 정이십면체를 나눈 구
    var t = (1 + Math.sqrt(5)) / 2, v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
    var f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
    var n = 10 * Math.pow(4, level) + 2, p = new Float32Array(n * 3), c = 12, i;
    for (i = 0; i < 36; i += 3) { var l = Math.hypot(v[i], v[i + 1], v[i + 2]); p[i] = v[i] / l; p[i + 1] = v[i + 1] / l; p[i + 2] = v[i + 2] / l; }
    for (var s = 0; s < level; s++) {
      var g = new Uint32Array(f.length * 4), k = 0, seen = new Map();
      var mid = function (a, b) {
        var key = a < b ? a * n + b : b * n + a, q = seen.get(key);
        if (q !== undefined) return q;
        var x = p[a * 3] + p[b * 3], y = p[a * 3 + 1] + p[b * 3 + 1], z = p[a * 3 + 2] + p[b * 3 + 2], l = Math.sqrt(x * x + y * y + z * z);
        p[c * 3] = x / l; p[c * 3 + 1] = y / l; p[c * 3 + 2] = z / l; seen.set(key, c);
        return c++;
      };
      for (i = 0; i < f.length; i += 3) {
        var a = f[i], b = f[i + 1], d = f[i + 2], ab = mid(a, b), bd = mid(b, d), da = mid(d, a);
        g[k++] = a; g[k++] = ab; g[k++] = da; g[k++] = b; g[k++] = bd; g[k++] = ab; g[k++] = d; g[k++] = da; g[k++] = bd; g[k++] = ab; g[k++] = bd; g[k++] = da;
      }
      f = g;
      if (s === level - 2) var half = f;      // 한 단계 거친 면. 꼭짓점은 앞부분을 함께 쓴다
    }
    return { p: p, f: f, half: half, n: n };
  }
  function segDist(y, z, a, b, c, d) { var u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((y - a) * u + (z - b) * v) / (u * u + v * v))); return Math.hypot(y - a - u * t, z - b - v * t); }
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  // 반구 한 점. d: 단위 방향(x 바깥쪽), 돌려주는 값: [x, y, z, 고랑 깊이 0..1]
  function shape(dx, dy, dz, o, out) {
    var x = dx > 0 ? .60 * Math.pow(dx, .92) : .07 * dx, y = .88 * dy, z = .64 * dz;
    x *= 1 - .20 * Math.max(0, dy) * dy - .10 * Math.max(0, -dy) * -dy;
    if (z < 0) z *= .70 - .22 * smooth(.35, .8, dy) - .20 * smooth(.35, .8, -dy);
    // 관자엽
    var gx = dx - .72, gy = dy - .26, gz = dz + .58, g = Math.exp(-(gx * gx + gy * gy * .55 + gz * gz) / .16);
    x += .05 * g; y += .07 * g; z -= .17 * g;
    // 큰 고랑: 가쪽고랑과 중심고랑
    var side = smooth(.25, .6, dx);
    var deep = side * Math.exp(-Math.pow(segDist(y, z, .50, -.17, -.30, .13) / .030, 2));
    var cent = smooth(-.1, .2, dx) * Math.exp(-Math.pow(segDist(y, z, -.10, .62, .12, .08) / .022, 2));
    // 이랑과 고랑. 작은 주름은 큰 고랑에서 떨어진 이랑 위에만 얕게 넣는다
    var n1 = FOLD[o].a(x, y, z), n2 = FOLD[o].b(x, y, z), s1 = Math.exp(-n1 * n1 / .060), s2 = Math.exp(-n2 * n2 / .05) * (1 - s1) * .55;
    var med = dx < 0 ? .45 : 1;           // 안쪽 면은 얕게
    var dep = (.052 * s1 + .014 * s2) * med + .080 * deep + .034 * cent - .016 * Math.min(1, Math.abs(n1)) * med;
    var l = Math.hypot(dx * (dx > 0 ? 1 : 2.4), dy, dz) || 1;
    out[0] = x - dx * (dx > 0 ? 1 : 2.4) / l * dep + .022; out[1] = y - dy / l * dep; out[2] = z - dz / l * dep;
    out[3] = Math.min(1, s1 * med + s2 * .6 * med + deep + cent * .8);
    return out;
  }

  function both(f, n) {                   // 두 반구의 면. 왼쪽은 거울상이므로 감는 방향을 바꾼다
    var a = new Uint32Array(f.length * 2), m = f.length;
    for (var i = 0; i < m; i += 3) { a[i] = f[i]; a[i + 1] = f[i + 2]; a[i + 2] = f[i + 1]; a[i + m] = f[i] + n; a[i + m + 1] = f[i + 1] + n; a[i + m + 2] = f[i + 2] + n; }
    return a;
  }

  var MESH = null;
  // 휴대폰처럼 작은 화면은 면을 4분의 1만 만든다
  var DETAIL = Math.min(screen.width, screen.height) < 700 ? 5 : 6;
  function mesh(level) {
    if (MESH) return MESH;
    var S = sphere(level), n = S.n, pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), sul = new Float32Array(n * 2), out = [0, 0, 0, 0], h, i, k;
    var idx = both(S.f, n), low = S.half ? both(S.half, n) : idx;
    var wi = new Uint8Array(n * 4), ww = new Float32Array(n * 4);      // 가까운 영역 4개와 그 비중
    var bestD = [0, 0, 0, 0], bestI = [0, 0, 0, 0];
    for (i = 0; i < n; i++) {
      var x = S.p[i * 3], y = S.p[i * 3 + 1], z = S.p[i * 3 + 2];
      for (h = 0; h < 2; h++) {
        shape(x, y, z, h, out);
        k = (i + h * n) * 3;
        pos[k] = h ? out[0] : -out[0]; pos[k + 1] = out[1]; pos[k + 2] = out[2]; sul[i + h * n] = out[3];
      }
      bestD[0] = bestD[1] = bestD[2] = bestD[3] = 9;
      for (var r = 0; r < NR; r++) {
        var e = ROI[r].d, dd = 2 - 2 * (e[0] * x + e[1] * y + e[2] * z);
        if (dd >= bestD[3]) continue;
        var q = 3; while (q > 0 && bestD[q - 1] > dd) { bestD[q] = bestD[q - 1]; bestI[q] = bestI[q - 1]; q--; }
        bestD[q] = dd; bestI[q] = r;
      }
      var sum = 0; for (q = 0; q < 4; q++) { ww[i * 4 + q] = Math.exp(-(bestD[q] - bestD[0]) / .045); sum += ww[i * 4 + q]; wi[i * 4 + q] = bestI[q]; }
      for (q = 0; q < 4; q++) ww[i * 4 + q] /= sum;
    }
    for (i = 0; i < idx.length; i += 3) {
      var a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      var ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz; nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz; nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
    }
    var packed = new Int8Array(n * 8);
    for (i = 0; i < n * 2; i++) { var l = 127 / (Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1); packed[i * 4] = nor[i * 3] * l; packed[i * 4 + 1] = nor[i * 3 + 1] * l; packed[i * 4 + 2] = nor[i * 3 + 2] * l; packed[i * 4 + 3] = sul[i] * 127; }
    var spot = [];                          // 영역의 표면 위치
    for (i = 0; i < NN; i++) { var d = ROI[i % NR].d; shape(d[0], d[1], d[2], i < NR ? 0 : 1, out); spot.push([i < NR ? -out[0] : out[0], out[1], out[2]]); }
    MESH = { n: n, pos: pos, nor: packed, idx: idx, low: low, wi: wi, ww: ww, spot: spot, level: level };
    return MESH;
  }
  function paintValues(z) {                 // 꼭짓점마다 z-score 를 섞어 넣는다
    var m = MESH, a = new Float32Array(m.n * 2);
    for (var i = 0; i < m.n; i++) for (var h = 0; h < 2; h++) {
      var v = 0; for (var q = 0; q < 4; q++) v += z[m.wi[i * 4 + q] + h * NR] * m.ww[i * 4 + q];
      a[i + h * m.n] = v;
    }
    return a;
  }

  /* ---- WebGL ---- */
  var VS = "attribute vec3 p;attribute vec4 n;attribute float a;attribute float b;uniform mat4 P,V;uniform float mixv;varying vec3 vn,vp;varying float vz,vs;" +
    "void main(){vec4 e=V*vec4(p,1.);vp=e.xyz;vn=mat3(V)*n.xyz;vz=mix(a,b,mixv);vs=n.w;gl_Position=P*e;}";
  var RAMPGL = "vec3 ramp(float v){float x=(clamp(v,-1.,1.)+1.)*2.;vec3 c0=vec3(.27,.40,.86),c1=vec3(.25,.74,.90),c2=vec3(.55,.84,.62),c3=vec3(.97,.83,.40),c4=vec3(.95,.36,.36);" +
    "return x<1.?mix(c0,c1,x):x<2.?mix(c1,c2,x-1.):x<3.?mix(c2,c3,x-2.):mix(c3,c4,x-3.);}";
  var FS = "precision mediump float;varying vec3 vn,vp;varying float vz,vs;uniform float glass,back;" + RAMPGL +
    "void main(){vec3 n=normalize(vn)*back,v=normalize(-vp);float d=max(dot(n,normalize(vec3(-.35,.55,.8))),0.),r=max(dot(n,normalize(vec3(.7,-.1,.35))),0.),f=1.-max(dot(n,v),0.);" +
    "float ao=1.-.72*clamp(vs,0.,1.);float sp=pow(max(dot(n,normalize(v+normalize(vec3(-.35,.55,.8)))),0.),28.);" +
    "vec3 c=ramp(vz/1.96);c=mix(c,vec3(.80,.80,.84),.18);vec3 s=c*ao*(.34+.74*d+.20*r)+vec3(.16)*sp*ao+vec3(.30,.34,.55)*pow(f,3.)*.35;" +
    "vec3 g=mix(vec3(.50,.55,.78),vec3(.86,.89,1.),pow(f,1.5))*(.75+.4*d);float ga=(.05+.62*pow(f,1.8)+.10*vs)*(back<0.?.45:1.);" +
    "gl_FragColor=vec4(mix(s,g,glass),mix(1.,ga,glass));}";
  var VS2 = "attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform mat4 P,V;varying vec3 vn,vc,vp;void main(){vec4 e=V*vec4(p,1.);vp=e.xyz;vn=mat3(V)*n;vc=c;gl_Position=P*e;}";
  var FS2 = "precision mediump float;varying vec3 vn,vc,vp;uniform float fade;void main(){vec3 n=normalize(vn),l=normalize(vec3(-.35,.55,.8));float d=max(dot(n,l),0.),s=pow(max(dot(n,normalize(l-normalize(vp))),0.),30.);" +
    "gl_FragColor=vec4(vc*(.38+.75*d)+vec3(.35)*s,fade);}";

  function program(gl, vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    var o = { p: p }, i, k;
    for (i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < k; i++) { var a = gl.getActiveAttrib(p, i).name; o[a === "p" ? "p_" : a] = gl.getAttribLocation(p, a); }
    for (i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < k; i++) { var u = gl.getActiveUniform(p, i).name; o[u] = gl.getUniformLocation(p, u); }
    return o;
  }
  function perspective(f, asp, n, r) { var t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); }
  function viewMat(yaw, pitch, dist) {      // z 가 위인 좌표를 돌려서 카메라 앞에 놓는다
    var c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    return new Float32Array([c, s * b, -s * a, 0, -s, c * b, -c * a, 0, 0, a, b, 0, 0, -.02, -dist, 1]);
  }
  var FOV = .50;

  function Scene(cv) {
    var o = { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "high-performance" };
    var gl = cv.getContext("webgl", o) || cv.getContext("experimental-webgl", o);
    if (!gl || !gl.getExtension("OES_element_index_uint")) return null;
    var M = mesh(DETAIL), A = program(gl, VS, FS), B = program(gl, VS2, FS2);
    function buf(t, d, u) { var b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u || gl.STATIC_DRAW); return b; }
    var AB = gl.ARRAY_BUFFER, bp = buf(AB, M.pos), bn = buf(AB, M.nor), bi = buf(gl.ELEMENT_ARRAY_BUFFER, M.idx), bl = buf(gl.ELEMENT_ARRAY_BUFFER, M.low), va = gl.createBuffer(), vb = gl.createBuffer(), gb = gl.createBuffer(), gcount = 0;
    function attr(l, b, size, type, norm, stride, off) { if (l === undefined || l < 0) return; gl.bindBuffer(AB, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, stride || 0, off || 0); }
    function off() { for (var i = 0; i < 6; i++) gl.disableVertexAttribArray(i); }
    return {
      gl: gl,
      values: function (from, to) { gl.bindBuffer(AB, va); gl.bufferData(AB, from, gl.DYNAMIC_DRAW); gl.bindBuffer(AB, vb); gl.bufferData(AB, to, gl.DYNAMIC_DRAW); },
      graph: function (d) { gcount = d.length / 9; gl.bindBuffer(AB, gb); gl.bufferData(AB, d, gl.DYNAMIC_DRAW); },
      draw: function (V, P, glass, mixv, hemi, w, h, coarse) {
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        var half = (coarse ? M.low : M.idx).length / 2, start = hemi === "R" ? half * 4 : 0, count = hemi === "all" ? half * 2 : half;
        function surface(back) {
          off(); gl.useProgram(A.p); gl.uniformMatrix4fv(A.P, false, P); gl.uniformMatrix4fv(A.V, false, V); gl.uniform1f(A.mixv, mixv); gl.uniform1f(A.glass, glass); gl.uniform1f(A.back, back);
          attr(A.p_, bp, 3, gl.FLOAT, false); attr(A.n, bn, 4, gl.BYTE, true); attr(A.a, va, 1, gl.FLOAT, false); attr(A.b, vb, 1, gl.FLOAT, false);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, coarse ? bl : bi);
        }
        if (glass > .01) {
          gl.enable(gl.BLEND); gl.depthMask(false); gl.cullFace(gl.FRONT); surface(-1); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start);
          gl.depthMask(true); gl.cullFace(gl.BACK);
          if (gcount) {
            off(); gl.useProgram(B.p); gl.uniformMatrix4fv(B.P, false, P); gl.uniformMatrix4fv(B.V, false, V); gl.uniform1f(B.fade, Math.min(1, glass * 1.4));
            attr(B.p_, gb, 3, gl.FLOAT, false, 36, 0); attr(B.n, gb, 3, gl.FLOAT, false, 36, 12); attr(B.c, gb, 3, gl.FLOAT, false, 36, 24);
            gl.drawArrays(gl.TRIANGLES, 0, gcount);
          }
          // 앞면 한 겹만 섞이도록 깊이를 먼저 적는다
          surface(1); gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start); gl.colorMask(true, true, true, true);
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start); gl.disable(gl.BLEND);
        } else { gl.disable(gl.BLEND); gl.cullFace(gl.BACK); surface(1); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start); }
      },
      free: function () { var e = gl.getExtension("WEBGL_lose_context"); if (e) e.loseContext(); }
    };
  }

  /* ---- 노드와 연결선의 모양 ---- */
  var BALL = null;
  function graphData(z, edges, hemi, sel) {
    if (!BALL) { var s = sphere(2); BALL = []; for (var q = 0; q < s.f.length; q++) BALL.push(s.p[s.f[q] * 3], s.p[s.f[q] * 3 + 1], s.p[s.f[q] * 3 + 2]); }
    function vis(i) { return hemi === "all" || (hemi === "L") === (i < NR); }
    var es = edges.filter(function (e) { return vis(e.i) && vis(e.j); }), used = {}, nodes = [], i, k;
    es.forEach(function (e) { used[e.i] = (used[e.i] || 0) + 1; used[e.j] = (used[e.j] || 0) + 1; });
    for (i = 0; i < NN; i++) if (vis(i)) nodes.push(i);
    var SEG = 8, a = new Float32Array((nodes.length * BALL.length / 3 + es.length * SEG * 6) * 9), w = 0;
    function put(x, y, zz, nx, ny, nz, c) { a[w++] = x; a[w++] = y; a[w++] = zz; a[w++] = nx; a[w++] = ny; a[w++] = nz; a[w++] = c[0]; a[w++] = c[1]; a[w++] = c[2]; }
    nodes.forEach(function (i) {
      var p = inner(i), r = i === sel ? .042 : used[i] ? .020 + .0035 * Math.min(5, used[i]) : .012, c = i === sel ? [1, 1, 1] : used[i] ? ramp(z[i]) : [.62, .65, .75];
      for (k = 0; k < BALL.length; k += 3) put(p[0] + BALL[k] * r, p[1] + BALL[k + 1] * r, p[2] + BALL[k + 2] * r, BALL[k], BALL[k + 1], BALL[k + 2], c);
    });
    es.forEach(function (e) {
      var p = inner(e.i), q = inner(e.j), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]), t = d.map(function (x) { return x / l; });
      var on = sel == null || e.i === sel || e.j === sel, r = (.0032 + .0036 * (Math.abs(e.w) - .75)) * (on ? 1 : .45);
      var c = e.w > 0 ? [.98, .42, .40] : [.36, .62, 1]; if (!on) c = c.map(function (x) { return x * .45 + .12; });
      var up = Math.abs(t[2]) < .9 ? [0, 0, 1] : [1, 0, 0], u = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(u[0], u[1], u[2]); u = u.map(function (x) { return x / ul; });
      var v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      for (k = 0; k < SEG; k++) {
        var n0 = ring(k), n1 = ring(k + 1);
        put(p[0] + n0[0] * r, p[1] + n0[1] * r, p[2] + n0[2] * r, n0[0], n0[1], n0[2], c); put(p[0] + n1[0] * r, p[1] + n1[1] * r, p[2] + n1[2] * r, n1[0], n1[1], n1[2], c); put(q[0] + n0[0] * r, q[1] + n0[1] * r, q[2] + n0[2] * r, n0[0], n0[1], n0[2], c);
        put(q[0] + n0[0] * r, q[1] + n0[1] * r, q[2] + n0[2] * r, n0[0], n0[1], n0[2], c); put(p[0] + n1[0] * r, p[1] + n1[1] * r, p[2] + n1[2] * r, n1[0], n1[1], n1[2], c); put(q[0] + n1[0] * r, q[1] + n1[1] * r, q[2] + n1[2] * r, n1[0], n1[1], n1[2], c);
      }
      function ring(k) { var g = k / SEG * 2 * Math.PI, c = Math.cos(g), s = Math.sin(g); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; }
    });
    return a.subarray(0, w);
  }
  function inner(i) { var p = MESH.spot[i], cx = i < NR ? -.24 : .24; return [cx + (p[0] - cx) * .84, p[1] * .86, .02 + (p[2] - .02) * .84]; }

  /* ---- 화면 ---- */
  var VIEWS = { top: ["위", 0, Math.PI / 2], left: ["왼쪽", Math.PI / 2, .12], right: ["오른쪽", -Math.PI / 2, .12], front: ["앞", Math.PI, .12], back: ["뒤", 0, .12] };
  var SPIN = .16;
  // 느린 PC 에서는 [해상도, 거친 면 사용] 을 한 단계씩 낮춘다. 한 번 정한 단계는 다시 열어도 유지한다
  var QUALITY = [[1, false], [1, true], [.7, true], [.5, true]], level = 0;

  function create(root) {
    var S, cur, now = 0, scene = null, lost = false, snap = true, lastT = 0, slow = 0, shownBand = -1, graphKey = "", sideKey = "";
    root.className = "demo-app brn";
    root.innerHTML =
      '<div class="b-head"><b>뇌파 분석 3D 뷰어</b><span>가상 피험자 / 안정 상태 / z-score</span></div>' +
      '<div class="b-left"><div class="b-lab">보기</div><div class="b-seg"><button type="button" data-act="mode" data-v="0">표면 컬러맵</button><button type="button" data-act="mode" data-v="1">커넥티비티</button></div>' +
        '<div class="b-lab">주파수 대역</div><div class="b-bands">' + BANDS.map(function (b, i) { return '<button type="button" data-act="band" data-v="' + i + '"><b>' + b + "</b><small>" + HZ[i] + "</small></button>"; }).join("") + "</div>" +
        '<div class="b-lab">반구</div><div class="b-seg three"><button type="button" data-act="hemi" data-v="L">좌</button><button type="button" data-act="hemi" data-v="all">전체</button><button type="button" data-act="hemi" data-v="R">우</button></div>' +
        '<div class="b-lab">연결 기준 |z| <output></output></div><input type="range" class="b-th" min="0.8" max="2.2" step="0.1" aria-label="연결 기준 z"><div class="b-cnt"></div>' +
        '<div class="b-lab">시점</div><div class="b-views">' + Object.keys(VIEWS).map(function (k) { return '<button type="button" data-act="view" data-v="' + k + '">' + VIEWS[k][0] + "</button>"; }).join("") + "</div></div>" +
      '<div class="b-stage"><canvas class="b-gl"></canvas><canvas class="b-over"></canvas><div class="b-fall" hidden>이 브라우저에서는 3D 화면을 열 수 없어 2D 연결 그림만 표시합니다.</div>' +
        '<div class="b-hint">끌어서 회전, 휠로 확대, 영역을 눌러 선택</div><div class="b-scale"><i></i><span>-1.96</span><span>0</span><span>1.96</span></div></div>' +
      '<div class="b-right"><div class="b-lab">연결 원형도</div><canvas class="b-ring"></canvas><div class="b-lab b-ltit"></div><div class="b-list"></div></div>';
    var $ = function (s) { return root.querySelector(s); }, glcv = $(".b-gl"), over = $(".b-over"), th = $(".b-th");
    function boot() { try { scene = Scene(glcv); } catch (e) { scene = null; if (window.console) console.warn("brain: " + e.message); } if (!MESH) mesh(4); shownBand = -1; graphKey = ""; $(".b-fall").hidden = !!scene; }
    boot();
    glcv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; });
    glcv.addEventListener("webglcontextrestored", function () { lost = false; boot(); if (D.current) D.current.repaint(); });

    function reset() { S = { mode: 0, band: 1, hemi: "all", th: 1.2, sel: null, yaw: .55, pitch: .62, zoom: 1 }; snap = true; }
    function seen(i) { return S.hemi === "all" || (S.hemi === "L") === (i < NR); }
    function edges() { return EDGE[S.band].filter(function (e) { return Math.abs(e.w) >= S.th - 1e-6 && seen(e.i) && seen(e.j); }); }
    function goal() { return { yaw: S.yaw + now * SPIN, pitch: S.pitch, zoom: S.zoom, m: S.mode, k: 1 }; }
    function near(a, b) { return Math.abs(a - b) < .002; }

    var from = null, to = null;
    function band(jump) {                    // 대역이 바뀌면 이전 색에서 새 색으로 이어서 바꾼다
      if (shownBand === S.band) return;
      var next = paintValues(Z[S.band]);
      if (to && !jump) { var k = cur.k, f = new Float32Array(to.length); for (var i = 0; i < f.length; i++) f[i] = from[i] + (to[i] - from[i]) * k; from = f; cur.k = 0; } else { from = next; if (cur) cur.k = 1; }
      to = next; shownBand = S.band; scene.values(from, to);
    }

    var VP = null;
    function project(p) {
      var V = VP.V, P = VP.P, x = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], z = V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14];
      return { x: (P[0] * x / -z + 1) / 2 * GW, y: (1 - P[5] * y / -z) / 2 * GH, z: z };
    }
    function overlay() {
      var c = D.fit(over, GW, GH);
      if (S.sel == null || !VP) return;
      var p = project(S.mode ? inner(S.sel) : MESH.spot[S.sel]), text = label(S.sel) + "   z " + Z[S.band][S.sel].toFixed(2);
      c.font = "600 17px " + FONT; var w = c.measureText(text).width + 26, x = Math.min(GW - w - 10, p.x + 34), y = Math.max(24, p.y - 40);
      c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(x, y + 4); c.stroke();
      c.beginPath(); c.arc(p.x, p.y, 7, 0, 7); c.stroke();
      c.fillStyle = "rgba(20,22,42,.88)"; c.fillRect(x, y - 16, w, 34); c.fillStyle = css(Z[S.band][S.sel]); c.fillRect(x, y - 16, 5, 34);
      c.fillStyle = "#fff"; c.fillText(text, x + 15, y + 7);
    }
    var FONT = '"Pretendard Variable","Malgun Gothic",sans-serif';

    function ring() {                        // 원형도. 왼쪽 반원은 좌반구, 오른쪽 반원은 우반구
      var n = 330, c = D.fit($(".b-ring"), n, n), m = n / 2, R = 146, z = Z[S.band];
      function pos(i, r) { var k = (i % NR + .5) / NR * (Math.PI * .94) + Math.PI * .03, x = Math.sin(k) * (i < NR ? -1 : 1); return [m + x * r, m - Math.cos(k) * r]; }
      var es = edges();
      es.slice().reverse().forEach(function (e) {
        var on = S.sel == null || e.i === S.sel || e.j === S.sel, a = pos(e.i, R - 12), b = pos(e.j, R - 12);
        c.strokeStyle = e.w > 0 ? "rgba(250,110,104," + (on ? .8 : .10) + ")" : "rgba(96,160,255," + (on ? .8 : .10) + ")"; c.lineWidth = .8 + (Math.abs(e.w) - .75) * 1.1;
        c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(m, m, b[0], b[1]); c.stroke();
      });
      for (var i = 0; i < NN; i++) {
        var p = pos(i, R); c.save(); c.translate(p[0], p[1]); c.rotate(Math.atan2(p[1] - m, p[0] - m));
        c.fillStyle = css(z[i]); c.fillRect(-7, -5.4, i === S.sel ? 20 : 14, 10.8);
        if (i === S.sel) { c.strokeStyle = "#fff"; c.lineWidth = 1.6; c.strokeRect(-7, -5.4, 20, 10.8); }
        c.restore();
      }
      root._ring = pos;
    }
    function side() {
      var key = [S.band, S.hemi, S.th, S.sel, S.mode, D.pixelRatio].join();
      if (key === sideKey) return; sideKey = key;
      root.querySelectorAll("[data-act]").forEach(function (b) { if (b.dataset.act !== "sel" && b.dataset.act !== "view") b.setAttribute("aria-pressed", String(String(S[b.dataset.act]) === b.dataset.v)); });
      if (+th.value !== S.th) th.value = S.th;
      $("output").textContent = S.th.toFixed(1);
      var es = edges(); $(".b-cnt").textContent = "연결 " + es.length + "개 (증가 " + es.filter(function (e) { return e.w > 0; }).length + ", 감소 " + es.filter(function (e) { return e.w < 0; }).length + ")";
      ring();
      if (S.sel == null) {
        $(".b-ltit").textContent = BANDS[S.band] + " 대역에서 변화가 큰 영역";
        var o = []; for (var i = 0; i < NN; i++) if (seen(i)) o.push(i);
        o.sort(function (a, b) { return Math.abs(Z[S.band][b]) - Math.abs(Z[S.band][a]); });
        $(".b-list").innerHTML = o.slice(0, 9).map(function (i) { return row(i, label(i), Z[S.band][i], "sel"); }).join("");
      } else {
        $(".b-ltit").innerHTML = label(S.sel) + ' <button type="button" data-act="sel" data-v="">선택 해제</button>';
        $(".b-list").innerHTML = BANDS.map(function (b, k) { return row(k, b, Z[k][S.sel], "band"); }).join("") + '<div class="b-n">연결된 영역 ' + es.filter(function (e) { return e.i === S.sel || e.j === S.sel; }).length + "곳</div>";
      }
    }
    function row(i, name, v, act) {
      var w = Math.min(1, Math.abs(v) / 2.3) * 50;
      return '<button type="button" class="b-row" data-act="' + act + '" data-v="' + i + '"><span>' + name + '</span><i><s style="left:' + (v < 0 ? 50 - w : 50) + "%;width:" + w + "%;background:" + css(v) + '"></s></i><b>' + v.toFixed(2) + "</b></button>";
    }

    function render(t, force) {
      var g = goal(), real = performance.now() - lastT, dt = Math.max(0, Math.min(.1, real / 1000)); lastT = performance.now();
      if (!force && real < 1000) {             // 최근 프레임 간격이 계속 길면 품질을 낮춘다
        slow = real > 40 ? slow + 1 : Math.max(0, slow - 2);     // 한두 번 멈칫한 것은 세지 않는다
        if (slow > 11 && level < QUALITY.length - 1) { level++; slow = 0; }
      }
      if (snap || !cur) { cur = g; if (scene && !lost) { shownBand = -1; band(true); } snap = false; }
      else {
        var e = 1 - Math.exp(-dt * 6);
        ["yaw", "pitch", "zoom"].forEach(function (k) { cur[k] += (g[k] - cur[k]) * e; });
        cur.m += Math.max(-dt * 1.6, Math.min(dt * 1.6, g.m - cur.m)); cur.k = Math.min(1, cur.k + dt * 1.8);
        if (scene && !lost) band(false);
      }
      var asp = GW / GH; VP = { V: viewMat(cur.yaw, cur.pitch, 4.25 / cur.zoom), P: perspective(FOV, asp, .5, 12) };
      if (scene && !lost) {
        var key = [S.band, S.hemi, S.th, S.sel].join();
        if (key !== graphKey) { graphKey = key; scene.graph(graphData(Z[S.band], edges(), S.hemi, S.sel)); }
        var q = Math.min(D.pixelRatio, 1.6) * QUALITY[level][0], m = cur.m * cur.m * (3 - 2 * cur.m);
        scene.draw(VP.V, VP.P, m, cur.k, S.hemi, Math.round(GW * q), Math.round(GH * q), QUALITY[level][1]);
      }
      overlay(); side();
    }
    function moving() { var g = goal(); return !near(cur.yaw, g.yaw) || !near(cur.pitch, g.pitch) || !near(cur.zoom, g.zoom) || !near(cur.m, g.m) || cur.k < 1; }

    function near2pi(a, b) { return a + Math.round((b - a) / (2 * Math.PI)) * 2 * Math.PI; }
    var act = {
      mode: function (v) { S.mode = +v; }, band: function (v) { S.band = +v; }, hemi: function (v) { S.hemi = v; if (S.sel != null && v !== "all" && (v === "L") !== (S.sel < NR)) S.sel = null; },
      sel: function (v) { S.sel = v === "" || +v === S.sel ? null : +v; },
      view: function (v) { var g = VIEWS[v]; S.yaw = near2pi(g[1], (cur ? cur.yaw : 0)) - now * SPIN; S.pitch = g[2]; S.zoom = 1; }
    };
    var drag = null;
    over.addEventListener("pointerdown", function (e) { drag = { x: e.clientX, y: e.clientY, d: 0 }; try { over.setPointerCapture(e.pointerId); } catch (x) {} });
    over.addEventListener("pointermove", function (e) {
      if (!drag || !e.buttons) return;
      var k = .0062 / D.current.scale * 1.0, dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.d += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      S.yaw += dx * k; S.pitch = Math.max(-1.5, Math.min(1.571, S.pitch + dy * k)); cur.yaw += dx * k; cur.pitch = S.pitch;
      D.current.repaint();
    });
    over.addEventListener("pointerup", function () { if (drag && drag.d > 5) over._moved = true; drag = null; });
    function pick(e) {
      var r = over.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * GW, y = (e.clientY - r.top) / r.height * GH, best = null, bd = 60 * 60;
      for (var i = 0; i < NN; i++) {
        if (!seen(i)) continue;
        var s = MESH.spot[i], p = project(S.mode ? inner(i) : s), d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (!S.mode) { var c = project([i < NR ? -.24 : .24, 0, 0]); if (p.z < c.z - .05) continue; }   // 뒤쪽 면은 고르지 않는다
        if (d < bd) { bd = d; best = i; }
      }
      S.sel = best;
    }
    root.addEventListener("click", function (e) {
      if (e.target === over) { if (over._moved) over._moved = false; else pick(e); }
      else if (e.target.matches(".b-ring")) {
        var r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 330, y = (e.clientY - r.top) / r.height * 330, best = null, bd = 400;
        for (var i = 0; i < NN; i++) { var p = root._ring(i, 146), d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < bd) { bd = d; best = i; } }
        S.sel = best;
      } else { var b = e.target.closest("[data-act]"); if (b) act[b.dataset.act](b.dataset.v); }
      if (D.current) D.current.kick(1200);
    });
    th.addEventListener("input", function () { S.th = Math.round(parseFloat(th.value) * 10) / 10; if (D.current) D.current.repaint(); });
    $(".b-stage").addEventListener("wheel", function (e) { S.zoom = Math.max(.7, Math.min(2.2, S.zoom * (e.deltaY > 0 ? .92 : 1.087))); D.current.kick(700); }, { passive: true });

    function at(sel) { return function () { return D.current.pointOf($(sel)); }; }
    return {
      setTime: function (t) { now = t; }, reset: reset, render: render, moving: moving, state: function () { return S; },
      z: Z, edges: edges, scene: function () { return scene; }, quality: function () { return level; }, project: function (i) { return project(S.mode ? inner(i) : MESH.spot[i]); }, label: label, values: function () { return { from: from, to: to }; },
      dispose: function () { if (scene) scene.free(); scene = null; },
      steps: [
        { d: 6, ch: "표면 컬러맵", cap: "영역별 z-score 를 뇌 표면에 색으로 표시합니다. 빨간색은 기준보다 증가, 파란색은 감소입니다." },
        { d: 5, cap: "대역을 Alpha 로 바꾸면 뒤통수엽의 증가가 드러납니다.", at: at('[data-act=band][data-v="2"]'), on: function () { act.band(2); act.view("back"); S.pitch = .45; S.yaw += .5; } },
        { d: 5, cap: "Beta 대역은 중심고랑 주변에서 증가합니다. 위에서 내려다본 모습입니다.", at: at('[data-act=band][data-v="3"]'), on: function () { act.band(3); act.view("top"); } },
        { d: 7, ch: "커넥티비티", cap: "커넥티비티로 전환하면 표면이 투명해지고, 안쪽의 영역 사이 연결이 보입니다.", at: at('[data-act=mode][data-v="1"]'), on: function () { act.mode(1); act.band(1); S.yaw = near2pi(.6, cur ? cur.yaw : 0) - now * SPIN; S.pitch = .75; } },
        { d: 5, cap: "연결 기준을 높이면 강한 연결만 남습니다.", at: at(".b-th"), tween: function (p) { S.th = Math.round((1.2 + .6 * Math.min(1, p * 1.6)) * 10) / 10; } },
        { d: 6, cap: "영역 하나를 고르면 그 영역의 연결과 대역별 z-score 를 확인할 수 있습니다.", at: at('.b-list [data-v]'), on: function () { S.th = 1.2; var z = Z[1], b = 0; for (var i = 1; i < NN; i++) if (z[i] > z[b]) b = i; S.sel = b; act.view("left"); S.pitch = .35; } },
        { d: 5, cap: "한쪽 반구만 남기면 안쪽 면의 영역까지 볼 수 있습니다.", at: at('[data-act=hemi][data-v="L"]'), on: function () { S.sel = null; act.hemi("L"); act.view("right"); } },
        { d: 6, ch: "다시 표면", cap: "같은 시점에서 표면으로 돌아와 연결과 활성 위치를 비교합니다.", at: at('[data-act=mode][data-v="0"]'), on: function () { act.mode(0); act.hemi("all"); act.view("left"); S.pitch = .3; } }
      ]
    };
  }

  // 셰이더를 미리 한 번 컴파일해 두면 처음 열 때 멈추지 않는다
  function warmShader() {
    if (D.current) return;
    var cv = document.createElement("canvas"), s = null; cv.width = cv.height = 4;
    try { s = Scene(cv); } catch (e) { return; }
    if (!s) return;
    var z = new Float32Array(MESH.n * 2); s.values(z, z); s.graph(new Float32Array(27));
    [0, .5].forEach(function (glass) { s.draw(viewMat(0, 0, 4), perspective(FOV, 1, .5, 12), glass, 0, "all", 4, 4, true); });
    s.free();
  }

  D.apps = D.apps || {};
  // warm: 버튼이 보일 때 한가한 틈에 모양을 미리 만들어 둔다
  D.apps.brain = { title: "뇌파 분석 3D 시각화", create: create, warm: function () {
    mesh(DETAIL);
    setTimeout(warmShader, 50);
  } };
})();
