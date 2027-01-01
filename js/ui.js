// 짤주머니 그림
(function () {
  'use strict';
  const { clamp, mix3, ramp, smooth, facing, pixels, enlarge } = Donut;
  const PIXEL = .8;                   // 한 픽셀이 차지하는 CSS 크기

  /** 끝이 위로 놓인 짤주머니 (52×92) */
  function bag(colors) {
    const GOLD = [[214, 150, 74], [255, 212, 120], [255, 246, 204]], FILM = [[214, 196, 164], [246, 236, 214], [255, 253, 246]];
    const radius = (y) => {
      if (y < 2) return 0;
      if (y < 17) return 2.4 + (y - 2) * .3;
      if (y < 60) return 7 + 15 * Math.sin((y - 17) / 43 * Math.PI / 2);
      if (y < 74) return 5 + 17 * Math.cos((y - 60) / 14 * Math.PI / 2);
      return 5 + (y - 74) * .72;
    };
    return enlarge(pixels(Math.round(52 / PIXEL), Math.round(92 / PIXEL), (i, j) => {
      const x = (i + .5) * PIXEL - 26, y = (j + .5) * PIXEL, r = radius(y);
      if (r <= 0 || Math.abs(x) > r || y > 89 + Math.sin(x * .9) * 2) return null;
      const nx = x / r * .96, slope = clamp((radius(y + 1) - radius(y - 1)) / 2, -1.2, 1.2), l = Math.hypot(1, slope);
      let s = clamp((facing(nx / l, -slope / l, Math.sqrt(1 - nx * nx) / l) + .26) * .78, 0, 1);
      if (y < 17) return ramp(GOLD, s);
      if (y > 72) return ramp(FILM, clamp(s + Math.sin(x * 1.5) * .16, 0, 1));
      // 비닐 안의 초코. 위쪽은 살짝 비어 있다
      const fill = smooth(64, 68, y + Math.sin(x / 5) * 1.5);
      let c = mix3(ramp(colors, clamp(s, 0, 1)), ramp(FILM, s), fill);
      const shine = smooth(.2, .28, -x / r) * (1 - smooth(.44, .54, -x / r)) * smooth(26, 34, y) * (1 - smooth(52, 60, y));
      return mix3(c, [255, 252, 244], shine * .22);
    }), 3);
  }

  window.Ui = { bag };
})();
