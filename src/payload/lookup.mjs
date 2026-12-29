#!/usr/bin/env node
// Runs one Claude look-up for the Pipeline app and prints short JSON lines:
//   {"type":"step","text":"..."}   something it searched, opened or read
//   {"type":"plan","plan":{...}}   the finished plan
//   {"type":"error","text":"..."}  what went wrong
// Usage: node lookup.mjs <claude program> <request.json>
// request.json: { prompt, schema, model, effort, cwd }
import fs from "node:fs";
import { spawn } from "node:child_process";

const [claude, requestFile] = process.argv.slice(2);
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const req = JSON.parse(fs.readFileSync(requestFile, "utf8"));

// A Claude started from inside another Claude must not inherit its session.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/i.test(k)));
const child = spawn(claude, [
  "-p", "--output-format", "stream-json", "--verbose",
  "--model", req.model, "--effort", req.effort,
  "--json-schema", JSON.stringify(req.schema),
  // It reads pages other people wrote, so it gets the web and nothing else: no files, no shell,
  // no connectors, and none of the owner's own settings or notes.
  "--tools", "WebSearch,WebFetch",
  "--allowedTools", "WebSearch,WebFetch",
  // "project" is not enough: Claude looks upwards from its folder, and the owner's notes are in the home folder above it.
  "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence",
], { cwd: req.cwd, env, windowsHide: true });

child.stdin.end(req.prompt, "utf8");
let buffer = "", errors = "", finished = false;

function read(line) {
  if (!line.trim()) return;
  let e;
  try { e = JSON.parse(line); } catch { return; } // the CLI can print a plain warning line first
  if (e.type === "assistant") {
    for (const part of e.message?.content ?? []) {
      if (part.type !== "tool_use") continue;
      const i = part.input ?? {};
      if (part.name === "WebSearch" && i.query) say({ type: "step", text: `Searching: ${i.query}` });
      else if (part.name === "WebFetch" && URL.canParse(i.url)) say({ type: "step", text: `Reading ${new URL(i.url).hostname}`, url: i.url });
    }
  }
  if (e.type === "result") {
    finished = true;
    if (e.is_error || !e.structured_output) say({ type: "error", text: String(e.result || e.subtype || "Claude gave no plan").slice(0, 600) });
    else say({ type: "plan", plan: e.structured_output });
  }
}
child.stdout.setEncoding("utf8").on("data", (d) => {
  buffer += d;
  const lines = buffer.split("\n");
  buffer = lines.pop();
  lines.forEach(read);
});
child.stderr.setEncoding("utf8").on("data", (d) => { errors = (errors + d).slice(-2000); });
child.on("error", (e) => { finished = true; say({ type: "error", text: `Could not start Claude at ${claude}: ${e.message}` }); process.exitCode = 1; });
child.on("close", (code) => {
  read(buffer);
  if (!finished) say({ type: "error", text: errors.trim() || `Claude stopped with code ${code}` });
  process.exitCode = finished ? 0 : 1;
});
