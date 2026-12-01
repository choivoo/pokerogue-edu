/** 설정·랭킹 화면이 함께 쓰는 도구: 게임 픽셀 폰트와 에메랄드풍 창 디자인 */
import { globalScene } from "#app/global-scene";

/** 게임이 기억하는 "눌려 있는 키"와 되풀이를 모두 풀어 준다 (화면을 열고 닫을 때 부른다) */
export function releaseGameKeys(): void {
  try {
    globalScene?.inputController?.deactivatePressedKey();
  } catch {
    // 게임이 아직 없는 곳(시험 등)에서는 할 일이 없다
  }
}

/** 화면 크기에 맞춰 커지고 작아지는 단위(--s)와 공통 모양 */
export const baseCss = (id: string, accent = "#f8d030", border = "#707890"): string => `
#${id}{--s:min(1px,0.112vh,0.15vw);--f:var(--edu-font,1);position:fixed;inset:0;z-index:2147483002;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(ellipse at center,rgba(24,28,56,.78),rgba(6,6,16,.93));
  font-family:emerald,pkmnems,"Noto Sans KR","Malgun Gothic",sans-serif;color:#f8f8f8;line-height:1.1;
  touch-action:manipulation;animation:ek-fade .25s ease-out}
#${id} *{box-sizing:border-box}
#${id} .ek-card{position:relative;width:calc(780 * var(--s));max-width:96vw;max-height:96vh;overflow:auto;background:#283048;
  border:calc(5 * var(--s)) solid #f8f8f8;border-radius:calc(12 * var(--s));
  box-shadow:0 0 0 calc(5 * var(--s)) #303040,0 0 0 calc(10 * var(--s)) var(--edu-border,${border}),0 calc(16 * var(--s)) calc(60 * var(--s)) #000c;
  padding:calc(16 * var(--s)) calc(22 * var(--s)) calc(18 * var(--s));animation:ek-pop .35s cubic-bezier(.2,1.4,.4,1)}
#${id} .ek-title{font-size:calc(50 * var(--s) * var(--f));color:var(--edu-accent,${accent});text-shadow:calc(3 * var(--s)) calc(3 * var(--s)) 0 #685010}
#${id} .ek-sub{font-size:calc(26 * var(--s) * var(--f));color:#b8c8f8;margin:calc(4 * var(--s)) 0 calc(10 * var(--s))}
#${id} .ek-h{font-size:calc(28 * var(--s) * var(--f));color:#f8d030;margin:calc(12 * var(--s)) 0 calc(6 * var(--s))}
#${id} .ek-row{display:flex;flex-wrap:wrap;gap:calc(8 * var(--s));align-items:center}
#${id} .ek-row.grow>*{flex:1}
#${id} button{font-family:inherit;font-size:calc(32 * var(--s) * var(--f));min-height:calc(58 * var(--s) * var(--edu-touch,1));padding:0 calc(14 * var(--s));border:0;border-radius:calc(9 * var(--s));
  cursor:pointer;color:#f8f8f8;background:#4858a0;box-shadow:inset 0 calc(-5 * var(--s)) 0 #283070;line-height:1.1}
#${id} button:hover{filter:brightness(1.15)}
#${id} button:active{transform:translateY(calc(2 * var(--s)))}
#${id} button:disabled{opacity:.5;cursor:default}
#${id} button.on{background:#38a048;box-shadow:inset 0 calc(-5 * var(--s)) 0 #206028}
#${id} button.go{background:#e0a020;box-shadow:inset 0 calc(-5 * var(--s)) 0 #906010;font-size:calc(38 * var(--s) * var(--f))}
#${id} button.ghost{background:#505870;box-shadow:inset 0 calc(-5 * var(--s)) 0 #303850}
/* 골라진 버튼은 회색(ghost) 버튼이어도 초록으로 보인다 (순서 때문에 회색이 덮어쓰지 않게 뒤에 둔다) */
#${id} button.ghost.on{background:#38a048;box-shadow:inset 0 calc(-5 * var(--s)) 0 #206028}
#${id} input{font-family:inherit;font-size:calc(32 * var(--s) * var(--f));height:calc(58 * var(--s));padding:0 calc(12 * var(--s));color:#f8f8f8;background:#101828;
  border:calc(4 * var(--s)) solid #6878a8;border-radius:calc(9 * var(--s));min-width:0;outline:none;user-select:text;-webkit-user-select:text}
#${id} input:focus{border-color:#f8d030}
#${id} .ek-msg{min-height:calc(40 * var(--s));font-size:calc(26 * var(--s) * var(--f));margin-top:calc(8 * var(--s));color:#ffc0b8}
#${id} .ek-msg.ok{color:var(--edu-good,#b0f8b8)}
#${id} .ek-note{font-size:calc(22 * var(--s) * var(--f));color:#9fb0e8;margin-top:calc(6 * var(--s))}
#${id}.closing{animation:ek-out .3s forwards}
@keyframes ek-fade{from{opacity:0}}
@keyframes ek-pop{from{transform:scale(.8);opacity:0}}
@keyframes ek-out{to{opacity:0;transform:scale(1.05)}}
@media (orientation:portrait){#${id}{--s:min(1px,0.15vw);--f:calc(1.35 * var(--edu-font,1))}}
.edu-contrast #${id}{filter:contrast(1.3) brightness(1.08)}
.edu-night #${id}{filter:brightness(.82) sepia(.25)}
/* 읽기 쉬운 글꼴(난독 친화): 픽셀 글꼴 대신 또렷한 글꼴, 자간·단어 간격·줄 간격을 넓힌다 */
.edu-dyslexia #${id},.edu-dyslexia #${id} *{font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",Verdana,sans-serif!important;letter-spacing:.06em;word-spacing:.18em;line-height:1.6!important}
.edu-night.edu-contrast #${id}{filter:contrast(1.2) brightness(.9) sepia(.2)}
`;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; attrs?: Record<string, string> } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.class) {
    e.className = props.class;
  }
  if (props.text !== undefined) {
    e.textContent = props.text;
  }
  for (const [k, v] of Object.entries(props.attrs ?? {})) {
    e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

/**
 * 입력 칸이 있는 화면에서 게임이 키 입력을 가져가지 못하게 한다.
 * (입력 칸은 키를 그대로 받고, 게임(window)까지는 올라가지 않는다)
 */
export function isolateKeys(root: HTMLElement): void {
  // 화면이 열리는 순간 게임이 "눌려 있다"고 기억하는 키를 모두 풀어 준다.
  // (누른 채로 화면이 열리면 키를 뗐다는 신호가 게임에 닿지 않아, 같은 키가 끝없이 눌린 것처럼 처리될 수 있다)
  releaseGameKeys();
  // keyup(키를 뗌)은 일부러 막지 않는다. 막으면 게임이 키가 계속 눌려 있다고 착각한다.
  for (const type of ["keydown", "keypress"]) {
    root.addEventListener(type, e => e.stopPropagation());
  }
  // 누르고 있는 Enter·Space 가 버튼을 계속 누르는 것을 막는다 (따따따 연타 방지)
  root.addEventListener("keydown", e => {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
    }
  });
}

/** 화면 닫는 애니메이션 후 지운다 */
export function closeOverlay(root: HTMLElement, done: () => void, ms = 300): void {
  releaseGameKeys();
  root.classList.add("closing");
  setTimeout(() => {
    root.remove();
    done();
  }, ms);
}
