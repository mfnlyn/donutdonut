// 도넛과 식탁보 렌더링. 좌표계는 한 변이 1000인 정사각형이다.
(function () {
  'use strict';
  const UNIT = 1000, C = 500;
  const OUTER = 448, INNER = 122;
  const SEG = 26, RINGS = 6;          // 로우폴리 면 분할
  const RES = 420;                    // 일부러 작게 그려 부드럽게 확대한다
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // 어두움 → 중간 → 밝음 3색 물감 단계
  const ramp = (c, s) => s < .5 ? mix3(c[0], c[1], s * 2) : mix3(c[1], c[2], s * 2 - 1);

  function hash(x, y) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // wrap: x축 주기. 고리를 한 바퀴 돌아도 이음매가 없다.
  function noise(x, y, wrap) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
    const w = (i) => ((i % wrap) + wrap) % wrap;
    return mix(
      mix(hash(w(x0), y0), hash(w(x0 + 1), y0), fx),
      mix(hash(w(x0), y0 + 1), hash(w(x0 + 1), y0 + 1), fx), fy);
  }

  // 살짝 울퉁불퉁한 다각형 윤곽
  function ring(radius, wobble, seed) {
    return Array.from({ length: SEG }, (_, i) => {
      const a = i / SEG * TAU, r = radius + (hash(i, seed) - .5) * wobble;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  }
  const outerPts = ring(OUTER, 5, 3), innerPts = ring(INNER, 4, 8);

  function radiusAt(pts, angle) {
    const i = Math.floor(angle / TAU * SEG) % SEG, a = pts[i], b = pts[(i + 1) % SEG];
    const ex = b.x - a.x, ey = b.y - a.y;
    return (a.x * ey - a.y * ex) / (Math.cos(angle) * ey - Math.sin(angle) * ex);
  }
  function polar(x, y) {
    const dx = x - C, dy = y - C;
    return { a: (Math.atan2(dy, dx) + TAU) % TAU, r: Math.hypot(dx, dy) };
  }

  /** 점이 도넛 위(여유 pad 포함)인지 */
  function contains(x, y, pad = 0) {
    const p = polar(x, y);
    return p.r <= radiusAt(outerPts, p.a) + pad && p.r >= radiusAt(innerPts, p.a) - pad;
  }
  /** 도넛 모양 경로. fill/clip에 'evenodd'를 쓴다. */
  function tracePath(ctx) {
    ctx.beginPath();
    for (const pts of [outerPts, innerPts]) {
      pts.forEach((p, i) => i ? ctx.lineTo(C + p.x, C + p.y) : ctx.moveTo(C + p.x, C + p.y));
      ctx.closePath();
    }
  }

  const DOUGH = [[180, 112, 68], [212, 142, 82], [243, 190, 124]];
  const GLAZE = [[206, 144, 90], [235, 188, 130], [253, 229, 186]];
  const GLOW = [255, 243, 217];
  const SHADOW = [122, 92, 58];
  const LIGHT = (() => { const v = [-.46, -.58, .78], l = Math.hypot(...v); return v.map((n) => n / l); })();
  const LIGHT_ANGLE = Math.atan2(LIGHT[1], LIGHT[0]);

  function lambert(u, angle) {
    const P = 2.05, au = Math.min(Math.abs(u), .999);
    const nr = Math.sign(u) * Math.pow(au, P - 1);
    const nz = Math.pow(1 - Math.pow(au, P), (P - 1) / P);
    const l = Math.hypot(nr, nz);
    return (nr * (Math.cos(angle) * LIGHT[0] + Math.sin(angle) * LIGHT[1]) + nz * LIGHT[2]) / l;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  let cache;
  /** base: 바닥 그림자 포함 도넛, shade: 초코 선 위에 덮을 입체 음영 */
  function sprites() {
    if (cache) return cache;
    const base = makeCanvas(RES, RES), shade = makeCanvas(RES, RES);
    const bctx = base.getContext('2d'), sctx = shade.getContext('2d');
    const bimg = bctx.createImageData(RES, RES), simg = sctx.createImageData(RES, RES);
    const px = UNIT / RES;

    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
      const x = (i + .5) * px, y = (j + .5) * px, o = (j * RES + i) * 4;

      // 넓고 옅은 바닥 그림자
      const q = polar(x - 8, y - 20);
      const sh = .3 * (1 - smooth(-34, 30, q.r - OUTER)) * smooth(-34, 34, q.r - INNER + 8);

      const { a, r } = polar(x, y);
      const ro = radiusAt(outerPts, a), ri = radiusAt(innerPts, a);
      const cover = clamp((ro - r) / px + .5, 0, 1) * clamp((r - ri) / px + .5, 0, 1);
      let col = SHADOW;
      if (cover > 0) {
        const t = clamp((r - ri) / (ro - ri), 0, 1), u = t * 2 - 1;
        // 면 하나(삼각형)의 중심 방향으로 명암을 계산해 부드러운 명암과 섞는다
        const ca = a / TAU * SEG, cb = Math.min(t * RINGS, RINGS - .001);
        const fa = ca % 1, fb = cb % 1, k = fa + fb > 1 ? 2 / 3 : 1 / 3;
        const flat = lambert((Math.floor(cb) + k) / RINGS * 2 - 1, (Math.floor(ca) + k) / SEG * TAU);
        const lit = mix(lambert(u, a), flat, .5);

        const brush = noise(a / TAU * 46 + r / 60, r / 17, 46) - .5;
        const blot = noise(a / TAU * 14, t * 4 + 20, 14) - .5;
        const s = clamp((lit + .22) * .8 + brush * .07 + blot * .12, 0, 1);

        // 글레이즈 가장자리 물결
        const go = .77 + .055 * Math.sin(a * 7 + .6) + .04 * Math.sin(a * 11 + 2);
        const gi = -.74 - .05 * Math.sin(a * 5 + 1) - .035 * Math.sin(a * 8);
        const v = (r - INNER) / (OUTER - INNER) * 2 - 1;
        const d = Math.min(go - v, v - gi) + brush * .018;
        const glaze = smooth(-.012, .018, d);

        let dough = ramp(DOUGH, s);
        dough = mix3(dough, DOUGH[0], .42 * smooth(-.11, 0, d) * (1 - glaze));
        let sugar = ramp(GLAZE, s);
        sugar = mix3(sugar, GLOW, .42 * smooth(0, .03, d) * (1 - smooth(.035, .1, d)));
        // 번쩍이지 않는 넓은 붓터치 하이라이트
        let da = Math.abs(a - ((LIGHT_ANGLE + TAU) % TAU));
        da = Math.min(da, TAU - da);
        const glow = Math.exp(-Math.pow(da / .62, 2)) * Math.exp(-Math.pow((u - .3) / .2, 2))
          + .6 * Math.exp(-Math.pow((Math.PI - da) / .5, 2)) * Math.exp(-Math.pow((u + .3) / .17, 2));
        sugar = mix3(sugar, GLOW, clamp(glow * (.5 + brush * .5), 0, .6));
        col = mix3(dough, sugar, glaze);

        simg.data.set([92, 52, 34, 255 * clamp((.62 - lit) * .55, 0, .42)], o);
      }
      const alpha = cover + sh * (1 - cover);
      if (alpha > 0) {
        const m = mix3(SHADOW, col, cover / alpha);
        bimg.data.set([m[0], m[1], m[2], alpha * 255], o);
      }
    }
    bctx.putImageData(bimg, 0, 0);
    sctx.putImageData(simg, 0, 0);
    return (cache = { base, shade });
  }

  const CELLS = 2, TILE = 96;
  let tile;
  /** 체크 식탁보 한 무늬. 화면 배경과 저장 이미지가 함께 쓴다. */
  function clothTile() {
    if (tile) return tile;
    tile = makeCanvas(TILE, TILE);
    const ctx = tile.getContext('2d'), img = ctx.createImageData(TILE, TILE), cell = TILE / CELLS;
    const light = [250, 246, 224], dark = [205, 219, 168];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const bands = (Math.floor(x / cell) % 2) + (Math.floor(y / cell) % 2);
      const weave = ((x >> 1) + (y >> 1)) % 2 ? .035 : -.035;
      const paint = (noise(x / 12, y / 12, 8) - .5) * .12 * Math.sin(y / TILE * Math.PI);
      const c = mix3(light, dark, clamp(bands * .44 + weave + paint + .04, 0, 1));
      img.data.set([c[0], c[1], c[2], 255], (y * TILE + x) * 4);
    }
    ctx.putImageData(img, 0, 0);
    return tile;
  }

  window.Donut = { UNIT, contains, tracePath, sprites, clothTile, makeCanvas };
})();
