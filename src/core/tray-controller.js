import Konva from 'konva';
import { TRAY, INTERACTION } from '../config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * 托盘区控制器：把未拼上的散块整齐排进右侧固定两列的托盘，
 * 支持滚轮 / 触屏划动 / 滑块三种滚动，触屏用「长按拿起」化解拖拽与滚动的手势冲突。
 *
 * 与 headbreaker 的协作：
 *   - 托盘块 group.draggable(false)，靠本控制器的长按逻辑临时开启并 startDrag；
 *   - 自由块（已拖入拼图区或已连接）group.draggable(true)，由引擎直接拖拽；
 *   - 每次 dragend 后重算「谁还在托盘」并重新紧凑排列。
 */
export class TrayController {
  #canvas;
  #layer;
  #stage;
  #container;
  #layout;

  #allPieces = [];
  #trayPieces = [];
  #scroll = 0;
  #maxScroll = 0;

  #track = null;
  #thumb = null;
  #draggingThumb = false;

  // 触屏手势状态
  #pointerStart = null; // { x, y, piece, group }
  #longPressTimer = null;
  #touchMode = 'none'; // 'none' | 'pending' | 'scroll' | 'drag'
  #lastPanY = 0;

  #boundMove;
  #boundEnd;
  #boundWheel;

  /**
   * @param {{ canvas:object, layer:object, layout:object }} deps
   */
  constructor({ canvas, layer, layout }) {
    this.#canvas = canvas;
    this.#layer = layer;
    this.#stage = layer.getStage();
    this.#container = this.#stage.container();
    this.#layout = layout;
  }

  /** 开新一局：接管全部拼图块，建滑块，绑事件，铺排托盘 */
  reset(pieces) {
    this.#allPieces = [...pieces];
    // 随机顺序，避免散块以拼好的阅读顺序摆放
    this.#trayPieces = shuffle([...pieces]);
    this.#scroll = 0;

    this.#buildSlider();
    this.#bindPieceHandlers();
    this.#bindContainerHandlers();

    this.#allPieces.forEach((p) => this.#group(p).draggable(false));
    this.pack();
  }

  /** 重新计算滚动范围、铺排托盘块、刷新滑块 */
  pack() {
    const rows = Math.ceil(this.#trayPieces.length / this.#layout.trayColumns);
    const contentH = rows * this.#layout.cellSize;
    const viewportH = this.#layout.trayRegion.h - TRAY.padding * 2;
    this.#maxScroll = Math.max(0, contentH - viewportH);
    this.#scroll = clamp(this.#scroll, 0, this.#maxScroll);

    this.#layoutTrayPieces();
    this.#updateSlider();
    this.#canvas.redraw();
  }

  /** dragend 后由 PuzzleController 调用：重算托盘成员并重排 */
  handleDragEnd() {
    this.#trayPieces = this.#trayPieces.filter(
      (p) => !p.connected && this.#centerX(p) >= this.#layout.trayRegion.x
    );
    // 已离开托盘的块恢复为「直接可拖」，仍在托盘的保持长按门控
    this.#allPieces.forEach((p) => {
      const inTray = this.#trayPieces.includes(p);
      this.#group(p).draggable(!inTray);
    });
    this.pack();
  }

  destroy() {
    this.#clearLongPress();
    this.#container.removeEventListener('touchmove', this.#boundMove);
    this.#container.removeEventListener('touchend', this.#boundEnd);
    this.#container.removeEventListener('touchcancel', this.#boundEnd);
    this.#container.removeEventListener('wheel', this.#boundWheel);
  }

  // ---- 内部：铺排 ----

  #layoutTrayPieces() {
    const { trayRegion, cellSize, trayColumns } = this.#layout;
    const innerLeft = trayRegion.x + TRAY.padding;
    const innerTop = trayRegion.y + TRAY.padding;
    this.#trayPieces.forEach((piece, i) => {
      const col = i % trayColumns;
      const row = Math.floor(i / trayColumns);
      const x = innerLeft + cellSize * (col + 0.5);
      const y = innerTop + cellSize * (row + 0.5) - this.#scroll;
      const { x: cx, y: cy } = piece.centralAnchor;
      piece.translate(x - cx, y - cy); // 触发 group 视觉移动，但不 autoconnect
    });
  }

  // ---- 内部：滚动 ----

  scrollBy(delta) {
    this.#scroll = clamp(this.#scroll + delta, 0, this.#maxScroll);
    this.#layoutTrayPieces();
    this.#updateSlider();
    this.#canvas.redraw();
  }

  // ---- 内部：滑块（Konva 画在托盘右缘，坐标与拼图块一致） ----

  #buildSlider() {
    const { trayRegion } = this.#layout;
    const x = trayRegion.x + trayRegion.w - TRAY.sliderWidth + 3;
    const trackY = trayRegion.y + TRAY.padding;
    const trackH = trayRegion.h - TRAY.padding * 2;

    if (!this.#track) {
      this.#track = new Konva.Rect({
        x, y: trackY, width: TRAY.sliderWidth - 6, height: trackH,
        cornerRadius: (TRAY.sliderWidth - 6) / 2, fill: TRAY.sliderTrackColor, listening: false,
      });
      this.#thumb = new Konva.Rect({
        x, width: TRAY.sliderWidth - 6, cornerRadius: (TRAY.sliderWidth - 6) / 2,
        fill: TRAY.sliderThumbColor, draggable: true,
        dragBoundFunc: (pos) => {
          // 只许纵向拖，且夹在轨道范围内
          const ty = this.#layout.trayRegion.y + TRAY.padding;
          const th = this.#layout.trayRegion.h - TRAY.padding * 2;
          return { x, y: clamp(pos.y, ty, ty + th - this.#thumb.height()) };
        },
      });
      this.#thumb.on('dragstart', () => { this.#draggingThumb = true; });
      this.#thumb.on('dragmove', () => this.#scrollFromThumb());
      this.#thumb.on('dragend', () => { this.#draggingThumb = false; });
      this.#layer.add(this.#track);
      this.#layer.add(this.#thumb);
    } else {
      this.#track.setAttrs({ x, y: trackY, height: trackH });
      this.#thumb.x(x);
    }
  }

  #updateSlider() {
    if (!this.#thumb) return;
    const trackY = this.#layout.trayRegion.y + TRAY.padding;
    const trackH = this.#layout.trayRegion.h - TRAY.padding * 2;
    const visible = this.#maxScroll > 0;
    this.#track.visible(visible);
    this.#thumb.visible(visible);
    if (!visible) return;

    const contentH = trackH + this.#maxScroll;
    const thumbH = Math.max(28, (trackH * trackH) / contentH);
    const frac = this.#scroll / this.#maxScroll;
    this.#thumb.height(thumbH);
    if (!this.#draggingThumb) {
      this.#thumb.y(trackY + (trackH - thumbH) * frac);
    }
    this.#track.moveToTop();
    this.#thumb.moveToTop();
  }

  #scrollFromThumb() {
    const trackY = this.#layout.trayRegion.y + TRAY.padding;
    const trackH = this.#layout.trayRegion.h - TRAY.padding * 2;
    const thumbH = this.#thumb.height();
    const frac = clamp((this.#thumb.y() - trackY) / (trackH - thumbH), 0, 1);
    this.#scroll = frac * this.#maxScroll;
    this.#layoutTrayPieces();
    this.#canvas.redraw();
  }

  // ---- 内部：长按拿起 / 触屏滚动 ----

  #bindContainerHandlers() {
    if (this.#boundWheel) return; // 只绑一次
    this.#boundMove = (e) => this.#onTouchMove(e);
    this.#boundEnd = () => this.#onTouchEnd();
    this.#boundWheel = (e) => this.#onWheel(e);
    this.#container.addEventListener('touchmove', this.#boundMove, { passive: false });
    this.#container.addEventListener('touchend', this.#boundEnd);
    this.#container.addEventListener('touchcancel', this.#boundEnd);
    this.#container.addEventListener('wheel', this.#boundWheel, { passive: false });
  }

  #bindPieceHandlers() {
    this.#allPieces.forEach((piece) => {
      const group = this.#group(piece);
      // 鼠标：托盘块按下即拿起（桌面用滚轮滚动，无冲突）
      group.on('mousedown.tray', () => {
        if (this.#isTray(piece)) this.#arm(piece, group);
      });
      // 触屏：按下先计时，长按到点才拿起，其间划动则滚动
      group.on('touchstart.tray', (e) => {
        if (!this.#isTray(piece)) return;
        const t = e.evt.touches[0];
        this.#pointerStart = { x: t.clientX, y: t.clientY, piece, group };
        this.#touchMode = 'pending';
        this.#clearLongPress();
        this.#longPressTimer = setTimeout(() => {
          this.#longPressTimer = null;
          this.#touchMode = 'drag';
          this.#arm(piece, group);
        }, INTERACTION.longPressMs);
      });
      group.on('dragend.tray', () => this.#disarm(group));
    });
  }

  #onTouchMove(e) {
    if (!this.#pointerStart) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - this.#pointerStart.x;
    const dy = t.clientY - this.#pointerStart.y;

    if (this.#touchMode === 'pending') {
      if (Math.hypot(dx, dy) > INTERACTION.moveCancelPx) {
        this.#clearLongPress();
        this.#touchMode = 'scroll';
        this.#lastPanY = t.clientY;
      }
    }
    if (this.#touchMode === 'scroll') {
      e.preventDefault();
      this.scrollBy(-(t.clientY - this.#lastPanY));
      this.#lastPanY = t.clientY;
    }
    // 'drag' 模式拖拽交给 Konva，但要阻止浏览器把手势拿去滚页面
    if (this.#touchMode === 'drag') e.preventDefault();
  }

  #onTouchEnd() {
    this.#clearLongPress();
    this.#pointerStart = null;
    if (this.#touchMode !== 'drag') this.#touchMode = 'none';
  }

  #onWheel(e) {
    if (this.#maxScroll <= 0) return;
    // 只有指针在托盘一侧时才拦截滚轮，避免妨碍页面滚动
    if (e.offsetX < this.#layout.trayRegion.x) return;
    e.preventDefault();
    this.scrollBy(Math.sign(e.deltaY) * this.#layout.cellSize * TRAY.wheelStep);
  }

  #arm(piece, group) {
    group.draggable(true);
    group.moveToTop();
    group.scale({ x: INTERACTION.pickupScale, y: INTERACTION.pickupScale });
    const shape = this.#canvas.getFigure(piece).shape;
    shape.shadowColor('rgba(0,0,0,0.35)');
    shape.shadowBlur(12);
    shape.shadowOffset({ x: 0, y: 4 });
    group.startDrag();
    this.#canvas.redraw();
  }

  #disarm(group) {
    this.#clearLongPress();
    this.#touchMode = 'none';
    group.scale({ x: 1, y: 1 });
    group.getChildren().forEach((c) => {
      if (c.shadowBlur) { c.shadowBlur(0); c.shadowOpacity(0); }
    });
    // 是否留在托盘由 handleDragEnd 决定，这里只清视觉
  }

  #clearLongPress() {
    if (this.#longPressTimer) {
      clearTimeout(this.#longPressTimer);
      this.#longPressTimer = null;
    }
  }

  // ---- 小工具 ----

  #isTray(piece) {
    return this.#trayPieces.includes(piece);
  }
  #group(piece) {
    return this.#canvas.getFigure(piece).group;
  }
  #centerX(piece) {
    return piece.centralAnchor.x;
  }
}

/** Fisher–Yates 洗牌（原地） */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
