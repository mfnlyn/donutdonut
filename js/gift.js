// 선물 링크: 그림과 글을 비트 단위로 눌러 담아 URL 해시에 넣고 다시 꺼낸다.
//
// 형식: [CRC16][버전 4비트][예비 2][획 수][획...][이름][한마디]
//   획   = 색 2, 굵기 2, Rice 매개변수 3, 점 개수, 첫 점(표면 좌표 u 10 + v 9비트), 이후 점은 직전 점과의 차이
//          버전 1은 정면 그림 위의 평면 좌표(9+9비트)였고, 열 때 표면 좌표로 바꾼다
//   글자 = 한글 음절 0+14비트, ASCII 10+7비트, 그 밖 11+21비트
(function () {
  'use strict';
  const { RES, PX, point, apart, unwrap } = Donut;
  const VERSION = 2, AROUND = 1024, ACROSS = 512;  // 도넛 표면을 나누는 칸 수
  const FLAT = 1, GRID = 2;                        // 버전 1: 반 픽셀 단위 평면 좌표
  const COLORS = ['dark', 'white', 'berry'], SIZES = ['s', 'm', 'l'];
  const LIMITS = { from: 12, note: 50 };
  const COMFORT = 2000, MAX = 8000;                // 이 길이를 넘으면 잘릴 수 있음 / 보내지 않음
  const DETAIL = [.45, .8, 1.3, 2];                // 단순화 허용 오차(픽셀). 길면 뒤쪽 값을 쓴다

  const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;
  /** 눈에 보이는 글자 단위로 나눈다 (이모지 하나는 한 글자) */
  const letters = (text) => segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
  // 줄바꿈과 제어 문자, 글자 방향을 뒤집는 문자를 걷어낸다
  const tidy = (text, limit) => letters(text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\u202a-\u202e\u2066-\u2069]/g, '').trim()).slice(0, limit).join('');

  /* ---------- 선 단순화 ---------- */
  /** Ramer–Douglas–Peucker: 표면 위 곡선에서 tolerance보다 덜 벗어나는 점을 뺀다 */
  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const at = points.map(point), keep = new Uint8Array(points.length), stack = [[0, points.length - 1]];
    keep[0] = keep[points.length - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(), p = at[a], e = at[b].map((v, k) => v - p[k]), len = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
      let far = tolerance, split = 0;
      for (let i = a + 1; i < b; i++) {
        const o = at[i].map((v, k) => v - p[k]), t = len ? Donut.clamp((o[0] * e[0] + o[1] * e[1] + o[2] * e[2]) / len, 0, 1) : 0;
        const d = Math.hypot(o[0] - e[0] * t, o[1] - e[1] * t, o[2] - e[2] * t);
        if (d > far) { far = d; split = i; }
      }
      // 3D로는 곧아 보여도 표면을 따라 크게 휘는 긴 구간은 나눠 둔다
      if (!split && b - a > 1 && apart(points[a], points[b]) > 130) split = (a + b) >> 1;
      if (split) { keep[split] = 1; stack.push([a, split], [split, b]); }
    }
    return points.filter((_, i) => keep[i]);
  }
  /** 정수 칸으로 바꾼다. 한 바퀴를 넘어가도 차이가 작도록 이어서 센다. */
  function quantize(points) {
    const out = [];
    for (const { u, v } of points) {
      const l = out[out.length - 1], q = [Math.round((l ? unwrap(u, l[0] / AROUND) : u - Math.floor(u)) * AROUND), Math.round((l ? unwrap(v, l[1] / ACROSS) : v - Math.floor(v)) * ACROSS)];
      if (!l) { q[0] %= AROUND; q[1] %= ACROSS; }
      if (!l || l[0] !== q[0] || l[1] !== q[1]) out.push(q);
    }
    return out;
  }

  /* ---------- 비트 ---------- */
  function writer() {
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
    return {
      bits, put,
      // 작은 수일수록 짧은 Elias gamma (1 이상)
      count(v) { const n = 32 - Math.clz32(v); put(0, n - 1); put(v, n); },
      rice(v, k) { for (let q = v >> k; q > 0; q--) bits.push(1); bits.push(0); put(v & ((1 << k) - 1), k); },
    };
  }
  function reader(bytes) {
    let at = 0;
    const bit = () => {
      if (at >= bytes.length * 8) throw new Error('끝을 넘어 읽음');
      const b = (bytes[at >> 3] >> (7 - (at & 7))) & 1;
      at++;
      return b;
    };
    const get = (n) => { let v = 0; while (n--) v = v * 2 + bit(); return v; };
    return {
      get, bit,
      count(max) { let n = 0; while (!bit()) if (++n > 20) throw new Error('잘못된 수'); const v = (1 << n) | get(n); if (v > max) throw new Error('너무 큰 수'); return v; },
      rice(k) { let q = 0; while (bit()) if (++q > 1000) throw new Error('잘못된 수'); return (q << k) | get(k); },
      done() { if (bytes.length * 8 - at >= 8) throw new Error('남는 데이터'); while (at < bytes.length * 8) if (bit()) throw new Error('남는 데이터'); },
    };
  }
  const zig = (v) => v < 0 ? -v * 2 - 1 : v * 2, zag = (v) => v & 1 ? -(v + 1) / 2 : v / 2;

  function putText(w, text) {
    const codes = Array.from(text, (c) => c.codePointAt(0));
    w.count(codes.length + 1);
    for (const c of codes) {
      if (c >= 0xac00 && c < 0xac00 + 11172) { w.put(0, 1); w.put(c - 0xac00, 14); }
      else if (c < 128) { w.put(2, 2); w.put(c, 7); }
      else { w.put(3, 2); w.put(c, 21); }
    }
  }
  function getText(r, limit) {
    let text = '';
    for (let n = r.count(limit * 12 + 1) - 1; n > 0; n--) {
      const c = !r.bit() ? 0xac00 + r.get(14) : !r.bit() ? r.get(7) : r.get(21);
      if (c > 0x10ffff) throw new Error('잘못된 글자');
      text += String.fromCodePoint(c);
    }
    return tidy(text, limit);
  }

  function crc16(bytes) {
    let c = 0xffff;
    for (const b of bytes) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xffff : c << 1 & 0xffff; }
    return c;
  }
  const toText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromText = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

  /* ---------- 담기와 꺼내기 ---------- */
  function pack(gift, tolerance) {
    const w = writer(), lines = [];
    for (const s of gift.strokes) {
      const points = quantize(simplify(s.points, tolerance * PX));
      if (points.length) lines.push({ color: s.color, size: s.size, points });
    }
    w.put(VERSION, 4);
    w.put(0, 2);
    w.count(lines.length + 1);
    for (const { color, size, points } of lines) {
      const steps = [];
      for (let i = 1; i < points.length; i++) steps.push(zig(points[i][0] - points[i - 1][0]), zig(points[i][1] - points[i - 1][1]));
      // 이 획에서 가장 짧아지는 Rice 매개변수를 고른다
      const cost = (k) => steps.reduce((n, v) => n + (v >> k) + 1 + k, 0);
      let k = 0;
      for (let i = 1; i < 8; i++) if (cost(i) < cost(k)) k = i;
      w.put(COLORS.indexOf(color), 2); w.put(SIZES.indexOf(size), 2); w.put(k, 3);
      w.count(points.length);
      w.put(points[0][0], 10); w.put(points[0][1], 9);
      steps.forEach((v) => w.rice(v, k));
    }
    putText(w, tidy(gift.from, LIMITS.from));
    putText(w, tidy(gift.note, LIMITS.note));
    const body = new Uint8Array(Math.ceil(w.bits.length / 8));
    w.bits.forEach((b, i) => { body[i >> 3] |= b << (7 - (i & 7)); });
    const crc = crc16(body);
    return toText([crc >> 8, crc & 255, ...body]);
  }

  /** { url, state }: state는 'ok' | 'long'(잘릴 수 있음) | 'over'(보내기 어려움) */
  function link(gift, base) {
    const at = (tolerance) => base + '#' + pack(gift, tolerance);
    let url = '';
    for (const tolerance of DETAIL) {
      url = at(tolerance);
      if (url.length <= COMFORT) return { url, state: 'ok' };
    }
    // 어차피 길다면 그림을 뭉개지 않는 쪽을 택한다
    const finer = at(DETAIL[1]);
    if (finer.length <= MAX) url = finer;
    return { url, state: url.length <= MAX ? 'long' : 'over' };
  }

  /** 해시를 선물로 되돌린다. 조금이라도 어긋나면 예외를 던진다. */
  function open(hash) {
    const text = hash.replace(/^#/, '');
    if (!/^[\w-]+$/.test(text) || text.length > MAX * 2) throw new Error('형식이 다름');
    const all = fromText(text), body = all.subarray(2);
    if (toText(all) !== text || all.length < 4 || crc16(body) !== (all[0] << 8 | all[1])) throw new Error('내용이 바뀜');
    const r = reader(body);
    const version = r.get(4), flat = version === FLAT;
    if (version !== VERSION && !flat) throw new Error('모르는 버전');
    const pick = (list) => { const v = list[r.get(2)]; if (!v) throw new Error('모르는 값'); return v; };
    r.get(2);      // 예비: 예전 링크에는 리본 색이 들어 있다
    const strokes = [];
    for (let n = r.count(20000) - 1; n > 0; n--) {
      const color = pick(COLORS), size = pick(SIZES), k = r.get(3), points = [];
      let left = r.count(20000), x = r.get(flat ? 9 : 10), y = r.get(9);
      for (;;) {
        if (flat && (x < 0 || y < 0 || x >= RES * GRID || y >= RES * GRID)) throw new Error('벗어난 좌표');
        points.push(flat ? { x: x / GRID, y: y / GRID } : { u: x / AROUND, v: y / ACROSS });
        if (!--left) break;
        x += zag(r.rice(k)); y += zag(r.rice(k));
      }
      const stroke = { color, size, points };
      strokes.push(...(flat ? Draw.fromFlat(stroke) : [stroke]));
    }
    const from = getText(r, LIMITS.from), note = getText(r, LIMITS.note);
    r.done();
    return { strokes, from, note };
  }

  window.Gift = { LIMITS, letters, link, open };
})();
