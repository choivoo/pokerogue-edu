/**
 * 데이터 백업·복구 (#98): 이 기기에 저장된 학습 설정과 기록을 파일(JSON)로 내보내고 다시 불러온다.
 * 이름·학교 같은 개인정보가 파일에 들어 있으므로 파일은 본인이 보관하고, 저장소에 올리지 않는다.
 */
import { DEFAULT_PROFILE, type LearnerProfile, validateProfile } from "#app/edu/profile";
import { type AllStats, emptyAllStats } from "#app/edu/stats";

export const BACKUP_FORMAT = "pkr-edu-backup";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  profile: LearnerProfile | null;
  stats: AllStats;
}

export function makeBackup(profile: LearnerProfile | null, stats: AllStats, now = Date.now()): string {
  const file: BackupFile = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now, profile, stats };
  return JSON.stringify(file);
}

export type RestoreResult =
  | { ok: true; profile: LearnerProfile | null; stats: AllStats }
  | { ok: false; error: string };

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** 파일 내용을 검사해서 복구할 데이터를 만든다. 형식이 맞지 않으면 아무것도 바꾸지 않는다. */
export function parseBackup(text: string): RestoreResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "백업 파일이 아니에요." };
  }
  const f = raw as Partial<BackupFile> | null;
  if (!f || f.format !== BACKUP_FORMAT) {
    return { ok: false, error: "백업 파일이 아니에요." };
  }
  if (typeof f.version !== "number" || f.version > BACKUP_VERSION) {
    return { ok: false, error: "더 새로운 버전의 백업이에요. 게임을 업데이트해 주세요." };
  }
  let profile: LearnerProfile | null = null;
  if (f.profile) {
    const merged = { ...DEFAULT_PROFILE, ...f.profile } as LearnerProfile;
    if (Object.keys(validateProfile(merged)).length > 0) {
      return { ok: false, error: "백업의 학습 설정이 올바르지 않아요." };
    }
    profile = merged;
  }
  const stats = emptyAllStats();
  for (const subject of Object.keys(stats) as (keyof AllStats)[]) {
    const s = f.stats?.[subject];
    if (s) {
      stats[subject] = {
        points: num(s.points),
        solved: num(s.solved),
        perfect: num(s.perfect),
        bestWave: num(s.bestWave),
        bestStreak: num(s.bestStreak),
        updatedAt: num(s.updatedAt),
      };
    }
  }
  return { ok: true, profile, stats };
}
