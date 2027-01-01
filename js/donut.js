// 저해상도 3D풍 렌더러: 도넛, 식탁보, 버튼, 초코펜.
// 모든 그림을 작은 픽셀 버퍼에 계단 윤곽으로 그린 뒤 present()로 확대한다.
// 도넛 좌표계(UNIT)는 한 변이 1000인 정사각형이다.
(function () {
  'use strict';
  const UNIT = 1000, C = 500, RES = 180, PX = UNIT / RES;
  const OUTER = 446, INNER = 122;
  const SEG = 24, RINGS = 8;          // 로우폴리 면 분할
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // 그늘 → 중간 → 밝음 3색 물감 단계
  const ramp = (c, s) => s < .5 ? mix3(c[0], c[1], s * 2) : mix3(c[1], c[2], s * 2 - 1);

  const LIGHT = (() => { const v = [-.46, -.62, .74], l = Math.hypot(...v); return v.map((n) => n / l); })();
  const facing = (x, y, z) => x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];

  function hash(x, y) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // wrap: x축 주기. 고리를 한 바퀴 돌아도 이음매가 없다.
  function noise(x, y, wrap = 4096) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
    const w = (i) => ((i % wrap) + wrap) % wrap;
    return mix(
      mix(hash(w(x0), y0), hash(w(x0 + 1), y0), fx),
      mix(hash(w(x0), y0 + 1), hash(w(x0 + 1), y0 + 1), fx), fy);
  }
  // 붓으로 두드린 듯한 얼룩 (-.5 ~ .5)
  const dab = (x, y, wrap) => noise(x, y, wrap) * .6 + noise(x * 2, y * 2 + 9, wrap && wrap * 2) * .4 - .5;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function pixels(w, h, fn) {
    const c = makeCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = fn(x, y);
      if (p) img.data.set([p[0], p[1], p[2], p[3] === undefined ? 255 : p[3]], (y * w + x) * 4);
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  /** 픽셀 계단을 남기면서 살짝 뭉개 확대한다 */
  function present(ctx, src, w, h) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = .8;
    ctx.drawImage(src, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  function enlarge(src, k) {
    const c = makeCanvas(src.width * k, src.height * k);
    present(c.getContext('2d'), src, c.width, c.height);
    return c;
  }

  /* ---------- 도넛 ---------- */
  function ring(radius, wobble, seed) {
    return Array.from({ length: SEG }, (_, i) => {
      const a = i / SEG * TAU, r = radius + (hash(i, seed) - .5) * wobble;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  }
  const outerPts = ring(OUTER, 7, 3), innerPts = ring(INNER, 5, 8);
  function radiusAt(pts, angle) {
    const i = Math.floor(angle / TAU * SEG) % SEG, a = pts[i], b = pts[(i + 1) % SEG];
    const ex = b.x - a.x, ey = b.y - a.y;
    return (a.x * ey - a.y * ex) / (Math.cos(angle) * ey - Math.sin(angle) * ex);
  }

  // 고리 단면의 정점 밝기
  const vertexLight = Array.from({ length: RINGS + 1 }, (_, j) => Array.from({ length: SEG }, (_, i) => {
    const u = clamp(j / RINGS * 2 - 1, -.97, .97), a = i / SEG * TAU, z = Math.sqrt(1 - u * u);
    return facing(Math.cos(a) * u, Math.sin(a) * u, z);
  }));
  function gouraud(t, a) {
    const cb = Math.min(t * RINGS, RINGS - .001), ca = a / TAU * SEG;
    const j = Math.floor(cb), i = Math.floor(ca) % SEG, k = (i + 1) % SEG, fa = ca % 1;
    return mix(mix(vertexLight[j][i], vertexLight[j][k], fa), mix(vertexLight[j + 1][i], vertexLight[j + 1][k], fa), cb - j);
  }

  /** 점이 놓인 삼각형 면 하나의 밝기. 면마다 색이 아주 조금씩 다르다. */
  function facet(t, a) {
    const cb = Math.min(t * RINGS, RINGS - .001), ca = a / TAU * SEG;
    const j = Math.floor(cb), i = Math.floor(ca) % SEG, k = (i + 1) % SEG, L = vertexLight;
    const far = ca % 1 + cb % 1 > 1;
    const sum = far ? L[j + 1][k] + L[j][k] + L[j + 1][i] : L[j][i] + L[j][k] + L[j + 1][i];
    return sum / 3 + (hash(i * 2 + far, j + 60) - .5) * .09;
  }

  const CRUST = [[170, 84, 58], [226, 142, 68], [252, 194, 106]];
  const SIDE = [[172, 88, 66], [236, 166, 92], [255, 218, 148]];
  const ICE = [[226, 164, 138], [255, 236, 212], [255, 255, 248]];
  // 가장자리를 따라 크고 작게 뭉친 설탕 덩어리 [x, y, 반지름]
  const clumps = (n, radius, min, max, seed) => Array.from({ length: n }, (_, i) => {
    const a = (i + (hash(i, seed) - .5) * .7) / n * TAU, big = hash(i, seed + 1);
    return [Math.cos(a) * radius, Math.sin(a) * radius, min + (max - min) * big * big];
  });
  const CLUMPS = [...clumps(25, OUTER - 2, 18, 62, 71), ...clumps(11, INNER, 16, 46, 91)];
  /** 설탕 덩어리 안으로 들어온 깊이. 음수면 설탕 밖. 이웃 덩어리와는 말랑하게 붙는다. */
  function sugarDepth(x, y) {
    // 끊기지 않는 얇은 테 위에 덩어리를 녹여 붙인다
    const r = Math.hypot(x, y), turn = ((Math.atan2(y, x) + TAU) % TAU) / TAU;
    const wave = (noise(turn * 12, 3.5, 12) - .5) * 22;
    let sum = Math.exp((31 + wave - OUTER + r) / 11) + Math.exp((23 + wave * .6 - r + INNER) / 11);
    for (const [cx, cy, cr] of CLUMPS) {
      const d = cr - Math.hypot(x - cx, y - cy);
      if (d > -60) sum += Math.exp(d / 11);
    }
    return 11 * Math.log(sum);
  }
  const SUGAR = [255, 240, 214];
  const SHADOW = [120, 62, 104];

  let cache;
  /** data: 도넛 RGBA, mask: 그릴 수 있는 픽셀, lit: 픽셀별 밝기(초코에도 적용) */
  function donut() {
    if (cache) return cache;
    const mask = new Uint8Array(RES * RES), lit = new Float32Array(RES * RES);
    const canvas = pixels(RES, RES, (i, j) => {
      const dx = (i + .5) * PX - C, dy = (j + .5) * PX - C;
      const r = Math.hypot(dx, dy), a = (Math.atan2(dy, dx) + TAU) % TAU;
      const ro = radiusAt(outerPts, a), ri = radiusAt(innerPts, a);
      if (r > ro || r < ri) {
        const q = Math.hypot(dx - 8, dy - 22);
        const s = .5 * (1 - smooth(-40, 36, q - OUTER)) * smooth(-46, 30, q - INNER + 6);
        return [...SHADOW, s * 255];
      }
      const t = clamp((r - ri) / (ro - ri), 0, 1), v = (r - INNER) / (OUTER - INNER) * 2 - 1;
      const o = j * RES + i, soft = gouraud(t, a), light = mix(soft, facet(t, a), .16);
      mask[o] = 1; lit[o] = soft;

      const u = t * 2 - 1, turn = a / TAU;
      const brush = dab(turn * 40 + r / 70, r / 20, 40), blot = dab(turn * 15, t * 5 + 20, 15);

      // 1) 노릇한 빵: 윗면은 진하게 구워지고 옆면으로 갈수록 연해진다
      const s = (light + .2) * .8 + brush * .12 + blot * .16;
      const pale = smooth(.66, .95, Math.abs(u) + blot * .12);
      let c = mix3(ramp(CRUST, clamp(s, 0, 1)), ramp(SIDE, clamp(s + .08, 0, 1)), pale * .75);

      // 2) 빵 전체를 감싼 얇고 투명한 설탕막: 두께가 고르지 않아 군데군데 뽀얗다
      const thick = clamp(.5 + dab(turn * 18 + r / 160, t * 3.2 + 40, 18) * 1.5, 0, 1);
      c = mix3(c, SUGAR, (.06 + .26 * thick * thick) * clamp(light + .3, .25, 1));

      // 3) 막 위에 맺힌 부드러운 윤기: 고리를 따라 길게 흐르고 끝은 붓자국처럼 풀린다
      const flow = dab(turn * 13 + 3, r / 70 + 3, 13);
      const sheen = smooth(.8, .99, light + flow * .1);
      const core = smooth(.93, .985, light + flow * .09);
      c = mix3(c, [255, 244, 216], sheen * .36 + core * .34);
      // 빛 반대편 능선에도 막이 옅게 비친다
      const ridge = Math.exp(-Math.pow((u - .42 + flow * .12) / .09, 2)) * smooth(.75, .45, light);
      c = mix3(c, SUGAR, ridge * .26);
      // 4) 가장자리에 도톰하게 굳은 설탕: 높이를 만들어 볼록한 면으로 빛을 받게 한다
      const H = (x, y) => { const q = clamp(sugarDepth(x, y) / 25 - 1, -1, .9); return 25 * Math.sqrt(1 - q * q); };
      const depth = sugarDepth(dx, dy);
      // 설탕 두께만큼 빛 반대쪽 빵에 지는 부드러운 그늘
      const under = smooth(-10, 10, sugarDepth(dx - 9, dy - 12)) * (1 - smooth(-4, 4, depth));
      c = mix3(c, [150, 70, 62], under * .42);
      if (depth <= -3) return c;
      const e = 5, k = .85, z = Math.sqrt(Math.max(.06, 1 - u * u)) + .25;
      const nx = Math.cos(a) * u * .75 - (H(dx + e, dy) - H(dx - e, dy)) / (2 * e) * k;
      const ny = Math.sin(a) * u * .75 - (H(dx, dy + e) - H(dx, dy - e)) / (2 * e) * k;
      const glow = facing(nx, ny, z) / Math.hypot(nx, ny, z);
      const white = ramp(ICE, clamp((glow + .28) * .8 + blot * .12, 0, 1));
      return mix3(c, white, smooth(-3, 14, depth) * .92);
    });
    const data = canvas.getContext('2d').getImageData(0, 0, RES, RES).data;
    return (cache = { data, mask, lit });
  }

  /* ---------- 체크 식탁보 ---------- */
  const CLOTH = [[255, 249, 232], [255, 212, 204], [249, 168, 174]];
  /** 도넛 중심이 (cx, cy) 픽셀에 오도록 w×h 버퍼에 그린다 */
  function cloth(w, h, cx, cy) {
    const CELL = 128;
    return pixels(w, h, (i, j) => {
      const x = (i + .5 - cx) * PX, y = (j + .5 - cy) * PX;
      // 천이 살짝 울어 체크가 완벽한 직선이 아니다
      const wx = x + (noise(x / 210 + 50, y / 210 + 50) - .5) * 34, wy = y + (noise(x / 210 + 80, y / 210 + 20) - .5) * 34;
      const gx = ((wx / CELL + 100.5) % 2 + 2) % 2, gy = ((wy / CELL + 100.5) % 2 + 2) % 2;
      const bands = (gx < 1 ? 1 : 0) + (gy < 1 ? 1 : 0);
      let c = CLOTH[bands];
      // 칸마다 가장자리를 짙게 칠한 손그림 질감
      const edge = Math.min(gx % 1, 1 - gx % 1, gy % 1, 1 - gy % 1);
      c = mix3(c, [216, 108, 138], (1 - smooth(0, .09, edge)) * .2);
      c = mix3(c, [255, 253, 240], clamp(dab(x / 44 + 300, y / 44 + 300) * .6, 0, .25));
      c = mix3(c, [214, 120, 150], clamp(-dab(x / 48 + 500, y / 36 + 500) * .4, 0, .18));
      if ((i + j) % 2) c = mix3(c, [206, 118, 146], .05);
      // 넓은 주름의 명암과 왼쪽 위에서 번지는 햇빛
      const fold = Math.sin((x * .8 + y * .5) / 120 + noise(x / 260 + 9, y / 260 + 9) * 5);
      c = mix3(c, fold > 0 ? [255, 250, 232] : [206, 130, 168], Math.abs(fold) * (fold > 0 ? .16 : .14));
      const far = smooth(350, 1250, Math.hypot(x + 260, y + 420));
      return mix3(c, [206, 134, 176], far * .3);
    });
  }

  /* ---------- 장난감 버튼과 초코펜 ---------- */
  const UI_PX = 2;                    // 버튼의 한 픽셀이 차지하는 CSS 크기
  /** 폭신한 쿠션 버튼. colors는 [그늘, 중간, 밝음] */
  function pillow(cssW, cssH, colors) {
    const w = Math.round(cssW / UI_PX), h = Math.round(cssH / UI_PX), R = Math.min(h / 2, 12), B = 8, DEPTH = 3;
    const sdf = (x, y, hh) => {
      const qx = Math.abs(x - w / 2) - w / 2 + R, qy = Math.abs(y - hh / 2) - hh / 2 + R;
      const ax = Math.max(qx, 0), ay = Math.max(qy, 0), l = Math.hypot(ax, ay);
      const d = l + Math.min(Math.max(qx, qy), 0) - R;
      const nx = l ? ax / l : (qx > qy ? 1 : 0), ny = l ? ay / l : (qx > qy ? 0 : 1);
      return [d, nx * Math.sign(x - w / 2), ny * Math.sign(y - hh / 2)];
    };
    return enlarge(pixels(w, h, (i, j) => {
      const x = i + .5, y = j + .5, paint = dab(x / 9 + w, y / 6 + h);
      const [d, nx, ny] = sdf(x, y, h - DEPTH);
      if (d > 0) {
        if (sdf(x, y, h)[0] > 0 && sdf(x, y - DEPTH, h - DEPTH)[0] > 0) return null;
        return mix3(colors[0], [110, 50, 90], .22 + paint * .2);
      }
      const k = clamp(1 + d / B, 0, 1), bend = k * k * .9;
      const light = facing(nx * bend, ny * bend, Math.sqrt(1 - bend * bend));
      const c = ramp(colors, clamp((light + .1) * .88 + paint * .22, 0, 1));
      return d > -1 ? mix3(c, colors[0], .5) : c;
    }), 3);
  }

  /** 물레로 빚은 듯한 짤주머니형 초코펜 (48×84) */
  function pen(colors) {
    const CREAM = [[206, 132, 120], [252, 214, 166], [255, 246, 222]];
    const w = Math.round(48 / UI_PX), h = Math.round(84 / UI_PX);
    const radius = (y) => {
      if (y < 3) return 0;
      if (y < 18) return 2.6 + Math.sqrt(y - 3) * .95;
      if (y < 29) return y < 21 ? 10 : 8.5 + (y - 21) * .55;
      if (y < 36) return 13 + 6 * Math.sqrt(1 - Math.pow((36 - y) / 7, 2));
      if (y > 77) return 13 + 6 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 77) / 7, 2)));
      return 19 - Math.sin((y - 36) / 41 * Math.PI) * 1.6;
    };
    return enlarge(pixels(w, h, (i, j) => {
      const x = (i + .5) * UI_PX - 24, y = (j + .5) * UI_PX, r = radius(y);
      if (Math.abs(x) > r) return null;
      const nx = x / r * .97, slope = clamp((radius(y + 1) - radius(y - 1)) / 2, -1.2, 1.2);
      const nz = Math.sqrt(1 - nx * nx), l = Math.hypot(1, slope);
      const light = facing(nx / l, -slope / l, nz / l);
      const label = y > 48 && y < 66 + Math.sin(x / 3) * 1.2;
      const dot = label && Math.hypot(x + 1, y - 57) < 5;
      const c = ramp((y >= 18 && y < 29) || (label && !dot) ? CREAM : colors,
        clamp((light + .24) * .8 + dab(x / 8 + 40, y / 9) * .26, 0, 1));
      const seam = Math.abs(y - 18) < 1 || Math.abs(y - 29) < 1 || Math.abs(y - 48) < .9;
      return seam ? mix3(c, [120, 54, 66], .35) : c;
    }), 3);
  }

  window.Donut = { UNIT, RES, PX, clamp, mix3, ramp, smooth, dab, facing, makeCanvas, present, donut, cloth, pillow, pen };
})();
