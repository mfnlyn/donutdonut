// 버튼과 짤주머니 그림
(function () {
  'use strict';
  const { clamp, mix3, ramp, smooth, facing, pixels, enlarge, dab } = Donut;
  const PIXEL = 1.4;                  // 한 픽셀이 차지하는 CSS 크기

  /** 무광 도자기 같은 버튼. colors는 [두께, 면, 밝은 면] */
  function button(cssW, cssH, colors) {
    const w = Math.round(cssW / PIXEL), h = Math.round(cssH / PIXEL), DEPTH = 3, FACE = h - DEPTH, R = Math.min(FACE / 2, 13);
    const sdf = (x, y) => {
      const qx = Math.abs(x - w / 2) - w / 2 + R, qy = Math.abs(y - FACE / 2) - FACE / 2 + R;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R;
    };
    return enlarge(pixels(w, h, (i, j) => {
      const x = i + .5, y = j + .5, d = sdf(x, y);
      if (d > 0) return Math.min(sdf(x, y - 1), sdf(x, y - 2), sdf(x, y - DEPTH)) < 0 ? colors[0] : null;
      const c = mix3(colors[2], colors[1], smooth(0, .8, y / FACE));
      return d > -1.6 && y < FACE * .5 ? mix3(c, [255, 255, 250], .4) : c;
    }), 3);
  }

  /** 끝이 위로 놓인 짤주머니 (52×92) */
  function bag(colors) {
    const STEEL = [[120, 122, 122], [184, 187, 185], [232, 233, 228]], FILM = [[170, 152, 134], [228, 216, 198], [250, 244, 232]];
    const radius = (y) => {
      if (y < 2) return 0;
      if (y < 17) return 2.4 + (y - 2) * .3;
      if (y < 60) return 7 + 15 * Math.sin((y - 17) / 43 * Math.PI / 2);
      if (y < 74) return 5 + 17 * Math.cos((y - 60) / 14 * Math.PI / 2);
      return 5 + (y - 74) * .72;
    };
    return enlarge(pixels(Math.round(52 / PIXEL), Math.round(92 / PIXEL), (i, j) => {
      const x = (i + .5) * PIXEL - 26, y = (j + .5) * PIXEL, r = radius(y);
      if (Math.abs(x) > r || y > 89 + Math.sin(x * .9) * 2) return null;
      const nx = x / r * .96, slope = clamp((radius(y + 1) - radius(y - 1)) / 2, -1.2, 1.2), l = Math.hypot(1, slope);
      let s = clamp((facing(nx / l, -slope / l, Math.sqrt(1 - nx * nx) / l) + .26) * .78, 0, 1);
      if (y < 17) return ramp(STEEL, s);
      if (y > 72) return ramp(FILM, clamp(s + Math.sin(x * 1.5) * .16, 0, 1));
      // 비닐 안의 초코. 위쪽은 살짝 비어 있다
      const fill = smooth(64, 68, y + Math.sin(x / 5) * 1.5);
      let c = mix3(ramp(colors, clamp(s + dab(x / 9 + 4, y / 12) * .1, 0, 1)), ramp(FILM, s), fill);
      const shine = smooth(.2, .28, -x / r) * (1 - smooth(.44, .54, -x / r)) * smooth(26, 34, y) * (1 - smooth(52, 60, y));
      return mix3(c, [255, 252, 244], shine * .42);
    }), 3);
  }

  window.Ui = { button, bag };
})();
