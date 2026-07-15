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
  #snapBase = null; // 虚线框内左上块的解位置锚点
  #solvedOffsets = null; // piece.id -> 相对拼板左上块的解位置偏移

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

    this.#applyCoverImage();
    this.#canvas.autogenerate({
      horizontalPiecesCount: cols,
      verticalPiecesCount: rows,
      insertsGenerator: headbreaker.generators.flipflop,
    });

    // 此刻各块还在 autogenerate 的解位置上：记录相对拼板左上块的偏移，
    // 供「连接后吸附进虚线框」换算目标坐标
    {
      const pieces = this.#canvas.puzzle.pieces;
      const minX = Math.min(...pieces.map((p) => p.centralAnchor.x));
      const minY = Math.min(...pieces.map((p) => p.centralAnchor.y));
      this.#solvedOffsets = new Map(
        pieces.map((p) => [p.id, { x: p.centralAnchor.x - minX, y: p.centralAnchor.y - minY }])
      );
      this.#snapBase = { x: layout.targetFrame.x + d / 2, y: layout.targetFrame.y + d / 2 };
    }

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

    window.__ppCanvas = this.#canvas; // 调试/自动化测试钩子
  }

  /** 测试辅助：各块当前位置与解位置信息 */
  debugPieces() {
    return this.#canvas.puzzle.pieces.map((p) => ({
      id: p.id,
      x: p.centralAnchor.x,
      y: p.centralAnchor.y,
      solvedOffset: this.#solvedOffsets.get(p.id),
      connected: p.connected,
    }));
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
        if (tray !== this.#tray) return;
        this.#snapClusters();
        tray.handleDragEnd();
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

  // ---- 图片适配与吸附 ----

  /**
   * 图片按「覆盖」方式适配拼板：短的一轴撑满、长的一轴居中裁剪。
   * 若只按高度适配，竖图缩放后铺不满拼板宽度，Konva 图案填充会平铺重复，
   * 画面里就会出现第二份图。
   */
  #applyCoverImage() {
    const board = this.#canvas.puzzleDiameter;
    const img = this.#canvas.imageMetadata.content;
    if (board.x / img.width >= board.y / img.height) {
      this.#canvas.adjustImagesToPuzzleWidth();
    } else {
      this.#canvas.adjustImagesToPuzzleHeight();
    }
    // 包一层 adjuster：把溢出拼板的那一轴回移一半，实现居中裁剪
    const base = this.#canvas._imageAdjuster;
    this.#canvas._imageAdjuster = (m0) => {
      const m = base(m0);
      return {
        content: m.content,
        scale: m.scale,
        offset: {
          x: m.offset.x + Math.max(0, m.content.width * m.scale - board.x) / 2,
          y: m.offset.y + Math.max(0, m.content.height * m.scale - board.y) / 2,
        },
      };
    };
  }

  /**
   * 把每个已连接的簇吸附到虚线框内的解位置：拼上的部分始终居中、
   * 远离托盘和画布边缘，避免移动端误触；虚线框成为真正的拼装区。
   * 判胜是相对位置校验（attachSolvedValidator），吸附不影响结果。
   */
  #snapClusters() {
    const seen = new Set();
    let moved = false;
    this.#canvas.puzzle.pieces.forEach((p) => {
      if (!p.connected || seen.has(p.id)) return;
      // 收集 p 所在的整簇
      const stack = [p];
      while (stack.length) {
        const q = stack.pop();
        if (seen.has(q.id)) continue;
        seen.add(q.id);
        q.presentConnections.forEach((c) => stack.push(c));
      }
      const off = this.#solvedOffsets.get(p.id);
      const dx = this.#snapBase.x + off.x - p.centralAnchor.x;
      const dy = this.#snapBase.y + off.y - p.centralAnchor.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        p.push(dx, dy); // push 连带整簇一起移动
        moved = true;
      }
    });
    if (moved) {
      // 吸附后相邻的簇就地合并，并检查是否已完成
      this.#canvas.puzzle.autoconnect();
      this.#canvas.puzzle.validate();
      this.#canvas.redraw();
    }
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
