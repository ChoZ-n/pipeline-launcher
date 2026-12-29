#!/usr/bin/env node
// Moves this project's roadmap (.pipeline/roadmap.json), which the Pipeline app draws live.
//
//   node .pipeline/step.mjs show
//   node .pipeline/step.mjs start p2            start a phase
//   node .pipeline/step.mjs start p2.3          start one task in it
//   node .pipeline/step.mjs done p2.3           finish a task
//   node .pipeline/step.mjs done p2 --proof "docs/checks/p2.md" --say "what it shows" --next "what a new session must know"
//   node .pipeline/step.mjs fail p2 --why "what went wrong"
//   node .pipeline/step.mjs ask "One question?" --options "Yes|No"
//   node .pipeline/step.mjs answered
//   node .pipeline/step.mjs look "renders/hero.png" --say "First version of the hero"
//   node .pipeline/step.mjs note "One short line"
//   node .pipeline/step.mjs task p2 "A task that was missing"
//   node .pipeline/step.mjs design check        test docs/design/ui-options.md, the three designs
//   node .pipeline/step.mjs design pick B       save the chosen one for the build phases
//   node .pipeline/step.mjs must                what a fresh helper must check, and how to record it
//   node .pipeline/step.mjs must m1 pass --proof "path/to/a/file" --say "what you saw"
//   node .pipeline/step.mjs must m1 fail --why "what is missing"
//   node .pipeline/step.mjs must m1 drop --why "what the owner said"
//   node .pipeline/step.mjs must add "A visitor can book from a phone"
//   node .pipeline/step.mjs finish --proof "docs/checks/final.md" --say "how we know the goal is met"
//   node .pipeline/step.mjs accept              after the owner said yes to the result
//
// Every finished phase also rewrites .pipeline/HANDOFF.md, the note a new session starts from.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "roadmap.json");
const ROOT = path.resolve(path.dirname(FILE), "..");
const [cmd, ...rest] = process.argv.slice(2);
const now = () => new Date().toISOString();

function stop(message) {
  console.error(`step: ${message}`);
  process.exit(2);
}
function flag(name) {
  const i = rest.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const value = rest[i + 1];
  if (value === undefined || value.startsWith("--")) stop(`--${name} needs a value`);
  return value;
}
const map = JSON.parse(fs.readFileSync(FILE, "utf8"));
const listed = () => map.phases.map((p) => `${p.id} ${p.title}`).join(", ");

function find(ref) {
  const m = /^(p\d+)(?:\.(\d+))?$/.exec(ref ?? "");
  if (!m) stop(`"${ref ?? ""}" is not a phase or task. Use p2 or p2.3. Phases: ${listed()}`);
  const phase = map.phases.find((p) => p.id === m[1]);
  if (!phase) stop(`there is no phase ${m[1]}. Phases: ${listed()}`);
  const task = m[2] ? phase.tasks[Number(m[2]) - 1] : null;
  if (m[2] && !task) stop(`${m[1]} has ${phase.tasks.length} tasks, not ${m[2]}`);
  return { phase, task };
}
// What shows that something is done: a real file in this project, and a line that says what it shows.
function proof(what, hint) {
  const given = flag("proof"), say = flag("say");
  if (!given || !say) stop(`${what} needs --proof "path/to/a/file" --say "what it shows". ${hint}`);
  const full = path.resolve(ROOT, given), inside = path.relative(ROOT, full).replaceAll("\\", "/");
  if (inside.startsWith("..") || path.isAbsolute(inside)) stop(`--proof only takes a file inside this project; got "${given}"`);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile() || !fs.statSync(full).size) stop(`--proof must name a file that is there and has something in it; got "${given}". Save what the check showed in a file, such as docs/checks/${what.split(" ").pop()}.md, and name that one.`);
  if (/^(\.pipeline|\.claude)\/|^docs\/KICKOFF\.md$/i.test(inside)) stop(`"${inside}" is part of the plan, so it proves nothing. Name a file the work made.`);
  return `${say.replace(/[.\s]+$/, "")} (${inside})`;
}
// Things the owner said they would put in the folder. A folder that holds nothing yet means they are not there.
const notBrought = () => (map.bring ?? []).filter((b) => b.to && !(fs.existsSync(path.join(ROOT, b.to)) && fs.readdirSync(path.join(ROOT, b.to)).some((f) => f !== ".gitkeep")));
// What it must do. The owner agreed to this list; a helper that did not build it says pass or fail.
const musts = map.musts ??= [];
const HELPER = "Start a fresh helper and give it only this: In this folder, run node .pipeline/step.mjs must and do what it prints.";
const NO_TEST = "NOT WRITTEN YET"; // stands in the project skill until the product has a test of its own
function unmet() {
  const last = map.phases.map((p) => p.finished ?? "").sort().at(-1);
  return musts.filter((m) => m.status !== "dropped" && (m.status !== "pass" || m.at < last));
}
// The note for a session that knows nothing yet. It is made from the roadmap, so it cannot say more than is true.
function handOff() {
  const next = map.phases.find((p) => p.status === "working") ?? map.phases.find((p) => p.status !== "done"), done = map.phases.filter((p) => p.status === "done");
  const told = done.filter((p) => p.next).sort((a, b) => a.finished.localeCompare(b.finished)).at(-1);
  const part = (title, lines) => (lines.length ? `\n## ${title}\n${lines.join("\n")}\n` : "");
  fs.writeFileSync(path.join(ROOT, ".pipeline", "HANDOFF.md"), `# Where ${map.project} stands

Written by .pipeline/step.mjs after each phase, ${now()}. For a session that knows nothing yet.

- Goal: ${map.goal}
- Next: ${next ? `${next.id} ${next.title}. Done when: ${next.proof}.${next.status === "failed" ? ` It got stuck: ${next.evidence}` : ""}` : map.status === "done" ? "nothing. The owner said it is finished." : "every phase is done. Read Finishing in docs/KICKOFF.md."}
${part("What the last session wants you to know", told ? [`- ${told.next}`] : [])}${part("Waiting for the owner", [...(map.ask ? [`- ${map.ask.q}`] : []), ...notBrought().map((b) => `- Not in the folder yet: ${b.what} (${b.to}/)`)])}${part("Done, and what shows it", done.map((p) => `- ${p.id} ${p.title}: ${p.evidence}`))}${part("It is finished when", musts.map((m) => `- ${m.id} ${m.text}: ${m.status === "pass" ? "checked" : m.status === "fail" ? `failed, ${m.evidence}` : m.status === "dropped" ? "dropped by the owner" : "not checked yet"}`))}${part("Notes, newest first", map.notes.slice(0, 8).map((n) => `- ${n.text}`))}
## Carry on
1. Read CLAUDE.md and docs/KICKOFF.md.
2. Run \`git status --short\` and \`git log --oneline -5\`, and \`node .pipeline/step.mjs show\`. When they and this note differ, believe them.
3. ${next ? `Go on with ${next.id}.` : map.status === "done" ? "Ask the owner what they want next." : "Finish as docs/KICKOFF.md says."}
`, "utf8");
}
// The design step (.pipeline/ui-config.md): three designs in one table, one of them handed to the build.
const OPTIONS = "docs/design/ui-options.md", CHOSEN = "docs/design/ui-chosen.md", PROMPT = ".pipeline/ui-config.md";
const ROWS = ["Idea", "Layout and navigation", "Color palette", "Typography", "Key components", "Inspired by"];
const SITES = /\b(Mobbin|ThreeUI|Collect ?UI)\b/i;
const ui = map.phases.find((p) => p.step === "ui-config");
function designs() {
  const file = path.join(ROOT, OPTIONS);
  if (!fs.existsSync(file)) stop(`${OPTIONS} is not there yet. Follow ${PROMPT}`);
  const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const table = text.split("\n").filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
  const wrong = [];
  const names = (table[0] ?? []).slice(1).map((c) => /^([ABC]): *(\S.*)$/.exec(c));
  if (names.length !== 3 || names.some((n, i) => n?.[1] !== "ABC"[i])) stop(`${OPTIONS}: the first table row must be | | A: name | B: name | C: name |`);
  const out = names.map(([, letter, name]) => ({ letter, name, cells: {} }));
  if (new Set(out.map((d) => d.name.toLowerCase())).size < 3) wrong.push("two designs have the same name");
  for (const row of ROWS) {
    const cells = table.find((r) => r[0].replace(/\*/g, "").toLowerCase() === row.toLowerCase());
    if (!cells) { wrong.push(`the row "${row}" is missing`); continue; }
    if (cells.length !== 4) { wrong.push(`the row "${row}" needs three cells and no extra | sign`); continue; }
    out.forEach((d, i) => { d.cells[row] = cells[i + 1]; if (!cells[i + 1]) wrong.push(`${d.letter} has nothing under "${row}"`); });
    if (new Set(cells.slice(1).map((c) => c.toLowerCase())).size < 3) wrong.push(`two designs say the same under "${row}"`);
  }
  for (const d of out) {
    if (d.cells["Inspired by"] && !SITES.test(d.cells["Inspired by"])) wrong.push(`${d.letter} must name Mobbin, ThreeUI or Collect UI under "Inspired by"`);
    if (d.cells["Color palette"] && !/#[0-9a-f]{6}\b/i.test(d.cells["Color palette"])) wrong.push(`${d.letter} has no hex color`);
  }
  const advice = /^## Recommendation\s*\n+([\s\S]*?)(?=\n## |$(?![\s\S]))/m.exec(text)?.[1].trim() ?? "";
  const best = /^\**([ABC]):/.exec(advice)?.[1];
  if (!best) wrong.push('"## Recommendation" must start with the letter and name of one design, such as **B: Name.**');
  if (wrong.length) stop(`${OPTIONS} is not finished:\n- ${wrong.join("\n- ")}`);
  return { out, best, advice, intro: text.split("\n").filter((l) => /^\*\*(Purpose|Audience|Fixed points):\*\*/.test(l)) };
}
// Nothing after the design step starts, or is marked done, before a design is chosen.
function afterDesign(phase) {
  if (ui && !map.design && map.phases.indexOf(phase) > map.phases.indexOf(ui)) stop(`${phase.id} needs the design chosen in ${ui.id} first. Run: node .pipeline/step.mjs start ${ui.id}`);
}
function begin(phase) {
  afterDesign(phase);
  if (phase.status !== "working") phase.started ??= now();
  phase.status = "working";
  delete phase.finished;
  map.status = "working";
  if (map.ask?.review) map.ask = null; // work goes on, so the last question comes again later
}

switch (cmd) {
  case "show": break;
  case "start": {
    const { phase, task } = find(rest[0]);
    begin(phase);
    if (task) task.status = "working";
    break;
  }
  case "done": {
    const { phase, task } = find(rest[0]);
    if (task) { begin(phase); task.status = "done"; break; }
    afterDesign(phase);
    if (phase === ui && !map.design) stop(`finishing ${phase.id} needs a chosen design. Run: node .pipeline/step.mjs design pick <A, B or C>`);
    phase.evidence = proof(`finishing ${phase.id}`, `This phase's check: ${phase.proof}`);
    phase.status = "done";
    phase.next = flag("next");
    phase.started ??= now();
    phase.finished = now();
    for (const t of phase.tasks) t.status = "done";
    break;
  }
  case "fail": {
    const { phase, task } = find(rest[0]);
    const why = flag("why");
    if (!why) stop('fail needs --why "what went wrong"');
    phase.status = "failed";
    phase.evidence = why;
    if (task) task.status = "failed";
    break;
  }
  case "ask": {
    if (!rest[0] || rest[0].startsWith("--")) stop("ask needs a question in quotes");
    const options = (flag("options") ?? "Yes|No").split("|").map((s) => s.trim()).filter(Boolean);
    if (options.length < 2 || options.length > 6) stop("ask needs 2 to 6 options, split by |");
    if (map.status === "review") map.status = "working";
    map.ask = { q: rest[0], options, at: now() };
    break;
  }
  case "answered": {
    if (map.ask?.review) stop("this was the last question. On a yes from the owner, run accept. Otherwise add what is missing with must add, start the phase it belongs to, and finish again.");
    map.ask = null;
    break;
  }
  case "look": {
    if (!rest[0] || !fs.existsSync(path.resolve(rest[0]))) stop(`look needs a file that exists; got "${rest[0] ?? ""}"`);
    const inside = path.relative(ROOT, path.resolve(rest[0])).replaceAll("\\", "/");
    if (inside.startsWith("..") || path.isAbsolute(inside)) stop(`look only takes files inside this project; got "${rest[0]}"`);
    map.looks.unshift({ path: inside, say: flag("say") ?? "", at: now() });
    map.looks.length = Math.min(map.looks.length, 12);
    break;
  }
  case "note": {
    if (!rest[0]) stop("note needs one short line in quotes");
    map.notes.unshift({ text: rest[0], at: now() });
    map.notes.length = Math.min(map.notes.length, 40);
    break;
  }
  case "design": {
    if (!ui) stop("this project has no design step");
    const { out, best, advice, intro } = designs();
    if (rest[0] === "check") { console.log(`Three designs are ready: ${out.map((d) => `${d.letter}: ${d.name}`).join(", ")}. Recommended: ${best}.`); break; }
    if (rest[0] !== "pick") stop("use design check, or design pick with A, B or C");
    const d = out.find((x) => x.letter === rest[1]?.toUpperCase());
    if (!d) stop(`design pick needs A, B or C; got "${rest[1] ?? ""}"`);
    fs.writeFileSync(path.join(ROOT, CHOSEN), `# The design to build: ${d.name}

Chosen by the owner from [three designs](ui-options.md). Every design and build phase starts from this file.

${intro.join("\n")}

${ROWS.map((r) => `## ${r}\n${d.cells[r]}`).join("\n\n")}

## ${d.letter === best ? "Why this one" : `What was recommended instead (${best})`}
${advice}
`, "utf8");
    map.design = { pick: d.letter, name: d.name, path: CHOSEN, at: now() };
    break;
  }
  case "task": {
    const { phase } = find(rest[0]);
    if (!rest[1]) stop('task needs its text: step.mjs task p2 "Text"');
    phase.tasks.push({ text: rest[1], status: "todo" });
    break;
  }
  case "must": {
    if (rest[0] === "add") {
      if (!rest[1] || rest[1].startsWith("--")) stop('must add needs its text: step.mjs must add "Text"');
      musts.push({ id: `m${1 + Math.max(0, ...musts.map((m) => Number(m.id.slice(1))))}`, text: rest[1], status: "todo" });
      break;
    }
    if (!rest.length) break;
    const m = musts.find((x) => x.id === rest[0]);
    if (!m) stop(`there is no must-have "${rest[0]}". There are: ${musts.map((x) => x.id).join(", ") || "none"}`);
    if (rest[1] === "pass") Object.assign(m, { status: "pass", evidence: proof(`passing ${m.id}`, `It is about: ${m.text}`), at: now() });
    else if (["fail", "drop"].includes(rest[1])) {
      const why = flag("why");
      if (!why) stop(`must ${m.id} ${rest[1]} needs --why "${rest[1] === "fail" ? "what is missing" : "what the owner said"}"`);
      Object.assign(m, { status: rest[1] === "fail" ? "fail" : "dropped", evidence: why, at: now() });
    } else stop(`must ${m.id} needs pass, fail or drop`);
    break;
  }
  case "finish": {
    const open = map.phases.filter((p) => p.status !== "done").map((p) => p.id);
    if (open.length) stop(`these phases are not done yet: ${open.join(", ")}`);
    if (map.ask) stop(`the owner has not answered yet: "${map.ask.q}". Wait for the answer, run answered, then finish.`);
    const skill = path.join(ROOT, ".claude", "skills", map.slug, "SKILL.md");
    if (fs.existsSync(skill) && fs.readFileSync(skill, "utf8").includes(NO_TEST)) stop(`the product has no test of its own yet. Write one, then put its command where .claude/skills/${map.slug}/SKILL.md says ${NO_TEST}.`);
    const left = unmet();
    if (left.length) stop(`no fresh helper has passed these since the last phase ended:\n${left.map((m) => `- ${m.id} ${m.text}${m.status === "fail" ? `. It failed: ${m.evidence}` : ""}`).join("\n")}\nFix what failed. ${HELPER}`);
    map.evidence = proof("finish", "Name the file that shows the goal is met.");
    map.status = "review";
    map.finished = now();
    map.ask = { q: "Is it finished the way you want?", options: ["Yes, it is finished", "Something is missing"], at: now(), review: true };
    break;
  }
  case "accept": {
    if (map.status !== "review") stop("accept comes after finish, when the owner has said yes");
    map.status = "done";
    map.ask = null;
    break;
  }
  default: stop(`unknown command "${cmd ?? ""}". Read the top of .pipeline/step.mjs`);
}

if (cmd !== "show" && !(cmd === "design" && rest[0] === "check") && !(cmd === "must" && !rest.length)) {
  map.updated = now();
  const temp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(map, null, 2)}\n`, "utf8");
  fs.renameSync(temp, FILE);
  if (["done", "fail", "finish", "accept"].includes(cmd) && !rest[0]?.includes(".")) handOff();
}
if (cmd === "must" && !rest.length) {
  console.log(`You check work you did not do. Try to prove each line below wrong. Look at the product itself: run it, open it, read the file. What the builder wrote about it proves nothing. Change nothing in the work itself. When no file shows what you saw, save a short report as docs/checks/m1.md and name that.

It is finished when:
${musts.filter((m) => m.status !== "dropped").map((m) => `- ${m.id} ${m.text}`).join("\n") || "- (there is no list)"}

Record every line, one at a time:
  It holds:                                node .pipeline/step.mjs must m1 pass --proof "path/to/a/file/that/shows/it" --say "what you saw"
  It does not hold, or you cannot tell:    node .pipeline/step.mjs must m1 fail --why "what is missing"
A line that says the owner looks at the result before it is done: finish asks them that. Pass it when the result is ready to be shown.
End with one line for each: its id, PASS or FAIL, and why.`);
  process.exit(0);
}
const mark = { todo: "[ ]", working: "[>]", done: "[x]", failed: "[!]", pass: "[x]", fail: "[!]", dropped: "[-]" };
for (const p of map.phases) {
  console.log(`${mark[p.status]} ${p.id} ${p.title}`);
  if (p.status === "working") p.tasks.forEach((t, i) => console.log(`    ${mark[t.status]} ${p.id}.${i + 1} ${t.text}`));
}
if (musts.length) console.log(`It is finished when:\n${musts.map((m) => `${mark[m.status]} ${m.id} ${m.text}`).join("\n")}`);
if (["show", "start"].includes(cmd)) for (const b of notBrought()) console.log(`Not in the folder yet: ${b.what} (${b.to}/). When this phase needs it, ask the owner, with the options "It is there now|Go on without it".`);
if (map.ask) console.log(`Waiting for an answer: ${map.ask.q} (${map.ask.options.join(" / ")})`);
if (map.design) console.log(`Design: ${map.design.pick}: ${map.design.name} (${map.design.path})`);
// Starting a phase prints what it works from: the prompt for the design step, the chosen design for the ones after it.
if (cmd === "start" && ui && !rest[0].includes(".")) {
  const { phase } = find(rest[0]), from = phase === ui ? PROMPT : map.design && map.phases.indexOf(phase) > map.phases.indexOf(ui) ? map.design.path : "";
  if (from) console.log(`\n---- ${from}: work from this ----\n${fs.readFileSync(path.join(ROOT, from), "utf8")}`);
}
