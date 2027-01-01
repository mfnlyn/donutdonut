// 배경: 나무 조리대, 타일 벽, 창문, 선반, 그리고 유산지를 깐 밧드.
// 좌표는 도넛 중심이 (0, 0)인 UNIT 단위이고, 도넛과 같은 각도로 내려다본다.
(function () {
  'use strict';
  const { RES, PX, COS, SIN, clamp, mix3, smooth, hash, noise, dab, pixels, makeCanvas } = Donut;
  const WALL = -545;                  // 벽과 조리대가 만나는 높이

  /* ---------- 벽과 조리대 ---------- */
  function wallColor(x, y) {
    const T = 104, tx = Math.floor(x / T), ty = Math.floor((y - WALL) / T);
    const fx = x / T - tx, fy = (y - WALL) / T - ty, edge = Math.min(fx, 1 - fx, fy, 1 - fy);
    let c = mix3([229, 222, 204], [217, 212, 195], hash(tx, ty + 40));
    c = mix3(c, [238, 234, 220], (1 - smooth(.05, .2, Math.min(fx, fy))) * .5);
    c = mix3(c, [188, 182, 168], (1 - smooth(.05, .16, Math.min(1 - fx, 1 - fy))) * .4);
    if (edge < .035) c = [194, 186, 171];
    // 창문 둘레는 햇빛으로 환하다
    c = mix3(c, [250, 240, 214], .42 * (1 - smooth(150, 620, Math.hypot(x + 310, y - WALL + 340))));
    return mix3(c, [150, 130, 112], .34 * smooth(-90, 0, y - WALL));
  }
  function counterColor(x, y) {
    const gy = (y - WALL) / COS, H = 300, p = Math.floor(gy / H), fy = gy / H - p;
    // 통나무 판을 이어 붙인 조리대. 나뭇결은 길고 느슨하게 흐른다
    let c = mix3([206, 176, 143], [193, 161, 128], hash(p, 12));
    const bend = gy + Math.sin(x / 420 + p * 2.1) * 26 + noise(x / 300 + p * 9, gy / 120) * 40;
    const ring = Math.abs((bend / 34 + p * .37) % 1 - .5) * 2;
    c = mix3(c, [170, 136, 105], (1 - smooth(0, .34, ring)) * .34 * (.4 + noise(x / 210 + 5, gy / 40 + p)));
    c = mix3(c, [224, 198, 166], clamp(dab(x / 190 + 40, gy / 46 + 40), 0, .4) * .7);
    const gap = Math.min(fy * H, (1 - fy) * H);
    c = mix3([150, 117, 90], c, .3 + .7 * smooth(1, 7, gap));
    c = mix3(c, [255, 236, 190], sunlight(x, gy) * .62);
    return mix3(c, [112, 84, 68], .5 * (1 - smooth(0, 90, gy)));
  }
  /** 창살 모양으로 조리대에 비스듬히 떨어지는 햇살 */
  function sunlight(x, gy) {
    const sx = x - gy * .62 + 640, band = (v, a, b) => smooth(a - 18, a + 18, v) * (1 - smooth(b - 18, b + 18, v));
    return (band(sx, 0, 225) + band(sx, 262, 487)) * (band(gy, 60, 620) + band(gy, 672, 1400)) * (1 - smooth(900, 1700, gy) * .6);
  }

  /* ---------- 창문과 선반 ---------- */
  function decorate(ctx) {
    const box = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); };
    const blob = (x, y, rx, ry, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };
    const across = (x, w, a, b, c) => { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, a); g.addColorStop(.35, b); g.addColorStop(1, c); return g; };
    const down = (y, h, a, b) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

    // 창문
    const wx = -530, wy = WALL - 560, ww = 440, wh = 430;
    box(wx + 10, wy + 16, ww, wh, 22, 'rgba(120,98,80,.28)');
    box(wx, wy, ww, wh, 20, '#e9dfcb');
    ctx.save();
    ctx.beginPath(); ctx.rect(wx + 32, wy + 32, ww - 64, wh - 64); ctx.clip();
    box(wx, wy, ww, wh, 0, down(wy, wh, '#dbe6e2', '#fbf1d6'));
    blob(wx + 110, wy + 390, 190, 130, '#c3cfb2');
    blob(wx + 350, wy + 410, 190, 150, '#b4c3a5');
    blob(wx + 330, wy + 110, 64, 22, 'rgba(255,255,255,.65)');
    blob(wx + 285, wy + 122, 44, 16, 'rgba(255,255,255,.65)');
    ctx.fillStyle = 'rgba(255,250,228,.4)';
    ctx.beginPath(); ctx.moveTo(wx + 60, wy + 32); ctx.lineTo(wx + 170, wy + 32); ctx.lineTo(wx + 32, wy + 260); ctx.lineTo(wx + 32, wy + 90); ctx.fill();
    ctx.restore();
    box(wx + ww / 2 - 13, wy + 20, 26, wh - 40, 0, '#e2d6c0');
    box(wx + 20, wy + 205, ww - 40, 24, 0, '#e6dbc6');
    // 위쪽 짧은 커튼
    for (let i = 0; i < 9; i++) {
      const x = wx - 14 + i * (ww + 28) / 9, w = (ww + 28) / 9 + 2;
      ctx.fillStyle = across(x, w, '#cfc5b4', '#f0e8d8', '#d8cebd');
      ctx.beginPath(); ctx.moveTo(x, wy - 14); ctx.lineTo(x + w, wy - 14); ctx.lineTo(x + w, wy + 74); ctx.quadraticCurveTo(x + w / 2, wy + 112, x, wy + 74); ctx.fill();
    }
    box(wx - 30, wy - 26, ww + 60, 20, 10, '#b39a80');
    // 창턱과 허브 화분
    box(wx - 26, wy + wh - 8, ww + 52, 34, 8, down(wy + wh - 8, 34, '#d3bd9f', '#a98d72'));
    const px = wx + 326, py = wy + wh - 92;
    for (const [dx, dy, a] of [[-26, -18, 24], [22, -26, 26], [0, -48, 28], [-40, 4, 20], [42, 0, 21]]) blob(px + 38 + dx, py + dy, a, a * .8, dy < -20 ? '#a9b892' : '#93a580');
    ctx.fillStyle = across(px, 76, '#b98f78', '#cda893', '#a67f6a');
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 76, py); ctx.lineTo(px + 64, py + 86); ctx.lineTo(px + 12, py + 86); ctx.fill();

    function jar(x, base, w, h, fill, level) {
      box(x, base - h, w, h, 14, across(x, w, '#cfd3c9', '#eceee5', '#c2c6bc'));
      box(x + 7, base - h * level, w - 14, h * level - 7, 10, fill);
      box(x + 14, base - h + 14, 9, h - 34, 4, 'rgba(255,255,255,.55)');
      box(x - 3, base - h - 20, w + 6, 26, 7, across(x, w, '#a98c70', '#c8ad90', '#95795f'));
    }
    function shelf(x, y, w) {
      box(x + 8, y + 20, w, 34, 4, 'rgba(110,88,72,.22)');
      for (const bx of [x + 50, x + w - 74]) box(bx, y + 18, 20, 48, 5, '#a58a70');
      box(x, y, w, 27, 5, down(y, 27, '#cdb394', '#a98b6e'));
    }
    function kitchenShelves(x) {
      // 아래 선반: 유리병과 머그
      const y = WALL - 300;
      shelf(x, y, 540);
      jar(x + 32, y, 92, 128, across(x + 32, 92, '#ddd0b8', '#f1e8d6', '#d2c4ab'), .7);
      jar(x + 146, y, 80, 100, across(x + 146, 80, '#a88c74', '#bca189', '#967a63'), .62);
      for (let i = 0; i < 4; i++) box(x + 262 + i * 3, y - 26 - i * 21, 124 - i * 6, 25, 11, across(x + 262, 124, '#cbc6b8', '#ece7da', '#bcb6a8'));
      box(x + 428, y - 72, 70, 72, 12, across(x + 428, 70, '#a3aca2', '#c0c8bd', '#949d93'));
      ctx.strokeStyle = '#a3aca2'; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(x + 500, y - 38, 19, -1.4, 1.4); ctx.stroke();
      // 선반 아래에 걸린 거품기와 뒤집개
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#a78b70'; ctx.lineWidth = 15;
      for (const hx of [x + 190, x + 300]) { ctx.beginPath(); ctx.moveTo(hx, y + 50); ctx.lineTo(hx, y + 112); ctx.stroke(); }
      ctx.strokeStyle = '#b4b6b0'; ctx.lineWidth = 6;
      for (const w of [8, 21, 32]) { ctx.beginPath(); ctx.ellipse(x + 190, y + 164, w, 50, 0, 0, 7); ctx.stroke(); }
      box(x + 276, y + 112, 48, 88, 12, across(x + 276, 48, '#a9aba5', '#cbccc5', '#9fa19b'));
      // 위 선반: 접시와 깡통
      const t = WALL - 620;
      shelf(x + 40, t, 470);
      for (let i = 0; i < 3; i++) { blob(x + 120 + i * 52, t - 58, 46, 57, '#bdb7aa'); blob(x + 117 + i * 52, t - 58, 42, 53, '#e6e0d2'); blob(x + 117 + i * 52, t - 58, 25, 33, '#d8d1c1'); }
      box(x + 318, t - 96, 82, 96, 8, across(x + 318, 82, '#b08f82', '#c9aa9c', '#9f7f73'));
      box(x + 318, t - 66, 82, 34, 0, across(x + 318, 82, '#d9cdb8', '#efe6d4', '#cabda7'));
      box(x + 420, t - 66, 62, 66, 8, across(x + 420, 62, '#9eac9c', '#b8c4b3', '#8d9b8b'));
    }
    kitchenShelves(20);
    kitchenShelves(-1190);
    kitchenShelves(680);
  }

  /** w×h 버퍼에 도넛 중심이 (cx, cy) 픽셀에 오도록 배경을 그린다 */
  function scene(w, h, cx, cy) {
    const at = (i, j) => [(i + .5 - cx) * PX, (j + .5 - cy) * PX];
    const canvas = pixels(w, h, (i, j) => { const [x, y] = at(i, j); return y < WALL ? wallColor(x, y) : counterColor(x, y); });
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, cy + WALL / PX); ctx.clip();
    ctx.setTransform(1 / PX, 0, 0, 1 / PX, cx, cy);
    decorate(ctx);
    ctx.restore();
    // 뒤쪽은 공기처럼 옅게 눌러 도넛보다 앞서지 않게 한다
    ctx.fillStyle = 'rgba(240,226,200,.16)';
    ctx.fillRect(0, 0, w, Math.max(0, Math.round(cy + WALL / PX)));
    return canvas;
  }

  /* ---------- 유산지를 깐 스테인리스 밧드 ---------- */
  const A = 560, B = 496, R = 120, LIP = 24, RISE = 80 * SIN;
  const sdf = (x, y, a, b, r) => {
    const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  const fold = (x, y) => Math.abs(noise(x / 150 + 7, y / 150 + 3) - .5) * 150 + Math.abs(noise(x / 66 + 20, y / 66 + 9) - .5) * 52;
  /** 밧드보다 살짝 비뚤게 깐 네모난 유산지. 모서리가 테두리 위로 걸친다 */
  function paperEdge(x, y) {
    const gy = (y + 16) / COS, t = .075, px = x * Math.cos(t) + gy * Math.sin(t), py = gy * Math.cos(t) - x * Math.sin(t);
    return sdf(px, py, A - 34, B - 34, 10) + (noise(x / 70 + 60, y / 70 + 60) - .5) * 13;
  }
  function trayColor(x, y) {
    const top = (y + RISE) / COS, rim = sdf(x, top, A, B, R), paper = paperEdge(x, y);
    if (paper < 0) {
      const e = 7, gx = (fold(x + e, y) - fold(x - e, y)) / (2 * e), gy = (fold(x, y + e) - fold(x, y - e)) / (2 * e);
      let c = mix3([222, 206, 178], [252, 245, 228], clamp(.68 + (gx * .46 + gy * .62) * .42, 0, 1));
      if (rim > -LIP - 50 && rim <= -LIP) c = mix3(c, [186, 166, 140], .3);
      return paper > -6 ? mix3(c, [255, 250, 236], .6) : c;
    }
    const brushed = (noise(x / 120, y / 5) - .5) * .12;
    const steel = (s) => mix3([138, 141, 140], [224, 226, 222], clamp(s + brushed, 0, 1));
    const under = (c) => mix3(c, [112, 104, 98], .42 * (1 - smooth(0, 20, paperEdge(x - 7, y - 10))));
    if (rim <= 0 && rim > -LIP) {
      // 둥글게 말린 테두리: 바깥쪽 위는 밝고 안쪽으로 부드럽게 꺾인다
      const roll = (rim + LIP / 2) / (LIP / 2), len = Math.hypot(x / A, top / B) || 1;
      return under(steel(.66 + roll * (-.46 * x / A - .62 * top / B) / len * .3));
    }
    if (rim <= -LIP) return under(steel(.42 - .2 * top / B - .1 * x / A));
    for (let t = 0; t < 1; t += .2) if (sdf(x, (y + RISE * t) / COS, A - 12, B - 12, R - 10) < 0) return steel(.2 + t * .12);
    const shade = 1 - smooth(-40, 46, sdf(x - 14, y / COS - 20, A - 8, B - 8, R));
    return shade > 0 ? [84, 62, 50, shade * 110] : null;
  }
  let trayCache;
  const TRAY = 264;
  /** TRAY×TRAY 투명 캔버스. 도넛 중심은 정중앙이다. */
  function tray() {
    trayCache = trayCache || pixels(TRAY, TRAY, (i, j) => trayColor((i + .5 - TRAY / 2) * PX, (j + .5 - TRAY / 2) * PX));
    return trayCache;
  }

  /** 저장용 270×270 장면 */
  function photo(sprite) {
    const N = 270, out = scene(N, N, N / 2, N / 2), ctx = out.getContext('2d');
    ctx.drawImage(tray(), (N - TRAY) / 2, (N - TRAY) / 2);
    ctx.drawImage(sprite, (N - RES) / 2, (N - RES) / 2);
    return out;
  }

  window.Kitchen = { scene, tray, photo };
})();
