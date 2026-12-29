# Pipeline

Pipeline starts projects for you. You type what you want, roughly, and it sets up a project that Claude Code can carry to the end.

![The plan screen: phases along a pipe at the top, the chosen phase on the left, and the list of what makes the project finished on the right](docs/plan.png)

It rewrites your prompt so Claude has less to guess, and says what was weak. It works out what type of project you mean and which folder it needs. The rest it asks with buttons. Then you see a plan and a short list called "It is finished when". You can change both.

Press Build it and Pipeline makes the folder, starts Claude Code in a terminal on the same screen, and fills the pipe at the top as work gets done.

![The live screen: progress on the left, the Claude Code terminal on the right, and a button to carry on in a new session](docs/live.png)

## How the work gets checked

- A phase only counts as done when Claude names a file that shows it.
- A helper that did not build the thing checks every line of your list. One failed line keeps the project open.
- Websites, apps, dashboards, games and automations must have tests of their own before they can finish.
- Automations get a security check before they are switched on.
- After each phase Claude writes a short hand-off note, so a new session can carry on from there.
- The project stays open until you answer yes to "Is it finished the way you want?"

`src/payload/step.mjs` is copied into every project and refuses to move the roadmap without the file, the checked list, the tests and your yes. It cannot tell who checked a line. That a fresh helper does it is an instruction to Claude.

## What you need

- Windows 10 or 11. On a Mac or on Linux it can plan, but not build.
- The Claude desktop app, on a plan that includes Claude Code and artifacts.
- [Claude Code](https://code.claude.com) from its own installer (`claude.exe`, not the npm package), signed in with your Claude account. Pipeline does not pass on an `ANTHROPIC_API_KEY` or other `CLAUDE` and `ANTHROPIC` settings from your environment.
- [Node.js](https://nodejs.org) 20 or newer, and [git](https://git-scm.com).

## Set it up

Pipeline is one web page that you publish to your own Claude account as a private artifact, then install as a desktop app.

1. Get the code and build the page. In PowerShell:

   ```powershell
   git clone https://github.com/ChoZ-n/pipeline-launcher.git
   cd pipeline-launcher
   npm install --ignore-scripts
   npm run build
   ```

2. Open Claude Code in that folder and paste this:

   ```text
   Publish dist/index.html as a new private artifact called Pipeline, with src/icon/thumb.png
   next to it as thumb.png. The page needs these capabilities, so declare them: desktop, db,
   user, sample, dictation. Then give me the link.
   ```

3. Open the link inside the Claude desktop app, not in a browser. Press **Install as app** at the top.
4. Start Pipeline from the Start menu, press **Connect this PC**, then **Allow**.

After a change, build again and ask Claude to publish the new version to the same artifact. The app then asks for access once more.

## What it may do on your PC

Read this before you press Allow. The app asks for full access, because it has to write files and start programs.

- It makes project folders under `Projects` in your home folder, in `Personal`, `Clients`, `Family` or `OSINT`. You can change those names in `src/js/kinds.js` and `src/js/read.js`.
- It never replaces a file. When it plans an old project again, it renames the earlier plan files and scripts with a date first.
- An old folder keeps its own `.claude/settings.json` and `.gitignore`. With settings of its own, the app cannot show when Claude is waiting for you. Check what git picks up there, such as `CLAUDE.local.md`, before you commit.
- It starts Claude Code in auto mode, so Claude works without asking about each step. In new projects Claude Code asks before the usual commands that put something online, such as `git push`, `npm publish` and `vercel deploy` (`GOES_ONLINE` in `src/js/files.js`). Another spelling, such as `git -C folder push`, may get past it. The other "ask first" rules, such as spending money or deleting files, are instructions to Claude and not a lock.
- Your prompt and the names of the folders under `Projects` go to Claude, on your own account. The web look-up also gets the names and descriptions of the skills in `~/.claude/skills`. A short summary of each project is saved in the artifact's own database, so your other devices can show it. **Save it for my PC** also saves what you typed, your answers and the plan there.
- If you say a project is private, the web look-up gets nothing you typed and no skill names, and no summary is saved.

## Make it yours

| To change | Edit |
| --- | --- |
| Types of project, their questions and phases, and the skills Claude looks for first (the list names mine) | `src/js/kinds.js` |
| Your own skills and pipelines it can hand work to | `src/js/pipelines.js` |
| The first instructions Claude gets, and every file in a new project | `src/js/files.js` |
| The rules for a better prompt, each with its source | `prompter/research/practices.json` |
| Colors | the blocks at the top of `src/theme.css` |

Run `npm run build` and `npm test` after a change. The tests need Windows. They write sample projects to a temporary folder and try to finish them without proof. To check the layout of those projects too, put the [Project Kit](https://github.com/ChoZ-n/Project-kit) next to this folder.

## Good to know

It was built for one person and tested on one Windows 11 PC. The code comments say "he" for the person using it. If something breaks on yours, open an issue and say which step it was.

## Licence

MIT, see `LICENSE`. The page includes [xterm.js](https://github.com/xtermjs/xterm.js) and [Phosphor](https://phosphoricons.com) icons, both MIT. Their notices are in `THIRD-PARTY.md`.
