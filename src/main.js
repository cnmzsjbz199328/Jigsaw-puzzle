import './styles/tokens.css';
import './styles/layout.css';
import './styles/toolbar.css';
import './styles/stage.css';
import './styles/sidebar.css';
import './styles/lightbox.css';
import './styles/intro.css';

import { STAGE } from './config.js';
import { createEventBus } from './core/event-bus.js';
import { createTimer } from './core/timer.js';
import { PuzzleController } from './core/puzzle.js';
import { initIntro } from './ui/intro.js';
import { initToolbar } from './ui/toolbar.js';
import { initStage } from './ui/stage.js';
import { initSidebar } from './ui/sidebar.js';

/**
 * 入口：组装各模块并编排游戏流程。
 * 模块间不互相引用，全部通过事件总线通信（事件清单见 core/event-bus.js）。
 */
const bus = createEventBus();
const state = { image: null };

initIntro(bus);
initSidebar(bus);
const toolbar = initToolbar(bus);
const stage = initStage(bus);

const puzzle = new PuzzleController({ containerId: 'puzzle-canvas', bus });
const timer = createTimer((seconds) => bus.emit('timer:tick', seconds));

bus.on('image:loaded', ({ image }) => {
  state.image = image;
  rebuild();
});
bus.on('puzzle:rebuild-requested', rebuild);
bus.on('difficulty:changed', () => {
  if (state.image) rebuild();
});
bus.on('puzzle:solved', () => {
  timer.stop();
  bus.emit('game:finished', { seconds: timer.seconds });
});
bus.on('hint:changed', (on) => puzzle.setHintMode(on));

function rebuild() {
  if (!state.image) return;
  const { cols, rows } = toolbar.getDifficulty();
  const { width, height } = stage.getStageBounds();
  puzzle.build({ image: state.image, cols, rows, width, height });
  timer.restart();
}

// 窗口尺寸变化后重建拼图（防抖；会丢弃当前进度，与原版行为一致）
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.image) rebuild();
  }, STAGE.resizeDebounceMs);
});
