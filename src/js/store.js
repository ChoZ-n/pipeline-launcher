// What the page remembers. This device: localStorage. His other devices: one private document per
// pipeline in the artifact's own database, unless he said the project is private.

const KEY = "pipeline.v1";
// earlier: a saved copy from before he wrote other words; whether that is the same project only he knows.
// placed: the folder name and group he chose himself. words: what he typed. read: what Claude made of it (read.js). mine: the questions he answered himself.
const blank = () => ({ screen: "write", words: "", read: null, mine: [], answers: {}, at: "kind", trail: [], plan: null, name: "", bucket: "", placed: null, project: null, saved: null, earlier: null, gone: [] });
let S = blank();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved === "object") S = { ...blank(), ...saved };
  } catch (e) { console.warn("Saved work could not be read:", e.message); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn("Work is not being saved on this device:", e.message); }
}

const cloud = { db: null, base: "", last: new Map() };

async function openCloud() {
  const use = window.claude?.use;
  if (!use) return;
  const [db, user] = await Promise.all([within(use.call(window.claude, "db"), 60000, null), within(use.call(window.claude, "user"), 60000, null)]);
  if (!db || !user) return;
  const id = await user.id();
  if (!id) return;
  cloud.db = db;
  cloud.base = `data/users/${id}`;
}

// row: { slug, name, kind, goal, status, phases:[{title,status,done,total}], ask, updated, draft? }
async function pushCloud(row) {
  if (!cloud.db) return false;
  const text = JSON.stringify({ ...row, updated: undefined });
  if (cloud.last.get(row.slug) === text) return true;
  await cloud.db.collection(cloud.base).doc(row.slug).set(row);
  cloud.last.set(row.slug, text); // only now is it really there
  return true;
}
// S.saved is the plan's copy for his other devices. S.gone lists copies that must go: a name leaves that list
// only once its copy is deleted, so one that could not be reached is tried again the next time the app opens.
async function dropGone() {
  for (const slug of [...S.gone]) {
    if (!cloud.db) throw new Error("this window cannot reach your saved pipelines right now.");
    cloud.last.delete(slug); // so saving the same thing again really saves it
    await cloud.db.collection(cloud.base).doc(slug).delete();
    S.gone = S.gone.filter((x) => x !== slug);
    save();
  }
}
async function pullCloud() {
  if (!cloud.db) return [];
  const snap = await within(cloud.db.collection(cloud.base).get(), 10000, null);
  if (!snap) throw new Error("Your saved pipelines did not load within 10 seconds.");
  return snap.docs.map((d) => d.data()).sort((a, b) => String(b.updated ?? "").localeCompare(String(a.updated ?? "")));
}

const summary = (map) => ({
  slug: map.slug, name: map.project, kind: map.kind, goal: map.goal, status: map.status, updated: map.updated,
  ask: map.ask?.q ?? "", phases: map.phases.map((p) => ({ title: p.title, status: p.status, done: p.tasks.filter((t) => t.status === "done").length, total: p.tasks.length })),
});
