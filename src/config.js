/**
 * 全局配置：难度档位、舞台尺寸与拼图引擎参数。
 * 所有"魔法数字"集中在这里，方便调整而不必翻业务代码。
 */

export const DIFFICULTIES = [
  { value: '3x3', label: 'Starter · 3×3 (9 pieces)' },
  { value: '4x3', label: 'Easy · 4×3 (12 pieces)' },
  { value: '5x4', label: 'Classic · 5×4 (20 pieces)' },
  { value: '7x5', label: 'Advanced · 7×5 (35 pieces)' },
  { value: '10x7', label: 'Hardcore · 10×7 (70 pieces)' },
];

export const DEFAULT_DIFFICULTY = '4x3';

/** 把 "4x3" 解析为 { cols: 4, rows: 3 } */
export function parseDifficulty(value) {
  const [cols, rows] = value.split('x').map(Number);
  return { cols, rows };
}

/** 舞台（毛毡桌面）尺寸策略 */
export const STAGE = {
  maxWidth: 1100,
  minWidth: 640,
  horizontalPadding: 40,
  aspectRatio: 0.62,
  resizeDebounceMs: 400,
};

/** headbreaker 拼图引擎参数 */
export const PUZZLE = {
  proximityRatio: 0.28,
  borderFill: 10,
  strokeWidth: 1.5,
  lineSoftness: 0.16,
  connectFlashColor: '#e0bd7d',
  connectFlashMs: 250,
  seamColor: 'black', // 未连接（或非提示模式）的拼图块描边
  mergedColor: 'transparent', // 提示模式下已连接拼图块：缝隙消失
};

/** 是否默认开启「提示模式」（拼对的相邻块之间缝隙自动消失） */
export const DEFAULT_HINT_MODE = true;

/**
 * 分区布局：画布被分成左侧「拼图区」和右侧固定两列的「托盘区」。
 * 拼图块尺寸由「拼板放得进拼图区 + 托盘占两列」联合反推（见 core/layout.js）。
 */
export const LAYOUT = {
  margin: 24, // 拼图区内目标框四周留白
  maxPieceSize: 150, // 块尺寸上限，避免低难度块过大
  minPieceSize: 38, // 块尺寸下限
  tabAllowance: 0.5, // 估算拼板尺寸时为边缘凸起预留的额外块数
};

/** 托盘区参数 */
export const TRAY = {
  columns: 2,
  cellRatio: 1.32, // 托盘格边长 = pieceSize × cellRatio（含锯齿间距）
  padding: 16, // 托盘内边距
  sliderWidth: 14, // 右缘滚动条宽度
  wheelStep: 0.9, // 滚轮每格滚动量（× 一个托盘格高）
  panelColor: 'rgba(51,40,75,0.10)', // 托盘背景
  frameColor: 'rgba(51,40,75,0.35)', // 目标框虚线
  sliderTrackColor: 'rgba(51,40,75,0.12)',
  sliderThumbColor: 'rgba(51,40,75,0.42)',
};

/** 触屏/鼠标交互参数 */
export const INTERACTION = {
  longPressMs: 250, // 触屏长按多久后进入拖拽
  moveCancelPx: 8, // 长按判定前手指移动超过此距离则视为滚动
  pickupScale: 1.08, // 拿起拼图块时的放大反馈
};
