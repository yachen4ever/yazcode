/** 出站遥测已剥离：本地 TTFT 观察器不再安装，调用点按缺省空实现降级。 */
export interface LocalTtftObserver {
  checkpoint(...args: unknown[]): void;
  ack(...args: unknown[]): void;
  exclude(...args: unknown[]): void;
  confirmationRetry(...args: unknown[]): void;
}

export function getLocalTtftObserver(): LocalTtftObserver | null {
  return null;
}

export function setLocalTtftObserver(_observer: LocalTtftObserver | null): void {}
