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
  shuffleFactor: 0.72,
  connectFlashColor: '#e0bd7d',
  connectFlashMs: 250,
};
