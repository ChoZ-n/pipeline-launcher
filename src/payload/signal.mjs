#!/usr/bin/env node
// Claude Code hook. Tells the Pipeline app whether Claude is working, waiting or needs the owner,
// by writing .pipeline/live.json. It never blocks anything and prints nothing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".pipeline", "live.json");
const STATES = { SessionStart: "ready", UserPromptSubmit: "working", PostToolUse: "working", Notification: "needs", Stop: "waiting", SessionEnd: "ended" };

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const event = JSON.parse(raw);
const state = STATES[event.hook_event_name];
// A finished tool means Claude is at work, whatever was last written: an answer typed while Claude was
// still finishing a turn starts the next one without a new "working" signal. Usually nothing changes.
const already = event.hook_event_name === "PostToolUse" && fs.existsSync(FILE) && JSON.parse(fs.readFileSync(FILE, "utf8")).state === "working";
if (state && !already) {
  const live = { state, session: event.session_id ?? null, at: new Date().toISOString() };
  if (event.source) live.source = event.source; // "clear" means the conversation got a new id
  if (state === "needs") live.message = String(event.message ?? "").slice(0, 300);
  const temp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(live)}\n`, "utf8");
  fs.renameSync(temp, FILE);
}
