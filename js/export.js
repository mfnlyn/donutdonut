// PNG 만들기, 저장, 공유
(function () {
  'use strict';
  const SIZE = 1080;

  function toFile(sprite) {
    const canvas = Donut.makeCanvas(SIZE, SIZE);
    Donut.present(canvas.getContext('2d'), Kitchen.photo(sprite), SIZE, SIZE);
    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    return new Promise((resolve, reject) => canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], `donut-${stamp}.png`, { type: 'image/png' }));
      else reject(new Error('PNG를 만들지 못했어요'));
    }, 'image/png'));
  }

  function download(file) {
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function save(sprite) {
    download(await toFile(sprite));
    return 'saved';
  }

  /** 'shared' | 'cancelled' | 'fallback'(공유 대신 저장함) */
  async function share(sprite) {
    const file = await toFile(sprite), data = { files: [file] };
    if (navigator.share && navigator.canShare && navigator.canShare(data)) {
      try {
        await navigator.share(data);
        return 'shared';
      } catch (err) {
        if (err.name === 'AbortError') return 'cancelled';
      }
    }
    download(file);
    return 'fallback';
  }

  window.Export = { save, share };
})();
