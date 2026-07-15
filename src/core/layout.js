/**
 * 纯几何计算：把画布分成左「拼图区」+ 右「托盘区」，并推导拼图块尺寸。
 * 不依赖 headbreaker / DOM，可单独进行单元测试。
 *
 * 尺寸反推思路：
 *   - 托盘固定 columns 列，宽度 = columns × cellSize + 内边距 + 滚动条，
 *     而 cellSize = pieceSize × cellRatio，所以托盘宽度正比于块尺寸。
 *   - 拼板（cols×rows 块）需放进「画布宽 − 托盘宽」的拼图区，且高度放得下。
 *   两个约束都写成「块尺寸 d 的线性不等式」，取满足二者的最大 d（再夹到上下限）。
 */

/**
 * @param {{ width:number, height:number, cols:number, rows:number }} dims
 * @param {{ LAYOUT:object, TRAY:object }} cfg
 */
export function computeLayout({ width, height, cols, rows }, { LAYOUT, TRAY }) {
  const trayFixed = TRAY.padding * 2 + TRAY.sliderWidth; // 托盘中与块尺寸无关的固定宽度
  const trayPerPiece = TRAY.columns * TRAY.cellRatio; // 托盘宽度里正比于 d 的系数

  // 宽度约束： (cols+tab)·d + 2·margin + trayPerPiece·d + trayFixed ≤ width
  const widthFit = (width - 2 * LAYOUT.margin - trayFixed) / (cols + LAYOUT.tabAllowance + trayPerPiece);
  // 高度约束： (rows+tab)·d + 2·margin ≤ height
  const heightFit = (height - 2 * LAYOUT.margin) / (rows + LAYOUT.tabAllowance);

  let pieceSize = Math.floor(Math.min(widthFit, heightFit, LAYOUT.maxPieceSize));
  pieceSize = Math.max(pieceSize, LAYOUT.minPieceSize);

  const cellSize = pieceSize * TRAY.cellRatio;
  const trayWidth = TRAY.columns * cellSize + trayFixed;

  const trayRegion = { x: width - trayWidth, y: 0, w: trayWidth, h: height };
  const puzzleRegion = { x: 0, y: 0, w: width - trayWidth, h: height };

  const frameW = cols * pieceSize;
  const frameH = rows * pieceSize;
  const targetFrame = {
    x: puzzleRegion.x + (puzzleRegion.w - frameW) / 2,
    y: (height - frameH) / 2,
    w: frameW,
    h: frameH,
  };

  return { pieceSize, cellSize, puzzleRegion, trayRegion, targetFrame, trayColumns: TRAY.columns };
}
