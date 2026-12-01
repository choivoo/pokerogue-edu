/** 업데이트 예고: 실제 로드맵(docs/1.2.0-로드맵.md 의 1.3.0 이월 목록)에서만 뽑는다. 만들지 않을 것을 약속하지 않도록 "검토 중"으로 표현한다. */
export const TEASERS: string[] = [
  "3~4인 협동 플레이",
  "친구의 게임을 구경하는 관전 모드",
  "직업 시스템과 학습 연계 스킬",
  "협동 랭킹",
  "신고와 차단 기능",
  "숙제 모드와 학급 코드",
  "친구 코드로 친구 추가",
  "끝없이 도전하는 무한 모드",
  "화면 변화를 자동으로 비교하는 시각 회귀 시험",
  "서버 모니터링",
];

/** 주차별로 돌아가며 하나를 고른다 */
export function teaserFor(week: number): string {
  return TEASERS[((week % TEASERS.length) + TEASERS.length) % TEASERS.length];
}

export const teaserLine = (week: number): string => `다음 업데이트로 검토 중인 소식: ${teaserFor(week)}!`;
