/**
 * 포토 모드 (#193): 지금 게임 화면(캔버스)을 그림 파일로 저장한다. 화면 위에 뜬 안내 창은 찍히지 않는다.
 * Phaser 의 `renderer.snapshot` 을 써서 WebGL 화면도 올바르게 찍는다.
 */
import { globalScene } from "#app/global-scene";

type SnapshotFn = (cb: (img: HTMLImageElement | { src: string }) => void, type?: string, quality?: number) => void;

export function photoFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `pokerogue-edu-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.png`;
}

/** 저장을 시작했으면 true. 게임 화면이 없으면 false */
export function takePhoto(
  opts: { snapshot?: SnapshotFn; download?: (url: string, name: string) => void; now?: Date } = {},
): Promise<boolean> {
  return new Promise(resolve => {
    const snapshot =
      opts.snapshot
      ?? ((
        globalScene as unknown as { game?: { renderer?: { snapshot?: SnapshotFn } } } | undefined
      )?.game?.renderer?.snapshot?.bind((globalScene as unknown as { game: { renderer: object } }).game.renderer) as
        | SnapshotFn
        | undefined);
    if (!snapshot) {
      resolve(false);
      return;
    }
    const download =
      opts.download
      ?? ((url, name) => {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
    try {
      snapshot(img => {
        const src = (img as { src?: string }).src;
        if (!src) {
          resolve(false);
          return;
        }
        download(src, photoFileName(opts.now));
        resolve(true);
      }, "image/png");
    } catch {
      resolve(false);
    }
  });
}
