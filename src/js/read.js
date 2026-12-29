// From his rough words to a project. One question to Claude does two jobs: Prompter's rules make the prompt
// better, and the same reply says what type of project it is and which folder it needs. COACH and PRACTICES
// come from the Prompter repo (scripts/build.mjs). No page code in here.

const HOLDS = {
  __proto__: null, // a folder called "constructor" is not in this list
  src: "The code", assets: "Pictures, fonts and sound", "assets/art": "Pictures and models", "assets/sound": "Sound and music", "docs/references": "Examples to beat", captures: "Screenshots of the work", tests: "Checks",
  "docs/specs": "What it must do", backend: "The part that fetches data", data: "Data it reads", app: "The app itself", "docs/design": "How it plays", script: "The words, timed", storyboard: "Every shot as a still", footage: "Clips and photos", sound: "Voice, music and effects",
  edit: "The cut", out: "Finished files", references: "Examples and photos", sketches: "Ideas", final: "Finished files", guidelines: "How to use it", models: "The 3D files", renders: "Pictures of the model", sources: "What it is based on", drafts: "Versions in progress", figures: "Charts and drawings",
  notes: "What was learned", report: "The answer", logs: "What it did and when", plan: "Weeks and steps", tracking: "How it is going", resources: "Useful files", work: "The work itself",
};
const asLine = (q) => `${q.id} (${q.type === "yesno" ? "true or false" : q.type === "text" ? "text" : q.options.map((o) => `"${o.v}" for ${o.label}`).join(", ")}): ${q.q}`;
const SETTLED = ["who", "client", "refText", "private", "spend", "live", "rush", "due", "checkin"]; // the questions every kind has that his words may already answer

// folders: every folder he has, as "Personal\\Name" or "Name", or null when this window cannot see his PC.
function projectAsk(folders) {
  const general = questionsFor({ kind: "website", idea: "x", fresh: true, who: "client", ref: true, spend: true, rush: true, private: false }).filter((q) => SETTLED.includes(q.id));
  return {
    shape: `"project": {
    "kind": "the id of one kind below",
    "why": "what in the request makes it that kind, under 14 words",
    "place": "new, existing or none",
    "folder": "for new: a name of 1 to 4 words, Joined-Like-This. For existing: one line of the folder list, copied exactly. For none: \\"\\"",
    "place_why": "why that folder, under 16 words",
    "pipeline": "the id of the one pipeline below that does this work, or \\"\\"",
    "extra": [{"name": "a lower-case folder name", "holds": "what goes in it, under 6 words"}],
    "bring": [{"what": "something the person already has and the work needs, under 8 words", "to": "the folder it goes in"}],
    "must": ["something that is true when the work is right, under 16 words"],
    "answers": {"id of a question below": "its value"}
  }`,
    ask: `The better prompt will be carried out by Claude Code on this person's PC. So also work out, in "project", what type of project it is and which folder it needs. This too stays out of the better prompt and the notes. Unless place is "none", choose the model and effort in "use" for the whole project, carried out in phases with planning, design, building and checking, and not for one reply.
- kind: choose by what the person ends up with.
- place: "none" when one reply finishes the job and there is nothing to keep in files, such as an email, a short text or a quick answer. "existing" when the request changes, continues or uses something in the folder list, also when the person names it loosely. "new" for everything else.${folders ? "" : " The folder list could not be read here, so for an existing project leave folder empty unless the person wrote its name."}
- extra: at most 3 folders this work needs that its kind does not already have. Usually [].
- bring: at most 4 things the person must put in the folder, such as a logo, photos, footage or notes. Only what the request says they have or clearly depends on. Usually [].
- must: the 3 to 8 things this result is judged by, each a short statement someone else can check, such as "A visitor can book from a phone". Take them from the request, also what it says about the way of working: compare five tools first, have it tested by someone who did not build it, stop for their review. Nothing general such as "high quality", nothing the person did not ask for or clearly need, and no [[ask:...]] markers.
- pipeline: only one that does the main work. Never one that merely sounds close.
- answers: only the questions that the person's own words settle. Leave the others out. Never guess, because each one left out is asked with a button.
<kinds>
${KINDS.map((k) => `- ${k.id}: ${k.label}, such as "${k.sample}". Folders: ${k.folders.join(", ")}. Questions: ${k.ask.map(asLine).join("; ")}`).join("\n")}
</kinds>
<questions_for_every_kind>
${general.map((q) => `- ${asLine(q)}`).join("\n")}
</questions_for_every_kind>
<pipelines>
${PIPELINES.map((p) => `- ${p.id} (${p.kinds.join(", ")}): ${p.does}`).join("\n")}
</pipelines>
<folder_list>
${folders ? folders.join("\n") : "not available"}
</folder_list>`,
  };
}

// "Personal\\Name" or "Name". Never a group itself, in any spelling Windows takes for the same folder.
const folderOk = (f) => FOLDER_OK.test(f) && !/[. ]$/.test(f) && !/^(Personal|Clients|Family|OSINT|Vendor)$/i.test(f);
const FOLDER_OK = /^((Personal|Clients|Family|OSINT)\\)?(?!\.)[^\\/:*?"<>|\u0000-\u001f]{1,80}$/;
const flat = (s, most) => (typeof s === "string" ? s : "").replace(/\s+/g, " ").trim().slice(0, most).replace(/[.\s]+$/, "");

// What the result is judged by. One short line each, no two the same, and never so many that nobody reads them.
const MOST_MUSTS = 10;
const mustLine = (s) => flat(typeof s === "string" ? s.replace(/\[\[ask:([a-z0-9-]+)\]\]/gi, (_, id) => id.replaceAll("-", " ")).replace(/[`<>]/g, "") : "", 140);
const mustLines = (list, most = MOST_MUSTS) => (Array.isArray(list) ? list : []).map(mustLine).filter((x, i, all) => x && all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, most);
// The list he gets to see before the build: from his own words, or the usual ones for this kind.
// Something that can be run also needs a test of its own.
function mustsFor(a, read) {
  const kind = kindById(a.kind), his = mustLines(read?.project.must, 8);
  return [...(his.length ? his : kind.must), ...(kind.runs ? ["One command tests it, and every test passes"] : [])];
}

// Claude's reply is data from outside: every value is checked against a list or cut to one short line.
function projectOf(raw, goal, folders) {
  const r = raw?.project && typeof raw.project === "object" ? raw.project : {};
  const kind = kindById(r.kind) ?? kindById("other");
  const route = PIPELINES.find((p) => p.id === r.pipeline && p.kinds.includes(kind.id)) ?? null;
  let place = ["new", "existing", "none"].includes(r.place) ? r.place : "new";
  const has = (f) => (folders ? folders.includes(f) : folderOk(f));
  const said = typeof r.folder === "string" ? r.folder.trim().replaceAll("/", "\\").replace(/^Projects\\/i, "") : "";
  let folder = place === "existing" && has(said) ? said : "", home = false;
  if (route?.folder && place !== "none" && !folder && (!folders || folders.includes(route.folder))) { place = "existing"; folder = route.folder; home = true; }
  const extra = (Array.isArray(r.extra) ? r.extra : []).filter((x) => /^[a-z0-9][a-z0-9-]{1,24}$/.test(x?.name ?? "") && !kind.folders.some((f) => f.split("/")[0] === x.name) && !["docs", "node_modules"].includes(x.name))
    .filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i).slice(0, 3).map((x) => ({ name: x.name, holds: flat(x.holds, 60) }));
  const room = [...kind.folders, ...extra.map((x) => x.name)];
  const bring = (Array.isArray(r.bring) ? r.bring : []).filter((b) => flat(b?.what, 80)).slice(0, 4).map((b) => ({ what: flat(b.what, 80), to: room.includes(b.to) ? b.to : room.find((f) => f.endsWith(`/${b.to}`)) ?? "" }));
  return { kind: kind.id, why: flat(r.why, 120), place, folder, home, name: NAME_OK.test(r.folder ?? "") && r.folder.length <= 40 ? r.folder : suggestName(goal, kind), placeWhy: flat(r.place_why, 140), route: route?.id ?? "", extra, bring, must: mustLines(r.must, 8),
    answers: r.answers && typeof r.answers === "object" ? r.answers : {} };
}

// Prompter gives no model for picture and film prompts, because those go to another AI. Here Claude Code does the work, so its pick stays.
function versionOf(raw, rules) {
  const v = COACH.clean(raw, rules), { use } = v.use ? {} : COACH.clean({ job: "agent", use: raw?.use }, rules);
  return use ? { ...v, use } : v;
}
const routeOf = (read) => PIPELINES.find((p) => p.id === read?.project.route) ?? null;
// What the reading says about folders and the pipeline, for as long as he keeps the kind it was made for.
const needsOf = (read, a) => (read && read.project.kind === a.kind ? { extra: read.project.extra, bring: read.project.bring, route: routeOf(read) } : { extra: [], bring: [], route: null });
// The blanks only he can fill, answered by pressing keys: question "x-<id>" fills blank <id>.
const fillsOf = (a) => Object.fromEntries(Object.entries(a).filter(([k, v]) => k.startsWith("x-") && v).map(([k, v]) => [k.slice(2), v]));
const briefOf = (read, a) => (read ? COACH.assemble(read.version, fillsOf(a)) : "");

// On these a reading may only choose the careful side: private, no spending, not online, a stop after each phase. The other side is always asked with a button.
const CAREFUL = { private: true, kids: true, accounts: true, signin: true, spend: false, live: false, checkin: true };

function fits(q, v) {
  if (q.type === "yesno") return typeof v === "boolean";
  if (q.type === "choice" && !q.own) return q.options.some((o) => o.v === v);
  return typeof v === "string" && v.trim().length > 0 && v.length <= 4000 && !/[\u0000-\u0008]/.test(v);
}
// The answers his words already hold. before: the ones he pressed himself, which win.
function answersFrom(read, kind = read.project.kind, before = {}) {
  const p = read.project, theirs = { ...p.answers };
  delete theirs.lookup; // whether to look things up on the web stays his to say
  delete theirs.cap; // so does any amount of money
  for (const [id, side] of Object.entries(CAREFUL)) if (theirs[id] !== side) delete theirs[id];
  delete theirs.folder; // only projectOf's checked folder counts, because this one becomes a path
  const old = p.place === "existing" && !(p.home && kind !== p.kind); // a pipeline's own folder is only for its own kind
  if (theirs.refText) theirs.ref = true;
  if (read.version.use) theirs.effort = "picked"; else delete theirs.effort;
  const a = { kind, idea: before.idea || read.version.goal || flat(read.words, 200), fresh: before.fresh ?? !old };
  const folder = before.folder ?? (old ? p.folder : "");
  if (!a.fresh && folder) a.folder = folder;
  for (let guard = 0; guard < 80; guard++) {
    const q = questionsFor(a, read).find((x) => a[x.id] === undefined && (fits(x, before[x.id]) || (!x.own && fits(x, theirs[x.id]))));
    if (!q) break;
    a[q.id] = fits(q, before[q.id]) ? before[q.id] : theirs[q.id];
  }
  return a;
}
