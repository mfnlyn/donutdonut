// 선물에 담는 글자 다루기
(function () {
  'use strict';
  const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;
  /** 눈에 보이는 글자 단위로 나눈다 (이모지 하나는 한 글자) */
  const letters = (text) => segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);

  window.Gift = { letters };
})();
