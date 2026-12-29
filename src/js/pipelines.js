// Your own Claude Code skills, commands or repos that Pipeline may hand work to. Empty at first: it works without any.
// Add one per line, then run `npm run build` and `npm test` (the test checks that each `at` is still on this PC).
//   id     a short name in lower case
//   name   how it is called on the plan
//   does   what it makes, in one plain line. Claude reads this to choose.
//   kinds  the types of project it fits, from src/js/kinds.js
//   run    what Claude has to call or follow
//   at     a file that is there when it is installed, seen from your home folder
//   folder (only when the work must happen there) its folder under Projects
// Example:
//   { id: "site-maker", name: "Site-Maker", does: "builds a website and tests it", kinds: ["website"], run: "/site-maker", at: ".claude/skills/site-maker/SKILL.md" },

const PIPELINES = [];
