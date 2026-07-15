/**
 * 秒级计时器。每一局拼图重新开始时 restart，完成时 stop。
 * @param {(seconds: number) => void} onTick 每秒回调（restart 时立即以 0 触发一次）
 */
export function createTimer(onTick) {
  let handle = null;
  let seconds = 0;

  function stop() {
    if (handle) clearInterval(handle);
    handle = null;
  }

  function restart() {
    stop();
    seconds = 0;
    onTick(0);
    handle = setInterval(() => {
      seconds += 1;
      onTick(seconds);
    }, 1000);
  }

  return {
    restart,
    stop,
    get seconds() {
      return seconds;
    },
  };
}
