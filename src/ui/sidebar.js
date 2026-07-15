/**
 * 侧边栏：原图对照卡片 + 点击放大的灯箱。
 */
export function initSidebar(bus) {
  const refImg = document.getElementById('ref-img');
  const refCap = document.getElementById('ref-cap');
  const refFrame = document.getElementById('ref-frame');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');

  let imageSrc = null;

  bus.on('image:loaded', ({ dataUrl, fileName }) => {
    imageSrc = dataUrl;
    refImg.src = dataUrl;
    refImg.style.display = 'block';
    refCap.textContent = fileName;
  });

  bus.on('image:error', ({ message }) => {
    refCap.textContent = `⚠️ ${message}`;
  });

  refFrame.addEventListener('click', () => {
    if (!imageSrc) return;
    lightboxImg.src = imageSrc;
    lightbox.classList.add('show');
  });
  lightbox.addEventListener('click', () => lightbox.classList.remove('show'));
}
