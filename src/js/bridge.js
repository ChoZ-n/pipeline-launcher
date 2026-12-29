// Everything that reaches this PC goes through here. The desktop access exists only when the page
// is installed as an app and he pressed Allow; everywhere else `pc.state` says why not.

const pc = { desktop: null, state: "checking", home: "", claude: "", reason: "" };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms, instead) => Promise.race([promise, wait(ms).then(() => instead)]);

// "installed app, allowed" -> ready; "ask" -> press Allow; "denied"; "install"; "open"; "none"
async function connect() {
  const use = window.claude?.use;
  if (!use) { pc.state = "none"; return pc.state; }
  const desktop = await within(use.call(window.claude, "desktop"), 15000, null);
  pc.desktop = desktop;
  if (!desktop) pc.state = "none";
  else if (!desktop.fs) pc.state = { available: "install", installed: "open" }[await desktop.install.state()] ?? "none";
  else if ((await desktop.os.platform()) !== "win32") pc.state = "other-system";
  else await readAccess();
  return pc.state;
}

async function readAccess() {
  const s = await pc.desktop.permissions.state("full-access");
  pc.state = { granted: "ready", prompt: "ask", denied: "denied" }[s] ?? "ask";
  if (pc.state === "ready") await locate();
}

// Must be called from a press.
async function allow() {
  if (pc.state === "denied") await pc.desktop.permissions.manage();
  else await pc.desktop.permissions.request(["full-access", "notifications"]);
  await readAccess();
  return pc.state;
}

async function locate() {
  pc.home = (await pc.desktop.os.homedir()).replace(/[\\/]+$/, "");
  const usual = `${pc.home}\\.local\\bin\\claude.exe`;
  if (await pc.desktop.fs.exists(usual)) { pc.claude = usual; return; }
  const found = await pc.desktop.childProcess.exec("where claude.exe");
  pc.claude = found.code === 0 ? found.stdout.split(/\r?\n/)[0].trim() : "";
}

async function need(program, args, why) {
  const r = await pc.desktop.childProcess.exec(`${program} ${args}`);
  if (r.code !== 0) throw new Error(`${why} needs ${program}, and it did not start: ${(r.stderr || r.stdout).trim().slice(0, 200)}`);
}

// Git saves nothing without a name and an address. Asked before any file is written, so Build it can be pressed again.
async function gitKnowsYou() {
  const r = await pc.desktop.childProcess.exec("git var GIT_COMMITTER_IDENT", { cwd: pc.home });
  if (r.code !== 0) throw new Error('git does not know your name yet. In PowerShell, run: git config --global user.name "Your Name"; git config --global user.email "you@example.com" and press Build it again.');
}

const under = (dir, rel) => `${dir}\\${rel.replaceAll("/", "\\")}`;

async function readJson(path) {
  return JSON.parse(await pc.desktop.fs.readFile(path, "utf8"));
}

// Runs the look-up. onStep gets each thing it searched or opened. Returns { promise, stop }.
function lookup(request, onStep) {
  let child = null, stopped = false;
  const promise = (async () => {
    if (!pc.claude) throw new Error("Claude Code was not found on this PC. Install it, then try again.");
    await need("node", "--version", "The look-up");
    const dir = `${pc.home}\\.pipeline-launcher`;
    const empty = `${dir}\\empty`; // it works in a folder with nothing in it
    await pc.desktop.fs.mkdir(empty, { recursive: true });
    await pc.desktop.fs.writeFile(`${dir}\\lookup.mjs`, PAYLOAD.lookup, "utf8");
    await pc.desktop.fs.writeFile(`${dir}\\request.json`, JSON.stringify({ ...request, cwd: empty }), "utf8");
    if (stopped) throw new Error("stopped");
    return await new Promise((resolve, reject) => {
      let rest = "", plan = null, problem = "";
      const take = (line) => {
        if (!line.trim()) return;
        const e = JSON.parse(line);
        if (e.type === "step") onStep(e);
        else if (e.type === "plan") plan = e.plan;
        else problem = e.text;
      };
      child = pc.desktop.childProcess.spawn("node", [`${dir}\\lookup.mjs`, pc.claude, `${dir}\\request.json`], { cwd: dir });
      child.stdout.on("data", (d) => { rest += d; const lines = rest.split("\n"); rest = lines.pop(); lines.forEach(take); });
      let err = "";
      child.stderr.on("data", (d) => { err += d; });
      child.on("error", reject);
      child.on("close", (code) => {
        if (stopped) return reject(new Error("stopped"));
        take(rest);
        if (plan) resolve(plan);
        else reject(new Error(problem || err.trim().slice(0, 400) || `The look-up ended with code ${code} and no plan.`));
      });
    });
  })();
  return { promise, stop: () => { stopped = true; child?.kill().catch(() => {}); } };
}

const RENEW = [".pipeline/roadmap.json", "docs/KICKOFF.md", "docs/RESEARCH.md"]; // a second run keeps the old one under a dated name
const OWN = [".pipeline/step.mjs", ".pipeline/ui-config.md", ".claude/hooks/pipeline-signal.mjs"]; // Pipeline's own scripts: always the newest. One that differs may be his, so it keeps a dated copy too
const NOTE = ".pipeline/HANDOFF.md"; // where the plan before this one stood; it goes with that plan

// Writes every file that is not there yet. onFile({path, what}) with what: new | kept | renewed.
async function writeProject(dir, files, stamp, onFile) {
  const fs = pc.desktop.fs;
  await fs.mkdir(dir, { recursive: true });
  const made = new Set([dir]);
  const written = [];
  const aside = (path) => { const dot = path.lastIndexOf("."); return fs.rename(path, `${path.slice(0, dot)}-before-${stamp.replace(/[:.]/g, "-")}${path.slice(dot)}`); };
  if (await fs.exists(under(dir, NOTE))) await aside(under(dir, NOTE));
  for (const f of files) {
    const path = under(dir, f.path), folder = path.slice(0, path.lastIndexOf("\\"));
    if (!made.has(folder)) { await fs.mkdir(folder, { recursive: true }); made.add(folder); }
    let what = "new";
    if (await fs.exists(path)) {
      what = RENEW.includes(f.path) || OWN.includes(f.path) ? "renewed" : "kept";
      if (RENEW.includes(f.path) || (OWN.includes(f.path) && await fs.readFile(path, "utf8") !== f.text)) await aside(path);
    }
    if (what !== "kept") { await fs.writeFile(path, f.text, "utf8"); written.push(f.path); }
    onFile({ path: f.path, what });
  }
  return written;
}

async function startHistory(dir) {
  if (await pc.desktop.fs.exists(`${dir}\\.git`)) return "kept";
  const run = async (cmd) => {
    const r = await pc.desktop.childProcess.exec(cmd, { cwd: dir, timeout: 60000 });
    if (r.code !== 0) throw new Error(`"${cmd}" failed: ${(r.stderr || r.stdout).trim().slice(0, 300)}`);
  };
  await run("git init -q");
  await run("git add -A");
  await run('git commit -q -m "Start the project with Pipeline"');
  return "new";
}


// The Project Kit's own checker, when it is on this PC. Returns {ran, pass, text}.
async function checkLayout(dir) {
  const tool = `${pc.home}\\Projects\\Personal\\Project-kit\\plugins\\project-kit\\skills\\new-project\\scripts\\check-layout.mjs`;
  if (!(await pc.desktop.fs.exists(tool))) return { ran: false, pass: false, text: "" };
  const r = await pc.desktop.childProcess.exec(`node "${tool}" "${dir}"`, { timeout: 60000 });
  return { ran: true, pass: r.code === 0, text: r.stdout.split(/\r?\n/).filter((l) => /^FAIL/.test(l)).join("\n") };
}

// PowerShell reads curly single quotes as quotes too, so every kind is doubled.
const psQuote = (s) => `'${String(s).replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`;
// A free-text argument for a program. Windows PowerShell does not escape double quotes itself, and it only keeps words
// together when a space stands outside them. So text with quotes of its own, or a backslash at the end, gets a space
// in front. So does text that starts with a dash, which would be read as an option.
const psWords = (s) => {
  const t = String(s).replace(/\s+/g, " ").trim();
  return psQuote(`${/^-|"|\\$/.test(t) ? " " : ""}${t}`.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1"));
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// The line typed into PowerShell to start or resume Claude Code.
// session, model and effort can come from a roadmap file on disk, so they are checked here.
function claudeLine({ session, model, effort, name, resume, say }) {
  if (!UUID.test(session)) throw new Error("this project's roadmap has no valid Claude session, so it was not started.");
  if (!MODELS.includes(model) || !LEVELS.includes(effort)) throw new Error(`this project's roadmap asks for "${model}" at "${effort}", which Pipeline does not offer.`);
  const clean = "Get-ChildItem Env: | Where-Object Name -match '^(CLAUDE|ANTHROPIC)' | ForEach-Object { Remove-Item ('Env:' + $_.Name) }";
  const args = resume ? ["--resume", psQuote(session)] : ["--session-id", psQuote(session), "--name", psWords(name)];
  args.push("--model", psQuote(model), "--effort", psQuote(effort), "--permission-mode", "auto");
  if (say) args.push(psWords(say));
  return `${clean}; & ${psQuote(pc.claude)} ${args.join(" ")}`;
}

function openTerminal({ dir, cols, rows, line }) {
  // No -NoExit: when Claude closes, the terminal closes too, so a key press can never land in a bare shell.
  return pc.desktop.pty.spawn("powershell.exe", ["-NoLogo", "-Command", line], { cwd: dir, cols, rows });
}

// Names and one-line descriptions of the skills on this PC. The look-up sees these, never the files.
async function listSkills() {
  const base = `${pc.home}\\.claude\\skills`, out = [];
  if (!(await pc.desktop.fs.exists(base))) return out;
  for (const e of await pc.desktop.fs.readdir(base)) {
    const file = `${base}\\${e.name}\\SKILL.md`;
    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(e.name) || !(await pc.desktop.fs.exists(file))) continue;
    const about = /^description:\s*[>|]?-?\s*(.+)$/m.exec((await pc.desktop.fs.readFile(file, "utf8")).slice(0, 4000));
    out.push({ name: e.name, about: (about?.[1] ?? "").replace(/^["']|["']$/g, "").slice(0, 140) });
  }
  return out;
}

// True once Claude has really begun this conversation, so it can be picked up again.
async function hasBegun({ dir, session }) {
  const live = `${dir}\\.pipeline\\live.json`;
  if (await pc.desktop.fs.exists(live) && (await readJson(live)).session === session) return true;
  return pc.desktop.fs.exists(`${pc.home}\\.claude\\projects\\${dir.replace(/[^A-Za-z0-9]/g, "-")}\\${session}.jsonl`);
}

// Settings a folder brought with it that let it run code.
async function ownSettings(dir) {
  const found = [];
  for (const f of [".claude/settings.json", ".claude/settings.local.json", ".mcp.json"]) if (await pc.desktop.fs.exists(under(dir, f))) found.push(f);
  return found;
}

// A path that came out of the roadmap file, which must stay inside the project.
function insideOf(dir, rel) {
  const parts = String(rel).split(/[\\/]/);
  if (/[:\u0000-\u001f]/.test(rel) || /^[\\/]/.test(rel) || parts.includes("..")) throw new Error(`"${rel}" is outside this project, so it was not opened.`);
  return under(dir, parts.join("/"));
}
// What he said he would put in the folder and has not yet: the place for it holds nothing.
async function notBrought(dir, bring) {
  const out = [];
  for (const b of (Array.isArray(bring) ? bring : []).filter((x) => x?.to).slice(0, 4)) {
    const path = insideOf(dir, b.to);
    const names = await pc.desktop.fs.exists(path) ? (await pc.desktop.fs.readdir(path)).map((e) => e.name) : [];
    if (!names.some((n) => n !== ".gitkeep")) out.push({ what: String(b.what), to: String(b.to), path });
  }
  return out;
}

// Opens a file the roadmap points at. Only things that are looked at open; anything else is shown in its folder.
async function openLook(dir, rel) {
  const path = insideOf(dir, rel);
  if (!(await pc.desktop.fs.exists(path))) throw new Error(`${rel} is not there any more.`);
  if (/\.(png|jpe?g|webp|gif|bmp|pdf|md|txt|csv|mp4|webm|mov|mp3|wav|glb|stl|step|3mf|docx|xlsx|pptx)$/i.test(rel)) return pc.desktop.shell.openPath(path);
  says("That kind of file is not opened from here. This is its folder.");
  return pc.desktop.shell.showItemInFolder(path);
}

// A folder is kept as "Personal\\Name", or as "Name" when it lies straight in Projects.
const folderKey = (bucket, name) => [bucket, name].filter(Boolean).join("\\");
const splitKey = (key) => { const i = key.lastIndexOf("\\"); return [i < 0 ? "" : key.slice(0, i), key.slice(i + 1)]; };
const folderDir = (bucket, name) => `${pc.home || "~"}\\Projects\\${folderKey(bucket, name)}`;

async function listFolders() {
  const out = [];
  for (const bucket of [...BUCKETS, ""]) {
    const base = [pc.home, "Projects", bucket].filter(Boolean).join("\\");
    if (!(await pc.desktop.fs.exists(base))) continue;
    for (const e of await pc.desktop.fs.readdir(base)) if (e.isDirectory && !/^[._]/.test(e.name) && (bucket || ![...BUCKETS, "Vendor"].includes(e.name))) out.push({ bucket, name: e.name, dir: `${base}\\${e.name}` });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// The first things in a folder he already has, so he can see it is the right one.
async function peek(dir) {
  const all = (await pc.desktop.fs.readdir(dir)).filter((e) => !e.name.startsWith(".")).map((e) => ({ name: e.isDirectory ? `${e.name}/` : e.name, dir: e.isDirectory }));
  return all.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)).map((e) => e.name);
}

async function listPipelines() {
  const found = [];
  for (const f of await listFolders()) {
    const file = `${f.dir}\\.pipeline\\roadmap.json`;
    if (!(await pc.desktop.fs.exists(file))) continue;
    try { found.push({ ...f, map: await readJson(file) }); }
    catch (e) { found.push({ ...f, map: null, problem: e.message }); }
  }
  return found.filter((f) => !f.map || f.map.v === 1).sort((a, b) => String(b.map?.updated ?? "").localeCompare(String(a.map?.updated ?? "")));
}

function notify(body) {
  if (!pc.desktop?.notification) return;
  pc.desktop.notification.show({ body: body.slice(0, 300) }).catch((e) => console.warn("notification not shown:", e.message));
}
