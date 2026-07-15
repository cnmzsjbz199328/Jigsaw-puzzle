import headbreaker from 'headbreaker';
import { PUZZLE } from '../config.js';

/**
 * headbreaker 引擎的封装层。
 * 对外只暴露 build()，内部把引擎回调翻译成总线事件，
 * UI 层不需要知道 headbreaker 的存在。
 */
export class PuzzleController {
  #containerId;
  #bus;
  #canvas = null;
  #connected = 0;
  #total = 0;
  #solved = false;

  /**
   * @param {{ containerId: string, bus: ReturnType<import('./event-bus.js').createEventBus> }} deps
   */
  constructor({ containerId, bus }) {
    this.#containerId = containerId;
    this.#bus = bus;
  }

  /**
   * 生成一局新拼图（旧的会被整体丢弃重建）。
   * @param {{ image: HTMLImageElement, cols: number, rows: number, width: number, height: number }} options
   */
  build({ image, cols, rows, width, height }) {
    const host = document.getElementById(this.#containerId);
    host.innerHTML = '';
    this.#connected = 0;
    this.#solved = false;

    // 打散后是一个 cols×rows 的散块网格：块间留 3×proximity 的间距，
    // 四周各留半块余量给锯齿。反推出恰好铺满画布、互不重叠的块尺寸。
    const padRatio = 3 * PUZZLE.proximityRatio;
    const pieceSize = Math.floor(Math.min(
      width / (cols + 1 + padRatio * (cols - 1)),
      height / (rows + 1 + padRatio * (rows - 1))
    ));

    this.#canvas = new headbreaker.Canvas(this.#containerId, {
      width,
      height,
      pieceSize,
      proximity: Math.round(pieceSize * PUZZLE.proximityRatio),
      borderFill: PUZZLE.borderFill,
      strokeWidth: PUZZLE.strokeWidth,
      lineSoftness: PUZZLE.lineSoftness,
      image,
      // npm 引入没有全局 window.headbreaker，必须显式指定渲染器
      painter: new headbreaker.painters.Konva(),
      outline: new headbreaker.outline.Rounded(),
      maxPiecesCount: { x: cols, y: rows },
    });

    this.#canvas.adjustImagesToPuzzleHeight();
    // 不传块数的话 autogenerate 默认切 5×5，难度必须显式传入
    this.#canvas.autogenerate({
      horizontalPiecesCount: cols,
      verticalPiecesCount: rows,
      insertsGenerator: headbreaker.generators.flipflop,
    });
    // shuffleGrid：散块摆成带间距的网格并随机置换，互不重叠
    this.#canvas.shuffleGrid(PUZZLE.shuffleFactor);
    this.#canvas.draw();

    this.#total = this.#canvas.puzzle.pieces.length;

    this.#canvas.onConnect((_piece, figure, _target, targetFigure) => {
      this.#flashConnection(figure, targetFigure);
      this.#connected += 1;
      this.#bus.emit('puzzle:progress', {
        connected: Math.min(this.#connected, this.#total),
        total: this.#total,
      });
    });

    this.#canvas.attachSolvedValidator();
    this.#canvas.onValid(() => {
      if (this.#solved) return;
      this.#solved = true;
      this.#bus.emit('puzzle:solved');
    });

    this.#bus.emit('puzzle:created', { totalPieces: this.#total });
  }

  /** 吸附成功时给两块拼图描一圈黄铜色高光，短暂后恢复 */
  #flashConnection(figure, targetFigure) {
    figure.shape.stroke(PUZZLE.connectFlashColor);
    targetFigure.shape.stroke(PUZZLE.connectFlashColor);
    this.#canvas.redraw();
    setTimeout(() => {
      figure.shape.stroke('black');
      targetFigure.shape.stroke('black');
      this.#canvas.redraw();
    }, PUZZLE.connectFlashMs);
  }
}
