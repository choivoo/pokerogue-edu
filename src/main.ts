import "#app/polyfills"; // All polyfills MUST be loaded first for side effects
import "#init/init-manifest"; // initializes the manifest, must be done *before* i18n is initialized due to being used for caching
import "#app/i18n"; // Initializes i18n on import

import { loggedInUser } from "#app/account";
import { applyA11y, loadA11y } from "#app/edu/care/a11y-store";
import { startRestTimer } from "#app/edu/care/rest-timer";
import { maybeShowDiagnostics } from "#app/edu/diagnose";
import { startEventClient } from "#app/edu/event/client";
import { installErrorCollector } from "#app/edu/infra/errors";
import { isEnabled } from "#app/edu/infra/flags";
import { runMigrations } from "#app/edu/infra/migrate";
import { startPresence } from "#app/edu/server/presence";
import { installSharedPc } from "#app/edu/tools/misc";
import { globalScene } from "#app/global-scene";
import { enableTouchControlsOnQuadrupleTap, isMobile, preventDoubleTapZoom } from "#app/touch-controls";
import { isBeta, isDev } from "#constants/app-constants";
import { PokeballType } from "#enums/pokeball";
import { version } from "#package.json";
import Phaser from "phaser";
import BBCodeTextPlugin from "phaser4-rex-plugins/plugins/bbcodetext-plugin";
import InputTextPlugin from "phaser4-rex-plugins/plugins/inputtext-plugin";
import TransitionImagePackPlugin from "phaser4-rex-plugins/templates/transitionimagepack/transitionimagepack-plugin";
import UIPlugin from "phaser4-rex-plugins/templates/ui/ui-plugin";

// 저장 데이터 형식 이전과 오류 수집(이 기기 안에만 모은다)
try {
  runMigrations(localStorage);
} catch {
  // 저장소를 못 쓰면 건너뛴다
}
try {
  applyA11y(loadA11y());
} catch {
  // 저장소를 못 쓰면 기본 모양
}
startRestTimer();
installSharedPc(() => loggedInUser?.username);
if (isEnabled("presence")) {
  // 관리자가 동시 접속자를 볼 수 있게 1분마다 "접속 중" 신호 (로그인 전·서버 없음이면 아무것도 보내지 않는다)
  startPresence();
}
if (typeof location !== "undefined" && location.search.includes("eventadmin")) {
  // 운영 콘솔: 운영 계정이 아니면 서버가 모든 동작을 거절한다
  window.addEventListener("load", () => void import("#app/edu/event/admin-ui").then(m => m.openEventAdmin()));
}
if (isEnabled("adminAbuse")) {
  // 서버가 알려 주는 주간 이벤트(방송·혜택·선물). 서버에서 꺼져 있거나 로그인 전이면 아무 일도 하지 않는다
  startEventClient({
    sink: {
      addMoney: n => globalScene?.addMoney?.(n),
      addBalls: n => {
        if (globalScene?.pokeballCounts) {
          globalScene.pokeballCounts[PokeballType.POKEBALL] += n;
        }
      },
    },
  });
}
if (isEnabled("errorCollector")) {
  installErrorCollector();
}

// 주소 끝에 ?diag 를 붙이면 서버 연결 점검 화면이 뜬다
maybeShowDiagnostics();

if (isBeta || isDev) {
  document.title += " (Beta)";
}

preventDoubleTapZoom();
enableTouchControlsOnQuadrupleTap();

async function startGame(): Promise<void> {
  const { initSettingsManager } = await import("#app/global-settings-manager");
  const { initGlobalAudioManager } = await import("#app/global-audio-manager");

  await initSettingsManager();
  const audioManager = await initGlobalAudioManager();

  const LoadingScene = (await import("./loading-scene")).LoadingScene;
  const BattleScene = (await import("./battle-scene")).BattleScene;
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "app",
    audio: {
      noAudio: !audioManager.isAudioEnabled,
    },
    scale: {
      width: 1920,
      height: 1080,
      mode: Phaser.Scale.FIT,
    },
    plugins: {
      global: [
        {
          key: "rexInputTextPlugin",
          plugin: InputTextPlugin,
          start: true,
        },
        {
          key: "rexBBCodeTextPlugin",
          plugin: BBCodeTextPlugin,
          start: true,
        },
        {
          key: "rexTransitionImagePackPlugin",
          plugin: TransitionImagePackPlugin,
          start: true,
        },
      ],
      scene: [
        {
          key: "rexUI",
          plugin: UIPlugin,
          mapping: "rexUI",
        },
      ],
    },
    input: {
      mouse: {
        target: "app",
      },
      touch: {
        target: "app",
      },
      gamepad: true,
    },
    dom: {
      createContainer: true,
    },
    antialias: false,
    scene: [LoadingScene, BattleScene],
    version,
  });
  game.sound.pauseOnBlur = isMobile();
}

try {
  await Promise.all([document.fonts.load("16px emerald"), document.fonts.load("10px pkmnems")]);
} catch (err) {
  console.error("Error loading fonts:", err);
} finally {
  await startGame();
}
