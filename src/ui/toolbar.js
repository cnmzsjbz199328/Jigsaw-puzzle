import { DIFFICULTIES, DEFAULT_DIFFICULTY, parseDifficulty, DEFAULT_HINT_MODE } from '../config.js';
import { loadImageFromFile } from '../utils/image-loader.js';
import { formatTime } from '../utils/format.js';

/**
 * 工具栏：选图、难度、重开、偷看，以及计时/进度两个状态徽章。
 * 只发事件，不直接操作拼图或舞台。
 */
export function initToolbar(bus) {
  const fileInput = document.getElementById('file-input');
  const difficultySelect = document.getElementById('difficulty');
  const regenBtn = document.getElementById('regen-btn');
  const peekBtn = document.getElementById('peek-btn');
  const hintBtn = document.getElementById('hint-btn');
  const timerEl = document.getElementById('timer');
  const progressEl = document.getElementById('progress');
  const imgNameEl = document.getElementById('img-name');

  let totalPieces = 0;
  let hintOn = DEFAULT_HINT_MODE;

  // 难度选项由配置生成，HTML 里不写死
  difficultySelect.innerHTML = DIFFICULTIES.map(
    ({ value, label }) =>
      `<option value="${value}"${value === DEFAULT_DIFFICULTY ? ' selected' : ''}>${label}</option>`
  ).join('');

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const { image, dataUrl, name } = await loadImageFromFile(file);
      imgNameEl.textContent = name;
      bus.emit('image:loaded', { image, dataUrl, fileName: name });
    } catch (err) {
      imgNameEl.textContent = `⚠️ ${err.message}`;
    }
  });

  difficultySelect.addEventListener('change', () => bus.emit('difficulty:changed'));
  regenBtn.addEventListener('click', () => bus.emit('puzzle:rebuild-requested'));

  hintBtn.addEventListener('click', () => {
    hintOn = !hintOn;
    hintBtn.textContent = `💡 Hints: ${hintOn ? 'On' : 'Off'}`;
    hintBtn.classList.toggle('on', hintOn);
    hintBtn.setAttribute('aria-pressed', String(hintOn));
    bus.emit('hint:changed', hintOn);
  });

  // 按住偷看，松开恢复
  peekBtn.addEventListener('mousedown', () => bus.emit('peek:pressed'));
  peekBtn.addEventListener('touchstart', () => bus.emit('peek:pressed'));
  peekBtn.addEventListener('mouseup', () => bus.emit('peek:released'));
  peekBtn.addEventListener('mouseleave', () => bus.emit('peek:released'));
  peekBtn.addEventListener('touchend', () => bus.emit('peek:released'));

  bus.on('puzzle:created', ({ totalPieces: total }) => {
    totalPieces = total;
    progressEl.textContent = `0 / ${total}`;
    regenBtn.disabled = false;
    peekBtn.disabled = false;
    hintBtn.disabled = false;
  });
  bus.on('puzzle:progress', ({ connected, total }) => {
    progressEl.textContent = `${connected} / ${total}`;
  });
  bus.on('game:finished', () => {
    progressEl.textContent = `${totalPieces} / ${totalPieces}`;
  });
  bus.on('timer:tick', (seconds) => {
    timerEl.textContent = formatTime(seconds);
  });

  return {
    getDifficulty: () => parseDifficulty(difficultySelect.value),
  };
}
