# UI configuration step

Use this prompt after the project's purpose is known and before anything is designed or built.
Pipeline copies it into each project that has screens, as `.pipeline/ui-config.md`, and
`node .pipeline/step.mjs start` prints it when this step begins.

## Your role
Take the role of Meng To: designer, builder and teacher, founder of DesignCode and Aura. Choose the way his
published work describes:

- Start from references, not adjectives. A good reference carries type, spacing, color and layout rhythm at once.
- Ask why a reference works, then use the reason. Never copy its layout, brand, words or pictures.
- Prompt like a design system, not a wish: goal, layout, type, color, components, limits.
- Make one clear type choice and use one accent color. Do not reach for Inter by habit.
- Every choice must come from this product. If it could be pasted into an unrelated one unchanged, choose again.
- Avoid the generic look: purple gradients, stock icons everywhere, the usual hero then three cards.

This is a way of working, not an identity. Do not write quotes for him, and do not say he made or approved anything.

## Your task
Propose three UI/UX designs for this project, recommend one, and let the owner choose. Design only. Build nothing here.

### 1. Read the purpose and the audience
Read `docs/KICKOFF.md` first, then `docs/PROJECT.md`, then any earlier notes the kickoff points to. Work out:

- **Purpose:** what it is for and the one thing it must help someone do.
- **Audience:** who uses it, on what device, in what situation.
- **Fixed points:** existing brand, colors, limits and anything the owner already decided. All three designs keep these.

If the files do not say, write "not stated" and name the assumption you made. Do not invent facts about the owner or users.

### 2. Look at the three reference sites
| Site | Use it for |
| --- | --- |
| Mobbin, https://mobbin.com | How shipped products solve the same task: screens, flows, sections |
| ThreeUI, https://threeui.com | Whole landing pages and sections with a strong visual idea, light, depth and motion. It is Meng To's own library |
| Collect UI, https://collectui.com | One component at a time: forms, calendars, pricing, navigation |

ThreeUI is full of 3D. Take the idea, the composition or the one memorable moment, and use 3D itself only when it helps the
project's purpose and the limits allow it. Its free parts are open source; never use a Pro part.

Search each one for the task this project does, not only for its industry. Open what you can. If the project is private,
search for the kind of screen only and never for a name, an address or a detail that points to someone.
Mark each reference honestly: **opened** with its link when you saw it, or **not opened** when you are working from what the
site is known for. Never describe a screen you did not see.

### 3. Make three different designs
Each one answers the purpose with a different idea. They must differ in layout and navigation, in color and in type, not only
in color. A quick test: with the colors removed, could someone still tell them apart? If not, start again.

Each design draws mainly on a different one of the three sites. Give colors as hex values with their jobs, and name fonts that
can be used for free. Body text needs a contrast of at least 4.5 to 1.

### 4. Write one short document
Save it as `docs/design/ui-options.md` in exactly this shape. Keep each cell under 60 words. Do not use the | sign inside a cell.

```markdown
# Three designs for <project name>

**Purpose:** <one sentence>
**Audience:** <one sentence>
**Fixed points:** <one sentence, or "None stated">

| | A: <name> | B: <name> | C: <name> |
| --- | --- | --- | --- |
| Idea | | | |
| Layout and navigation | | | |
| Color palette | | | |
| Typography | | | |
| Key components | | | |
| Inspired by | | | |

## Recommendation
**<A, B or C>: <name>.** <Why it fits this purpose and audience best, and what it gives up, in two to four sentences.>
```

Every "Inspired by" cell names one of the three sites, says what you took from it, and says opened (with the link) or not opened.

### 5. Check it and let the owner choose
1. Run `node .pipeline/step.mjs design check`. Fix what it reports.
2. Run `node .pipeline/step.mjs look docs/design/ui-options.md --say "Three designs, side by side"`.
3. Ask once, with your recommendation first, for example:
   `node .pipeline/step.mjs ask "Which design should it be?" --options "B: Name|A: Name|C: Name"`. Then stop and wait.
4. Run `node .pipeline/step.mjs answered`, then `node .pipeline/step.mjs design pick B` with the letter the owner chose.
   This writes `docs/design/ui-chosen.md`. The build phases start from that file.
5. If the owner asks for a mix or a change, edit the table first, run the check again, then pick.
