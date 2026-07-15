import { STAGE } from '../config.js';
import { formatTime } from '../utils/format.js';

const CONFETTI_COLORS = ['#ff6b9d', '#ffd93d', '#4ecdc4', '#4d96ff', '#9b5de5'];
const CONFETTI_COUNT = 90;

/**
 * 舞台：空状态、完成横幅 + 彩纸屑、"偷看原图"覆盖层，
 * 并负责根据容器宽度计算拼图画布尺寸。
 */
export function initStage(bus) {
  const wrap = document.getElementById('stage-wrap');
  const emptyState = document.getElementById('empty-state');
  const solvedBanner = document.getElementById('solved-banner');
  const solvedTime = document.getElementById('solved-time');

  let imageSrc = null;
  let peekEl = null;

  bus.on('image:loaded', ({ dataUrl }) => {
    imageSrc = dataUrl;
    emptyState.style.display = 'none';
  });

  bus.on('puzzle:created', () => {
    solvedBanner.classList.remove('show');
    clearConfetti();
  });

  bus.on('game:finished', ({ seconds }) => {
    solvedTime.textContent = formatTime(seconds);
    solvedBanner.classList.add('show');
    dropConfetti();
  });

  bus.on('peek:pressed', showPeekOverlay);
  bus.on('peek:released', hidePeekOverlay);

  function showPeekOverlay() {
    if (!imageSrc || peekEl) return;
    peekEl = document.createElement('div');
    peekEl.style.position = 'absolute';
    peekEl.style.inset = '14px';
    peekEl.style.borderRadius = '10px';
    peekEl.style.background = `url(${imageSrc}) center/contain no-repeat`;
    peekEl.style.opacity = '0.92';
    peekEl.style.zIndex = '4';
    wrap.appendChild(peekEl);
  }

  function hidePeekOverlay() {
    if (peekEl) {
      peekEl.remove();
      peekEl = null;
    }
  }

  function dropConfetti() {
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      piece.style.animationDuration = `${2 + Math.random() * 2.5}s`;
      piece.style.animationDelay = `${Math.random() * 0.8}s`;
      wrap.appendChild(piece);
    }
    setTimeout(clearConfetti, 6000);
  }

  function clearConfetti() {
    wrap.querySelectorAll('.confetti-piece').forEach((el) => el.remove());
  }

  /** 拼图画布的目标尺寸（跟随容器宽度，留出散块空间） */
  function getStageBounds() {
    const available = Math.min(wrap.clientWidth - STAGE.horizontalPadding, STAGE.maxWidth);
    const width = Math.max(available, STAGE.minWidth);
    const height = Math.round(width * STAGE.aspectRatio);
    return { width, height };
  }

  return { getStageBounds };
}
