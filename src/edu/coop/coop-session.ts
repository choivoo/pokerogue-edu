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
