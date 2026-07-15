import headbreaker from 'headbreaker';
import Konva from 'konva';
import { PUZZLE, LAYOUT, TRAY, DEFAULT_HINT_MODE } from '../config.js';
import { computeLayout } from './layout.js';
import { TrayController } from './tray-controller.js';

/**
 * headbreaker 引擎的封装层。对外只暴露 build() 与 setHintMode()，
 * 内部把引擎回调翻译成总线事件，并负责：
 *   - 分区布局（左拼图区 + 右两列托盘），托盘交互委托给 TrayController；
 *   - 提示模式：拼对的相邻块之间缝隙自动消失（描边转透明）。
 */
export class PuzzleController {
  #containerId;
  #bus;
  #canvas = null;
  #tray = null;
  #layer = null;
  #hintMode = DEFAULT_HINT_MODE;

  constructor({ containerId, bus }) {
    this.#containerId = containerId;
    this.#bus = bus;
  }

  /** 切换提示模式，并立即重刷所有拼图块描边 */
  setHintMode(on) {
    this.#hintMode = on;
    if (this.#canvas) {
      this.#canvas.puzzle.pieces.forEach((p) => this.#applyStroke(p));
      this.#canvas.redraw();
    }
  }

  /**
   * 生成一局新拼图（旧的整体丢弃重建）。
   * @param {{ image: HTMLImageElement, cols: number, rows: number, width: number, height: number }} options
   */
  build({ image, cols, rows, width, height }) {
    if (this.#tray) this.#tray.destroy();
    // 若重建发生在拖拽进行中（如旋转屏幕），先终止拖拽再销毁旧 stage，
    // 避免悬空的拖拽状态把新画布搞乱
    if (Konva.DD && Konva.DD.node) Konva.DD.node.stopDrag();
    if (this.#layer) {
      this.#layer.getStage().destroy();
      this.#layer = null;
    }
    document.getElementById(this.#containerId).innerHTML = '';

    const layout = computeLayout({ width, height, cols, rows }, { LAYOUT, TRAY });
    const d = layout.pieceSize;

    this.#canvas = new headbreaker.Canvas(this.#containerId, {
      width,
      height,
      pieceSize: d,
      proximity: Math.round(d * PUZZLE.proximityRatio),
      borderFill: PUZZLE.borderFill,
      strokeWidth: PUZZLE.strokeWidth,
      lineSoftness: PUZZLE.lineSoftness,
      image,
      fixed: true, // 舞台本身不可拖拽——否则触摸未 arm 的托盘块会拖动整个图层
      preventOffstageDrag: true, // 防止拼图块被拖出画布丢失
      painter: new headbreaker.painters.Konva(),
      outline: new headbreaker.outline.Rounded(),
      maxPiecesCount: { x: cols, y: rows },
    });

    this.#canvas.adjustImagesToPuzzleHeight();
    this.#canvas.autogenerate({
      horizontalPiecesCount: cols,
      verticalPiecesCount: rows,
      insertsGenerator: headbreaker.generators.flipflop,
    });

    this.#layer = this.#canvas.puzzle.pieces[0]
      ? this.#canvas.getFigure(this.#canvas.puzzle.pieces[0]).group.getLayer()
      : this.#canvas['__konvaLayer__'];

    this.#drawRegions(layout);

    // 托盘接管全部散块（内部会把它们排进右侧两列并刷新一次）
    this.#tray = new TrayController({ canvas: this.#canvas, layer: this.#layer, layout });
    this.#tray.reset(this.#canvas.puzzle.pieces);

    this.#canvas.puzzle.pieces.forEach((p) => this.#applyStroke(p));
    this.#canvas.draw();

    this.#wireEvents();
    this.#emitProgress();
    this.#bus.emit('puzzle:created', { totalPieces: this.#canvas.puzzle.pieces.length });
  }

  // ---- 事件接线 ----

  #wireEvents() {
    this.#canvas.onConnect((piece, figure, target, targetFigure) => {
      if (this.#hintMode) this.#flashConnection(piece, figure, target, targetFigure);
      this.#emitProgress();
    });
    this.#canvas.onDisconnect((piece, _f, target) => {
      this.#applyStroke(piece);
      this.#applyStroke(target);
      this.#canvas.redraw();
      this.#emitProgress();
    });
    // 拖拽结束后由托盘重算「谁还在托盘」并重排（事件冒泡到 layer）。
    // 必须推迟到 dragend 派发完成之后：dragend 处理中同步对刚放下的块调
    // draggable(false) 会让 Konva 再次 stopDrag → 再发 dragend，无限递归栈溢出
    this.#layer.on('dragend', () => {
      const tray = this.#tray;
      setTimeout(() => {
        if (tray === this.#tray) tray.handleDragEnd();
      }, 0);
    });

    this.#canvas.attachSolvedValidator();
    this.#canvas.onValid(() => this.#bus.emit('puzzle:solved'));
  }

  #emitProgress() {
    const pieces = this.#canvas.puzzle.pieces;
    const connected = pieces.filter((p) => p.connected).length;
    this.#bus.emit('puzzle:progress', { connected, total: pieces.length });
  }

  // ---- 提示模式：缝隙显隐 ----

  /** 按「模式 + 是否已连接」决定单块描边颜色 */
  #applyStroke(piece) {
    const merged = this.#hintMode && piece.connected;
    this.#canvas.getFigure(piece).shape.stroke(merged ? PUZZLE.mergedColor : PUZZLE.seamColor);
  }

  /** 吸附瞬间高亮，短暂后按当前状态收敛（连接后缝隙消失） */
  #flashConnection(piece, figure, target, targetFigure) {
    figure.shape.stroke(PUZZLE.connectFlashColor);
    targetFigure.shape.stroke(PUZZLE.connectFlashColor);
    this.#canvas.redraw();
    setTimeout(() => {
      this.#applyStroke(piece);
      this.#applyStroke(target);
      this.#canvas.redraw();
    }, PUZZLE.connectFlashMs);
  }

  // ---- 分区背景（目标框 + 托盘底板，画在拼图块下方） ----

  #drawRegions(layout) {
    const panel = new Konva.Rect({
      x: layout.trayRegion.x,
      y: layout.trayRegion.y,
      width: layout.trayRegion.w,
      height: layout.trayRegion.h,
      fill: TRAY.panelColor,
      listening: false,
    });
    const frame = new Konva.Rect({
      x: layout.targetFrame.x,
      y: layout.targetFrame.y,
      width: layout.targetFrame.w,
      height: layout.targetFrame.h,
      stroke: TRAY.frameColor,
      strokeWidth: 2,
      dash: [10, 8],
      cornerRadius: 6,
      listening: false,
    });
    this.#layer.add(panel);
    this.#layer.add(frame);
    panel.moveToBottom();
    frame.moveToBottom();
  }
}
