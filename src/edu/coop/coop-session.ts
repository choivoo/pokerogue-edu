/**
 * 지금 하고 있는 협동 게임. 방이 정해져 있으면 문제 관문과 보상이 협동 규칙으로 진행된다.
 * 싱글플레이에서는 항상 비어 있다.
 */
export const coopSession: { room: string | null } = { room: null };

export function isCoopActive(): boolean {
  return coopSession.room !== null;
}

export function startCoopSession(room: string): void {
  coopSession.room = room;
}

export function endCoopSession(): void {
  coopSession.room = null;
}

/**
 * 대기실에서 게임을 시작한 뒤, 새 판을 만들 때 쓰는 요청.
 * 타이틀의 "협동 플레이"가 채우고, 스타팅 선택 단계가 읽어서 협동 방식으로 판을 시작한다.
 */
export const coopRunRequest: { room: string | null } = { room: null };

export function requestCoopRun(room: string): void {
  coopRunRequest.room = room;
}

export function clearCoopRunRequest(): void {
  coopRunRequest.room = null;
}
