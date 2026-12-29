// Puts the page, styles, scripts, icons, xterm and the project scripts into one file:
// dist/index.html. That file is what gets published.
import fs from "node:fs";
const read = (p) => fs.readFileSync(p, "utf8").replaceAll("\r\n", "\n");
const safe = (js) => js.replaceAll("</script", "<\\/script"); // a closing tag inside a string would end the script early
const put = (page, mark, text) => {
  if (page.split(mark).length !== 2) throw new Error(`src/index.html must contain ${mark} once`);
  return page.replace(mark, () => text);
};
const payload = { step: read("src/payload/step.mjs"), signal: read("src/payload/signal.mjs"), lookup: read("src/payload/lookup.mjs"), uiConfig: read("src/prompts/ui-config.md") };
// The prompt rules and the code that uses them are in the prompter folder.
const PROMPTER = process.env.PROMPTER_ROOT ?? "prompter";
for (const f of ["src/coach.js", "research/practices.json"]) if (!fs.existsSync(`${PROMPTER}/${f}`)) throw new Error(`${PROMPTER}/${f} is missing. Pipeline builds with these rules: restore the folder, or set PROMPTER_ROOT.`);
const rules = JSON.parse(read(`${PROMPTER}/research/practices.json`));
const coach = `const PRACTICES = ${JSON.stringify({ version: rules.version, rules: rules.rules }, null, 1)};\nconst COACH = ((module) => {\n${read(`${PROMPTER}/src/coach.js`)}\nreturn module.exports;\n})({ exports: {} });`;
const own = ["kinds", "pipelines", "read", "files", "pipe", "bridge", "store", "style", "app"].map((n) => `// ---- src/js/${n}.js ----\n${read(`src/js/${n}.js`)}`).join("\n");
let page = read("src/index.html");
page = put(page, "<!-- build:css -->", `<style>\n${read("node_modules/@xterm/xterm/css/xterm.css")}\n${read("src/app.css")}
${read("src/theme.css")}</style>`);
page = put(page, "<!-- build:js -->", [
  `<script>\n// xterm.js 6.0.0, MIT licence, https://github.com/xtermjs/xterm.js\n${safe(read("node_modules/@xterm/xterm/lib/xterm.js").replace(/\/\/# sourceMappingURL=.*/g, ""))}</script>`,
  `<script>\n${safe(read("node_modules/@xterm/addon-fit/lib/addon-fit.js").replace(/\/\/# sourceMappingURL=.*/g, ""))}</script>`,
  `<script>\n// Icons: Phosphor, MIT licence, https://phosphoricons.com\nconst ICONS = ${safe(JSON.stringify(JSON.parse(read("src/icons.json")), null, 1))};\nconst PAYLOAD = ${safe(JSON.stringify(payload, null, 1))};\n// ---- from the Prompter repo ----\n${safe(coach)}\n${safe(own)}</script>`,
].join("\n"));
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", page);
console.log(`dist/index.html ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB`);
