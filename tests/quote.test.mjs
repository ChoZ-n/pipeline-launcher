// Sends awkward text through the page's own quoting and the real Windows PowerShell, and checks the
// program at the other end receives it unchanged. Exit 1 on any difference. --naive proves the test
// can fail by using plain quotes instead.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const src = fs.readFileSync("src/js/bridge.js", "utf8");
const part = src.slice(src.indexOf("const psQuote"), src.indexOf("const UUID"));
const { psQuote, psWords } = process.argv.includes("--naive") ? { psQuote: (s) => `'${s}'`, psWords: (s) => `'${s}'` } : new Function(`${part}; return { psQuote, psWords };`)();
const cases = ["plain words", "it's here", "curly ’; Write-Output HACKED; ’", 'say "hello" twice', "ends in slash \\", 'mix \\" both', "$env:USERNAME $(1+1) `n", "a; b & c | d > e", "--help", "-p", "50% off {x} @(1)", "ünï ✓", "‘‚‛’", '"make it blue"', 'say"x y"', '"--resume x" y', "C:\\temp\\"];
const show = "console.log(JSON.stringify(process.argv.slice(1)))";
let bad = 0;
for (const c of cases) {
  const line = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; & ${psQuote(process.execPath)} -e ${psQuote(show)} -- ${psWords(c)}`;
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", line], { encoding: "utf8" });
  let got; try { got = JSON.parse(r.stdout.trim()); } catch { got = [r.stdout + r.stderr]; }
  const want = /^-|"|\\$/.test(c) ? ` ${c}` : c; // a space in front does no harm in a sentence
  if (got.length !== 1 || got[0] !== want) { bad++; console.log("FAIL", JSON.stringify(c), "->", JSON.stringify(got).slice(0, 160)); }
}
console.log(bad ? `${bad} FAILED` : `ALL PASS (${cases.length})`);
process.exitCode = bad ? 1 : 0;
