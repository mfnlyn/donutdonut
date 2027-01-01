// 저해상도 3D풍 렌더러의 공통 도구와 도넛.
// 모든 그림을 작은 픽셀 버퍼에 계단 윤곽으로 그린 뒤 present()로 확대한다.
// 도넛 좌표계(UNIT)는 한 변이 1000인 정사각형이다.
(function () {
  'use strict';
  const UNIT = 1000, C = 500, RES = 216, PX = UNIT / RES;
  const TAU = Math.PI * 2;
  const PERSPECTIVE = .00026;         // 화면 아래로 1만큼 내려올 때 넓어지는 비율. 상자, 매트, 레이스가 함께 쓴다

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
    // 한 번만 그려 두는 그림이 그래픽 장치 재시작 때 사라지지 않도록 일반 메모리에 둔다
    c.getContext('2d', { willReadFrequently: true });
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
  /* ---------- 표면 좌표 ----------
   * 초코는 화면이 아니라 도넛 표면 (u, v)에 그린다. u: 고리를 도는 방향, v: 단면을 도는 방향, 한 바퀴가 1이다.
   */
  /** 표면 위 한 점의 3D 위치 */
  function point({ u, v }) {
    const a = u * TAU, p = v * TAU, rad = RING + TUBE_W * Math.cos(p);
    return [Math.cos(a) * rad, Math.sin(a) * rad, TUBE_H * Math.sin(p)];
  }
  const apart = (a, b) => { const p = point(a), q = point(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  /** 한 바퀴 감긴 값 중 near에 가장 가까운 것 */
  const unwrap = (v, near) => v - Math.round(v - near);

  const ROW = SIDES + 1, VERTS = (SEG + 1) * ROW;
  const MESH = new Float64Array(VERTS * 8);
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= SIDES; j++) {
    const a = i / SEG * TAU, p = j / SIDES * TAU;
    let nr = Math.cos(p) / TUBE_W, nz = Math.sin(p) / TUBE_H;
    const l = Math.hypot(nr, nz); nr /= l; nz /= l;
    MESH.set([...point({ u: i / SEG, v: j / SIDES }), Math.cos(a) * nr, Math.sin(a) * nr, nz, i / SEG, j / SIDES], (i * ROW + j) * 8);
  }

  // 완성작을 보여 주는 기본 시점. 포장, 선물, 배경이 모두 이 각도에 맞춰져 있다.
  const HOME = { yaw: 0, tilt: TILT, zoom: 1 };
  const SHADOW = [134, 98, 72];
  let texture, shadow;
  /** 바닥에 닿는 부드러운 그림자 */
  function groundShadow() {
    return shadow = shadow || pixels(RES, RES, (i, j) => {
      const gx = (i + .5) * PX - C - 10, gy = ((j + .5) * PX - C - TUBE_H * SIN) / COS - 12;
      return [...SHADOW, 255 * .5 * (1 - smooth(70, 176, Math.abs(Math.hypot(gx, gy) - RING)))];
    });
  }
  const table = (n, fn) => Float32Array.from({ length: n }, (_, i) => fn(i));
  const LIT = table(256, (i) => smooth(-.35, .8, i / 127.5 - 1));        // 빛을 받는 정도 → 밝기
  const RIM = table(256, (i) => Math.pow(1 - i / 255, 2.4));             // 정면을 보는 정도 → 가장자리 빛

  /**
   * w×h 픽셀 버퍼에 도넛을 원하는 시점으로 그리는 카메라.
   * aim(cam)이 픽셀마다 어느 표면이 보이는지 구해 두고, shade()가 그 위의 초코까지 칠한다.
   * cam: { x, y(도넛 중심 픽셀), yaw(제자리 돌리기), tilt(기울기), zoom, lift(바닥에서 들린 높이) }
   */
  function createLens(w, h) {
    const N = w * h, depth = new Float32Array(N), gu = new Float32Array(N), gv = new Float32Array(N);
    const gx = new Float32Array(N), gy = new Float32Array(N), gz = new Float32Array(N);
    const image = new ImageData(w, h), data = image.data, view = new Float64Array(VERTS * 8);
    const low = makeCanvas(w, h), ctx = low.getContext('2d');
    let cam = HOME, cy = 1, sy = 0, ct = COS, st = SIN;

    function triangle(a, b, c) {
      a *= 8; b *= 8; c *= 8;
      const ax = view[a], ay = view[a + 1], bx = view[b], by = view[b + 1], cx = view[c], cyy = view[c + 1];
      const area = (bx - ax) * (cyy - ay) - (by - ay) * (cx - ax);
      if (area <= 0) return;               // 뒷면은 늘 앞면에 가려진다
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cyy))), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cyy)));
      const bdx = (cyy - ay) / area, bdy = -(cx - ax) / area, cdx = -(by - ay) / area, cdy = (bx - ax) / area;
      const az = view[a + 2], bz = view[b + 2], cz = view[c + 2];
      for (let y = y0; y <= y1; y++) {
       const py = y + .5 - ay, px0 = x0 + .5 - ax;
       let wb = px0 * bdx + py * bdy - bdx, wc = px0 * cdx + py * cdy - cdx, inside = false;
       for (let x = x0, o = y * w + x0; x <= x1; x++, o++) {
        wb += bdx; wc += cdx;
        const wa = 1 - wb - wc;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) { if (inside) break; continue; }
        inside = true;
        const z = az * wa + bz * wb + cz * wc;
        if (z <= depth[o]) continue;
        depth[o] = z;
        gx[o] = view[a + 3] * wa + view[b + 3] * wb + view[c + 3] * wc;
        gy[o] = view[a + 4] * wa + view[b + 4] * wb + view[c + 4] * wc;
        gz[o] = view[a + 5] * wa + view[b + 5] * wb + view[c + 5] * wc;
        gu[o] = view[a + 6] * wa + view[b + 6] * wb + view[c + 6] * wc;
        gv[o] = view[a + 7] * wa + view[b + 7] * wb + view[c + 7] * wc;
       }
      }
    }
    function aim(next) {
      cam = next;
      cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); ct = Math.cos(cam.tilt); st = Math.sin(cam.tilt);
      const k = cam.zoom / PX, turn = (x, y, z, o) => {
        const rx = x * cy - y * sy, ry = x * sy + y * cy;
        view[o] = rx; view[o + 1] = ry * ct - z * st; view[o + 2] = ry * st + z * ct;
      };
      for (let o = 0; o < VERTS * 8; o += 8) {
        turn(MESH[o], MESH[o + 1], MESH[o + 2], o);
        view[o] = cam.x + view[o] * k; view[o + 1] = cam.y + (view[o + 1] - (cam.lift || 0)) * k;
        turn(MESH[o + 3], MESH[o + 4], MESH[o + 5], o + 3);
        view[o + 6] = MESH[o + 6]; view[o + 7] = MESH[o + 7];
      }
      depth.fill(-1e9);
      for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) {
        const p = i * ROW + j, q = p + ROW;
        triangle(p, q, q + 1);
        triangle(p, q + 1, p + 1);
      }
    }
    /** 사각형 안의 픽셀을 칠한다. paint: Draw가 만든 표면 그림(없으면 맨 도넛) */
    function shade(paint, x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1) {
      const tex = texture = texture || paintTexture();
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w - 1, x1); y1 = Math.min(h - 1, y1);
      if (x1 < x0 || y1 < y0) return;
      const gap = .575 - cam.yaw / TAU, [lx, ly, lz] = LIGHT;
      for (let y = y0; y <= y1; y++) for (let o = y * w + x0, e = y * w + x1; o <= e; o++) {
        const at = o * 4;
        if (depth[o] < -1e8) { data[at + 3] = 0; continue; }
        const l = 1 / Math.sqrt(gx[o] * gx[o] + gy[o] * gy[o] + gz[o] * gz[o]), nx = gx[o] * l, ny = gy[o] * l, nz = gz[o] * l;
        const light = nx * lx + ny * ly + nz * lz, t = LIT[(light + 1) * 127.5 | 0], u = gu[o], v = gv[o];
        const ink = paint ? paint.at(u, v) : 0;
        let r, g, b;
        if (ink & 3) {
          // 초코: 표면을 따라 누운 둥근 튜브로 빛을 계산한다
          const a = u * TAU + cam.yaw, p = v * TAU, sa = Math.sin(a), ca = Math.cos(a), sp = Math.sin(p), cp = Math.cos(p);
          const flow = Math.sqrt(TUBE_W * TUBE_W * sp * sp + TUBE_H * TUBE_H * cp * cp), tr = -TUBE_W * sp / flow, tz = TUBE_H * cp / flow;
          const nu = ((ink >> 8 & 255) - 128) / 127, nv = ((ink >> 16 & 255) - 128) / 127, up = Math.sqrt(Math.max(0, 1 - nu * nu - nv * nv));
          const mx = -sa * nu + ca * tr * nv + nx * up, my = (ca * ct) * nu + (sa * tr * ct - tz * st) * nv + ny * up, mz = (ca * st) * nu + (sa * tr * st + tz * ct) * nv + nz * up;
          [r, g, b] = paint.color(ink, mx * lx + my * ly + mz * lz, light);
        } else {
          let fx = (u - Math.floor(u)) * TEX_W - .5, fy = (v - Math.floor(v)) * TEX_H - .5;
          const i0 = Math.floor(fx), j0 = Math.floor(fy); fx -= i0; fy -= j0;
          const i = (i0 + TEX_W) % TEX_W, i2 = (i0 + 1) % TEX_W, j = (j0 + TEX_H) % TEX_H * TEX_W, j2 = (j0 + 1) % TEX_H * TEX_W;
          const A = (j + i) * 3, B = (j + i2) * 3, D = (j2 + i) * 3, E = (j2 + i2) * 3;
          const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wd = (1 - fx) * fy, we = fx * fy;
          r = (tex[A] * wa + tex[B] * wb + tex[D] * wd + tex[E] * we) * (.74 + .32 * t);
          g = (tex[A + 1] * wa + tex[B + 1] * wb + tex[D + 1] * wd + tex[E + 1] * we) * (.5 + .55 * t);
          b = (tex[A + 2] * wa + tex[B + 2] * wb + tex[D + 2] * wd + tex[E + 2] * we) * (.52 + .5 * t);
          // 가장자리가 뽀얗게 떠오르는 림 라이트
          const rim = RIM[nz > 0 ? nz * 255 | 0 : 0] * (.22 + .4 * t);
          r += (255 - r) * rim; g += (240 - g) * rim; b += (222 - b) * rim;
          // 코팅에 맺힌 작고 부드러운 윤기
          if (light > .925) {
            const away = u - gap, s = smooth(.925, .99, light) * .46 * smooth(.006, .014, Math.abs(away - Math.round(away)));
            r += (255 - r) * s; g += (252 - g) * s; b += (240 - b) * s;
          }
        }
        // 초코 가장자리 아래로 지는 그늘
        const shady = (ink >> 2 & 63) / 63;
        data[at] = r * (1 - shady * .4); data[at + 1] = g * (1 - shady * .62); data[at + 2] = b * (1 - shady * .5); data[at + 3] = 255;
      }
      const W = x1 - x0 + 1, H = y1 - y0 + 1, size = RES * cam.zoom;
      ctx.putImageData(image, 0, 0, x0, y0, W, H);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, W, H); ctx.clip();
      ctx.globalCompositeOperation = 'destination-over';
      // 들어서 기울이면 그림자도 납작해지고 옅어진다
      const up = clamp((cam.lift || 0) / 70, 0, 1), flat = Math.cos(Math.min(1.1, Math.abs(cam.tilt - TILT))), tall = size * mix(1, flat * .85, up);
      ctx.globalAlpha = 1 - .5 * up;
      ctx.drawImage(groundShadow(), cam.x - size / 2, cam.y - tall / 2 + size * .07 * up, size, tall);
      ctx.restore();
    }
    /** 픽셀 좌표 아래에 보이는 표면. 도넛 밖이면 null */
    function hit(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y), seen = (i, j) => i >= 0 && j >= 0 && i < w && j < h && depth[j * w + i] > -1e8;
      if (!seen(ix, iy)) return null;
      const o = iy * w + ix, x0 = Math.floor(x - .5), y0 = Math.floor(y - .5), fx = x - .5 - x0, fy = y - .5 - y0;
      let u = 0, v = 0, sum = 0;
      for (let k = 0; k < 4; k++) {
        const i = x0 + (k & 1), j = y0 + (k >> 1), q = j * w + i, weight = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
        if (!seen(i, j)) continue;
        const uu = unwrap(gu[q], gu[o]), vv = unwrap(gv[q], gv[o]);
        if (Math.abs(uu - gu[o]) > .04 || Math.abs(vv - gv[o]) > .08) continue;
        u += uu * weight; v += vv * weight; sum += weight;
      }
      return sum > .01 ? { u: u / sum, v: v / sum } : { u: gu[o], v: gv[o] };
    }
    return { canvas: low, w, h, aim, shade, hit, get cam() { return cam; } };
  }
  /** 도넛 한가운데가 중심인 RES×RES 카메라 */
  function portrait(cam = HOME) {
    const lens = createLens(RES, RES);
    lens.aim({ ...cam, x: RES / 2, y: RES / 2, zoom: 1 });
    return lens;
  }

  window.Donut = {
    UNIT, RES, PX, COS, PERSPECTIVE, RING, TUBE_W, TUBE_H, HOME, clamp, mix, mix3, ramp, smooth, hash, noise, dab, facing,
    makeCanvas, pixels, present, enlarge, point, apart, unwrap, createLens, portrait,
  };
})();
