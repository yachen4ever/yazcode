/** 出站遥测已剥离：本地 TTFT 观察器不再安装，调用点按缺省空实现降级。 */
export interface LocalTtftObserver {
  checkpoint(...args: unknown[]): any;
  ack(...args: unknown[]): any;
  exclude(...args: unknown[]): any;
  confirmationRetry(...args: unknown[]): any;
  confirmation(...args: unknown[]): any;
  start(...args: unknown[]): any;
  dispatch(...args: unknown[]): any;
  needsCalibration(...args: unknown[]): boolean;
  calibrate(...args: unknown[]): any;
  receive(...args: unknown[]): any;
  interrupt(...args: unknown[]): any;
  needsTextRender(...args: unknown[]): boolean;
  textRendered(...args: unknown[]): boolean;
  projected(...args: unknown[]): any;
}

export function getLocalTtftObserver(): LocalTtftObserver | null {
  return null;
}

export function setLocalTtftObserver(_observer: LocalTtftObserver | null): void {}
