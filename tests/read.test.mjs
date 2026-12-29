// node tests/read.test.mjs : what the page makes of Claude's reply about type, folder and pipeline, and whether
// every pipeline it can hand work to is still on this PC. Exit 1 on any failure. --moved proves that last check can fail.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
const read = (p) => fs.readFileSync(p, "utf8");
const PROMPTER = process.env.PROMPTER_ROOT ?? "prompter";
const rules = JSON.parse(read(`${PROMPTER}/research/practices.json`)).rules;
// A stand-in list, so the tests say the same on every PC. The real list is checked by itself at the end.
const SAMPLE = `const PIPELINES = [
  { id: "web", name: "Web-Maker", does: "builds a website", kinds: ["website", "app", "game"], run: "/web-maker" },
  { id: "match-video", name: "Match-Videos", does: "cuts match videos", kinds: ["video"], folder: "Personal\\\\Match-Videos", run: "the match-videos skill" }];`;
const REAL = new Function(`${read("src/js/pipelines.js")}\nreturn PIPELINES;`)();
const m = new Function(`const COACH = ((module) => { ${read(`${PROMPTER}/src/coach.js`)}\nreturn module.exports; })({ exports: {} });
${read("src/js/kinds.js")}\n${SAMPLE}\n${read("src/js/read.js")}
return { COACH, KINDS, BUCKETS, PIPELINES, HOLDS, folderOk, projectAsk, projectOf, versionOf, answersFrom, briefOf, needsOf, questionsFor, runFor, kindById, mustsFor, mustLines, suggestName };`)();
const FOLDERS = ["Personal\\Old-Site", "Clients\\Dog-Groomer", "NanoBanana", "Personal\\Match-Videos"];
const version = m.COACH.clean({ goal: "Make a site.", job: "coding", parts: [{ text: "Build it for [[ask:who]] by [[ask:when]].", notes: [] }], questions: [{ id: "who", label: "Reader", ask: "Who reads it?", choices: ["parents"] }, { id: "when", label: "Date", ask: "By when?", choices: [] }], use: { model: "Fable 5.2", effort: "xhigh", why: "w", next: "n" } }, rules);
const reading = (project, folders = FOLDERS) => ({ words: "a site", version, project: m.projectOf({ project }, version.goal, folders) });

const tests = {
  "every kind and pipeline is offered to Claude, and every folder has a plain description": () => {
    const { ask, shape } = m.projectAsk(FOLDERS);
    for (const k of m.KINDS) { assert.ok(ask.includes(`- ${k.id}: `)); for (const f of k.folders) assert.ok(m.HOLDS[f], `${f} has no description`); }
    for (const p of m.PIPELINES) { assert.ok(ask.includes(`- ${p.id} (`)); for (const k of p.kinds) assert.ok(m.kindById(k), `${p.id}: ${k}`); }
    for (const f of FOLDERS) assert.ok(ask.includes(`\n${f}`));
    JSON.parse(`{${shape}}`);
    assert.ok(m.projectAsk(null).ask.includes("not available"));
  },
  "a kind, place, pipeline or folder that is not on the lists is not used": () => {
    const p = reading({ kind: "virus", place: "everywhere", folder: "..\\..\\Windows", pipeline: "rm", extra: [{ name: "../x" }, { name: "docs" }, "x"], bring: [{ what: "" }, null], answers: "no" }).project;
    assert.deepEqual([p.kind, p.place, p.folder, p.route, p.extra, p.bring, p.answers], ["other", "new", "", "", [], [], {}]);
    assert.match(p.name, /^[A-Z][A-Za-z0-9-]*$/);
    const old = reading({ kind: "website", place: "existing", folder: "Personal\\Made-Up" });
    assert.equal(old.project.folder, "");
    const a = m.answersFrom(old);
    assert.equal(a.fresh, false);
    assert.equal(m.questionsFor(a, old).find((q) => a[q.id] === undefined).id, "folder"); // so he is asked which one
    for (const bad of ["..\\x", "C:\\x", "Personal\\..", "..", "a/b", "Personal\\a\\b", "Personal", "personal", "Clients.", "vendor", "my-app "]) assert.ok(!m.folderOk(bad), bad);
    for (const good of FOLDERS) assert.ok(m.folderOk(good), good);
  },
  "no folder gets in through the answers": () => {
    const r = reading({ kind: "website", place: "existing", folder: "Personal\\Made-Up", answers: { folder: "..\\..\\.claude", fresh: false } });
    assert.equal(m.answersFrom(r).folder, undefined);
    assert.equal(m.answersFrom(reading({ kind: "website", place: "new", folder: "My-Site", answers: { folder: "..\\x", fresh: false } })).folder, undefined);
  },
  "a missing reply still gives something to work with": () => { const r = reading(undefined); assert.equal(r.project.kind, "other"); assert.ok(m.answersFrom(r).idea); },
  "a pipeline that works in its own folder takes the work there": () => {
    const w = reading({ kind: "video", place: "new", folder: "Match-Reel", pipeline: "match-video" });
    assert.deepEqual([w.project.place, w.project.folder], ["existing", "Personal\\Match-Videos"]);
    assert.equal(reading({ kind: "website", place: "new", pipeline: "match-video" }).project.route, ""); // wrong kind for it
    const other = m.answersFrom(w, "website"), named = m.answersFrom(reading({ kind: "video", place: "existing", folder: "NanoBanana", pipeline: "match-video" }), "website");
    assert.deepEqual([other.fresh, other.folder, named.fresh, named.folder], [true, undefined, false, "NanoBanana"]); // he changes the kind
    assert.equal(reading({ kind: "video", place: "none", pipeline: "match-video" }).project.place, "none");
  },
  "only answers that fit their question are taken, and his own win": () => {
    const r = reading({ kind: "website", place: "new", folder: "My-Site", answers: { who: "client", client: "Ann", forms: "yes", motion: false, due: "soon", rush: true, lookup: true, effort: "allout", "x-when": "Friday" } });
    const a = m.answersFrom(r);
    assert.deepEqual([a.who, a.client, a.forms, a.motion, a.rush, a.due, a.lookup, a.effort, a["x-when"]], ["client", "Ann", undefined, false, true, undefined, undefined, "picked", undefined]);
    const b = m.answersFrom(r, "app", { who: "me", "x-when": "Friday", fresh: false, folder: "NanoBanana", dim: "3d" });
    assert.equal(m.answersFrom(r, "app", { idea: "My own goal" }).idea, "My own goal");
    assert.deepEqual([b.kind, b.who, b["x-when"], b.fresh, b.folder, b.dim], ["app", "me", "Friday", false, "NanoBanana", undefined]);
  },
  "every question has its own id": () => {
    const other = m.kindById("other"), general = new Set(m.questionsFor({ kind: "other", fresh: true, who: "client", ref: true, spend: true, rush: true, private: false }).map((q) => q.id).filter((id) => !other.ask.some((q) => q.id === id)));
    for (const k of m.KINDS) for (const q of k.ask) assert.ok(!general.has(q.id) && k.ask.filter((x) => x.id === q.id).length === 1, `${k.id}: ${q.id}`);
  },
  "a folder name from his words": () => {
    for (const [words, name] of [["A logo for a Jalape\u00f1o farm", "Jalapeno-Farm"], ["Cr\u00e8me br\u00fbl\u00e9e recipes app", "Creme-Brulee-Recipes"], ["Jos\u00e9\u2019s caf\u00e9 menu", "Jose-Cafe-Menu"], ["\u0421\u0430\u0439\u0442", "New-Plan"]]) assert.equal(m.suggestName(words, m.KINDS.find((k) => /plan/i.test(k.label))), name);
  },
  "a reading only ever chooses the careful side": () => {
    const loose = m.answersFrom(reading({ kind: "website", place: "new", answers: { private: false, spend: true, cap: "500", signin: false, live: true, checkin: false } }));
    for (const id of ["private", "spend", "cap", "signin", "live", "checkin"]) assert.equal(loose[id], undefined, id);
    const shut = m.answersFrom(reading({ kind: "website", place: "new", answers: { live: false, checkin: true } }));
    assert.deepEqual([shut.live, shut.checkin], [false, true]);
    const tight = m.answersFrom(reading({ kind: "website", place: "new", answers: { private: true, spend: false, live: true } }));
    assert.deepEqual([tight.private, tight.spend, tight.live], [true, false, undefined]); // private work is never put online
    assert.equal(m.answersFrom(reading({ kind: "website", place: "new", answers: { cap: "500" } }), "website", { spend: true }).cap, undefined);
  },
  "his answers land in the prompt, and a skipped one stays a named blank": () => {
    const r = reading({ kind: "website", place: "new" });
    assert.equal(m.briefOf(r, { "x-who": "parents", "x-when": "" }), "Build it for parents by [Date].");
    assert.equal(m.briefOf(null, {}), "");
  },
  "Claude starts with the picked model, and the picks are dropped with the kind": () => {
    const r = reading({ kind: "website", place: "new", extra: [{ name: "menus", holds: "Menus" }], pipeline: "web" });
    assert.deepEqual([m.runFor({ effort: "picked" }, r).model, m.runFor({ effort: "picked" }, r).effort], ["fable", "xhigh"]);
    assert.equal(m.runFor({ effort: "solid" }, r).model, "opus");
    assert.equal(m.needsOf(r, { kind: "website" }).route.id, "web");
    assert.deepEqual(m.needsOf(r, { kind: "app" }), { extra: [], bring: [], route: null });
  },
  "what it is judged by comes from his words, one short line each, or from the kind": () => {
    const said = reading({ kind: "website", place: "new", must: ["A visitor can book from a [[ask:who]] phone.", "a visitor can book from a who phone", "", 7, "`x` <b>two\nlines</b>", "y".repeat(400), ...Array.from({ length: 12 }, (_, i) => `Line ${i}`)] });
    assert.deepEqual(said.project.must.slice(0, 2), ["A visitor can book from a who phone", "x btwo lines/b"]);
    assert.equal(said.project.must.length, 8);
    assert.ok(said.project.must.every((x) => x.length <= 140 && !/[`<>\n]/.test(x)));
    assert.deepEqual(m.mustsFor({ kind: "website" }, said), [...said.project.must, "One command tests it, and every test passes"]);
    assert.deepEqual(m.mustsFor({ kind: "document" }, reading({ kind: "document", place: "new" })), m.kindById("document").must);
    for (const k of m.KINDS) assert.deepEqual([k.id, m.mustLines(k.must)], [k.id, k.must]);
  },
  "a picture or film keeps its model pick, because Claude Code makes it here": () => {
    const use = { model: "Opus 5.6", effort: "medium", why: "w", next: "n" };
    for (const job of ["image", "video", "coding"]) assert.equal(m.versionOf({ job, parts: [{ text: "x" }], use }, rules).use?.model, "Opus 5.6", job);
    assert.equal(m.versionOf({ job: "image", use: { model: "Gem 9", effort: "low" } }, rules).use, undefined);
    assert.equal(reading({ kind: "goal", place: "new", folder: "10K-Training" }).project.name, "10K-Training");
  },
  "every pipeline is still on this PC": () => {
    const home = os.homedir();
    for (const p of REAL) for (const k of p.kinds) assert.ok(m.kindById(k), `${p.id}: ${k}`);
    const gone = REAL.flatMap((p) => [p.at, p.folder && `Projects/${p.folder}`].filter(Boolean)).map((x) => (process.argv.includes("--moved") ? `${x}-moved` : x)).filter((x) => !fs.existsSync(`${home}/${x}`));
    assert.deepEqual(gone, []);
  },
};
let bad = 0;
for (const [name, fn] of Object.entries(tests)) { try { fn(); console.log(`PASS ${name}`); } catch (e) { bad++; console.log(`FAIL ${name}\n     ${e.message.split("\n").slice(0, 8).join("\n     ")}`); } }
console.log(bad ? `${bad} FAILED` : `ALL PASS (${Object.keys(tests).length})`);
process.exitCode = bad ? 1 : 0;
