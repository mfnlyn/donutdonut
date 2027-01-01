// 저해상도 3D풍 렌더러: 도넛, 식탁보, 버튼, 초코펜.
// 모든 그림을 작은 픽셀 버퍼에 계단 윤곽으로 그린 뒤 present()로 확대한다.
// 도넛 좌표계(UNIT)는 한 변이 1000인 정사각형이다.
(function () {
  'use strict';
  const UNIT = 1000, C = 500, RES = 216, PX = UNIT / RES;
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
    ctx.globalAlpha = .6;
    ctx.drawImage(src, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  function enlarge(src, k) {
    const c = makeCanvas(src.width * k, src.height * k);
    present(c.getContext('2d'), src, c.width, c.height);
    return c;
  }

  /* ---------- 도넛: 텍스처를 입힌 저폴리곤 3D 모델 ---------- */
  const RING = 290, TUBE_W = 158, TUBE_H = 132;   // 고리 반지름, 단면의 가로·세로 반지름
  const SEG = 30, SIDES = 14;                      // 폴리곤 수
  const TILT = 27 * Math.PI / 180, COS = Math.cos(TILT), SIN = Math.sin(TILT);
  const TEX_W = 224, TEX_H = 80;

  /** 손으로 칠한 듯한 텍스처. u: 고리 방향, v: 단면 방향(0 바깥 옆, .25 꼭대기, .5 구멍 쪽) */
  function paintTexture() {
    const tex = new Float32Array(TEX_W * TEX_H * 3);
    for (let j = 0; j < TEX_H; j++) for (let i = 0; i < TEX_W; i++) {
      const u = (i + .5) / TEX_W, a = u * TAU;
      let up = (j + .5) / TEX_H * 360;             // 단면 각도
      if (up > 270) up -= 360;
      // 꼭대기(90도)에서 얼마나 내려왔는지. 구멍 쪽은 음수로 둔다
      const down = 90 - up, side = Math.abs(down);
      // 윗면은 노릇한 갈색, 옆구리에는 튀긴 도넛 특유의 연한 띠
      let c = mix3([232, 146, 64], [216, 124, 50], smooth(20, 62, side));
      c = mix3(c, [255, 218, 146], smooth(74, 86, side) * (1 - smooth(100, 112, side)));
      c = mix3(c, [206, 116, 50], smooth(104, 124, side));
      c = mix3(c, [196, 98, 38], clamp(dab(u * 18, j / 9, 18) * .8, 0, .32));
      // 얇은 설탕 코팅: 빵이 비칠 만큼 뽀얗고, 둥글게 흘러내린 끝에 조금 더 고였다
      const drip = Math.abs(Math.sin(a * 5.5 + .9)) * 11 + Math.abs(Math.sin(a * 8.5 + 2.2)) * 8;
      const end = down > 0 ? 66 + drip * 1.25 : 74 + 4 * Math.sin(a * 3);
      const soft = down > 0 ? 2.5 : 8;
      const inside = 1 - smooth(end - soft, end + soft, side);
      const pool = down > 0 ? smooth(end - 27, end - 5, side) : .62 * smooth(end - 32, end - 8, side);
      c = mix3(c, [186, 98, 44], (1 - inside) * (1 - smooth(end, end + 11, side)) * (down > 0 ? .45 : 0));
      c = mix3(c, [255, 246, 228], inside * (.2 + .68 * pool));
      // 코팅 두께가 달라 생긴 길쭉한 붓자국
      c = mix3(c, [255, 232, 178], inside * (1 - pool) * smooth(.02, .26, dab(u * 13 + j * .05, j / 7 + 30, 13)) * .34);
      tex.set(c, (j * TEX_W + i) * 3);
    }
    return tex;
  }
  function sample(tex, u, v) {
    const x = ((u % 1) + 1) % 1 * TEX_W - .5, y = ((v % 1) + 1) % 1 * TEX_H - .5;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (i, j, k) => tex[(((j + TEX_H) % TEX_H) * TEX_W + (i + TEX_W) % TEX_W) * 3 + k];
    return [0, 1, 2].map((k) => mix(mix(at(x0, y0, k), at(x0 + 1, y0, k), fx), mix(at(x0, y0 + 1, k), at(x0 + 1, y0 + 1, k), fx), fy));
  }

  function vertex(i, j) {
    const a = i / SEG * TAU, p = j / SIDES * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const rad = RING + TUBE_W * Math.cos(p), x = ca * rad, y = sa * rad, z = TUBE_H * Math.sin(p);
    let nr = Math.cos(p) / TUBE_W, nz = Math.sin(p) / TUBE_H;
    const l = Math.hypot(nr, nz); nr /= l; nz /= l;
    const nx = ca * nr, ny = sa * nr;
    return {
      x: (C + x) / PX, y: (C + y * COS - z * SIN) / PX, z: y * SIN + z * COS,
      nx, ny: ny * COS - nz * SIN, nz: ny * SIN + nz * COS, u: i / SEG, v: j / SIDES,
    };
  }

  const SHADOW = [150, 74, 104];
  let cache;
  /** data: 도넛 RGBA, mask: 그릴 수 있는 픽셀, lit: 픽셀별 밝기(초코에도 적용) */
  function donut() {
    if (cache) return cache;
    const N = RES * RES, tex = paintTexture();
    const data = new Uint8ClampedArray(N * 4), mask = new Uint8Array(N), lit = new Float32Array(N), depth = new Float32Array(N).fill(-1e9);

    // 식탁보에 닿는 부드러운 그림자
    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
      const gx = (i + .5) * PX - C - 10, gy = ((j + .5) * PX - C - TUBE_H * SIN) / COS - 12;
      const off = Math.abs(Math.hypot(gx, gy) - RING);
      data.set([...SHADOW, 255 * .5 * (1 - smooth(70, 176, off))], (j * RES + i) * 4);
    }

    function triangle(a, b, c) {
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (!area) return;
      const x0 = Math.floor(Math.min(a.x, b.x, c.x)), x1 = Math.ceil(Math.max(a.x, b.x, c.x));
      const y0 = Math.floor(Math.min(a.y, b.y, c.y)), y1 = Math.ceil(Math.max(a.y, b.y, c.y));
      for (let y = Math.max(0, y0); y <= Math.min(RES - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(RES - 1, x1); x++) {
        const px = x + .5, py = y + .5;
        const wb = ((px - a.x) * (c.y - a.y) - (py - a.y) * (c.x - a.x)) / area;
        const wc = ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) / area;
        const wa = 1 - wb - wc;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
        const f = (k) => a[k] * wa + b[k] * wb + c[k] * wc, z = f('z'), o = y * RES + x;
        if (z <= depth[o]) continue;
        depth[o] = z;
        const nx = f('nx'), ny = f('ny'), nz = f('nz'), l = Math.hypot(nx, ny, nz);
        const light = facing(nx, ny, nz) / l, t = smooth(-.35, .8, light);
        let col = sample(tex, f('u'), f('v'));
        col = [col[0] * mix(.74, 1.06, t), col[1] * mix(.5, 1.05, t), col[2] * mix(.52, 1.02, t)];
        // 가장자리가 뽀얗게 떠오르는 림 라이트
        const rim = Math.pow(1 - clamp(nz / l, 0, 1), 2.4);
        col = mix3(col, [255, 240, 222], rim * mix(.22, .62, t));
        // 코팅에 맺힌 작고 부드러운 윤기
        col = mix3(col, [255, 252, 240], smooth(.925, .99, light) * .46 * smooth(.006, .014, Math.abs(f('u') - .575)));
        data.set([col[0], col[1], col[2], 255], o * 4);
        mask[o] = 1; lit[o] = light;
      }
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) {
      const p = vertex(i, j), q = vertex(i + 1, j), s = vertex(i, j + 1), w = vertex(i + 1, j + 1);
      triangle(p, q, w);
      triangle(p, w, s);
    }
    return (cache = { data, mask, lit });
  }

  /* ---------- 체크 식탁보 ---------- */
  const CLOTH = [[255, 250, 236], [255, 212, 208], [250, 170, 176]];
  /** 도넛 중심이 (cx, cy) 픽셀에 오도록 w×h 버퍼에 그린다 */
  function cloth(w, h, cx, cy) {
    const CELL = 118;
    return pixels(w, h, (i, j) => {
      const x = (i + .5 - cx) * PX, y = (j + .5 - cy) * PX;
      const gx = ((x / CELL + 100.5) % 2 + 2) % 2, gy = ((y / (CELL * COS) + 100.5) % 2 + 2) % 2;
      let c = CLOTH[(gx < 1 ? 1 : 0) + (gy < 1 ? 1 : 0)];
      // 한 겹만 겹친 칸에는 깅엄 특유의 촘촘한 빗금 짜임
      if ((gx < 1) !== (gy < 1) && (i + j) % 3 === 0) c = mix3(c, CLOTH[2], .4);
      const sun = 1 - smooth(0, 900, Math.hypot(x + 300, y + 420));
      c = mix3(c, [255, 252, 232], sun * .28);
      return mix3(c, [226, 130, 168], smooth(500, 1500, Math.hypot(x + 300, y + 420)) * .2);
    });
  }

  /* ---------- 장난감 버튼과 초코펜 ---------- */
  const UI_PX = 1.25;                 // 버튼의 한 픽셀이 차지하는 CSS 크기
  /** 크림색 테를 두른 사탕 같은 캡슐 버튼. colors는 [두께, 면, 밝은 면] */
  function pillow(cssW, cssH, colors) {
    const w = Math.round(cssW / UI_PX), h = Math.round(cssH / UI_PX), DEPTH = 4, FACE = h - DEPTH, BORDER = 3;
    const sdf = (x, y) => {
      const R = FACE / 2, q = Math.max(Math.abs(x - w / 2) - w / 2 + R, 0);
      return Math.hypot(q, y - R) - R;
    };
    return enlarge(pixels(w, h, (i, j) => {
      const x = i + .5, y = j + .5, d = sdf(x, y);
      if (d > 0) return Math.min(sdf(x, y - DEPTH), Math.max(d - DEPTH, sdf(x, y - DEPTH / 2))) < 0 ? colors[0] : null;
      if (d > -BORDER) return mix3([255, 253, 240], [246, 220, 196], smooth(.5, 1, y / FACE));
      let c = mix3(colors[2], colors[1], smooth(.12, .7, y / FACE));
      if (Math.floor((x + y) / 7) % 2) c = mix3(c, colors[2], .22);
      return d > -BORDER - 1.2 ? mix3(c, colors[0], .35) : c;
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
        clamp((light + .24) * .8, 0, 1));
      const seam = Math.abs(y - 18) < 1 || Math.abs(y - 29) < 1 || Math.abs(y - 48) < .9;
      return seam ? mix3(c, [120, 54, 66], .35) : c;
    }), 3);
  }

  window.Donut = { UNIT, RES, PX, clamp, mix3, ramp, smooth, dab, facing, makeCanvas, present, donut, cloth, pillow, pen };
})();
