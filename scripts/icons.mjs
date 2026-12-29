// Fetches the Phosphor icons the page uses (Iconify set "ph", MIT) into src/icons.json.
// Usage: node scripts/icons.mjs. Run it again after naming a new icon in src/js.
import fs from "node:fs";
const read = (f) => fs.readFileSync(`src/js/${f}`, "utf8");
const { KINDS, questionsFor } = new Function(`${read("kinds.js")};return { KINDS, questionsFor };`)();
const named = new Set();
for (const k of KINDS) {
  named.add(`${k.icon}-fill`);
  // Every choice, whatever the earlier answers were: answer all-yes, then all-no.
  for (const fresh of [true, false]) {
    const a = { kind: k.id, idea: k.sample, fresh };
    for (let i = 0; i < 60; i++) {
      const q = questionsFor(a).find((x) => a[x.id] === undefined);
      if (!q) break;
      for (const o of q.options ?? []) if (o.icon) named.add(`${o.icon}-fill`);
      a[q.id] = q.type === "yesno" ? fresh : q.options?.[0].v ?? "x";
    }
  }
}
for (const n of ["magic-wand-fill", "microphone-fill", "folder-fill", "file-fill"]) named.add(n); // named outside a pattern below
for (const f of ["app.js", "pipe.js"]) for (const m of read(f).matchAll(/(?:icon|iconSvg)\("([a-z0-9-]+)"|(?:mark|relief|new|kept|renewed|wrong): "([a-z0-9-]+)"|"(check-fat-fill|x-circle-fill)"/g)) named.add(m[1] ?? m[2] ?? m[3]);
const set = await (await fetch(`https://api.iconify.design/ph.json?icons=${[...named].join(",")}`)).json();
const missing = (set.not_found ?? []);
const out = Object.fromEntries(Object.entries(set.icons).sort().map(([k, v]) => [k, v.body]));
fs.writeFileSync("src/icons.json", JSON.stringify(out, null, 1) + "\n");
console.log(`${Object.keys(out).length} icons, box ${set.width}x${set.height}`, missing.length ? `not found: ${missing.join(", ")}` : "");
if (missing.length) process.exitCode = 1;
