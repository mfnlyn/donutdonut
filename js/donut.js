// 저해상도 3D풍 렌더러: 도넛, 식탁보, 버튼, 초코펜.
// 모든 그림을 작은 픽셀 버퍼에 계단 윤곽으로 그린 뒤 present()로 확대한다.
// 도넛 좌표계(UNIT)는 한 변이 1000인 정사각형이다.
(function () {
  'use strict';
  const UNIT = 1000, C = 500, RES = 270, PX = UNIT / RES;
  const OUTER = 446, INNER = 122;
  const SEG = 26, RINGS = 8;          // 정점 수. 명암은 정점에서 구해 면 안쪽으로 번지게 한다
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
    ctx.globalAlpha = .55;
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

  const DOUGH = [[158, 74, 58], [224, 138, 62], [255, 204, 116]];
  const GLAZE = [[204, 112, 88], [244, 176, 104], [255, 224, 164]];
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
      const o = j * RES + i, light = gouraud(t, a);
      mask[o] = 1; lit[o] = light;

      const brush = dab(a / TAU * 40 + r / 70, r / 20, 40), blot = dab(a / TAU * 15, t * 5 + 20, 15);
      const go = .74 + .06 * Math.sin(a * 7 + .6) + .045 * Math.sin(a * 11 + 2);
      const gi = -.72 - .05 * Math.sin(a * 5 + 1) - .035 * Math.sin(a * 8);
      const d = Math.min(go - v, v - gi) + brush * .025;
      const s = (light + .18) * .84;

      if (d < 0) {
        // 빵: 구운 얼룩과 글레이즈 아래 그늘
        let c = ramp(DOUGH, clamp(s + brush * .3 + blot * .2, 0, 1));
        if (noise(dx / 9 + 90, dy / 9 + 90) > .8) c = mix3(c, DOUGH[0], .28);
        return mix3(c, [132, 56, 52], .5 * smooth(-.13, 0, d));
      }
      // 글레이즈: 도톰한 테두리는 빛 쪽이 밝고 반대쪽이 어둡다
      const side = (go - v < v - gi ? 1 : -1) * (Math.cos(a) * LIGHT[0] + Math.sin(a) * LIGHT[1]);
      const rim = 1 - smooth(.02, .15, d);
      let c = ramp(GLAZE, clamp(s + side * rim * .34 + brush * .2 + blot * .26, 0, 1));
      // 붓으로 찍은 뿌연 윤기
      const gloss = smooth(.86, 1, light) * smooth(-.02, .2, dab(a / TAU * 22, t * 4 + 3, 22) + .06);
      c = mix3(c, [255, 252, 238], gloss * .6);
      return d < .018 ? mix3(c, [196, 104, 84], .42) : c;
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
      c = mix3(c, [255, 253, 240], clamp(dab(x / 26 + 300, y / 26 + 300) * .9, 0, .4));
      c = mix3(c, [214, 120, 150], clamp(-dab(x / 30 + 500, y / 17 + 500) * .6, 0, .3));
      if ((i + j) % 2) c = mix3(c, [206, 118, 146], .05);
      // 넓은 주름의 명암과 왼쪽 위에서 번지는 햇빛
      const fold = Math.sin((x * .8 + y * .5) / 120 + noise(x / 260 + 9, y / 260 + 9) * 5);
      c = mix3(c, fold > 0 ? [255, 250, 232] : [206, 130, 168], Math.abs(fold) * (fold > 0 ? .16 : .14));
      const far = smooth(350, 1250, Math.hypot(x + 260, y + 420));
      return mix3(c, [206, 134, 176], far * .3);
    });
  }

  /* ---------- 장난감 버튼과 초코펜 ---------- */
  const UI_PX = 1.5;                  // 버튼의 한 픽셀이 차지하는 CSS 크기
  /** 폭신한 쿠션 버튼. colors는 [그늘, 중간, 밝음] */
  function pillow(cssW, cssH, colors) {
    const w = Math.round(cssW / UI_PX), h = Math.round(cssH / UI_PX), R = Math.min(h / 2, 15), B = 10, DEPTH = 4;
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
