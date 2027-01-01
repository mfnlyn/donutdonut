// 배경: 크림빛 나무 조리대, 민트 깅엄 매트와 레이스 도일리, 연한 민트 벽.
// 좌표는 도넛 중심이 (0, 0)인 UNIT 단위이고, 도넛과 같은 각도로 내려다본다.
(function () {
  'use strict';
  const { RES, PX, COS, PERSPECTIVE, mix3, smooth, noise, pixels } = Donut;
  const WALL = -575;                  // 벽과 테이블이 만나는 높이
  const TAU = Math.PI * 2;

  /* ---------- 벽지 ---------- */
  function wallColor(x, y) {
    const up = WALL - y, s = ((x / 92) % 1 + 1) % 1;
    // 초점이 살짝 나간 듯 경계가 번진 줄무늬와 점무늬
    const stripe = smooth(0, .16, s) * (1 - smooth(.5, .66, s));
    const dot = Math.hypot((s - .33) * 92, ((up / 92) % 1 - .5) * 92);
    let c = mix3([233, 244, 236], [248, 251, 243], stripe);
    c = mix3(c, [216, 235, 224], .7 * (1 - smooth(3, 15, dot)));
    // 아래쪽 하얀 몰딩
    const trim = mix3([255, 255, 253], [214, 230, 219], .75 * smooth(40, 60, up) + .2 * (1 - smooth(0, 40, up)));
    c = mix3(trim, c, smooth(55, 67, up));
    return mix3(c, [186, 196, 176], .4 * (1 - smooth(0, 30, up)));
  }

  /* ---------- 테이블, 매트, 도일리 ---------- */
  const MAT_X = 548, MAT_TOP = -545, MAT_BOTTOM = 640, LACE = 548, LOBES = 30;
  /** 도일리 꽃잎 한 칸(a: 0~1)의 반지름 r 지점에 실이 있으면 1, 뚫렸으면 0 */
  function petal(a, r) {
    const f = a - .5, unit = TAU * r / LOBES;
    if (r > LACE - 40 + Math.sqrt(Math.max(0, 1 - Math.pow(f * 1.9, 2))) * 40) return 0;
    const hole = (cr, rx, ry, shift = 0) => Math.pow(((a + shift) % 1 - .5) * unit / rx, 2) + Math.pow((r - cr) / ry, 2) < 1;
    if (hole(LACE - 30, 21, 13) || hole(LACE - 62, 10, 11, .5) || hole(LACE - 88, 17, 15)) return 0;
    return r > 385 && r < 430 && Math.abs(f * unit) < 13 ? 0 : 1;
  }
  // 꽃잎은 30번 되풀이되므로 한 칸만 미리 계산해 둔다
  const FINE = 128, petals = new Uint8Array(FINE * (LACE + 1));
  for (let r = 0; r <= LACE; r++) for (let i = 0; i < FINE; i++) petals[r * FINE + i] = petal((i + .5) / FINE, r);
  /** 도일리의 실이 있는 곳이면 1, 뚫린 곳이면 0 */
  function lace(x, y) {
    const r = Math.sqrt(x * x + y * y);
    if (r >= LACE) return 0;
    if (r > 150) {
      if (r < 384) return 1;
      const a = Math.atan2(y, x) / TAU * LOBES;
      return petals[Math.round(r) * FINE + Math.min(FINE - 1, Math.floor((a - Math.floor(a)) * FINE))];
    }
    // 도넛 구멍으로 보이는 가운데 꽃무늬
    const t = Math.atan2(y, x);
    if (r > 34 && r < 84 && Math.cos(t * 8) > .35 + Math.abs(r - 60) / 60) return 0;
    return r > 98 && r < 116 && Math.cos(t * 20) > .1 ? 0 : 1;
  }
  const edgeOf = (x, y) => Math.min(MAT_X - Math.abs(x), y - MAT_TOP, MAT_BOTTOM - y);
  function woodColor(x, y, mat) {
    // 넓은 상판 한 장처럼 보이도록 결은 길고 옅게, 이음매는 아주 희미하게만
    const seam = ((y / 380) % 1 + 1) % 1, grain = noise(x / 420, y / 26) * .6 + noise(x / 900 + 7, y / 90) * .4;
    let c = mix3([243, 226, 196], [249, 235, 210], grain);
    c = mix3(c, [232, 212, 180], .3 * (1 - smooth(.004, .014, Math.min(seam, 1 - seam))));
    // 매트 둘레의 옅은 그림자
    return mat > -34 ? mix3(c, [176, 138, 98], .34 * (1 - smooth(-34, 2, -mat - 4)) + .2 * smooth(-34, 0, mat)) : c;
  }
  const T = 52, PALE = [253, 254, 249], LIGHT = [216, 238, 226], DEEP = [172, 215, 196], HEM = [226, 240, 232], THREAD = [156, 204, 183];
  const WHITE = [255, 254, 252], FOLD = [226, 232, 224], STITCH = [234, 238, 230], UNDER = [96, 142, 122];
  const odd = (v) => Math.floor(v / T) & 1;
  function matColor(x, y, mat) {
    if (lace(x, y)) {
      const r = Math.sqrt(x * x + y * y);
      if (Math.abs(r - LACE + 46) < 3 || Math.abs(r - LACE + 112) < 3) return STITCH;
      // 올이 꺾이는 가장자리에만 옅은 음영
      return lace(x + 6, y + 8) ? WHITE : FOLD;
    }
    let c;
    if (mat < 30) {
      const along = MAT_X - Math.abs(x) === mat ? y : x;
      c = mat > 15 && mat < 22 && ((along / 26) % 1 + 1) % 1 < .6 ? THREAD : mix3(HEM, PALE, smooth(0, 15, mat));
    } else c = odd(x) ? odd(y) ? PALE : LIGHT : odd(y) ? LIGHT : DEEP;
    return lace(x - 7, y - 13) ? mix3(c, UNDER, .28) : c;
  }
  function tableColor(sx, sy) {
    // 앞쪽이 넓어 보이는 가벼운 원근
    const x = sx / (1 + sy * PERSPECTIVE), y = sy / COS, mat = edgeOf(x, y);
    return mat > 0 ? matColor(x, y, mat) : woodColor(x, y, mat);
  }
  /** 가운데로 모이는 부드러운 조명 */
  function light(c, sx, sy) {
    const glow = Math.sqrt((sx + 90) * (sx + 90) + (sy + 90) * (sy + 90));
    c = mix3(c, [255, 255, 250], .2 * (1 - smooth(200, 900, glow)));
    c = mix3(c, [222, 190, 146], .3 * smooth(700, 1700, glow));
    return mix3(c, [186, 150, 108], .4 * (1 - smooth(0, 42, sy - WALL)));
  }

  /** 한 픽셀을 3×3으로 나눠 평균 낸다. 네 귀퉁이가 같은 색이면 거기서 멈춘다 */
  const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]], REST = [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]], STEP = PX / 3;
  function soft(color, x, y) {
    let r = 0, g = 0, b = 0, first = null, same = true;
    const take = (at) => {
      const c = color(x + at[0] * STEP, y + at[1] * STEP);
      if (!first) first = c; else if (c !== first) same = false;
      r += c[0]; g += c[1]; b += c[2];
    };
    CORNERS.forEach(take);
    if (same) return first;
    REST.forEach(take);
    return [r / 9, g / 9, b / 9];
  }

  /* ---------- 창문과 선반 ---------- */
  function decorate(ctx) {
    const box = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); };
    const blob = (x, y, rx, ry, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };
    const across = (x, w, a, b, c) => { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, a); g.addColorStop(.35, b); g.addColorStop(1, c); return g; };
    const down = (y, h, a, b) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    const CREAM = ['#f0e2c4', '#fffaec', '#e3d2ae'], MINT = ['#9fdccb', '#d3f4ea', '#86cdb9'], LEMON = ['#ffdc86', '#fff2c4', '#f8ca68'], LILAC = ['#c9b2ec', '#e9defb', '#b79cdf'];

    // 창문
    const wx = -535, wy = WALL - 440, ww = 450, wh = 330;
    box(wx + 8, wy + 14, ww, wh, 40, 'rgba(140,170,150,.3)');
    box(wx, wy, ww, wh, 38, '#ffffff');
    ctx.save();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(wx + 30, wy + 30, ww - 60, wh - 60, 20) : ctx.rect(wx + 30, wy + 30, ww - 60, wh - 60); ctx.clip();
    box(wx, wy, ww, wh, 0, down(wy, wh, '#a9dcfa', '#e9f8ff'));
    for (const [x, y, r] of [[300, 120, 34], [338, 108, 42], [380, 124, 32], [110, 190, 26], [142, 180, 32]]) blob(wx + x, wy + y, r, r * .72, '#ffffff');
    blob(wx + 110, wy + wh + 10, 210, 120, '#bfe8a6');
    blob(wx + 350, wy + wh + 20, 200, 135, '#a6dc95');
    ctx.restore();
    box(wx + ww / 2 - 12, wy + 20, 24, wh - 40, 0, '#ffffff');
    box(wx + 20, wy + 172, ww - 40, 22, 0, '#ffffff');
    // 양옆으로 묶은 분홍 커튼과 프릴
    for (const k of [0, 1]) {
      ctx.save();
      ctx.translate(k ? wx + ww + 22 : wx - 22, wy);
      ctx.scale(k ? -1 : 1, wh / 420);
      ctx.fillStyle = across(0, 150, ...CREAM);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(176, 0); ctx.bezierCurveTo(160, 130, 90, 220, 44, 262); ctx.bezierCurveTo(70, 310, 76, 360, 70, 412); ctx.lineTo(0, 412); ctx.fill();
      ctx.strokeStyle = 'rgba(206,186,146,.5)'; ctx.lineWidth = 6;
      for (const q of [38, 84, 128]) { ctx.beginPath(); ctx.moveTo(q, 20); ctx.quadraticCurveTo(q * .9, 150, 26 + q * .12, 250); ctx.stroke(); }
      box(8, 246, 56, 26, 13, '#ffffff');
      ctx.restore();
    }
    for (let i = 0; i < 10; i++) {
      const w = (ww + 70) / 10, x = wx - 35 + i * w;
      ctx.fillStyle = across(x, w, '#efe1c3', '#fffaec', '#e4d3b0');
      ctx.beginPath(); ctx.moveTo(x, wy - 22); ctx.lineTo(x + w + 1, wy - 22); ctx.lineTo(x + w + 1, wy + 40); ctx.arc(x + w / 2, wy + 40, w / 2, 0, Math.PI); ctx.fill();
    }
    box(wx - 42, wy - 36, ww + 84, 22, 11, '#ffffff');
    // 창턱의 꽃 화분
    box(wx - 22, wy + wh - 6, ww + 44, 30, 12, down(wy + wh - 6, 30, '#ffffff', '#dfe9df'));
    const px = wx + 300, py = wy + wh - 76;
    for (const [dx, dy] of [[4, -12], [70, -10], [38, -26]]) blob(px + dx, py + dy, 30, 22, '#8fd08a');
    for (const [dx, dy, c] of [[0, -40, '#ffffff'], [40, -62, '#ffd25e'], [78, -38, '#c9a5f0']]) {
      for (let i = 0; i < 5; i++) blob(px + dx + Math.cos(i * 1.257) * 14, py + dy + Math.sin(i * 1.257) * 14, 12, 12, c);
      blob(px + dx, py + dy, 8, 8, '#fffbe6');
    }
    ctx.fillStyle = across(px, 78, ...MINT);
    ctx.beginPath(); ctx.moveTo(px - 2, py); ctx.lineTo(px + 80, py); ctx.lineTo(px + 66, py + 72); ctx.lineTo(px + 12, py + 72); ctx.fill();
    box(px - 8, py - 8, 94, 20, 9, '#ffffff');

    function jar(x, base, w, h, colors) {
      box(x, base - h, w, h, 20, across(x, w, '#e3f1f6', '#ffffff', '#d5e8ef'));
      // 알록달록한 사탕
      for (let i = 0; i < 17; i++) blob(x + 17 + (i * 37 % (w - 32)), base - 16 - Math.floor(i / 4) * 15, 11, 10, colors[i % colors.length]);
      box(x + 11, base - h + 16, 9, h - 40, 4, 'rgba(255,255,255,.85)');
      box(x - 4, base - h - 18, w + 8, 27, 10, across(x, w, ...CREAM));
    }
    function shelf(x, y, w) {
      box(x, y, w, 24, 10, '#ffffff');
      for (let i = 0; i < w / 36 - .5; i++) { blob(x + 18 + i * 36, y + 24, 18, 18, '#ffffff'); blob(x + 18 + i * 36, y + 27, 6, 6, '#bfe0d0'); }
    }
    function cup(x, base, w, h, c) {
      ctx.strokeStyle = c[0]; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(x + w, base - h * .52, h * .25, -1.5, 1.5); ctx.stroke();
      box(x, base - h, w, h, 18, across(x, w, ...c));
      blob(x + w * .5, base - h * .48, 11, 11, 'rgba(255,255,255,.9)');
    }
    const y = WALL - 206;
    shelf(20, y, 540);
    jar(56, y, 112, 156, ['#ffe6a0', '#ffd978', '#9fe0cc']);
    jar(204, y, 92, 118, ['#c9a5f0', '#ffffff', '#ffe6a0']);
    cup(334, y, 76, 76, MINT);
    cup(446, y, 76, 76, LEMON);
  }

  /** 벽에 거는 창문과 선반을 높이 h 픽셀에 맞춰 그린다. alone이면 창문만 그린다 */
  const DECOR = { left: -592, top: WALL - 484, height: 410, width: 1172, alone: 566 };
  function decor(h, alone) {
    const k = h / DECOR.height, canvas = Donut.makeCanvas(Math.round((alone ? DECOR.alone : DECOR.width) * k), Math.round(h));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(k, 0, 0, k, -DECOR.left * k, -DECOR.top * k);
    decorate(ctx);
    return canvas;
  }

  /* ---------- 조리대 앞 모서리 ---------- */
  const EDGE = 648, LIP = 62;          // 상판이 끝나는 높이, 상판 두께
  function frontColor(x, y) {
    const d = y - EDGE;
    if (d < LIP) {
      // 둥글린 모서리가 빛을 받고 아래로 갈수록 어두워진다
      const c = mix3([255, 246, 226], [226, 200, 160], smooth(4, LIP, d) + (noise(x / 420, d / 14) - .5) * .12);
      return mix3(c, [255, 253, 244], .8 * (1 - smooth(0, 14, d)));
    }
    return mix3([188, 160, 122], [238, 226, 202], .25 + .75 * smooth(0, 90, d - LIP));
  }

  /** w×h 버퍼에 도넛 중심이 (cx, cy) 픽셀에 오도록 배경을 그린다 */
  function scene(w, h, cx, cy) {
    return pixels(w, h, (i, j) => {
      const x = (i + .5 - cx) * PX, y = (j + .5 - cy) * PX;
      if (y < WALL) return wallColor(x, y);
      if (y > EDGE) return frontColor(x, y);
      const mat = Math.abs(x) < (MAT_X + 12) * (1 + y * PERSPECTIVE) && y > MAT_TOP * COS - 12 && y < MAT_BOTTOM * COS + 12;
      return light(mat ? soft(tableColor, x, y) : tableColor(x, y), x, y);
    });
  }

  /** 저장용 270×270 장면 */
  function photo(sprite) {
    const N = 270, out = scene(N, N, N / 2, N / 2);
    out.getContext('2d').drawImage(sprite, (N - RES) / 2, (N - RES) / 2);
    return out;
  }

  window.Kitchen = { scene, decor, photo, DECOR, WALL };
})();
