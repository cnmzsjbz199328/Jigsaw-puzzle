/**
 * 极简发布/订阅事件总线。
 * 模块之间只通过事件通信，互不持有引用，从而保持解耦。
 *
 * 事件一览（约定）：
 *   image:loaded            { image, dataUrl, fileName }  图片读取并解码完成
 *   image:error             { message }                   图片读取失败
 *   difficulty:changed      -                             难度选择变化
 *   puzzle:rebuild-requested -                            用户点击"重新打散"
 *   puzzle:created          { totalPieces }               新一局拼图已生成
 *   puzzle:progress         { connected, total }          成功吸附一块
 *   puzzle:solved           -                             引擎判定拼图完成
 *   game:finished           { seconds }                   一局结束（含用时）
 *   timer:tick              seconds                       计时器每秒触发
 *   peek:pressed / peek:released                          按住/松开"偷看原图"
 */
export function createEventBus() {
  const listeners = new Map();

  return {
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return () => this.off(event, handler);
    },

    off(event, handler) {
      listeners.get(event)?.delete(handler);
    },

    emit(event, payload) {
      listeners.get(event)?.forEach((handler) => handler(payload));
    },
  };
}
