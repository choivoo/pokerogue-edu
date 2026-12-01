/**
 * 협동 배틀의 입력 가로채기 자리.
 * UI(화면 관리자)와 협동 배틀 코드가 서로를 불러오면 import 순환이 생기므로, 둘 다 이 작은 파일만 본다.
 */
import type { Button } from "#enums/buttons";

export const inputFilterHolder: { filter: ((button: Button) => boolean) | null } = { filter: null };
