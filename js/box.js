// 뚜껑이 뒤로 젖혀지는 한 장짜리 납작하고 하얀 도넛 상자. 단위는 UNIT이고, 상자가 바닥에 닿는 면의 중심이 (0, 0)이다.
(function () {
  'use strict';
  const { UNIT, PX, mix } = Donut;
  // 상자 치수: 반폭, 깊이, 높이 / 뚜껑은 몸통보다 살짝 크고 RIM만큼 내려와 덮는다
  const BODY = 492, DEEP = 887, TALL = 288, LID = 506, OVER = 14, RIM = 132;
  const OPEN = 1.83, FLOOR = 332;      // 다 열린 각도(약 105도), 앞면 바닥의 화면 높이

  /** 상자 속 좌표(가로 x, 높이 h, 앞에서부터의 깊이 z)를 화면으로. 매트와 같은 원근이라 먼 쪽일수록 좁다. */
  const at = (x, h, z) => [x * (1 + ((h - TALL) * .75 - z * .66) * .000295), FLOOR - z * .75 - h * .66];
  const FRONT = at(0, TALL, 0)[1], BACK = at(0, TALL, DEEP)[1], MIDDLE = (FRONT + BACK) / 2;
  /** 뚜껑 좌표(경첩에서부터의 거리 d, 꺾여 내려온 깊이 r)를 각도 a만큼 연 화면 위치로 */
  const lidAt = (a, x, d, r) => at(x, TALL + 5 + d * Math.sin(a) - r * Math.cos(a), DEEP - d * Math.cos(a) - r * Math.sin(a));

  function gradient(ctx, x0, y0, x1, y1, ...stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  /** 모서리를 둥글린 다각형 */
  function poly(ctx, points, r, fill) {
    const n = points.length, at = (i) => points[(i + n) % n];
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo((at(-1)[0] + at(0)[0]) / 2, (at(-1)[1] + at(0)[1]) / 2);
    for (let i = 0; i < n; i++) ctx.arcTo(...at(i), ...at(i + 1), r);
    ctx.closePath();
    ctx.fill();
  }
  const flat = (half, z0, z1, h) => [at(-half, h, z1), at(half, h, z1), at(half, h, z0), at(-half, h, z0)];
  const upright = (half, h0, h1, z) => [at(-half, h1, z), at(half, h1, z), at(half, h0, z), at(-half, h0, z)];

  /** 바닥에 닿는 부드러운 그림자 */
  function groundShadow(ctx) {
    for (let i = 9; i >= 0; i--) {
      const g = i * 9;
      poly(ctx, flat(BODY + 4 + g, -12 - g, DEEP + g * .5, 0).map(([x, y]) => [x + 16, y]), 40 + g, 'rgba(112,78,48,.062)');
    }
    poly(ctx, [[-BODY * .93, FLOOR - 24], [BODY * .93, FLOOR - 24], [BODY * .93, FLOOR + 9], [-BODY * .93, FLOOR + 9]], 12, 'rgba(96,62,40,.34)');
  }
  /** 하얀 안쪽 면과 바닥에 깐 기름종이 */
  function drawInside(ctx) {
    const W = BODY - 9, back = DEEP - 9;
    poly(ctx, flat(BODY, 0, DEEP, TALL), 8, '#fffdf9');
    poly(ctx, flat(W, 9, back, TALL), 4, '#f8f4ec');
    const wallY = at(0, TALL, back)[1], baseY = at(0, 0, back)[1];
    poly(ctx, upright(W, 0, TALL, back), 2, gradient(ctx, 0, wallY, 0, baseY, '#fdfbf6', '#e9e2d6'));
    for (const k of [-1, 1]) {
      const [x0] = at(k * W, TALL, 300), [x1] = at(k * W, 0, 300);
      poly(ctx, [at(k * W, TALL, back), at(k * W, TALL, 0), at(k * W, 0, 0), at(k * W, 0, back)], 2, gradient(ctx, x0, 0, x1, 0, '#faf6ee', '#dfd7c9'));
    }
    poly(ctx, flat(W, 0, back, 0), 2, '#efe9dd');
    // 톱니 가장자리 기름종이
    const zig = [], n = 22, half = W - 34;
    for (let i = 0; i <= n * 2; i++) zig.push(at(mix(-half, half, i / n / 2), 6, back - 40 - (i % 2) * 20));
    zig.push(at(half, 6, 0), at(-half, 6, 0));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); zig.forEach((p) => ctx.lineTo(...p)); ctx.fill();
  }
  /** 몸통 앞면. 윗면보다 조금 어둡다 */
  function drawFront(ctx) {
    poly(ctx, upright(BODY, 0, TALL, 0), 9, gradient(ctx, 0, FRONT, 0, FLOOR, '#f7f3ea', '#e0d8ca'));
    poly(ctx, upright(BODY, TALL - 13, TALL + 3, 0), 4, '#fffefb');
  }

  /** 경첩을 축으로 a만큼 열린 뚜껑. 각도에 따라 겉면 또는 하얀 안쪽이 보인다. */
  function drawLid(ctx, a) {
    const long = DEEP + OVER, L = (x, d, r) => lidAt(a, x, d, r);
    const hinge = L(0, 0, 0)[1], tip = L(0, long, 0)[1], lip = L(0, long, RIM)[1], outside = tip > hinge;
    const sides = () => {
      for (const k of [-1, 1]) {
        // 경첩 쪽은 접힌 선을 따라 비스듬히 잘려 있다
        const [x0] = L(k * LID, long / 2, 0), [x1] = L(k * LID, long / 2, RIM);
        poly(ctx, [L(k * LID, 0, 0), L(k * LID, long, 0), L(k * LID, long, RIM), L(k * LID, RIM * 1.1, RIM)], 3,
          (x1 - x0) * k > 0 ? gradient(ctx, x0, 0, x1, 0, '#dfd7c9', '#f8f3ea') : '#e0d8ca');
      }
    };
    const plate = [L(-LID, long, 0), L(LID, long, 0), L(LID, 0, 0), L(-LID, 0, 0)];
    if (outside) {
      sides();
      poly(ctx, plate, 10, gradient(ctx, -300, hinge, 260, tip, '#fffefc', '#fcfaf4', '#f3ede2'));
    } else {
      poly(ctx, plate, 4, gradient(ctx, 0, tip, 0, hinge, '#fefdf9', '#f6f1e7', '#e5ddd0'));
      sides();
    }
    poly(ctx, [L(-LID, long, 0), L(LID, long, 0), L(LID, long, RIM), L(-LID, long, RIM)], 9, gradient(ctx, 0, tip, 0, lip, '#f8f4ec', '#e8e1d4'));
    // 접힌 모서리가 받는 빛
    poly(ctx, [[-1, -5], [1, -5], [1, 5], [-1, 5]].map(([k, y]) => [L(k * (LID - 10), long, 0)[0], tip + y]), 4, 'rgba(255,255,255,.75)');
  }

  function drawDonut(ctx, sprite, { y = 0, scale = 1, squash = 0 }) {
    const s = UNIT * scale;
    ctx.drawImage(sprite, -s / 2 * (1 + squash), -s / 2 * (1 - squash) + y + squash * 60, s * (1 + squash), s * (1 - squash));
  }

  /**
   * ctx(저해상도)의 (cx, cy) 픽셀을 중심으로 그린다.
   * scene: { scale, x, box, sprite, donut, over(도넛이 상자 밖에 떠 있음), lid(0 닫힘 ~ 1 활짝 열림) }
   */
  function draw(ctx, cx, cy, scene) {
    const k = scene.scale / PX, a = scene.lid * OPEN, closed = scene.lid < .001;
    // 상자 조각은 항상 이 안에서 그려 좌표가 섞이지 않게 한다
    const inBox = (...parts) => {
      if (!scene.box) return;
      ctx.setTransform(k, 0, 0, k, cx + scene.x / PX, cy);
      parts.forEach((part) => part(ctx));
    };
    const lid = () => drawLid(ctx, a), behind = a > 1.2;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    inBox(groundShadow, drawInside);
    if (behind) inBox(lid);
    if (scene.over) inBox(drawFront);
    if (scene.sprite && !closed) {
      ctx.setTransform(1 / PX, 0, 0, 1 / PX, cx, cy);
      drawDonut(ctx, scene.sprite, scene.donut);
    }
    if (!scene.over) inBox(drawFront);
    if (!behind) inBox(lid);
    if (closed) inBox(() => {
      const y = lidAt(0, 0, DEEP + OVER, RIM)[1];
      poly(ctx, [[-BODY * .97, y], [BODY * .97, y], [BODY * .97, y + 17], [-BODY * .97, y + 17]], 2, gradient(ctx, 0, y, 0, y + 17, 'rgba(118,88,62,.34)', 'rgba(118,88,62,0)'));
    });
    ctx.restore();
  }

  // 도넛이 상자 안에 앉는 크기와 높이, 그리고 상자 전체의 위아래 끝 (TALLEST: 뚜껑을 열었을 때의 위쪽 끝)
  window.Box = { draw, INNER: .83, SEAT: -165, TOP: BACK - 10, TALLEST: lidAt(OPEN, 0, DEEP + OVER, 0)[1] - 12, BOTTOM: FLOOR, HALF: 520 };
})();
