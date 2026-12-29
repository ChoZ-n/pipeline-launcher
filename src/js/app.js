// The screens: write, better, ask, look, plan, make, run, shelf.

function icon(name, size) {
  return iconSvg(name, size);
}
function iconSvg(name, size = 24) {
  if (!ICONS[name]) throw new Error(`icon "${name}" is not in src/icons.json; run node scripts/icons.mjs`);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 256 256");
  svg.setAttribute("width", size); svg.setAttribute("height", size);
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  svg.innerHTML = ICONS[name]; // our own bundled markup, never user text
  svg.classList.add("icon");
  return svg;
}
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "data") Object.assign(el.dataset, v);
    else if (k in el && k !== "list" && typeof v !== "object") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

// A moulded key. look: "" | "go" | "quiet" | "small". relief: a raised picture on the cap.
function key(label, onclick, { look = "", relief, mark, sub, id, legend, pressed, disabled, title } = {}) {
  return h("button", { type: "button", class: `key ${look}`, id, onclick, disabled, title, "aria-pressed": pressed === undefined ? null : String(pressed) },
    h("span", { class: "cap" },
      relief && h("span", { class: "relief" }, icon(relief, 96)),
      h("span", { class: "words" },
        mark && icon(mark, 22),
        h("span", { class: "label" }, label),
        sub && h("span", { class: "sub" }, sub)),
      legend && h("kbd", { "aria-hidden": "true" }, legend)));
}

const fold = (label) => h("summary", {}, icon("caret-right-bold", 18), label);
const $ = (id) => document.getElementById(id);
const stage = $("stage");
const app = window.__app = { ready: false, answered: 0, phases: 0, done: 0, asking: false, frames: 0, screen: "" };
let pipe;
let saysTimer = 0;
const says = (text) => {
  const el = $("says");
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(saysTimer);
  saysTimer = setTimeout(() => el.classList.remove("on"), 7000);
};

// Brightness never jumps. The old screen lies over the new one and fades away, so whatever both have in
// common does not change at all, and the dark terminal comes and goes slowly enough that no quarter of
// the picture shifts by a tenth within a quarter of a second (gates 8 and 8t measure this).
// These fades run with reduced motion too: nothing moves, and a hard cut would be the harsher choice.
const FADE = 650, GLASS = 2300; // at 450 the big green Yes key fading out reached .106 in a quarter second (limit .10); at 650 it peaks near .065
// Opacity steps that make the light on screen change at an even rate over the whole fade.
const GLASS_IN = "linear(0, .134 25%, .296 50%, .512 75%, .707 90%, 1)", GLASS_OUT = "linear(0, .293 10%, .488 25%, .704 50%, .866 75%, 1)";
const fadeAway = (el, duration, easing = "linear") => el.animate({ opacity: [1, 0] }, { duration, easing, fill: "forwards" }).finished.then(() => el.remove());
const boxAt = (r, look, ...inside) => h("div", { class: look, inert: true, "aria-hidden": "true", style: `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px` }, ...inside);

function leave(old) {
  const at = old.getBoundingClientRect(), glass = old.querySelector(".glass")?.getBoundingClientRect(), scrolled = window.scrollY;
  const top = stage.getBoundingClientRect().top + scrolled; // below the pipe, once the page is back at the top
  const layer = boxAt({ left: at.left, top, width: at.width, height: Math.max(0, innerHeight - top) }, "leaving", old);
  old.style.cssText = `width:${at.width}px;height:${at.height}px;transform:translateY(${-scrolled}px)`;
  for (const el of old.querySelectorAll("[id]")) el.removeAttribute("id");
  document.body.insertBefore(layer, document.querySelector(".leaving")); // under any layer still fading
  fadeAway(layer, FADE);
  if (glass) { const dark = boxAt(glass, "glass-off"); document.body.append(dark); fadeAway(dark, glassTime(), GLASS_OUT); }
  return Boolean(glass);
}
// In a dark room the terminal is no darker than the page, so it needs no slow fade.
const glassTime = () => (getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).every((v) => Number(v) < 90) ? FADE : GLASS);
// The title comes at once. The rest waits until the fading terminal no longer lies over it.
function followGlass(view) {
  const time = glassTime();
  for (const el of [...view.children].slice(1)) {
    el.inert = true;
    el.animate({ opacity: [0, 0, 1], offset: [0, .5, 1] }, { duration: time });
    setTimeout(() => { el.inert = false; }, time * .6);
  }
}

function show(name, ...content) {
  if ($("speak")?.dataset.on) helpers.listen(); // its key goes with this screen, so the microphone goes off
  const old = stage.firstElementChild;
  const dark = old && app.ready && leave(old);
  if (looking && !["look", "shelf"].includes(name)) { looking.stop(); looking = null; } // it was for the plan he just left
  if (S.screen === "run" && name !== "run") $("says").classList.remove("on"); // a phase's news means nothing off its own screen
  S.screen = name;
  save();
  app.screen = name;
  document.body.dataset.screen = name;
  stage.replaceChildren(h("div", { class: `view view-${name}` }, ...content));
  if (dark) followGlass(stage.firstElementChild);
  const head = stage.querySelector("[data-head]");
  if (head && app.ready) head.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
// quiet: the heading only repeats the screen, so it is kept for screen readers alone.
const head = (text, note, quiet) => h("header", { class: quiet ? "head quiet" : "head" }, h("h1", { tabIndex: -1, "data-head": true }, text), note && h("p", { class: "note" }, note));

// ---------- ask ----------

const asks = () => questionsFor(S.answers, S.read);
const given = () => asks().filter((q) => S.answers[q.id] !== undefined);
const left = () => { const a = { ...S.answers }; let n = 0; for (;;) { const q = questionsFor(a, S.read).find((x) => a[x.id] === undefined); if (!q || n > 60) return n; a[q.id] = q.def ?? ""; n += 1; } }; // questions still to come when he takes the suggestions

function drawAskPipe(current) {
  const parts = given().map((q) => ({ id: q.id, label: answerLabel(q, S.answers[q.id]), sub: SHORT[q.id] ?? q.sub ?? "", state: "done" }));
  app.answered = parts.length;
  pipe.draw({ mode: "ask", parts, current, ahead: Math.max(asks().length, 14) - parts.length });
}
const SHORT = {
  kind: "Making", idea: "Goal", fresh: "New?", folder: "Folder", who: "For", client: "Client", ref: "Bar to beat?", refText: "As good as", private: "Private?",
  spend: "Spend money?", cap: "At most", live: "Goes online?", rush: "Deadline?", due: "By", effort: "Effort", checkin: "Check in?", lookup: "Look it up?",
  brand: "Has a look?", forms: "Forms?", motion: "Moves?", where: "Used on", saves: "Remembers?", signin: "Sign in?", updates: "Updates itself?", wall: "Always on?", alerts: "Alerts?",
  phones: "Phones", offline: "Offline?", notify: "Reminders?", dim: "Style", players: "Players", kids: "For kids?", length: "Length", shape: "Shape", voice: "Voice?", footage: "Footage?",
  piece: "Piece", print: "Printed?", use: "Use", photo: "Photo?", fit: "Must fit?", form: "Form", material: "Notes ready?", goal: "Aim", numbers: "Numbers?", disputed: "Two sides?",
  when: "Runs", accounts: "Accounts?", tell: "Reports?", area: "About", others: "Others?", remind: "Reminders?", made: "A thing?", repeat: "Again?",
};

// back: the question was opened from the better prompt, so its answer goes back there.
function goAsk(id, back = false) {
  const all = asks();
  const q = all.find((x) => x.id === id) ?? all.find((x) => S.answers[x.id] === undefined);
  if (!q) return finishAsking();
  S.at = q.id;
  drawAskPipe(q.id);
  const answer = (value) => {
    if (!S.mine.includes(q.id)) S.mine.push(q.id);
    if (q.id === "kind" && S.answers.kind !== value) S.answers = S.read ? answersFrom(S.read, value, mine()) : { kind: value, ...(S.answers.idea ? { idea: S.answers.idea } : {}) };
    else S.answers[q.id] = value;
    if (q.id === "private" && value) goPrivate();
    trim();
    save();
    if (!back) goAsk();
    else if (q.id === "fresh" && !value) goAsk("folder", true);
    else goBetter();
  };
  const body = { kind: askKind, yesno: askYesNo, choice: askChoice, text: askText, folder: askFolder }[q.type](q, answer);
  const done = given().length;
  show("ask", head(q.q, q.note, q.id === "kind"), body,
    h("nav", { class: "under", "aria-label": "Steps" },
      back ? key("Back to the prompt", () => goBetter(), { look: "small", mark: "arrow-left-bold", id: "back" })
        : done > 0 && q.id !== "kind" ? key("Back", goBack, { look: "small", mark: "arrow-left-bold", id: "back" })
        : !S.read && done === 0 && key("Write it instead", () => goWrite(), { look: "small", mark: "note-pencil-fill", id: "back" }),
      q.own && key("Skip this one", () => answer(""), { look: "small", mark: "arrow-right-bold", id: "skip-own", title: "Claude asks you when the work gets there" }),
      !back && S.answers.kind && S.answers.idea && key("Pick the rest for me", pickRest, { look: "small", mark: "magic-wand-fill", id: "rest" }),
      !back && S.read && key("See my prompt", () => goBetter(), { look: "small", mark: "eye-fill", id: "see-prompt" }),
      done > 0 && q.id === "kind" && key("Start over", startOver, { look: "small", mark: "arrow-counter-clockwise-bold", id: "over" })));
  if (q.type === "text" && app.ready) stage.querySelector("textarea,input")?.focus({ preventScroll: true });
}
// Drop answers to questions that no longer apply.
function trim() {
  const ids = new Set(asks().map((x) => x.id));
  for (const k of Object.keys(S.answers)) if (!ids.has(k)) delete S.answers[k];
}
// From here on it is private: ask about the look-up again, drop a plan the web helped with, and take back a saved copy.
function goPrivate() {
  delete S.answers.lookup;
  S.plan = null;
  if (S.earlier) says(`A plan you saved before, ${S.earlier}, is still under My pipelines. If it is the same project, remove it there.`);
  S.earlier = null;
  takeBack();
}
function takeBack() {
  const had = Boolean(S.saved);
  if (had) { S.gone.push(S.saved); S.saved = null; save(); }
  sweepGone(had);
}
// had: he did save a copy. Otherwise a name is only there to be sure, and there is nothing to tell him.
function sweepGone(had) {
  dropGone().catch((e) => !had ? console.warn("Saved copies were not looked at:", e.message) : says(`The copy you saved for other devices is still there, and Pipeline will try again: ${e.message}`));
}
const mine = () => Object.fromEntries(S.mine.filter((id) => S.answers[id] !== undefined).map((id) => [id, S.answers[id]]));
function goBack() {
  const all = asks(), i = all.findIndex((q) => q.id === S.at);
  if (i > 0) goAsk(all[i - 1].id);
}
function pickRest() {
  for (let guard = 0; guard < 60; guard++) {
    const q = asks().find((x) => S.answers[x.id] === undefined);
    if (!q) break;
    if (q.need || q.own) { save(); return goAsk(q.id); } // nobody can pick these for him
    S.answers[q.id] = q.def ?? "";
    if (q.id === "private" && q.def) goPrivate();
  }
  trim();
  save();
  goAsk();
}
function startOver() {
  stopMaking();
  S = { ...blank(), gone: S.gone };
  save();
  goWrite();
}

function askKind(q, answer) {
  return h("div", { class: "tray kinds", role: "group", "aria-label": q.q },
    KINDS.map((k) => key(k.label, () => answer(k.id), { relief: `${k.icon}-fill`, id: `kind-${k.id}`, look: k.id === "other" ? "wide" : "", pressed: S.answers.kind === undefined ? undefined : S.answers.kind === k.id })));
}
function askYesNo(q, answer) {
  const now = S.answers[q.id];
  const one = (value, label, relief, legend) => key(label, () => answer(value), {
    look: value ? "big go" : "big", relief, legend, id: value ? "yes" : "no",
    sub: q.def === value ? "Suggested" : "", pressed: now === undefined ? undefined : now === value });
  return h("div", { class: "tray pair", role: "group", "aria-label": q.q }, one(true, "Yes", "check-fat-fill", "Y"), one(false, "No", "x-circle-fill", "N"));
}
function askChoice(q, answer) {
  const tray = h("div", { class: "tray choices", role: "group", "aria-label": q.q, data: { n: q.options.length } },
    q.options.map((o, i) => key(o.label, () => answer(o.v), { look: "tall", relief: o.icon ? `${o.icon}-fill` : null, sub: o.sub, legend: String(i + 1), id: `opt-${o.v}`, pressed: S.answers[q.id] === undefined ? undefined : S.answers[q.id] === o.v })));
  if (!q.own) return tray;
  const own = S.answers[q.id] && !q.options.some((o) => o.v === S.answers[q.id]) ? S.answers[q.id] : undefined;
  return h("div", { class: "own" }, tray, askText({ ...q, q: "Your own answer", sample: "", hint: "Or write your own", now: own }, answer));
}
function askText(q, answer) {
  const field = h(q.short ? "input" : "textarea", { id: "words", "aria-label": q.q, placeholder: q.hint ?? (q.sample ? `For example: ${q.sample}` : ""), value: "now" in q ? q.now ?? "" : S.answers[q.id] ?? (q.id === "idea" ? S.words.trim() : ""), rows: 3, autocomplete: "off", spellcheck: true });
  const problem = h("p", { class: "problem", role: "alert", id: "words-problem" });
  const go = () => {
    const text = field.value.trim();
    if (q.need && text.length < 4) { problem.textContent = "Write a few words first, so the plan has something to aim at."; field.focus(); return; }
    if (q.own && !text) { problem.textContent = "Write an answer, or press Skip this one."; field.focus(); return; }
    if (LOOKS_SECRET.test(text)) { problem.textContent = "That looks like a password or key. Leave it out. You will type it yourself when it is needed."; return; }
    answer(text);
  };
  field.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } });
  return h("div", { class: "write" }, field, key("Next", go, { look: "go", mark: "arrow-right-bold", id: "next" }), problem);
}
// What is kept of his words while he types. A password or key never is, not even on this PC.
const keepWords = (t) => { S.words = t.replace(/-----BEGIN[\s\S]*/, "").replace(new RegExp(LOOKS_SECRET.source, "gi"), ""); save(); };
// Other words are another project: nothing he pressed for the last one stays.
const newWork = (words, screen) => { S = { ...blank(), gone: S.gone, earlier: S.saved ?? S.earlier, words, screen }; };
const LOOKS_SECRET = /\b(sk-[A-Za-z0-9_-]{16,}|gh[pous]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|xox[bap]-[\w-]{10,})|-----BEGIN|password\s*[:=]\s*\S+/i;

function askFolder(q, answer) {
  if (pc.state !== "ready") {
    const field = h("input", { id: "words", "aria-label": q.q, placeholder: "Personal\\My-Project", value: S.answers.folder ?? "" });
    const problem = h("p", { class: "problem", role: "alert" });
    const go = () => {
      const t = field.value.trim().replaceAll("/", "\\");
      if (!folderOk(t)) { problem.textContent = "Write it as the group and the folder, for example Personal\\My-Project."; return; }
      answer(t);
    };
    field.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    return h("div", { class: "write" }, field, key("Next", go, { look: "go", mark: "arrow-right-bold", id: "next" }), problem);
  }
  const box = h("div", { class: "folders", id: "folders" }, h("p", { class: "note" }, "Looking through your projects."));
  const filter = h("input", { id: "filter", "aria-label": "Filter folders", placeholder: "Type to filter" });
  listFolders().then((all) => {
    const paint = () => {
      const f = filter.value.trim().toLowerCase();
      const hits = all.filter((x) => `${x.bucket} ${x.name}`.toLowerCase().includes(f));
      box.replaceChildren(...(hits.length ? hits.map((x) => key(x.name.replaceAll("-", " "), () => answer(folderKey(x.bucket, x.name)), { look: "row", sub: x.bucket || "Projects" })) : [h("p", { class: "note" }, "No folder matches.")]));
    };
    filter.addEventListener("input", paint);
    paint();
  }).catch((e) => box.replaceChildren(h("p", { class: "problem" }, `Your folders could not be read: ${e.message}`)));
  return h("div", { class: "write stacked" }, filter, box);
}

// ---------- write, and make it better ----------

// sample: Claude, asked from this page. mic: his voice as text. Each stays null where the page may not use it.
const helpers = { sample: null, mic: null, finding: null };
function findHelpers() {
  const get = (name) => within(Promise.resolve(window.claude?.use?.(name) ?? null).catch(() => null), 60000, null);
  helpers.finding = get("sample").then((x) => { helpers.sample = x; });
  get("dictation").then((mic) => {
    if (!mic) return;
    helpers.mic = mic;
    let base = "";
    const put = (t, done) => { const box = $("words"); if (S.screen !== "write" || !box) return; box.value = [base, t].filter(Boolean).join(" "); if (done) base = box.value; keepWords(box.value); };
    mic.onPartial(({ text }) => put(text, false));
    mic.onFinal(({ text }) => put(text, true));
    mic.onState(({ state }) => { const b = $("speak"); if (!b) { if (state === "listening") mic.stop(); return; } b.dataset.on = state === "listening" ? "1" : ""; b.querySelector(".label").textContent = state === "listening" ? "Stop listening" : "Speak it"; });
    helpers.listen = () => { if ($("speak").dataset.on) return mic.stop(); base = $("words").value.trim(); mic.start().catch((e) => says(`The microphone did not start: ${e?.message ?? e?.code ?? e}`)); };
    if ($("speak")) $("speak").hidden = false;
  }).catch((e) => console.warn("Dictation is off:", e.message));
}

// A project type pressed under the words, or in My pipelines.
function pickKind(value) {
  if (S.read && S.read.words !== S.words) newWork(S.words, "write");
  if (S.answers.kind !== value) S.answers = S.read ? answersFrom(S.read, value, mine()) : { kind: value, ...(S.answers.idea ? { idea: S.answers.idea } : {}) };
  if (!S.mine.includes("kind")) S.mine.push("kind");
  trim(); save(); goAsk();
}
function goWrite(problemText = "") {
  pipe.draw({ mode: "ask", parts: [], current: null, ahead: 14 });
  app.answered = 0;
  const field = h("textarea", { id: "words", "aria-label": "What do you want to make?", placeholder: "For example: fix the groomer site so people can book from their phone", value: S.words, rows: 6, spellcheck: true });
  const problem = h("p", { class: "problem", role: "alert", id: "words-problem" }, problemText);
  const go = () => {
    const text = field.value.trim();
    if (text.length < 4) { problem.textContent = "Write a few words first."; field.focus(); return; }
    if (LOOKS_SECRET.test(text)) { problem.textContent = "That looks like a password or key. Leave it out. You will type it yourself when it is needed."; return; }
    S.words = text;
    improve();
  };
  field.addEventListener("input", () => keepWords(field.value));
  field.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
  const speak = key("Speak it", () => helpers.listen(), { mark: "microphone-fill", id: "speak" });
  speak.hidden = !helpers.mic;
  show("write", head("What do you want to make?", "Write it the way it comes to you. Pipeline makes the prompt better, then works out what type of project it is and which folder it needs.", true),
    h("div", { class: "write stacked" }, field, h("div", { class: "row" }, key("Make it better", go, { look: "go lead-key", mark: "magic-wand-fill", id: "improve" }), speak), problem),
    askKind(asks().find((q) => q.id === "kind"), pickKind),
    S.read && h("nav", { class: "under" }, key("Back to the better prompt", () => goBetter(), { look: "small", mark: "arrow-right-bold", id: "to-better" })));
  if (app.ready) field.focus({ preventScroll: true });
}

// Everything the better prompt screen is doing right now. S.read holds the finished result.
const making = { ctl: null, partial: null, began: 0, problem: "", draft: null, foldersUnread: "" }; // draft: the text while he edits it by hand
const TROUBLE = { not_granted: "Claude was not allowed to answer on this page. Press Make it better again and choose Allow.", rate_limited: "Your Claude plan is at its limit for now. Try again later, or pick a project type instead." };

// A reply still on its way must never land in something he opened after it.
function stopMaking() { const { ctl } = making; Object.assign(making, { ctl: null, partial: null, draft: null }); ctl?.abort(); }

// again: { version, answers, change } when he asks for a change to a finished one.
async function improve(again = null) {
  making.ctl?.abort();
  const ctl = making.ctl = new AbortController(), words = again ? S.read.words : S.words; // he may have typed something else since
  Object.assign(making, { partial: { goal: "", notes: [], parts: [], questions: [] }, began: Date.now(), problem: "", draft: null, foldersUnread: "" });
  goBetter();
  const tick = setInterval(paintClock, 1000);
  try {
    await Promise.all([helpers.finding, pc.finding]);
    if (!helpers.sample) throw new Error("Claude cannot be asked from this window. Open the page on claude.ai or in the Claude app, or pick a project type instead.");
    let folders = null;
    if (pc.state === "ready") folders = await listFolders().then((all) => all.map((f) => folderKey(f.bucket, f.name))).catch((e) => { making.foldersUnread = e.message; return null; });
    if (making.ctl !== ctl) return;
    const rules = PRACTICES.rules;
    const input = COACH.buildRequest({ prompt: words, target: "claude", rules, checked: PRACTICES.version, again, extra: projectAsk(folders) });
    const tidy = (raw) => { const v = versionOf(raw, rules); return again ? COACH.freshIds(v, again.answers, again.version.questions) : v; };
    const raw = await helpers.sample.json(input, { signal: ctl.signal, cache: false, modelTier: "default",
      onText: ({ text }) => { const got = making.ctl === ctl && COACH.parsePartial(text); if (!got) return; making.partial = tidy(got); const end = making.partial.parts.at(-1); if (end) end.text = end.text.replace(/\[(\[[^\]\n]*\]?)?$/, ""); paintPrompt(); paintWeak(); paintClock(); } });
    if (making.ctl !== ctl) return; // he started another one meanwhile
    const version = tidy(raw);
    if (!version.parts.length) throw new Error("the answer came back empty.");
    if (!again && S.read?.words !== words) newWork(words, S.screen);
    if (!again) S.mine = S.mine.filter((id) => !id.startsWith("x-")); // the blanks are new ones
    S.read = { words, version, project: projectOf(raw, version.goal || words, folders) };
    S.plan = null;
    S.answers = answersFrom(S.read, mine().kind, mine());
    S.mine = S.mine.filter((id) => S.answers[id] !== undefined);
    setPlace();
    if (S.answers.private) goPrivate();
    save();
  } catch (e) {
    if (making.ctl !== ctl) return;
    if (ctl.signal.aborted || e?.code === "cancelled") making.problem = "";
    else { console.warn("Making the prompt better failed:", e); making.problem = TROUBLE[e?.code] ?? `The prompt was not made better: ${e?.message ?? e?.code ?? e}`; }
  } finally {
    clearInterval(tick);
    if (making.ctl === ctl) {
      Object.assign(making, { ctl: null, partial: null });
      if (S.screen === "better") { if (S.read && (again || S.read.words === words)) paintBetter(); else goWrite(making.problem); }
    }
  }
}

function goBetter() {
  if (S.read && !making.ctl) setPlace();
  show("better",
    h("header", { class: "head" }, h("h1", { tabIndex: -1, "data-head": true, id: "better-title" }), h("p", { class: "note", id: "better-note", role: "status" })),
    h("nav", { class: "under keys", id: "better-keys", "aria-label": "What next" }),
    h("p", { class: "banner", role: "alert", id: "better-problem", hidden: true }),
    h("div", { class: "plan-grid" },
      h("div", { class: "plan-left" }, h("section", { class: "panel said-panel", id: "said", "aria-label": "The better prompt" }), h("section", { class: "found", id: "weak" })),
      h("section", { class: "side", id: "needs", "aria-label": "What it needs" })));
  paintBetter();
}
function paintClock() {
  if (!making.ctl || !$("better-note")) return;
  const s = Math.round((Date.now() - making.began) / 1000), p = making.partial;
  const now = p.parts.length ? "Writing the better one" : p.notes.length ? "Finding what is weak" : "Reading your prompt";
  $("better-note").textContent = `${now}. ${s} seconds so far.`;
}
function paintBetter() {
  if (!$("better-title")) return;
  const busy = Boolean(making.ctl);
  $("better-title").textContent = busy ? "Making it better" : "Your prompt, made better";
  if (busy) { pipe.draw({ mode: "ask", parts: [], current: null, ahead: 14 }); paintClock(); }
  else {
    $("better-note").textContent = S.read.version.goal;
    if (S.read.project.place === "none") pipe.draw({ mode: "ask", parts: [], current: null, ahead: 14 }); // nothing to build yet
    else drawAskPipe(null);
  }
  const bar = $("better-problem");
  bar.hidden = !making.problem;
  bar.replaceChildren(...(making.problem ? [icon("warning-fill", 22), h("span", {}, making.problem)] : []));
  paintPrompt(); paintWeak(); paintNeeds();
}
const sentence = (s) => (s ? `${s[0].toUpperCase()}${s.slice(1).replace(/[.]+$/, "")}.` : "");
const ruleOf = (id) => PRACTICES.rules.find((r) => r.id === id);
function paintWeak() {
  const { notes } = making.partial ?? S.read.version;
  if (!$("weak")) return;
  $("weak").replaceChildren(...(notes.length ? [h("h2", {}, "What was weak"), h("ul", { class: "weak" }, notes.map((n) => {
    const from = ruleOf(n.rule)?.sources?.[0], url = webAddress(from?.url);
    return h("li", {}, n.quote && h("q", {}, n.quote), h("p", {}, n.problem), h("p", { class: "fix" }, n.fix, url && [" ", h("a", { href: url, target: "_blank", rel: "noopener noreferrer", title: from.title }, "Where this rule comes from")])); }))]
    : making.ctl ? [] : [h("p", { class: "note" }, "Nothing important was weak. It was only tidied.")]));
}
// The text, with each blank shown as [its name] in yellow until he has filled it.
function saidText(version, fills) {
  return version.parts.map((p) => h("p", {}, p.text.split(/(\[\[ask:[a-z0-9-]+\]\])/).map((bit) => {
    const id = /^\[\[ask:([a-z0-9-]+)\]\]$/.exec(bit)?.[1];
    if (!id) return bit;
    const q = version.questions.find((x) => x.id === id);
    return h("mark", { data: { filled: fills[id] ? "1" : "" }, title: q?.ask }, fills[id] || `[${q?.label ?? id}]`);
  })));
}
function paintPrompt() {
  const box = $("said");
  if (!box) return;
  const busy = Boolean(making.ctl), version = making.partial ?? S.read.version, fills = busy ? {} : fillsOf(S.answers);
  if (making.draft !== null) {
    const area = h("textarea", { id: "edit-words", "aria-label": "The better prompt", value: making.draft, rows: 14, spellcheck: true });
    area.addEventListener("input", () => { making.draft = area.value; });
    const done = () => {
      const text = area.value.trim();
      if (!text) { says("Leave some words in it, or press Cancel."); return; }
      if (LOOKS_SECRET.test(text)) { says("That looks like a password or key. Leave it out."); return; }
      S.read.version = COACH.fromHand(text, S.read.version, fillsOf(S.answers));
      for (const k of Object.keys(S.answers)) if (k.startsWith("x-")) delete S.answers[k]; // their words are in the text now
      S.mine = S.mine.filter((id) => !id.startsWith("x-"));
      making.draft = null; S.plan = null; save(); paintBetter();
    };
    box.replaceChildren(area, h("div", { class: "row" }, key("Done", done, { look: "go", mark: "check-bold", id: "edit-done" }), key("Cancel", () => { making.draft = null; paintBetter(); }, { mark: "x-bold", id: "edit-stop" })));
    area.focus({ preventScroll: true });
    return;
  }
  box.replaceChildren(h("div", { class: "said" }, version.parts.length ? saidText(version, fills) : h("p", { class: "note" }, busy ? "The better prompt appears here." : "")),
    ...(busy ? [] : [h("div", { class: "row" },
      key("Copy it", copyBetter, { look: "small", mark: "copy-fill", id: "copy-better" }),
      key("Edit it", () => { making.draft = briefOf(S.read, S.answers); paintBetter(); }, { look: "small", mark: "note-pencil-fill", id: "edit" }),
      key("Ask for a change", () => { const c = $("wish-box"); c.hidden = !c.hidden; if (!c.hidden) $("wish").focus(); }, { look: "small", mark: "magic-wand-fill", id: "ask-change" })), wishBox()]));
}
function wishBox() {
  const field = h("input", { id: "wish", "aria-label": "What should change?", placeholder: "Say what should change" });
  const go = () => { const change = field.value.trim(); if (!change) { field.focus(); return; } if (LOOKS_SECRET.test(change)) { says("That looks like a password or key. Leave it out."); return; } improve({ version: S.read.version, answers: fillsOf(S.answers), change }); };
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  return h("div", { class: "write", id: "wish-box", hidden: true }, field, key("Change it", go, { look: "go", mark: "arrow-right-bold", id: "wish-go" }));
}
async function copyBetter() {
  try { await navigator.clipboard.writeText(briefOf(S.read, S.answers)); says("Copied."); } catch (e) { says(`Copying did not work: ${e.message}`); }
}

// The right side: what type of project it is, which folder it needs, and how Claude will run it.
function paintNeeds() {
  const box = $("needs");
  if (!box) return;
  box.inert = making.draft !== null; // first Done or Cancel, so an edit is never dropped by going on
  if (box.inert) { $("better-keys").replaceChildren(); return; }
  if (making.ctl) {
    box.replaceChildren(h("p", { class: "note" }, "Next come the type of project and the folder it needs."));
    $("better-keys").replaceChildren(key("Stop", () => making.ctl?.abort(), { look: "small", mark: "stop-fill", id: "stop-better" }));
    return;
  }
  const { project, version } = S.read, a = S.answers, kind = kindById(a.kind), none = project.place === "none", same = project.kind === a.kind;
  const { route } = needsOf(S.read, a), n = left();
  const part = (title, ...inside) => h("section", { class: "need" }, h("h2", {}, title), ...inside);
  box.replaceChildren(...[
    none ? part("No project folder needed", h("p", {}, `${sentence(project.placeWhy || "one reply does this")} Copy the prompt and paste it into Claude.`))
      : part("Type of project",
        h("div", { class: "kind-is" }, key(kind.label, () => goAsk("kind", true), { relief: `${kind.icon}-fill`, look: "wide", sub: "Press to change", id: "kind-is" })),
        same && project.why && h("p", {}, sentence(project.why)),
        route && h("p", {}, "It uses your ", h("strong", {}, route.name), ` pipeline, which ${route.does}.`)),
    !none && part("Project folder", ...folderView()),
    version.use && part("Claude runs it with", h("p", { class: "use" }, h("strong", {}, a.effort === "picked" || none ? useWords(version.use) : answerLabel(asks().find((q) => q.id === "effort"), a.effort))),
      (a.effort === "picked" || none) && version.use.why && h("p", {}, sentence(version.use.why)),
      !none && h("div", { class: "row" }, key("Change", () => goAsk("effort", true), { look: "small", mark: "gauge-fill", id: "change-use" }))),
  ].filter(Boolean));
  $("better-keys").replaceChildren(...[
      none ? key("Copy the prompt", copyBetter, { look: "go lead-key", mark: "copy-fill", id: "use" })
        : key("Use this", () => goAsk(), { look: "go lead-key", mark: "check-bold", id: "use", sub: n ? `${n} quick ${n === 1 ? "question" : "questions"} left` : "Straight to the plan" }),
      none ? key("Make a project anyway", () => { project.place = "new"; save(); paintBetter(); }, { look: "small", mark: "folder-fill", id: "anyway" })
        : n > 1 && key("Pick the rest for me", pickRest, { look: "small", mark: "magic-wand-fill", id: "rest" }),
      key("Back to my own words", () => goWrite(), { look: "small", mark: "arrow-left-bold", id: "back" }),
  ].filter(Boolean));
}
function folderView() {
  const a = S.answers, old = a.fresh === false, { extra, bring } = needsOf(S.read, a), { project } = S.read;
  const change = h("div", { class: "row" }, key("Change", () => goAsk("fresh", true), { look: "small", mark: "folder-open-fill", id: "change-folder" }));
  if (old && !a.folder) return [h("p", {}, "It carries on with something you already have, but the folder is not clear."), h("div", { class: "row" }, key("Pick the folder", () => goAsk("folder", true), { mark: "folder-open-fill", id: "change-folder" }))];
  const row = (name, holds, what = "") => h("li", { data: { what } }, icon(/\.[a-z0-9]+$/i.test(name) && !name.endsWith("/") ? "file-fill" : "folder-fill", 20), h("span", { class: "path" }, name), holds && h("span", { class: "what" }, holds));
  const put = (list) => list.length > 0 && h("div", { class: "bring" }, h("h3", {}, "You put in"), h("ul", {}, list.map((b) => h("li", {}, b.what, !old && b.to && [" in ", h("span", { class: "path" }, `${b.to}/`)]))));
  const top = [h("p", { class: "path", id: "folder-path" }, `Projects\\${folderKey(S.bucket, S.name)}`),
    h("p", {}, `${old ? "You already have this one." : "A new folder."} ${old === (project.place === "existing") ? sentence(project.placeWhy) : ""}`),
    making.foldersUnread && h("p", { class: "problem" }, `Your folders could not be read, so it may have missed one you already have: ${making.foldersUnread}`)];
  if (!old) {
    const all = [...kindById(a.kind).folders.map((f) => row(`${f}/`, HOLDS[f])), ...extra.map((x) => row(`${x.name}/`, x.holds, "extra")), h("li", { class: "more" }, "and the plan, the live roadmap and Claude’s rules")];
    return [...top, h("ul", { class: "tree" }, all), put(bring), change];
  }
  const tree = h("ul", { class: "tree" });
  if (pc.state === "ready") peek(folderDir(S.bucket, S.name)).then((names) => tree.replaceChildren(...names.slice(0, 7).map((x) => row(x, "")), ...(names.length > 7 ? [h("li", { class: "more" }, `and ${names.length - 7} more`)] : []), row("docs/KICKOFF.md", "Added: the plan", "extra"), row(".pipeline/", "Added: the live roadmap", "extra"))).catch((e) => tree.replaceChildren(h("li", { class: "problem" }, `The folder could not be read: ${e.message}`)));
  return [...top, h("p", {}, "Nothing already in it is replaced."), tree, put(bring), change];
}

// ---------- look-up ----------

const context = () => {
  const a = S.answers, name = S.name, kind = kindById(a.kind), needs = needsOf(S.read, a);
  return { name, slug: slugOf(name), bucket: S.bucket, dir: folderDir(S.bucket, name), answers: a, questions: asks(), kind, plan: S.plan, musts: S.plan.musts ??= mustsFor(a, S.read), run: runFor(a, S.read),
    needs, folders: [...kind.folders, ...needs.extra.map((x) => x.name)], brief: briefOf(S.read, a),
    date: new Date().toLocaleDateString("en-CA"), stamp: new Date().toISOString() };
};

function setPlace() {
  const a = S.answers;
  if (a.fresh === false && a.folder) { [S.bucket, S.name] = splitKey(a.folder); S.placed = null; }
  else { S.bucket = S.placed?.bucket ?? bucketFor(a); S.name = S.placed?.name || (S.read?.project.name ?? suggestName(a.idea, kindById(a.kind))); }
}
function finishAsking() {
  const a = S.answers, { route } = needsOf(S.read, a), { musts, edited } = S.plan ?? {};
  S.plan = draftPlan(a);
  if (edited === a.kind) Object.assign(S.plan, { musts, edited }); // a list he changed stays his
  if (route) S.plan.tools = [...new Set([route.run.startsWith("/") ? route.run : route.name, ...S.plan.tools])];
  setPlace();
  save();
  if (a.lookup && pc.state === "ready") goLook();
  else goPlan();
}

let looking = null;
function goLook(change) {
  const list = h("ol", { class: "finds", id: "finds" });
  const count = h("p", { class: "note", id: "look-note" }, "This takes one to five minutes. You can leave it running.");
  const began = Date.now();
  const view = () => {
    pipe.draw({ mode: "plan", parts: S.plan.phases.map((p) => ({ id: p.id, label: p.title, state: "todo" })), goal: "todo" });
    show("look", head(change ? "Changing the plan" : "Looking up the best way", null), count, h("div", { class: "tray finds-tray" }, list),
      h("nav", { class: "under" }, key(change ? "Keep the old plan" : "Skip this", () => goPlan(), { look: "small", mark: "x-bold", id: "skip" })));
  };
  view();
  const told = () => {
    const s = Math.round((Date.now() - began) / 1000);
    count.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} so far. ${list.children.length ? `${list.children.length} ${list.children.length === 1 ? "search or page" : "searches and pages"}.` : "Starting Claude."}`;
  };
  const tick = setInterval(told, 1000);
  const ctx = context();
  const deep = ["best", "allout"].includes(S.answers.effort);
  let skills = [], run = null, stopped = false;
  const mine = looking = { view, stop: () => { stopped = true; clearInterval(tick); run?.stop(); } };
  (async () => {
    skills = S.answers.private ? [] : await listSkills(); // their descriptions can name people and clients
    if (stopped) throw new Error("stopped");
    run = lookup({ prompt: lookupPrompt(ctx, change, skills), schema: PLAN_SCHEMA, model: deep ? "opus" : "sonnet", effort: deep ? "high" : "medium" },
      (step) => { list.prepend(h("li", {}, step.text)); told(); });
    return run.promise;
  })().then((plan) => { if (looking === mine) adopt(plan, Boolean(change || S.read), skills); }) // a name he has already seen stays
    .then(() => null, (e) => e).then((e) => {
      clearInterval(tick);
      if (looking !== mine) return;
      looking = null;
      const problem = e ? `The look-up did not finish: ${e.message} The plan below is the ${S.plan.looked ? "last one" : "standard one"}. Press Look it up to try again.` : "";
      if (!e) notify(`The plan for ${S.name.replaceAll("-", " ")} is ready to look at.`);
      if (S.screen === "look") goPlan(problem); // he may be looking at his other pipelines
      else says(e ? `The look-up did not finish: ${e.message}` : "The plan is ready. Press Back to my plan.");
    });
}
// The look-up's words come partly from web pages: one line, no code fences or markup, a hard length.
const plain = (s, most = 160) => String(s ?? "").replace(/[`<>#*]/g, "").replace(/\s*—\s*/g, ", ").replace(/\s+/g, " ").trim().slice(0, most).trim().replace(/[.]+$/, "");
function webAddress(text) {
  if (!URL.canParse(String(text ?? ""))) return "";
  const url = new URL(text);
  if (url.protocol !== "https:" || url.username || url.href.length > 500) return "";
  return url.href.replace(/\(/g, "%28").replace(/\)/g, "%29");
}
const RISKY = /\b(install|download|npm|pip|curl|winget|publish|deploy|upload|send|e-?mail|buy|pay|order|delete)/i;
const taskWords = (t) => [t, RISKY.test(t) && h("span", { class: "first" }, "Asks you first")];
function adopt(plan, keepName, skills) {
  const known = new Set([...S.plan.tools, ...skills.map((k) => k.name)]);
  if (!Array.isArray(plan.phases) || !plan.phases.length) throw new Error("the plan came back empty.");
  S.plan = {
    goal: S.answers.private ? S.plan.goal : `${plain(plan.goal || S.plan.goal, 400)}.`, lead: plain(plan.lead, 80) || S.plan.lead, looked: true,
    musts: S.plan.musts, edited: S.plan.edited,
    phases: withUiStep(withSafety(plan.phases.slice(0, 9).map((p, i) => ({ id: `p${i + 1}`, title: plain(p.title, 40), expert: plain(p.expert, 100), result: plain(p.result), tasks: p.tasks.slice(0, 6).map((t) => plain(t)).filter(Boolean), proof: plain(p.proof), keep: true })), S.answers.kind), S.answers.kind),
    tools: [...new Set(plan.tools ?? [])].filter((t) => known.has(t)), notes: (plan.notes ?? []).slice(0, 6).map((n) => `${plain(n, 260)}.`),
    sources: (plan.sources ?? []).slice(0, 12).map((s) => ({ title: plain(s.title), url: webAddress(s.url) })).filter((s) => s.url).map((s) => ({ ...s, title: s.title || s.url })),
  };
  if (!keepName && !S.placed?.name && S.answers.fresh !== false && NAME_OK.test(plan.name ?? "") && plan.name.length <= 40) S.name = plan.name;
  save();
}

// ---------- plan ----------

let picked = "p1";
function goPlan(problem = "") {
  const plan = S.plan;
  plan.musts ??= mustsFor(S.answers, S.read);
  if (!plan.phases.some((p) => p.id === picked)) picked = plan.phases[0].id;
  drawPlanPipe();
  const old = S.answers.fresh === false;
  const nameField = h("input", { id: "name", "aria-label": "Folder name", value: S.name, disabled: old });
  nameField.spellcheck = false;
  const where = h("p", { class: "path", id: "where" });
  const nameProblem = h("p", { class: "problem", role: "alert", id: "name-problem" });
  const paintWhere = () => { where.textContent = `Projects\\${folderKey(S.bucket, S.name)}`; };
  const okName = () => {
    if (old || NAME_OK.test(S.name)) { nameProblem.textContent = ""; return true; }
    nameProblem.textContent = "Start each word with a capital or a number and join words with a hyphen, for example Honey-Farm-Logo.";
    return false;
  };
  nameField.addEventListener("input", () => { S.name = nameField.value.trim().replace(/\s+/g, "-"); (S.placed ??= {}).name = S.name; save(); paintWhere(); okName(); });
  paintWhere();
  const buckets = h("div", { class: "buckets", role: "group", "aria-label": "Where to keep it" }, BUCKETS.map((b) =>
    key(b, (e) => { S.bucket = b; (S.placed ??= {}).bucket = b; save(); paintWhere(); for (const k of buckets.children) k.setAttribute("aria-pressed", String(k.textContent === b)); }, { look: "small", pressed: S.bucket === b, disabled: old })));
  show("plan",
    h("div", { class: "plan-top" }, head("Here is the plan", plan.goal), h("p", { class: "lead" }, `Led by: ${plan.lead}`)),
    problem && h("p", { class: "banner", role: "alert" }, icon("warning-fill", 22), h("span", {}, problem)),
    h("div", { class: "change", id: "change", hidden: true }),
    h("div", { class: "plan-grid" },
      h("div", { class: "plan-left" },
        h("section", { class: "panel phase", id: "phase", "aria-live": "polite" }),
        h("details", { class: "whole", open: true }, fold("See every phase and task"), h("ol", {}, plan.phases.map((p) => h("li", {}, h("h3", {}, p.title), h("ul", {}, p.tasks.map((t) => h("li", {}, taskWords(t)))))))),
        (plan.notes.length || plan.sources.length) ? h("section", { class: "found" }, h("h2", {}, "What the look-up changed"),
          h("ul", {}, plan.notes.map((n) => h("li", {}, n))),
          plan.sources.length > 0 && h("details", {}, fold(plan.sources.length === 1 ? "The page it read" : `The ${plan.sources.length} pages it read`), h("ul", { class: "links" }, plan.sources.map((s) => h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.title)))))) : null),
      h("section", { class: "side" },
        h("div", { class: "named" }, h("h2", {}, old ? "Working in" : "Name and place"), nameField, buckets, where, nameProblem),
        h("div", { class: "musts", id: "musts" }),
        h("nav", { class: "under main" },
          key(old ? "Start it" : "Build it", () => { if (okName()) goBuild(); else nameField.focus(); }, { look: "go lead-key", mark: "play-fill", id: "build", legend: "Enter" }),
          key("Change the plan", openChange, { look: "small", mark: "note-pencil-fill", id: "change-key" }),
          key(plan.looked ? "Look it up again" : "Look it up", () => (pc.state === "ready" ? goLook() : explainAccess("look up the best way")), { look: "small", mark: "magnifying-glass-bold", id: "again" }),
          key("Back to the questions", () => goAsk(S.answers.lookup === undefined ? undefined : "lookup"), { look: "small", mark: "arrow-left-bold", id: "back" })))));
  paintPhase();
  paintMusts();
}
// What the result is judged by. He sees it before anything is built and can change every line.
function paintMusts() {
  const own = (list) => { S.plan.musts = list; S.plan.edited = S.answers.kind; save(); paintMusts(); $("must-words").focus({ preventScroll: true }); };
  const field = h("input", { id: "must-words", "aria-label": "One more thing that must be true", placeholder: "Add a line", maxLength: 140 });
  const add = () => {
    const t = field.value, list = mustLines([...S.plan.musts, t], MOST_MUSTS + 1);
    if (LOOKS_SECRET.test(t)) says("That looks like a password or a key, so it was not added.");
    else if (list.length > MOST_MUSTS) says(`${MOST_MUSTS} lines is the most. Take one out first.`);
    else if (list.length === S.plan.musts.length) field.focus();
    else own(list);
  };
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const drop = (m) => { if (S.plan.musts.length === 1) says("Keep at least one line."); else own(S.plan.musts.filter((x) => x !== m)); };
  $("musts").replaceChildren(h("h2", {}, "It is finished when"),
    h("ul", {}, S.plan.musts.map((m) => h("li", {}, h("span", {}, m), h("button", { type: "button", class: "drop", title: "Take it out", "aria-label": `Take out: ${m}`, onclick: () => drop(m) }, icon("x-bold", 16))))),
    h("div", { class: "write" }, field, key("Add", add, { look: "small", mark: "plus-bold", id: "must-add" })));
}
function drawPlanPipe() {
  const kept = S.plan.phases.filter((p) => p.keep).length;
  app.phases = kept;
  pipe.draw({ mode: "plan", current: picked, goal: "todo", parts: S.plan.phases.map((p) => ({ id: p.id, label: p.title, sub: p.keep ? "" : "Left out", state: p.keep ? "todo" : "off" })) });
}
function paintPhase() {
  const i = S.plan.phases.findIndex((p) => p.id === picked), p = S.plan.phases[i], n = S.plan.phases.length;
  const set = (keep) => {
    if (!keep && S.plan.phases.filter((x) => x.keep).length <= 1) { says("Keep at least one phase."); return; }
    p.keep = keep;
    save();
    if (i + 1 < n && keep) picked = S.plan.phases[i + 1].id;
    drawPlanPipe(); paintPhase();
  };
  $("phase").replaceChildren(
    h("div", { class: "phase-words" },
      h("p", { class: "count" }, `Phase ${i + 1} of ${n}`),
      h("h2", {}, p.title),
      h("p", { class: "result" }, `${p.result}.`),
      h("ul", { class: "tasks" }, p.tasks.map((t) => h("li", {}, h("i", {}), h("span", {}, taskWords(t))))),
      h("dl", {}, h("div", {}, h("dt", {}, "Who does it"), h("dd", {}, p.expert)), h("div", {}, h("dt", {}, "Done when"), h("dd", {}, `${p.proof}.`)))),
    h("div", { class: "keep", role: "group", "aria-label": `Keep ${p.title}?` },
      h("p", {}, "Keep this phase?"),
      key("Yes", () => set(true), { look: "go", mark: "check-bold", id: "keep-yes", legend: "Y", pressed: p.keep }),
      key("No", () => set(false), { mark: "x-bold", id: "keep-no", legend: "N", pressed: !p.keep })));
}
function openChange() {
  if (pc.state !== "ready") return explainAccess("change the plan");
  const box = $("change");
  box.hidden = false;
  const keys = h("div", { class: "row" }, CHANGES.map(([label, text]) => key(label, () => goLook(text), { look: "small" })));
  if (S.answers.private) { // the look-up uses the web, so private work gets the keys only
    box.replaceChildren(h("h2", {}, "What should change?"), keys, h("p", { class: "note" }, "This project is private, so there is no box to type in here. Tell Claude the rest once it has started."));
    keys.querySelector("button").focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
    return;
  }
  const field = h("input", { id: "change-words", "aria-label": "What should change?", placeholder: "Or say what to change" });
  const go = () => {
    const t = field.value.trim();
    if (!t) { field.focus(); return; }
    if (LOOKS_SECRET.test(t)) { says("That looks like a password or key. Leave it out."); return; }
    goLook(t);
  };
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  box.replaceChildren(h("h2", {}, "What should change?"), keys, h("div", { class: "write" }, field, key("Change it", go, { look: "go", mark: "arrow-right-bold", id: "change-go" })));
  field.focus({ preventScroll: true });
  box.scrollIntoView({ block: "nearest" });
}

// ---------- access ----------

const ACCESS = {
  checking: ["One moment", "Checking whether this window can reach your PC."],
  none: ["This needs the app on your PC", "A browser or phone cannot install it. Open this page inside the Claude desktop app and press Install as app at the top. Your answers and plan are saved."],
  install: ["Install it once", "As an app it can make folders, start Claude Code and show the terminal. Claude shows you what you are agreeing to."],
  open: ["Open the installed app", "It is in your Start menu and on your desktop as Pipeline. The building happens in that window."],
  ask: ["Let it work on this PC", "It needs to write the project folder and run Claude Code. Claude asks you once, and again after each update."],
  denied: ["Access is turned off", "You said no earlier, so it cannot make folders or start Claude Code. You can turn it on in the permissions window."],
  "other-system": ["Windows only for now", "The building part is made for Windows. Planning works here."],
};
// The one press that gets this window closer to his PC. The key at the top does it from every screen.
// `act` calls the desktop first thing: Claude refuses a call that does not come straight from a press.
const REACH = {
  install: { label: "Install as app", mark: "desktop-fill", act: async () => {
    const r = await pc.desktop.install.request();
    if (r === "installed") { pc.state = "open"; return "Claude is installing Pipeline. Then open it from your Start menu or desktop."; }
    if (r === "cancelled") return "Nothing was installed. Press Install as app again when you want it.";
    throw new Error(`Claude did not install it (${r}). The menu of this page has Install as app too.`);
  } },
  open: { label: "Open the app", mark: "arrow-square-out-bold", act: async () => {
    const r = await pc.desktop.install.open?.();
    return r === "opened" || r === "cancelled" ? "" : "Open Pipeline from your Start menu or desktop.";
  } },
  ask: { label: "Connect this PC", mark: "desktop-fill", act: connectNow },
  denied: { label: "Turn access on", mark: "desktop-fill", act: connectNow },
};
async function connectNow() {
  await allow();
  return pc.state === "ready" ? "Connected. This window can make folders and run Claude Code." : "Not connected yet. Press the key at the top when you want to.";
}
async function reach(tell = says) {
  try { const line = await REACH[pc.state].act(); connected(); if (line) says(line); }
  catch (e) { tell(`That did not work: ${e.message}`); }
}
// What the PC adds to the screen he is on.
function connected() {
  paintLink();
  if (pc.state !== "ready") return;
  if (S.screen === "access") goPlan();
  else if (S.screen === "run") goRun();
  else if (S.screen === "shelf") goShelf();
  else if (S.screen === "better" && S.read) paintBetter();
  else if (S.screen === "ask" && S.at === "folder") goAsk(S.at);
}
function explainAccess(purpose) {
  const [title, text] = ACCESS[pc.state] ?? ACCESS.none;
  const problem = h("p", { class: "problem", role: "alert" });
  const main = REACH[pc.state];
  const go = async () => {
    const was = pc.state;
    await reach((t) => { problem.textContent = t; });
    if (S.screen === "access" && pc.state !== was && pc.state !== "ready") explainAccess(purpose);
  };
  show("access", head(title, text), problem,
    h("nav", { class: "under main" },
      main && key(main.label, go, { look: "go lead-key", mark: "check-bold", id: "access" }),
      key("Copy the full prompt", copyPrompt, { mark: "copy-fill", id: "copy" }),
      cloud.db && !S.answers.private && key("Save it for my PC", saveDraft, { mark: "floppy-disk-fill", id: "save-draft" }),
      key("Back to the plan", () => goPlan(), { look: "small", mark: "arrow-left-bold", id: "back" })));
}
async function copyPrompt() {
  try { await navigator.clipboard.writeText(kickoff({ ...context(), plan: keptPlan() })); says("Copied. Paste it into Claude Code in an empty folder."); }
  catch (e) { says(`Copying did not work: ${e.message}`); }
}
async function saveDraft() {
  const s = S, c = context();
  try {
    await pushCloud({ slug: c.slug, name: c.name, kind: c.kind.id, goal: c.plan.goal, status: "draft", updated: c.stamp, ask: "", phases: keptPlan().phases.map((p) => ({ title: p.title, status: "todo", done: 0, total: p.tasks.length })), draft: JSON.stringify({ words: S.words, read: S.read, mine: S.mine, answers: S.answers, plan: S.plan, name: S.name, bucket: S.bucket, placed: S.placed }) });
    if (s.answers.private) { S.gone.push(c.slug); save(); sweepGone(true); return; } // he said so while it was being saved
    S.gone = S.gone.filter((x) => x !== c.slug);
    if (S === s) {
      if (S.saved && S.saved !== c.slug) takeBack(); // renamed since: the old copy goes
      S.saved = c.slug;
    }
    save();
    says("Saved. It is waiting under My pipelines on your PC.");
  } catch (e) { says(`It could not be saved: ${e.message}`); }
}
function keptPlan() {
  const phases = S.plan.phases.filter((p) => p.keep).map((p, i) => ({ ...p, id: `p${i + 1}` }));
  return { ...S.plan, phases };
}

// ---------- make ----------

async function goBuild() {
  if (pc.state !== "ready") return explainAccess("build it");
  // What he answered when he pressed Build it. He can start something else while this runs, and S is about that then.
  const s = S, ctx = { ...context(), answers: { ...S.answers }, plan: keptPlan(), session: crypto.randomUUID() };
  const fresh = ctx.answers.fresh !== false, hidden = Boolean(ctx.answers.private);
  const refuse = async () => {
    if (fresh) return await pc.desktop.fs.exists(ctx.dir) && (await pc.desktop.fs.readdir(ctx.dir)).length ? `A folder called ${ctx.name} is already there with things in it. Change the name, or go back and answer No to "Is this brand new?".` : "";
    return (await listFolders()).some((f) => f.dir.toLowerCase() === ctx.dir.toLowerCase()) ? "" : `There is no folder called ${folderKey(ctx.bucket, ctx.name)} in your projects. Go back to the questions and pick it, or answer Yes to "Is this brand new?".`;
  };
  const no = await refuse().catch((e) => `Your projects folder could not be read: ${e.message}`);
  if (S !== s || S.screen !== "plan") return;
  if (no) { goPlan(no); return; }
  const list = h("ol", { class: "made", id: "made" });
  const note = h("p", { class: "note path", id: "make-note" }, ctx.dir);
  show("make", head("Making the project", null), note, h("div", { class: "tray made-tray" }, list));
  const line = (text, what) => { const li = h("li", { data: { what } }, icon({ new: "check-bold", kept: "minus-bold", renewed: "arrow-counter-clockwise-bold", wrong: "warning-fill" }[what], 18), h("span", { class: "path" }, text), h("span", { class: "what" }, { new: "", kept: "Yours, not touched", renewed: "Updated", wrong: "Needs a look" }[what])); list.append(li); li.scrollIntoView({ block: "nearest" }); return li; };
  try {
    if (!pc.claude) throw new Error("Claude Code was not found on this PC. Install it, then press Build it again.");
    await need("node", "--version", "The live roadmap");
    if (fresh) { await need("git", "--version", "The project history"); await gitKnowsYou(); }
    const files = projectFiles(ctx);
    await writeProject(ctx.dir, files, ctx.stamp, (f) => { if (!f.path.endsWith(".gitkeep")) line(f.path, f.what); else line(f.path.replace("/.gitkeep", ""), f.what); });
    if (fresh) line(await startHistory(ctx.dir) === "new" ? "First version saved in git" : "Git history", "new");
    const check = await checkLayout(ctx.dir);
    if (check.ran) line(check.pass ? "Layout check passed" : `Layout check: ${check.text.split("\n").length} things for Claude to fix`, check.pass ? "new" : "wrong");
    if (hidden && !S.gone.includes(ctx.slug)) S.gone.push(ctx.slug); // a copy saved on another device under this name
    const had = S === s && Boolean(S.saved);
    if (S === s) {
      S.project = { dir: ctx.dir, name: ctx.name, slug: ctx.slug, session: ctx.session, model: ctx.run.model, effort: ctx.run.effort, fresh, place: "here", private: hidden };
      if (S.saved === ctx.slug && !hidden) S.saved = null; // its live progress is written over the plan
      else if (S.saved) { S.gone.push(S.saved); S.saved = null; }
    }
    save();
    if (cloud.db) sweepGone(had);
    if (S !== s || S.screen !== "make") {
      if (S.screen === "shelf") goShelf(); // now it is on the list
      says(`${ctx.name.replaceAll("-", " ")} is made. Open it under My pipelines to start Claude.`);
      return;
    }
    says("The project is made. Starting Claude Code.");
    await wait(900);
    if (S === s && S.screen === "make") goRun({ start: true });
  } catch (e) {
    if (S !== s || S.screen !== "make") { says(`${ctx.name.replaceAll("-", " ")} was not made: ${e.message}`); return; }
    note.replaceChildren(h("span", { class: "problem", role: "alert" }, `It stopped: ${e.message}`));
    stage.querySelector(".view").append(h("nav", { class: "under" }, key("Back to the plan", () => goPlan(), { look: "small", mark: "arrow-left-bold", id: "back" })));
  }
}

// ---------- run ----------

const run = { map: null, live: null, seen: "", seenLive: "", missing: [], term: null, pty: null, fit: null, picked: null, tail: "", trust: false, sent: "", timer: 0, problem: "", unread: "" };
// Folder to terminal. run.pty is the one on screen; Claude in another project works on, and nothing typed here can reach it.
const terminals = new Map();
const roomOf = (p) => p.dir.toLowerCase();

function goRun({ start = false } = {}) {
  const p = S.project;
  hasStarted = false; ownFiles = [];
  run.map = null; run.live = null; run.missing = []; run.seen = run.seenLive = ""; run.picked = null; run.problem = run.unread = ""; run.sent = ""; run.trust = false;
  const pty = run.pty = terminals.get(roomOf(p)) ?? null;
  run.tail = ""; run.began = false;
  show("run",
    h("div", { class: "run-top" },
      h("div", { class: "head" }, h("h1", { tabIndex: -1, "data-head": true }, p.name.replaceAll("-", " ")), h("p", { class: "status", id: "status", role: "status" })),
      h("div", { class: "row tools" },
        key("Open folder", () => tool(() => pc.desktop.shell.openPath(p.dir)), { look: "small", mark: "folder-open-fill", id: "open-folder" }),
        key("Continue in Claude desktop", moveToDesktop, { look: "small", mark: "arrow-square-out-bold", id: "to-desktop" }),
        !p.private && key("Copy the brief for a Claude Project", copyPack, { look: "small", mark: "copy-fill", id: "copy-pack", title: "Text to paste into a Claude Project" }))),
    h("div", { class: "run-grid" },
      h("section", { class: "panel progress", id: "progress", "aria-label": "Progress" }),
      h("section", { class: "machine", "aria-label": "Claude Code terminal" },
        h("div", { class: "glass" }, h("div", { id: "term" }), h("div", { class: "glass-on" })),
        h("div", { class: "deck", id: "deck" }))));
  mountTerminal();
  fadeAway(stage.querySelector(".glass-on"), glassTime(), GLASS_IN);
  const { cols, rows } = run.term;
  if (pty) pty.resize(cols, rows - 1).then(() => pty.resize(cols, rows)).catch(() => {}); // a new size makes Claude draw its screen again
  if (start) launch();
  else findBegun();
  poll();
}
function findBegun() {
  const p = S.project;
  if (pc.state === "ready") hasBegun(p).then((b) => { if (S.project !== p) return; hasStarted = b; paintDeck(); }).catch(trouble);
}

const termTheme = () => {
  const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(n).trim();
  return { background: c("--glass"), foreground: c("--text-primary"), cursor: c("--accent"), cursorAccent: c("--bg-input"), selectionBackground: c("--accent-border"), black: "#151918", brightBlack: "#7E8A85", red: "#F08A7B", brightRed: "#FFA396", green: "#6FD39B", brightGreen: "#93E6B6", yellow: "#F2C75C", brightYellow: "#FFDB85", blue: "#8DB7E8", brightBlue: "#AECFF5", magenta: "#D3A6DD", brightMagenta: "#E4C2EC", cyan: "#7FCFCB", brightCyan: "#A3E4E0", white: "#D5DBD8", brightWhite: "#FFFFFF" };
};
new MutationObserver(() => { if (run.term) run.term.options.theme = termTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
function mountTerminal() {
  run.term?.dispose();
  const term = run.term = new Terminal({
    fontFamily: '"JetBrains Mono", "Cascadia Mono", Consolas, monospace', fontSize: innerWidth >= 2000 ? 16 : 14, lineHeight: 1.2, scrollback: 8000, cursorBlink: false, allowProposedApi: false,
    theme: termTheme(),
  });
  run.fit = new FitAddon.FitAddon();
  term.loadAddon(run.fit);
  term.open($("term"));
  run.fit.fit();
  document.fonts.load('14px "JetBrains Mono"').then(() => { if (run.term === term) { term.options.fontFamily = `${term.options.fontFamily} `; run.fit.fit(); } }).catch((e) => console.warn("Terminal font not loaded:", e.message));
  term.onData((d) => run.pty?.write(d).catch((e) => trouble(e)));
  term.onResize(({ cols, rows }) => run.pty?.resize(cols, rows).catch(() => {})); // the process may have just ended
  run.watch?.disconnect();
  run.watch = new ResizeObserver(() => { if ($("term")?.clientWidth) run.fit.fit(); });
  run.watch.observe($("term"));
}
const trouble = (e) => { run.problem = e.message; paintDeck(); };

// Starts Claude Code, or carries on in the same conversation.
let hasStarted = false, ownFiles = [];
async function launch(say) {
  const p = S.project;
  if (pc.state !== "ready") { paintDeck(); return; }
  try { hasStarted = await hasBegun(p); ownFiles = p.fresh ? [] : await ownSettings(p.dir); }
  catch (e) { if (S.project === p) trouble(e); return; }
  if (S.project !== p) return; // he opened another project meanwhile
  const resume = hasStarted;
  let line;
  try { line = claudeLine({ ...p, resume, say: say ?? (resume ? "Carry on from the roadmap in .pipeline/roadmap.json." : "Read docs/KICKOFF.md and carry it out. Start with phase p1.") }); }
  catch (e) { trouble(e); return; }
  if (run.pty) run.pty.kill().catch(() => {});
  run.term.reset();
  run.tail = ""; run.trust = false; run.problem = ""; run.began = false; run.live = null;
  const pty = run.pty = openTerminal({ dir: p.dir, cols: run.term.cols, rows: run.term.rows, line });
  terminals.set(roomOf(p), pty);
  const closed = () => { if (terminals.get(roomOf(p)) === pty) terminals.delete(roomOf(p)); };
  pty.onData((d) => {
    if (run.pty !== pty) return;
    run.term.write(d);
    run.tail = (run.tail + d).slice(-6000);
    const words = run.tail.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(?:\x07|\x1b\\)|\s+/g, "").toLowerCase();
    const trust = !run.began && /trustthisfolder|trustthefiles/.test(words);
    if (trust !== run.trust) { run.trust = trust; paintDeck(); }
  });
  pty.onExit(() => { closed(); if (run.pty === pty) { run.pty = null; paintDeck(); } });
  pty.onError((e) => { closed(); if (run.pty === pty) { run.pty = null; trouble(e); } });
  p.place = "here";
  save();
  paintDeck();
}

// A new conversation that knows nothing yet. It reads the note step.mjs writes after every phase.
async function startFresh() {
  const p = S.project, file = `${p.dir}\\.pipeline\\roadmap.json`, session = crypto.randomUUID();
  try {
    const old = run.pty;
    run.pty = null;
    await old?.kill();
    await pc.desktop.fs.writeFile(file, `${JSON.stringify({ ...await readJson(file), session }, null, 2)}\n`, "utf8"); // so it opens again from My pipelines
    Object.assign(p, { session, place: "here" });
    save();
    if (S.project === p) await launch("Read .pipeline/HANDOFF.md if it is there, then CLAUDE.md and docs/KICKOFF.md, and carry on from the roadmap.");
  } catch (e) { if (S.project === p) trouble(e); }
}
async function send(text) {
  const words = text.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  const pty = run.pty;
  if (!pty) return launch(words);
  await pty.write(words);
  await wait(160); // Claude Code reads text and Enter sent together as a paste
  await pty.write("\r");
}
// An option's text comes from a file, so it is always sent as an answer, never as a command.
const answerAsk = (option) => send(`My answer: ${String(option).slice(0, 200)}`);

// Claude Code's trust question is a list, and which line starts selected differs between versions.
// This reads the screen, moves to the wanted line, checks it got there, and only then presses Enter.
async function answerTrust(yes) {
  const want = yes ? /yes, .*trust/i : /no, exit/i;
  const look = () => {
    const b = run.term.buffer.active, rows = [];
    for (let i = 0; i < b.length; i++) rows.push(b.getLine(i).translateToString(true));
    return { at: rows.findLastIndex((r) => /[❯>]\s*\d*\.?\s*(yes|no)\b/i.test(r)), to: rows.findLastIndex((r) => want.test(r)) };
  };
  const pty = run.pty;
  for (let i = 0; i < 6; i++) {
    if (run.pty !== pty) return;
    const { at, to } = look();
    if (at < 0 || to < 0) break;
    if (at === to) { run.trust = false; run.began = true; await press("\r"); paintDeck(); return; }
    await press(to > at ? "\x1b[B" : "\x1b[A");
    await wait(250);
  }
  says("Please answer this one in the terminal: click it, use the arrow keys, then Enter.");
}
const press = (k) => run.pty?.write(k).catch(trouble);

async function moveToDesktop() {
  const p = S.project;
  if (!run.pty) { says("Start the terminal first, then move it."); return; }
  const note = "Carry on from the roadmap in .pipeline/roadmap.json.";
  navigator.clipboard.writeText(note).catch(() => {});
  try {
    if (run.live?.state === "working") { await press("\x1b"); await wait(900); }
    if (S.project !== p) return;
    await send("/desktop");
    p.place = "desktop";
    save(); paintDeck();
    says(`Moved. In Claude desktop, paste the line that was just copied: ${note}`);
  } catch (e) { trouble(e); }
}
async function copyPack() {
  try { await navigator.clipboard.writeText(await pc.desktop.fs.readFile(`${S.project.dir}\\docs\\claude-project.md`, "utf8")); says("Copied. Paste each part into the settings of a new Claude Project."); }
  catch (e) { says(`Copying did not work: ${e.message}`); }
}
async function tool(work) { try { await work(); } catch (e) { says(`That did not work: ${e.message}`); } }

// Reads the roadmap and Claude's state from the project folder.
async function poll() {
  clearTimeout(run.timer);
  if (S.screen !== "run") return;
  const project = S.project, left = () => S.screen !== "run" || S.project !== project; // what was read is about another project now
  if (pc.state === "ready") {
    const dir = `${project.dir}\\.pipeline`;
    try {
      const text = await pc.desktop.fs.readFile(`${dir}\\roadmap.json`, "utf8");
      if (left()) return;
      if (text !== run.seen) { const before = run.map; run.map = JSON.parse(text); run.seen = text; tellChanges(before, run.map); paintRun(); }
      const missing = ["done", "review"].includes(run.map.status) ? [] : await notBrought(project.dir, run.map.bring);
      if (left()) return;
      if (JSON.stringify(missing) !== JSON.stringify(run.missing)) { run.missing = missing; paintRun(); }
      if (await pc.desktop.fs.exists(`${dir}\\live.json`)) {
        const live = await pc.desktop.fs.readFile(`${dir}\\live.json`, "utf8");
        if (left()) return;
        const late = JSON.parse(live).state === "ended" && JSON.parse(live).session !== S.project.session; // the conversation before this one closing
        if (live !== run.seenLive && !late) {
          const first = run.seenLive === "" && !run.pty;
          run.live = JSON.parse(live); run.seenLive = live; run.trust = false;
          if (run.pty) { run.began = true; hasStarted = true; }
          if (run.live.source === "clear" && UUID.test(run.live.session)) { S.project.session = run.live.session; save(); }
          if (!first && run.live.state === "needs" && !document.hasFocus()) notify(`${S.project.name.replaceAll("-", " ")} needs you: ${run.live.message}`);
          paintRun();
        }
      }
      if (run.unread) { if (run.problem === run.unread) run.problem = ""; run.unread = ""; paintDeck(); } // it can be read again
    } catch (e) {
      if (left()) return;
      run.problem = run.unread = `The roadmap could not be read: ${e.message}`;
      paintDeck();
    }
  } else paintDeck();
  run.timer = setTimeout(poll, document.hidden ? 5000 : 1500);
}
function tellChanges(before, now) {
  if (!S.project.private && !now.private) pushCloud(summary(now)).catch((e) => console.warn("Not saved for your other devices:", e.message));
  if (!before) return;
  const name = S.project.name.replaceAll("-", " ");
  for (const p of now.phases) {
    if (p.status !== "done" || before.phases.find((x) => x.id === p.id)?.status === "done") continue;
    says(`${p.title} is done.`);
    if (!document.hasFocus()) notify(`${name}: ${p.title} is done.`);
  }
  if (now.ask && now.ask.at !== before.ask?.at && !document.hasFocus()) notify(`${name} asks: ${now.ask.q}`);
  if (now.status === "done" && before.status !== "done") notify(`${name} is finished.`);
}

const STATE_WORDS = { ready: "Claude is starting", working: "Claude is working", waiting: "Claude has paused", needs: "Claude needs you", ended: "Claude has closed" };
function paintRun() {
  const map = run.map;
  if (!map || S.screen !== "run") return;
  const now = map.phases.find((p) => p.status === "working") ?? map.phases.find((p) => p.status === "failed") ?? map.phases.find((p) => p.status === "todo") ?? map.phases.at(-1);
  const current = run.picked ?? now.id;
  app.done = map.phases.filter((p) => p.status === "done").length;
  app.asking = Boolean(map.ask);
  pipe.draw({
    mode: "run", current, goal: map.status === "done" ? "done" : "todo",
    parts: map.phases.map((p) => {
      const done = p.tasks.filter((t) => t.status === "done").length;
      const asks = map.ask && p.id === now.id;
      return { id: p.id, label: p.title, sub: p.status === "working" || asks ? `${done} of ${p.tasks.length} done` : "", state: asks ? "needs" : p.status, level: p.tasks.length ? done / p.tasks.length : 0 };
    }),
  });
  const p = map.phases.find((x) => x.id === current) ?? now;
  const words = { todo: "Not started", working: "Now", done: "Done", failed: "Stuck" }[p.status];
  $("progress").replaceChildren(...[
    h("p", { class: "count" }, `Phase ${map.phases.indexOf(p) + 1} of ${map.phases.length}, ${words.toLowerCase()}`),
    h("h2", {}, p.title), h("p", { class: "result" }, `${p.result}.`),
    h("ul", { class: "tasks" }, p.tasks.map((t) => h("li", { data: { state: t.status } }, h("i", {}, t.status === "done" ? icon("check-bold", 14) : t.status === "failed" ? icon("x-bold", 14) : ""), h("span", {}, t.text, h("span", { class: "sr" }, `, ${{ todo: "not started", working: "in progress", done: "done", failed: "stuck" }[t.status]}`))))),
    h("dl", {}, h("div", {}, h("dt", {}, p.status === "failed" ? "What went wrong" : p.evidence ? "Proof" : "Done when"), h("dd", {}, p.evidence ?? `${p.proof}.`))),
    run.missing.length > 0 && h("div", { class: "looks", id: "missing" }, h("h3", {}, "Still needed from you"), run.missing.map((b) => key(b.what, () => tool(() => pc.desktop.shell.openPath(b.path)), { look: "row", mark: "folder-open-fill", sub: `${b.to}/` }))),
    run.picked && run.picked !== now.id && key("Back to now", () => { run.picked = null; paintRun(); }, { look: "small", mark: "arrow-right-bold", id: "to-now" }),
    map.musts?.length > 0 && h("div", { class: "judged", id: "judged" }, h("h3", {}, "It is finished when"),
      h("ul", { class: "tasks" }, map.musts.filter((m) => m.status !== "dropped").map((m) => { const at = { pass: "done", fail: "failed" }[m.status] ?? "todo"; return h("li", { data: { state: at } }, h("i", {}, at === "done" ? icon("check-bold", 14) : at === "failed" ? icon("x-bold", 14) : ""), h("span", {}, m.text, h("span", { class: "sr" }, `, ${{ todo: "not checked yet", done: "checked", failed: "not right yet" }[at]}`), at === "failed" && h("span", { class: "why" }, m.evidence))); }))),
    map.looks.length > 0 && h("div", { class: "looks" }, h("h3", {}, "Take a look"), map.looks.slice(0, 4).map((l) => key(l.say || l.path, () => tool(() => openLook(S.project.dir, l.path)), { look: "row", mark: "eye-fill", sub: l.path }))),
    map.notes.length > 0 && h("div", { class: "notes" }, h("h3", {}, "Claude’s notes"), h("ul", {}, map.notes.slice(0, 6).map((n) => h("li", {}, n.text)))),
  ].filter(Boolean));
  paintDeck();
}

// The keys under the terminal. They always match what Claude is waiting for.
let deckSeen = "";
// What a question is about, so a short one can still be answered.
const about = (map) => { const p = map.phases.find((x) => x.status === "working"), t = p?.tasks.find((x) => x.status === "working"); return p ? `About: ${t?.text ?? p.title}` : ""; };
function paintDeck() {
  const deck = $("deck");
  if (!deck) return;
  const p = S.project, map = run.map, live = run.live?.state;
  const asking = Boolean(map?.ask) && run.sent !== map.ask.at, finished = map?.status === "done";
  const tidying = (finished || (asking && map.ask.review)) && run.pty && live === "working"; // the goal is met, but Claude is still saving and summing up
  // An open question comes before "finished" and before a closed terminal: his answer starts Claude again.
  const kind = pc.state !== "ready" ? "access" : run.problem ? "problem" : tidying ? "tidying" : finished && !asking ? "finished" : p.place === "desktop" ? "desktop" : run.pty && run.trust && live !== "ended" ? "trust"
    : asking ? "ask" : !run.pty ? "stopped" : live === "ended" ? "ended" : live === "needs" ? "needs" : live === "waiting" ? "waiting" : "working";
  const status = { access: "Not connected to this PC", problem: "Something went wrong", tidying: "Wrapping up", finished: "Finished", desktop: "Open in Claude desktop", stopped: "Not running", trust: "Claude needs you", ask: "Claude needs you", needs: STATE_WORDS.needs, ended: STATE_WORDS.ended, waiting: STATE_WORDS.waiting, working: live ? STATE_WORDS.working : STATE_WORDS.ready }[kind];
  const bar = $("status");
  if (bar.textContent !== status) bar.textContent = status;
  bar.dataset.kind = kind;
  deck.dataset.kind = kind;
  document.body.dataset.live = kind === "working" ? "on" : "off";
  const stamp = JSON.stringify([kind, pc.state, run.problem, hasStarted, ownFiles, map?.ask?.at, run.live?.message, Boolean(run.pty), map?.phases.some((x) => x.status === "done")]);
  if (stamp === deckSeen && deck.children.length) return; // never rebuild a field he may be typing in
  deckSeen = stamp;

  const row = (...k) => h("div", { class: "row" }, ...k);
  const say = (text, sub) => h("p", { class: "asks", role: "alert" }, text, sub && h("span", {}, sub));
  const field = h("input", { id: "tell", "aria-label": "Tell Claude something", placeholder: "Tell Claude something" });
  const tell = () => { const t = field.value.trim(); if (!t) return; field.value = ""; send(t).catch(trouble); };
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") tell(); });
  const talk = h("div", { class: "write" }, field, key("Send", tell, { look: "small", mark: "paper-plane-right-fill", id: "tell-go" }));
  const arrows = row(...[["1", "1"], ["2", "2"], ["3", "3"], ["Up", "\x1b[A"], ["Down", "\x1b[B"], ["Enter", "\r"], ["Esc", "\x1b"]].map(([l, k]) => key(l, () => press(k), { look: "tiny", id: `press-${l.toLowerCase()}` })));
  const again = key("Carry on", () => { p.place = "here"; run.live = null; launch(); }, { look: "go", mark: "play-fill", id: "carry" });
  // A long conversation gets slow and forgets. After a finished phase there is a note to start over from.
  const anew = map?.phases.some((x) => x.status === "done") && key("Carry on in a new session", startFresh, { look: "small", mark: "arrow-counter-clockwise-bold", id: "fresh-session", title: "Claude starts with a clear head and reads the note about where things stand" });

  deck.replaceChildren(...{
    access: () => [say("This window cannot reach your PC yet.", REACH[pc.state] ? null : ACCESS[pc.state][1]), REACH[pc.state] && row(key(REACH[pc.state].label, () => reach(), { look: "go", id: "connect" }))],
    problem: () => [say(run.problem), row(again)],
    tidying: () => [say("The goal is met. Claude is saving and writing its summary.", map.evidence), talk],
    finished: () => [say("It is finished.", map.evidence), row(key("Open folder", () => tool(() => pc.desktop.shell.openPath(p.dir)), { look: "go", mark: "folder-open-fill" }), key("Start another", startOver, { mark: "plus-bold" })), run.pty && talk],
    desktop: () => [say("This one is open in Claude desktop.", "Answer Claude there. The roadmap here stays live."), row(key("Bring it back here", () => { p.place = "here"; launch(); }, { mark: "arrow-left-bold", id: "bring-back" }))],
    stopped: () => [say(hasStarted ? "The terminal is closed." : "Claude is not running yet."), row(again, anew)],
    ended: () => [say("Claude has closed."), row(again, anew)],
    trust: () => [say("Claude Code asks if you trust this folder.", p.fresh ? "Pipeline made it just now, on this PC. Nothing in it came from anywhere else." : `This folder was here before and has settings of its own${ownFiles.length ? ` (${ownFiles.join(", ")})` : ""}. Say yes only if you know where it came from.`), row(key("Yes, trust it", () => answerTrust(true).catch(trouble), { look: p.fresh ? "go" : "", mark: "check-bold", id: "trust-yes" }), key("No", () => answerTrust(false).catch(trouble), { mark: "x-bold", id: "trust-no" }))],
    ask: () => [say(map.ask.q, map.ask.review ? map.evidence : about(map)), row(...map.ask.options.map((o, i) => key(o, () => { run.sent = map.ask.at; answerAsk(o).catch(trouble); paintDeck(); }, { look: i === 0 ? "go" : "", id: `ask-${i + 1}` }))), talk],
    needs: () => [say("Claude is waiting for you in the terminal.", run.live?.message), arrows, talk],
    waiting: () => [row(key("Carry on", () => send("Carry on from the roadmap.").catch(trouble), { look: "go", mark: "play-fill", id: "carry" }), anew), talk],
    working: () => [h("div", { class: "row split" }, key("Stop", () => press("\x1b"), { look: "small", mark: "stop-fill", id: "stop" }), arrows), talk],
  }[kind]().filter(Boolean));
}

// ---------- shelf ----------

// Under the list: every project type, so a new one is one press away.
function freshKinds() {
  const tray = askKind(asks().find((q) => q.id === "kind"), (v) => { startOver(); pickKind(v); });
  for (const b of tray.querySelectorAll("[aria-pressed]")) b.removeAttribute("aria-pressed");
  return tray;
}
async function goShelf() {
  const back = S.screen;
  if (making.ctl) stopMaking();
  const list = h("div", { class: "shelf", id: "shelf" }, h("p", { class: "note" }, "Looking for your pipelines."));
  pipe.draw({ mode: "ask", parts: [], current: null, ahead: 14 });
  show("shelf", head("My pipelines", null), list, h("nav", { class: "under" }, key("Start a new one", startOver, { look: "go", mark: "plus-bold", id: "new" }), S.plan && back !== "run" ? key("Back to my plan", () => (looking ? looking.view() : goPlan()), { look: "small", mark: "arrow-left-bold", id: "back" })
    : S.words && back !== "run" && key("Back to my prompt", () => (S.read?.words === S.words ? goBetter() : goWrite()), { look: "small", mark: "arrow-left-bold", id: "back" })));
  const rows = [];
  try {
    if (pc.state === "ready") {
      for (const f of await listPipelines()) {
        if (!f.map) { rows.push(h("p", { class: "problem" }, `${f.name}: its roadmap could not be read. ${f.problem}`)); continue; }
        rows.push(shelfRow({ ...summary(f.map), name: f.name, running: terminals.has(roomOf(f)) }, "Open", () => openProject(f)));
      }
    }
    const here = new Set(rows.map((r) => r.dataset?.slug));
    for (const d of await pullCloud()) {
      if (here.has(d.slug)) continue;
      if (d.status === "draft") rows.unshift(shelfRow(d, "Look at the plan", () => { stopMaking(); S = { ...blank(), gone: S.gone, ...JSON.parse(d.draft), saved: d.slug }; save(); goPlan(); }, dropDraft));
      else rows.push(shelfRow(d, "", null));
    }
  } catch (e) { rows.push(h("p", { class: "problem", role: "alert" }, `Not everything could be loaded: ${e.message}`)); }
  if (S.screen !== "shelf") return;
  rows.sort((a, b) => Number(b.classList.contains("asks-you")) - Number(a.classList.contains("asks-you"))); // the ones waiting for him come first
  list.classList.toggle("empty", !rows.length);
  list.replaceChildren(...(rows.length ? rows : [h("p", { class: "note" }, pc.state === "ready" ? "Nothing yet. Start one and it shows up here." : "Nothing saved yet. Pipelines on your PC show here once the app is installed and has saved them.")]), freshKinds());
}
// Takes two presses, because it cannot be undone.
async function dropDraft(b, slug) {
  if (!b.dataset.sure) { b.dataset.sure = "1"; b.querySelector(".label").textContent = "Press again to remove"; return; }
  S.gone.push(slug);
  if (S.saved === slug) S.saved = null;
  save();
  try { await dropGone(); b.closest(".shelf-row").remove(); says("Removed."); } catch (e) { says(`It could not be removed now, and Pipeline will try again: ${e.message}`); }
}
function shelfRow(m, action, onclick, remove) {
  const done = m.phases.filter((p) => p.status === "done").length;
  const words = m.status === "draft" ? "Planned, not built" : m.status === "done" ? "Finished" : `${done} of ${m.phases.length} phases done${m.ask ? `. Asks: ${m.ask}` : m.running ? ". Claude is open in this one" : ""}`;
  const now = m.ask && (m.phases.find((p) => p.status === "working") ?? m.phases.find((p) => p.status === "todo"));
  return h("article", { class: `panel shelf-row${m.ask ? " asks-you" : ""}`, data: { slug: m.slug } },
    h("div", {}, h("div", { class: "row" }, h("h2", {}, m.name.replaceAll("-", " ")), m.ask && h("span", { class: "status", data: { kind: "ask" } }, "Claude needs you")), h("p", {}, m.goal), h("p", { class: "count" }, words)),
    h("div", { class: "mini", role: "img", "aria-label": words }, m.phases.map((p) => h("i", { data: { state: p === now ? "needs" : p.status } }))),
    onclick && h("div", { class: "row" }, key(action, onclick, { look: "small", mark: "arrow-right-bold" }), remove && key("Remove", (e) => remove(e.currentTarget, m.slug), { look: "small", mark: "x-bold" })));
}
function openProject(f) {
  S.project = { dir: f.dir, name: f.name, slug: f.map.slug, session: f.map.session, model: f.map.model, effort: f.map.effort, fresh: false, place: "here", private: f.map.private };
  save();
  goRun();
}

// ---------- start ----------

const LINK = { ready: "Connected to this PC", checking: "Checking", none: "Planning only. How to install", "other-system": "Planning only" };
const quietLink = () => h("button", { type: "button", class: "link", id: "link", onclick: () => says(pc.state === "ready" ? "This window can make folders and run Claude Code." : ACCESS[pc.state][1]) }, h("i", { "aria-hidden": "true" }), h("span", {}, LINK[pc.state]));
function paintLink() {
  const old = $("link"), held = document.activeElement === old, step = REACH[pc.state];
  const now = step ? key(step.label, () => reach(), { look: "small", mark: step.mark, id: "link" }) : quietLink();
  now.dataset.state = document.body.dataset.pc = pc.state;
  old.replaceWith(now);
  if (held) now.focus({ preventScroll: true });
}

// Y, N, 1 to 9, Backspace and Enter work the keys on screen.
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.target.closest("input, textarea, select, .xterm")) return;
  const hit = (id) => { const b = $(id); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  const k = e.key.toLowerCase();
  if (k === "y") hit(S.screen === "plan" ? "keep-yes" : "yes");
  else if (k === "n") hit(S.screen === "plan" ? "keep-no" : "no");
  else if (k === "backspace") hit("back");
  else if (k === "enter" && !e.target.closest("button, a, summary")) hit("build");
  else if (/^[1-9]$/.test(k) && S.screen === "ask") { const b = stage.querySelectorAll(".choices .key")[Number(k) - 1]; if (b) { e.preventDefault(); b.click(); } }
});

function pickOnPipe(id) {
  if (S.screen === "ask") goAsk(id);
  else if (S.screen === "better" && S.read) goAsk(id, true);
  else if (S.screen === "plan") { picked = id; drawPlanPipe(); paintPhase(); }
  else if (S.screen === "run") { run.picked = id; paintRun(); }
}

function appIcon() { // the same mark as src/icon/pipeline-icon.svg: a P made of pipe, with a green joint
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), frame = g.createLinearGradient(6, 6, 250, 250);
  frame.addColorStop(0, "#00d4ff"); frame.addColorStop(1, "#ff2a4b");
  g.beginPath(); g.roundRect(6.4, 6.4, 243.2, 243.2, 48); g.fillStyle = "#0d111a"; g.fill(); g.strokeStyle = frame; g.lineWidth = 9.6; g.stroke();
  g.setTransform(3.2, 0, 0, 3.2, 28.8, 19.2);
  g.strokeStyle = "#38bdf8"; g.lineWidth = 11; g.stroke(new Path2D("M14 58V18a8 8 0 0 1 8-8h14a14 14 0 0 1 0 28h-1"));
  g.fillStyle = "#00ff88"; g.beginPath(); g.roundRect(23, 31, 14, 14, 2); g.fill();
  return c.toDataURL("image/png");
}

async function main() {
  load();
  pipe = new Pipe($("pipe"), pickOnPipe);
  $("shelf-key").replaceWith(key("My pipelines", goShelf, { look: "small", mark: "stack-fill", id: "shelf-key" }));
  paintLink();
  const resume = S.screen;
  if (resume === "run" && S.project) goRun();
  else if (["plan", "access", "make", "look"].includes(resume) && S.plan) goPlan();
  else if (resume === "better" && S.read?.words === S.words) goBetter();
  else if (resume === "ask" && S.answers.kind) goAsk(S.at);
  else goWrite();
  app.ready = true;
  findHelpers();
  openCloud().then(() => cloud.db && dropGone()).catch((e) => console.warn("Saving across devices is off:", e.message));
  await (pc.finding = connect().catch((e) => { pc.state = "none"; pc.reason = e.message; }));
  paintLink();
  if (S.screen === "better" && S.read) paintBetter(); // it can show the folder now
  if (pc.desktop?.fs) pc.desktop.app.dock.setIcon(appIcon()).catch((e) => console.warn("The app icon was not set:", e.message));
  if (S.screen === "run") { deckSeen = ""; findBegun(); poll(); }
}
main();
