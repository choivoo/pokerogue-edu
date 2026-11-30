// 단원 표(src/edu/units.ts)를 공식 사이트가 읽는 JSON 으로 내보낸다.
//   node --experimental-strip-types scripts/site/export-units.mjs
import { writeFileSync } from "node:fs";
import { unitsFor } from "../../src/edu/units.ts";

const out = {};
for (const subject of ["math", "kor", "eng"]) {
  out[subject] = [];
  for (let term = 0; term < 12; term++) {
    out[subject].push(unitsFor(subject, term).map(u => ({ no: u.no, name: u.name })));
  }
}
writeFileSync(new URL("../../site/data/units.json", import.meta.url), `${JSON.stringify(out)}\n`);
console.log("site/data/units.json 완료");
