/** 협동 서버와 맞춰 보는 클라이언트 버전. 같은 버전끼리만 한 방에 들어올 수 있다. */
export const COOP_VERSION = "1.0.1";

/** 협동 플레이를 켤지 (빌드할 때 VITE_COOP=1). 협동 배틀이 완성되기 전까지는 꺼 둔다. */
export function isCoopEnabled(): boolean {
  return import.meta.env.VITE_COOP === "1";
}
