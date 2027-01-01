// 선물 상자, 리본, 도넛이 들어가는 장면. 좌표는 상자 중심이 (0, 0)인 UNIT 단위.
(function () {
  'use strict';
  const { RES, UNIT, PX, COS, SIN, clamp, hash } = Donut;
  // [그늘, 중간, 밝음]
  const RIBBONS = {
    berry: ['#d93a6e', '#ff6f9c', '#ffc2d6'],
    mint: ['#35a98f', '#74d8bf', '#d0f7ec'],
    butter: ['#eda024', '#ffcf58', '#fff0b4'],
  };
  const W = 505, D = 480 * COS, H = 230 * SIN;   // 반폭, 반깊이, 화면에 보이는 높이
  const LID = 522, LD = D + 16, SKIRT = 82 * SIN, TOP = H + 8;

  const gradient = (ctx, x0, y0, x1, y1, ...stops) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  };
  function rect(ctx, x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  function shadow(ctx, w, d, y, alpha) {
    for (let i = 5; i >= 0; i--) rect(ctx, -w + 14 - i * 9, -d + y - i * 8, w * 2 + i * 18, d * 2 + i * 16, 40 + i * 8, `rgba(206,92,132,${alpha / 6})`);
  }

  function drawInside(ctx) {
    shadow(ctx, W, D, 26, .5);
    rect(ctx, -W, -D - H, W * 2, D * 2 + H, 16, '#ffd3df');
    rect(ctx, -W + 15, -D - H + 13, W * 2 - 30, H, 6, gradient(ctx, 0, -D - H, 0, -D + 12, '#ffc2d3', '#f7a9c0'));
    rect(ctx, -W + 15, -D + 8, W * 2 - 30, D * 2 - 20, 4, '#ffe3ea');
    // 바닥에 깐 구겨진 종이
    for (let i = 0; i < 46; i++) {
      const x = -W + 40 + hash(i, 1) * (W * 2 - 80), y = -D + 30 + hash(i, 2) * (D * 2 - 130), r = 40 + hash(i, 3) * 50, a = hash(i, 4) * 6;
      ctx.fillStyle = ['#ffffff', '#fff6f8', '#ffecf1'][i % 3];
      ctx.beginPath();
      for (let k = 0; k < 5; k++) ctx.lineTo(clamp(x + Math.cos(a + k * 1.26) * r, -W + 16, W - 16), clamp(y + Math.sin(a + k * 1.26) * r * .8, -D + 9, D));
      ctx.fill();
    }
    rect(ctx, -W + 15, -D - H + 13, 46, D * 2 + H, 0, gradient(ctx, -W + 15, 0, -W + 61, 0, 'rgba(226,120,156,.36)', 'rgba(226,120,156,0)'));
    rect(ctx, W - 61, -D - H + 13, 46, D * 2 + H, 0, gradient(ctx, W - 61, 0, W - 15, 0, 'rgba(226,120,156,0)', 'rgba(226,120,156,.24)'));
  }
  function drawFront(ctx) {
    rect(ctx, -W, D - H, W * 2, H, 12, gradient(ctx, 0, D - H, 0, D, '#ffc9d8', '#f9a5be'));
    rect(ctx, -W + 6, D - H, W * 2 - 12, 9, 4, '#fff3f6');
  }
  function drawDonut(ctx, sprite, { y = 0, scale = 1, squash = 0 }) {
    const s = UNIT * scale;
    ctx.drawImage(sprite, -s / 2 * (1 + squash), -s / 2 * (1 - squash) + y + squash * 60, s * (1 + squash), s * (1 - squash));
  }
  function drawLid(ctx) {
    rect(ctx, -LID, -LD - TOP, LID * 2, LD * 2 + SKIRT, 22, gradient(ctx, 0, LD - TOP, 0, LD - TOP + SKIRT, '#ffdbe5', '#f9b9cc'));
    rect(ctx, -LID, -LD - TOP, LID * 2, LD * 2, 20, gradient(ctx, -LID, -LD - TOP, LID * .7, LD, '#ffffff', '#fff6f8', '#ffe2ea'));
    ctx.fillStyle = 'rgba(255,164,190,.55)';
    for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) {
      const x = -LID + 58 + i * 113 + (j % 2) * 56, y = -LD - TOP + 50 + j * 109;
      if (x < LID - 30 && y < LD - TOP - 24) { ctx.beginPath(); ctx.ellipse(x, y, 11, 10, 0, 0, 7); ctx.fill(); }
    }
  }
  function drawBands(ctx, ribbon, t) {
    const [dark, mid, lite] = RIBBONS[ribbon], B = 46, y = -TOP;
    const up = (LD) * t, side = LID * t;
    rect(ctx, -side, y - B + 12, side * 2, B * 2, 0, 'rgba(214,110,146,.2)');
    rect(ctx, -B + 8, y - up, B * 2, up * 2, 0, 'rgba(214,110,146,.2)');
    rect(ctx, -side, y - B, side * 2, B * 2, 0, gradient(ctx, 0, y - B, 0, y + B, lite, mid, mid, dark));
    rect(ctx, -B, y - up, B * 2, up * 2, 0, gradient(ctx, -B, 0, B, 0, lite, mid, mid, dark));
    if (t > .96) {
      rect(ctx, -B, LD - TOP, B * 2, SKIRT, 0, gradient(ctx, 0, LD - TOP, 0, LD - TOP + SKIRT, mid, dark));
      rect(ctx, -B + 2, LD - TOP + SKIRT, B * 2 - 4, D - LD + TOP - SKIRT, 0, gradient(ctx, 0, LD, 0, D, dark, mid, dark));
    }
  }
  function drawBow(ctx, ribbon, t) {
    if (t <= 0) return;
    const [dark, mid, lite] = RIBBONS[ribbon];
    ctx.save();
    ctx.translate(0, -TOP - 8);
    ctx.scale(t, t);
    ctx.fillStyle = 'rgba(206,92,132,.24)';
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * 118 + 12, 20, 128, 74, k * -.16, 0, 7); ctx.fill(); }
    for (const k of [-1, 1]) {
      ctx.save();
      ctx.scale(k, 1);
      // 꼬리
      ctx.fillStyle = gradient(ctx, 0, 0, 120, 190, dark, mid, lite);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(70, 70, 96, 186); ctx.lineTo(138, 150); ctx.lineTo(182, 166); ctx.quadraticCurveTo(140, 50, 40, -8); ctx.fill();
      // 고리
      ctx.fillStyle = gradient(ctx, 40, -120, 150, 80, lite, mid, dark);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(50, -150, 236, -168, 246, -42); ctx.bezierCurveTo(250, 66, 90, 74, 0, 14); ctx.fill();
      ctx.fillStyle = gradient(ctx, 60, -60, 200, 20, dark, mid);
      ctx.beginPath(); ctx.moveTo(44, -10); ctx.bezierCurveTo(90, -92, 190, -98, 196, -36); ctx.bezierCurveTo(194, 16, 110, 20, 44, -10); ctx.fill();
      ctx.restore();
    }
    rect(ctx, -42, -44, 84, 80, 30, gradient(ctx, -30, -44, 30, 36, lite, mid, dark));
    ctx.restore();
  }

  /**
   * ctx(저해상도)의 (cx, cy) 픽셀을 중심으로 그린다.
   * scene: { scale, x, box, sprite, donut, lid(0 닫힘, 1 치움, null 없음), band, bow, ribbon }
   */
  function draw(ctx, cx, cy, scene) {
    const k = scene.scale / PX;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (scene.box) {
      ctx.setTransform(k, 0, 0, k, cx + scene.x / PX, cy);
      drawInside(ctx);
    }
    if (scene.sprite) {
      ctx.setTransform(1 / PX, 0, 0, 1 / PX, cx, cy);
      drawDonut(ctx, scene.sprite, scene.donut || { scale: scene.scale });
    }
    if (scene.box && !scene.over) {
      ctx.setTransform(k, 0, 0, k, cx + scene.x / PX, cy);
      drawFront(ctx);
      if (scene.lid !== null && scene.lid < 1) {
        ctx.save();
        ctx.globalAlpha = clamp((1 - scene.lid) * 3, 0, 1);
        ctx.translate(0, -scene.lid * 620);
        drawLid(ctx);
        if (scene.band > 0) drawBands(ctx, scene.ribbon, scene.band);
        drawBow(ctx, scene.ribbon, scene.bow);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  window.Box = { draw, RIBBONS, INNER: .92 };
})();
