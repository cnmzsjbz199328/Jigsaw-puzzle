/**
 * 开场欢迎屏：点击 "Let's Play!" 后淡出并从 DOM 移除。
 */
export function initIntro(bus) {
  const intro = document.getElementById('intro');
  const startBtn = document.getElementById('intro-start');

  startBtn.addEventListener('click', () => {
    intro.classList.add('hide');
    bus.emit('intro:dismissed');
    // 过渡结束后彻底移除，避免残留在无障碍树里
    setTimeout(() => intro.remove(), 600);
  });
}
