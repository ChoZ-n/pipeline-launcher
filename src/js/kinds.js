// What Pipeline can start: the kinds of project, the questions each one adds, and the starting
// phases for each. The look-up step edits these phases; they also stand alone when he skips it.

const BUCKETS = ["Personal", "Clients", "Family", "OSINT"];

const yes = (id, q, note, def = false, extra = {}) => ({ id, type: "yesno", q, note, def, ...extra });
const pick = (id, q, note, options, def, extra = {}) => ({
  id, type: "choice", q, note, def: def ?? options[0][0],
  options: options.map(([v, label, sub, icon]) => ({ v, label, sub, icon })), ...extra,
});

// Phase row: [title, expert, what you get, [tasks], how we know it is done]
// must: what a project of this kind has to do when Claude read no list from his words. runs: it can have a test of its own.
const KINDS = [
  {
    id: "website", label: "Website", icon: "browser", sample: "A one-page site for a mobile dog groomer",
    lead: "Art director and front-end engineer",
    tools: ["/project-pipeline:run", "design-taste-frontend", "unslop-ui"],
    folders: ["src", "assets", "docs/references", "captures"], publishes: true,
    must: ["It opens with no errors on a phone and on a wide screen", "Every link, button and form works", "The first screen says what it is and what to do next"], runs: true,
    ask: [
      yes("brand", "Do you already have a logo or colors?", "If not, a look is part of the plan."),
      yes("forms", "Will people fill in a form or sign in?", "This adds a small backend and a privacy check."),
      yes("motion", "Should it move as people scroll?", "Movement is kept smooth and safe for sensitive eyes.", true),
    ],
    phases: [
      ["Look around", "Design researcher", "Three real sites to beat, with notes on why each works", ["Find and capture five strong sites in the same field", "Name what each does best and where it is weak", "Pick the one to beat"], "A reference sheet with captures and one named site to beat"],
      ["Shape the message", "Copywriter", "Every word on the page, in order", ["Write the promise, the proof and the one action", "Draft each section in plain words", "Cut anything a visitor would skip"], "The full page reads well as plain text"],
      ["Set the look", "Art director", "The first screen in the chosen design, with its rules written down", ["Draw the first screen from the chosen design", "Compare it with the site to beat and refine it", "Write the colors, type and spacing down"], "A rendered first screen next to the site to beat"],
      ["Build the page", "Front-end engineer", "A working site on this PC", ["Build it section by section with real content", "Make it fit phone, laptop and wide screens", "Wire every link and form"], "It opens with no errors at 390 and 2560 pixels wide"],
      ["Bring it to life", "Motion designer", "Movement that helps the story", ["Add one strong moment and quiet feedback elsewhere", "Give reduced-motion visitors the same content", "Check for flashing"], "Smooth in a recording, zero flash warnings"],
      ["Test it hard", "Quality engineer", "A list of checks, all passing", ["Check speed, contrast, keyboard use and links", "Have a fresh reviewer judge the screens", "Fix what they find"], "Every check passes and the reviewer signs off"],
      ["Get it out", "Release engineer", "The site ready to publish, with notes", ["Prepare hosting and the page title and preview", "Write how to run and change it", "Ask before it goes live"], "A clean build and a short guide to change it"],
    ],
  },
  {
    id: "app", label: "App or tool", icon: "app-window", sample: "A tool that turns my receipts into a tidy list",
    lead: "Product engineer",
    tools: ["/project-pipeline:run", "agent-skills:spec", "agent-skills:test"],
    folders: ["src", "tests", "docs/specs", "captures"], publishes: true,
    must: ["The main job works from start to end with real input", "Wrong input gets a clear message, not a crash"], runs: true,
    ask: [
      pick("where", "Where will you use it?", "This decides how it is built.", [["browser", "In a browser", "Works on every device", "globe"], ["pc", "On this PC", "Can reach files and programs", "desktop"], ["both", "Both", "Browser first, PC later", "devices"]]),
      yes("saves", "Does it need to remember things?", "Saved data gets a backup plan.", true),
      yes("signin", "Will people sign in?", "This adds accounts and a security check."),
    ],
    phases: [
      ["Pin down the job", "Product lead", "One page that says what it does and what it will not do", ["Write the main job as one short story", "List what counts as done", "List what stays out"], "A spec with checks anyone can run"],
      ["Pick the parts", "Software architect", "The simplest set of tools that can do it", ["Compare two or three ways to build it", "Check current versions in the official docs", "Draw how data moves"], "A decision note with the reason for each choice"],
      ["Design the screens", "Interface designer", "Every screen, drawn before code", ["Sketch the main screen and its empty, busy and error states", "Apply the chosen type, color and spacing", "Test the main path in as few presses as possible"], "The main job takes three steps or fewer on paper"],
      ["Build the core", "Product engineer", "The main job working from start to end", ["Build the thinnest working version", "Add tests beside each piece", "Use real data as soon as possible"], "The main job works with real input"],
      ["Fill it out", "Product engineer", "The rest of the features", ["Add the remaining features one by one", "Handle mistakes with clear messages", "Keep every test passing"], "Every item in the spec has a passing check"],
      ["Test it hard", "Quality engineer", "Problems found and fixed", ["Try wrong input, slow networks and empty states", "Check security and accessibility", "Have a fresh reviewer use it"], "Tests pass and the reviewer finds nothing serious"],
      ["Hand it over", "Release engineer", "Something you can open and keep using", ["Package it so it starts with one press", "Write how to run, change and back it up", "Save a first release"], "It starts from a clean copy by following the guide"],
    ],
  },
  {
    id: "dashboard", label: "Dashboard", icon: "gauge", sample: "One screen with the family schedule and bills due",
    lead: "Data designer",
    tools: ["dashboard-factory", "dataviz", "dashboard-audit"],
    folders: ["src", "backend", "data", "tests", "captures"], publishes: false,
    must: ["Every number matches the place it comes from", "It says so when a number is old or missing", "It fits the screen without scrolling"], runs: true,
    ask: [
      yes("updates", "Should the numbers update by themselves?", "If not, you press refresh.", true),
      yes("wall", "Will it stay open on a screen all day?", "Text gets bigger and nothing burns in."),
      yes("alerts", "Should it tell you when something is wrong?", "Alerts go to this PC first."),
    ],
    phases: [
      ["Ask the right questions", "Data analyst", "The five questions this screen must answer", ["List what you decide with this screen", "Rank the questions", "Drop numbers nobody acts on"], "Each number on the list answers a question"],
      ["Find the data", "Data engineer", "A tested source for every number", ["Find where each number lives", "Pull a real sample", "Note how fresh and how reliable it is"], "A real sample saved for every number"],
      ["Design the screen", "Data designer", "A layout you can read in five seconds", ["Give the top question the most space", "Pick the simplest chart for each answer", "Design the stale, empty and error states"], "A stranger can say what is wrong within five seconds"],
      ["Connect it", "Back-end engineer", "Live numbers with honest error messages", ["Build one reader for each source", "Show the time of every reading", "Say plainly when a source fails"], "Turning off a source shows a clear message, not an old number"],
      ["Build the screen", "Front-end engineer", "The finished screen on real data", ["Build the layout with live data", "Fit it to your screen size", "Keep it quiet when nothing changes"], "It fits the screen with no scrolling and no errors"],
      ["Prove the numbers", "Independent checker", "Every number checked against its source", ["Work out each number again another way", "Compare with the screen", "Fix any gap"], "Every number matches its source"],
      ["Keep it running", "Operations engineer", "It starts by itself and says when it is unwell", ["Start it with the PC if you want that", "Add a health check", "Write a short guide"], "It comes back by itself after a restart"],
    ],
  },
  {
    id: "phone", label: "Phone app", icon: "device-mobile", sample: "An app that reminds me to water each plant",
    lead: "Mobile engineer",
    tools: ["design-taste-frontend", "adb-connect", "agent-skills:test"],
    folders: ["app", "assets", "tests", "docs/specs", "captures"], publishes: true,
    must: ["The main job works on a real phone", "Nothing is lost when the app closes and opens again"], runs: true,
    ask: [
      pick("phones", "Which phones?", "Android can be tested on your own phone today.", [["android", "Android", "", "android-logo"], ["iphone", "iPhone", "Needs a Mac to build", "apple-logo"], ["both", "Both", "", "devices"]]),
      yes("offline", "Must it work without internet?", "Then everything lives on the phone.", true),
      yes("notify", "Should it send reminders?", "You choose which ones."),
    ],
    phases: [
      ["Pin down the job", "Product lead", "The one thing it does well", ["Write the main job in one sentence", "List what counts as done", "Choose what waits for later"], "A one-page spec with checks"],
      ["Design the screens", "Mobile designer", "Every screen at real phone size", ["Draw the main path for one hand", "Design the empty, busy and error screens", "Draw the icon and apply the chosen colors"], "Screens reviewed at real phone size"],
      ["Set up the build", "Mobile engineer", "A blank app running on a real phone", ["Pick the framework and check its current version", "Build and install a test app", "Set up signing without storing secrets in the project"], "The blank app opens on the phone"],
      ["Build the core", "Mobile engineer", "The main job working on the phone", ["Build the main path first", "Save data on the phone", "Add tests"], "The main job works on a real phone"],
      ["Finish the feel", "Interaction designer", "Smooth, quick and clear", ["Tune touch size, movement and text", "Support large text and dark mode", "Handle no signal and low battery"], "No slow screens in a recording"],
      ["Test on phones", "Quality engineer", "Problems found and fixed", ["Test on two screen sizes", "Try interruptions, rotation and restarts", "Fix what breaks"], "The full checklist passes on a real phone"],
      ["Release it", "Release engineer", "An installable app and a guide", ["Build the release version", "Write how to install and update", "Ask before any store upload"], "The release version installs on a clean phone"],
    ],
  },
  {
    id: "game", label: "Game", icon: "game-controller", sample: "A cozy dice game the family can play on the TV",
    lead: "Game director",
    tools: ["building-threejs-scenes", "/project-pipeline:run", "pic-3d:pic3d-router"],
    folders: ["src", "assets/art", "assets/sound", "docs/design", "captures"], publishes: true,
    must: ["A full round works from start to end", "A new player finishes a round without help"], runs: true,
    ask: [
      pick("dim", "Flat or 3D?", "Flat is quicker to finish.", [["2d", "Flat", "Quick to make and read", "square"], ["3d", "3D", "More art, more time", "cube"]]),
      pick("players", "Who plays?", "Playing together adds a server.", [["one", "One player", "", "user"], ["room", "Same room", "One screen, many people", "users-three"], ["online", "Online", "Each on their own device", "globe"]]),
      yes("kids", "Will children play it?", "Then no chat, no ads and no data kept."),
    ],
    phases: [
      ["Find the fun", "Game designer", "The one action worth repeating", ["Write the loop in three verbs", "Study three games that do it well", "Name what makes yours different"], "One page that explains the fun"],
      ["Play it ugly", "Prototyper", "A playable version made of plain shapes", ["Build only the main action", "Tune the timing", "Play it ten times and change it"], "Someone wants another turn"],
      ["Set the look", "Art director", "One finished corner of the world", ["Choose the style and colors", "Make one finished scene", "Write the art rules"], "One screenshot that sells the game"],
      ["Build the game", "Game engineer", "Start, play, win, lose and play again", ["Build the full round", "Add levels or variety", "Save progress"], "A full round works from start to end"],
      ["Add sound and feel", "Sound and feel designer", "Every action feels good", ["Add sound for each action", "Tune movement and camera", "Check for flashing"], "Good with sound on, clear with sound off"],
      ["Test with people", "Playtest lead", "Confusing parts found and fixed", ["Watch new players without helping", "Fix the first three problems", "Check speed on the target device"], "A new player finishes a round without help"],
      ["Release it", "Release engineer", "A version people can open", ["Package it for the chosen device", "Write a how-to-play card", "Ask before publishing"], "It opens and plays on a clean device"],
    ],
  },
  {
    id: "video", label: "Video or film", icon: "film-slate", sample: "A 45-second film about a rescued lighthouse",
    lead: "Film director",
    tools: ["ai-film-director", "film-director", "local-diagram-design"],
    folders: ["script", "storyboard", "footage", "sound", "edit", "out"], publishes: true,
    must: ["It plays from start to end in the chosen length and shape", "It passes the flash check", "The words can be read as captions"],
    ask: [
      pick("length", "How long?", "Shorter is stronger and cheaper.", [["30", "Under 30 seconds", "", "timer"], ["90", "30 to 90 seconds", "", "timer"], ["long", "Longer", "Built in chapters", "film-strip"]], "90"),
      pick("shape", "Where will people watch?", "This sets the frame shape.", [["wide", "TV or computer", "16:9", "monitor"], ["tall", "Phone", "9:16", "device-mobile"], ["both", "Both", "Two edits", "devices"]]),
      yes("voice", "Should someone speak?", "A voice can be made or recorded.", true),
      yes("footage", "Do you have footage or photos to use?", "Drop them in the footage folder."),
    ],
    phases: [
      ["Find the story", "Story editor", "A story you can tell in one breath", ["Write who, what changes and why it matters", "Study three films with the right feeling", "Choose the ending first"], "A one-paragraph story that holds up when read aloud"],
      ["Write it", "Screenwriter", "A timed script", ["Write picture and sound side by side", "Read it aloud against a clock", "Cut a fifth"], "It fits the length when read aloud"],
      ["Draw it", "Storyboard artist", "Every shot as a still", ["Sketch each shot", "Set color and light per scene", "Price the shots before making any"], "The film makes sense as stills, with a cost for each shot"],
      ["Get the shots", "Cinematographer", "Every shot, chosen from a few tries", ["Make or film each shot", "Keep people and places consistent", "Log cost as you go"], "Every storyboard frame has a chosen shot"],
      ["Make the sound", "Sound designer", "Voice, music and effects", ["Record or make the voice", "Choose music you may use", "Add effects that match the picture"], "The story works with the picture off"],
      ["Cut it", "Film editor", "The finished film", ["Cut to the feeling, then to the beat", "Match color across shots", "Add titles and captions"], "A full watch with nothing you want to skip"],
      ["Check and deliver", "Post supervisor", "Files ready for each place", ["Run a flash check", "Set loudness and captions", "Export each size"], "Every file plays, passes the flash check and has captions"],
    ],
  },
  {
    id: "graphics", label: "Logo or graphics", icon: "pen-nib", sample: "A logo for a small honey farm",
    lead: "Brand designer",
    tools: ["local-taste-skill", "NanoBanana", "create-design-md"],
    folders: ["references", "sketches", "final", "guidelines"], publishes: false,
    must: ["It still reads when it is tiny", "It works in one color and in full color", "Every file that was asked for opens"],
    ask: [
      pick("piece", "What do you need?", "Pick the main piece. Others can follow.", [["logo", "A logo", "", "seal"], ["poster", "A poster or flyer", "", "image"], ["social", "Social posts", "A matching set", "squares-four"], ["icons", "Icons", "One family", "shapes"]]),
      yes("brand", "Are there colors or fonts it must match?", "Put them in the references folder."),
      yes("print", "Will it be printed?", "Print needs other colors and sharper files."),
    ],
    phases: [
      ["Understand it", "Brand strategist", "One line that says what it must feel like", ["Write who it is for and what it promises", "Collect what rivals look like", "Name what to stay away from"], "One line everyone agrees with"],
      ["Gather references", "Design researcher", "A small board of strong examples", ["Collect twelve strong pieces from outside the field", "Note the one idea in each", "Choose three to learn from"], "A board with a reason beside each picture"],
      ["Sketch widely", "Brand designer", "Ten different ideas in black and white", ["Draw ten ideas that share nothing", "Test each at the size of a fingernail", "Keep the best three"], "Three ideas that still read when tiny"],
      ["Refine one", "Brand designer", "One drawing, made exact", ["Rebuild it on a clean grid", "Tune the curves and gaps by eye", "Check it is not close to a known mark"], "It holds up at 16 pixels and on a wall"],
      ["Color and type", "Type designer", "The full look", ["Choose colors that work on light and dark", "Pair one typeface", "Show it in three real places"], "It works in one color, in full color and reversed"],
      ["Deliver", "Production designer", "Every file you will need", ["Export vector and image files", "Write a one-page guide", "Name the files clearly"], "Each file opens and matches the guide"],
    ],
  },
  {
    id: "object", label: "3D object", icon: "cube", sample: "A wall hook that fits my headphones",
    lead: "Industrial designer",
    tools: ["pic-3d:pic3d-router", "3d-modeling", "building-threejs-scenes"],
    folders: ["references", "models", "renders", "out"], publishes: false,
    must: ["It matches the sizes, photo or drawing it was made from", "The file opens in the program it is meant for, with no warnings"],
    ask: [
      pick("use", "What is it for?", "This decides how exact it must be.", [["print", "To print or make", "Real size matters", "printer"], ["web", "For a website or app", "Light and fast", "browser"], ["game", "For a game or film", "Looks matter most", "film-slate"]]),
      yes("photo", "Do you have a photo or drawing?", "Drop it in the references folder."),
      yes("fit", "Must it fit something real?", "Then you will measure a few things first.", true),
    ],
    phases: [
      ["Gather facts", "Industrial designer", "Sizes, photos and limits in one place", ["Collect photos and measurements", "List forces, heat or wear it must take", "Set the size and weight limits"], "Every size that matters is written down"],
      ["Explore the shape", "Concept designer", "Three different shapes", ["Sketch three forms", "Compare looks, strength and effort", "Choose one"], "One chosen shape with the reason"],
      ["Model it", "3D modeler", "A clean model at true size", ["Build it with sizes you can change", "Check walls, gaps and edges", "Fix holes in the mesh"], "The model passes a solid check"],
      ["Prove it fits", "Test engineer", "A quick test of the risky part", ["Test only the part that must fit", "Measure the result", "Adjust the sizes"], "The test part fits first time after changes"],
      ["Finish it", "Material artist", "The final surface and look", ["Add materials or print settings", "Render it in good light", "Cut the file size if it goes online"], "A render that looks like the real thing"],
      ["Deliver", "Production engineer", "Files ready to print or place", ["Export the right formats", "Write print or import settings", "Save the editable source"], "The files open in the target program with no warnings"],
    ],
  },
  {
    id: "document", label: "Document or slides", icon: "presentation-chart", sample: "Ten slides that explain our new schedule",
    lead: "Editor and information designer",
    tools: ["anthropic-skills:pptx", "anthropic-skills:docx", "anthropic-skills:pdf"],
    folders: ["sources", "drafts", "figures", "final"], publishes: false,
    must: ["A new reader gets the point in one read", "Every fact and number has a source", "Every page looks finished, with no text cut off"],
    ask: [
      pick("form", "What form?", "", [["slides", "Slides", "To present", "presentation-chart"], ["report", "Report", "To read", "file-text"], ["guide", "Guide or book", "To follow", "book-open"], ["form", "Form or template", "To fill in", "note-pencil"]]),
      yes("material", "Do you have notes or files to start from?", "Drop them in the sources folder."),
      yes("print", "Will it be printed?", "Then page size and margins matter."),
    ],
    phases: [
      ["Know the reader", "Editor", "Who reads it and what they do next", ["Name the reader and their question", "Write the one sentence they must remember", "Set the length"], "One sentence that sums up the whole piece"],
      ["Collect the facts", "Researcher", "Facts with a source beside each", ["Read what you already have", "Find what is missing", "Note the source of every number"], "No number without a source"],
      ["Outline it", "Editor", "The argument as headings", ["Write each heading as a full thought", "Put the answer first", "Cut anything that does not help"], "The headings alone tell the story"],
      ["Write it", "Writer", "A full draft in plain words", ["Write short sentences", "Use a figure where words are slow", "Read it aloud"], "A new reader gets the point in one read"],
      ["Design it", "Information designer", "A layout that guides the eye", ["Choose one typeface and a clear grid", "Draw the figures", "Check every page as a picture"], "Every page looks finished with no text cut off"],
      ["Check and deliver", "Fact checker", "The final file", ["Check every fact and name", "Check spelling and links", "Export the formats you need"], "A fresh reader finds no errors"],
    ],
  },
  {
    id: "research", label: "Research", icon: "magnifying-glass", sample: "Which home battery makes sense for us",
    lead: "Lead researcher",
    tools: ["anthropic-skills:deep-research", "dataviz"],
    folders: ["sources", "notes", "data", "report"], publishes: false,
    must: ["The answer comes first and fits in three sentences", "Every main claim names a source that was really opened", "It says how sure it is and what would change the answer"],
    ask: [
      pick("goal", "What do you want from it?", "", [["decide", "Make a decision", "Ends in one clear pick", "scales"], ["learn", "Understand a topic", "Ends in a clear guide", "book-open"], ["track", "Keep watching it", "Repeats on a schedule", "binoculars"]]),
      yes("numbers", "Do you need numbers and charts?", "Every number keeps its source.", true),
      yes("disputed", "Do people disagree about it?", "Then both sides get their strongest case."),
    ],
    phases: [
      ["Frame the question", "Lead researcher", "One question that can be answered", ["Rewrite the question so an answer is possible", "Say what would change your mind", "List what is out of scope"], "One question and the test for a good answer"],
      ["Search widely", "Research librarian", "The best sources, sorted by strength", ["Search in several different ways", "Prefer original sources", "Record date and author for each"], "At least ten sources, half of them original"],
      ["Read closely", "Subject expert", "Notes that separate fact from opinion", ["Pull out claims with exact support", "Mark what is measured and what is guessed", "Note where sources disagree"], "Each claim points to its source"],
      ["Test the claims", "Skeptical reviewer", "Weak claims removed", ["Try to prove each main claim wrong", "Recalculate key numbers", "Drop what does not hold"], "Every surviving claim has two sources or one strong one"],
      ["Reach an answer", "Analyst", "A clear answer and how sure we are", ["Compare the options side by side", "State the answer first", "Say what would change it"], "The answer fits in three sentences"],
      ["Present it", "Information designer", "A report you can act on", ["Lead with the answer", "Draw the one chart that matters", "List the next steps"], "You can act on it after two minutes"],
    ],
  },
  {
    id: "automation", label: "Automation", icon: "robot", sample: "Every morning, text me the weather and my first meeting",
    lead: "Automation engineer",
    tools: ["schedule", "anthropic-skills:mcp-builder", "agent-skills:test"],
    folders: ["src", "tests", "logs", "docs/specs"], publishes: false,
    must: ["It has a practice mode that shows what it would do and changes nothing", "Running it twice does no harm", "It tells you when it fails", "You can pause it and remove it"], runs: true,
    ask: [
      pick("when", "When should it run?", "", [["time", "On a schedule", "Daily, weekly, hourly", "clock"], ["event", "When something happens", "A file, a message, a change", "lightning"], ["press", "When I press a button", "", "hand-tap"]]),
      yes("accounts", "Does it touch your email or accounts?", "You sign in yourself. It never stores a password in the project."),
      yes("tell", "Should it tell you each time it runs?", "It always tells you when it fails."),
    ],
    phases: [
      ["Watch the job", "Process analyst", "The job written step by step", ["Write each step as you do it today", "Mark the steps that need your judgment", "List what can go wrong"], "Someone else could do the job from the steps"],
      ["Choose the way", "Automation engineer", "The simplest thing that will keep working", ["Look for something you already have", "Compare two ways", "List the access it needs"], "A decision note and an access list"],
      ["Do a dry run", "Automation engineer", "It says what it would do, and does nothing", ["Build it with a practice mode", "Run it on real examples", "Check each result by hand"], "Ten real examples, all handled correctly"],
      ["Make it real", "Automation engineer", "It does the job", ["Turn on real actions one at a time", "Make it safe to run twice", "Keep a log"], "Running it twice changes nothing the second time"],
      ["Plan for trouble", "Reliability engineer", "It fails loudly and recovers", ["Test no internet, expired sign-in and bad input", "Send an alert on failure", "Add an off switch"], "Every failure you test sends a clear message"],
      ["Switch it on", "Operations engineer", "Running by itself", ["Set the schedule or trigger", "Watch the first real run", "Write how to pause, fix and remove it"], "The first real run is in the log"],
    ],
  },
  {
    id: "goal", label: "A plan or goal", icon: "flag-pennant", sample: "Run a 10K by spring",
    lead: "Coach and project planner",
    tools: ["anthropic-skills:deep-research", "anthropic-skills:docs"],
    folders: ["plan", "notes", "tracking", "resources"], publishes: false,
    must: ["Anyone could tell whether you made it", "The first step takes under 30 minutes", "Every week has its own small win"],
    ask: [
      pick("area", "What is it about?", "", [["learn", "Learning something", "", "graduation-cap"], ["event", "An event or trip", "", "confetti"], ["home", "Home or garden", "", "house-line"], ["health", "Health or habit", "General guidance, not medical advice", "heartbeat"], ["work", "Work or business", "", "briefcase"]]),
      yes("others", "Are other people involved?", "Then the plan says who does what."),
      yes("remind", "Do you want reminders?", "They can go to your calendar after you agree."),
    ],
    phases: [
      ["Name the finish line", "Coach", "A goal you can tell you have reached", ["Write what done looks like", "Set the date", "Say why it matters to you"], "A stranger could tell whether you made it"],
      ["See where you are", "Analyst", "An honest starting point", ["List what you have and what is missing", "Note time, money and limits", "Name the biggest risk"], "A starting point with real numbers"],
      ["Learn the best way", "Subject expert", "A method that works for people like you", ["Find how others did it", "Compare two or three methods", "Pick one that fits your life"], "One method with the reason and sources"],
      ["Make the plan", "Project planner", "Weeks and steps, small enough to start today", ["Break it into weekly wins", "Put the hardest part early", "Leave room for bad weeks"], "The first step takes under 30 minutes"],
      ["Set up the tools", "Organizer", "Trackers, lists and reminders ready to use", ["Build a one-page tracker", "Prepare lists, bookings or messages as drafts", "Set the reminders you agreed to"], "You can use it today without setting anything up"],
      ["Start and adjust", "Coach", "The first week done and the plan tuned", ["Do the first step", "Review what was hard", "Change the plan to fit"], "One week logged and the next week planned"],
    ],
  },
  {
    id: "other", label: "Something else", icon: "sparkle", sample: "Tell me in your own words",
    lead: "Lead generalist",
    tools: ["search-first", "agent-skills:planning-and-task-breakdown"],
    folders: ["work", "docs/references", "out"], publishes: true,
    must: ["The result does what you asked for", "Someone else can use it from the guide"],
    ask: [
      yes("made", "Does it end in something you can open or hold?", "If not, it ends in a decision or a result.", true),
      yes("repeat", "Will you do this again?", "Then the steps are saved so next time is quicker."),
    ],
    phases: [
      ["Understand it", "Lead generalist", "The goal in one clear sentence", ["Restate the goal and test it", "List what counts as done", "List what is out of scope"], "A goal and checks anyone could judge"],
      ["Learn how it is done", "Researcher", "The best known way to do it", ["Find who does this best", "Compare three approaches", "Choose one and say why"], "One approach with sources"],
      ["Plan it", "Project planner", "Steps in the right order", ["Break it into small finished pieces", "Do the riskiest piece first", "List what needs you"], "Each step ends in something you can check"],
      ["Try the hard part", "Specialist", "Proof that the risky part works", ["Make the smallest test of the hardest part", "Measure it", "Change the plan if needed"], "The hardest part works once"],
      ["Make it", "Specialist", "The full result", ["Build it piece by piece", "Check each piece as it lands", "Keep notes of decisions"], "Every piece on the list is done and checked"],
      ["Check and hand over", "Independent reviewer", "A result you can trust and use", ["Have a fresh reviewer compare it with the goal", "Fix what they find", "Write how to use it"], "The reviewer says it meets the goal"],
    ],
  },
];

const kindById = (id) => KINDS.find((k) => k.id === id) ?? null;

const EFFORTS = {
  quick: { model: "sonnet", effort: "high", label: "Quick" },
  solid: { model: "opus", effort: "high", label: "Solid" },
  best: { model: "opus", effort: "max", label: "The best there is" },
  allout: { model: "opus", effort: "ultracode", label: "All out" },
};
// What Claude Code may be started with. "picked" is the pair Claude chose for his prompt, by Prompter's rules.
const MODELS = ["haiku", "sonnet", "opus", "fable"], LEVELS = ["low", "medium", "high", "xhigh", "max", "ultracode"];
const LEVEL_WORDS = { low: "low effort", medium: "medium effort", high: "high effort", xhigh: "extra high effort", max: "highest effort" };
const useWords = (use) => `${use.model}, ${LEVEL_WORDS[use.effort]}`;
function runFor(a, read) {
  const use = a.effort === "picked" ? read?.version.use : null;
  if (!use) return EFFORTS[a.effort] ?? EFFORTS.best;
  const model = MODELS.find((m) => use.model.toLowerCase().startsWith(m));
  if (!model) throw new Error(`Claude picked "${use.model}", which this page cannot start.`);
  return { model, effort: use.effort, label: useWords(use) };
}

// Every question, in order, for the answers so far. A question shows only once its condition holds.
// read: what Claude made of his prompt (read.js), or null when he only pressed buttons.
function questionsFor(a, read = null) {
  const kind = kindById(a.kind);
  const list = [
    { id: "kind", type: "kind", q: "What are you making?", note: "Press the closest one." },
  ];
  if (!kind) return list;
  list.push(
    { id: "idea", type: "text", q: kind.id === "goal" ? "What do you want to happen?" : "What is it, in a sentence?", note: "Plain words are fine. More detail makes a better plan.", sample: kind.sample, need: true },
    yes("fresh", "Is this brand new?", "Press No to carry on with a folder you already have.", true),
  );
  if (a.fresh === false) list.push({ id: "folder", type: "folder", q: "Which folder?", note: "Nothing you already have in it is replaced.", need: true });
  for (const q of read ? COACH.openQuestions(read.version) : []) {
    const all = { id: `x-${q.id}`, own: true, short: true, sub: q.label, q: q.ask, note: "Only you can know this, and your prompt needs it.", def: "" };
    list.push(q.choices.length ? { ...all, type: "choice", options: q.choices.map((c) => ({ v: c, label: c })) } : { ...all, type: "text" });
  }
  list.push(pick("who", "Who is it for?", "This decides where it is kept.", [
    ["me", "Me", "Personal", "user"], ["family", "My family", "Family", "house-line"],
    ["client", "A client", "Clients", "handshake"], ["public", "Everyone", "Personal", "globe"],
    ["case", "An investigation", "OSINT", "fingerprint"]]));
  if (a.who === "client") list.push({ id: "client", type: "text", q: "What is the client called?", note: "Used in the project notes on this PC.", sample: "Client name", short: true });
  list.push(...kind.ask);
  list.push(yes("ref", "Is there one it should be as good as?", "A site, a film, a product, a person. It sets the bar.", false));
  if (a.ref) list.push({ id: "refText", type: "text", q: "Which one?", note: "A name or a link.", sample: "https://", short: true });
  list.push(yes("private", "Is any of it private?", "Pipeline never uploads or syncs private work. Claude still reads it to do the job.", a.who === "case" || a.who === "client"));
  list.push(yes("spend", "May it spend money?", "It still asks you before each purchase.", false));
  if (a.spend) list.push(pick("cap", "What is the most it may spend?", "It stops at this number.", [["10", "$10", ""], ["50", "$50", ""], ["200", "$200", ""], ["500", "$500", ""]], "50"));
  if (kind.publishes && !a.private) list.push(yes("live", "Should other people be able to open it when it is done?", "It asks you before anything goes online.", a.who === "public" || a.who === "client"));
  list.push(yes("rush", "Is there a deadline?", "The plan is cut to fit.", false));
  if (a.rush) list.push(pick("due", "When?", "", [["today", "Today", ""], ["week", "This week", ""], ["month", "This month", ""], ["quarter", "In three months", ""]], "week"));
  list.push(pick("effort", "How hard should Claude work?", "More effort uses more of your plan.", [
    ...(read?.version.use ? [["picked", useWords(read.version.use), "Picked for your prompt", "magic-wand"]] : []),
    ["quick", "Quick", "A good first version", "gauge"], ["solid", "Solid", "Careful, no extras", "wrench"],
    ["best", "The best there is", "Highest effort at every phase", "trophy"], ["allout", "All out", "Many helpers at once, uses the most", "users-three"]], read?.version.use ? "picked" : "best"));
  list.push(yes("checkin", "Stop and check with you after each phase?", "Press No and it keeps going until it needs you.", false));
  list.push(yes("lookup", "Look up the best way to do this first?", a.private ? "Off for private work. If you turn it on, only the kind of project and the keys you pressed are used, nothing you typed." : "Takes one to five minutes. The plan is changed to fit what it finds.", !a.private));
  return list;
}

function answerLabel(question, value) {
  if (value === undefined || value === null) return "";
  if (question.own && !value) return "Left open";
  if (question.type === "kind") return kindById(value)?.label ?? "";
  if (question.type === "yesno") return value ? "Yes" : "No";
  if (question.type === "choice") return question.options.find((o) => o.v === value)?.label ?? String(value);
  if (question.type === "folder") return String(value).split(/[\\/]/).pop();
  return String(value);
}

const STOP = new Set(("a an the for of to and or with my our your that which who this is are it its in on at by from i we me us want need make makes made build create new some one two three ten about into turn turns can could should will would every each all sense " +
  "site website page app tool dashboard screen film video logo slides document report object game project something first").split(" "));

// "A one-page site for a mobile dog groomer" -> "Mobile-Dog-Groomer"
function suggestName(idea, kind) {
  const clean = String(idea || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019]s\b/g, "").replace(/[^A-Za-z0-9\s-]/g, " ");
  const useful = (text) => text.split(/[\s-]+/).filter((w) => w && !STOP.has(w.toLowerCase()));
  const head = useful(clean.split(/\b(?:that|which|who|so|because)\b/i)[0]);
  let keep = (head.length >= 2 ? head : useful(clean)).slice(0, 3);
  while (keep.length && /^\d/.test(keep[0])) keep.shift();
  if (!keep.length) keep = ["New", (kind?.label ?? "Project").replace(/^an? /i, "").split(" ")[0]];
  return keep.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("-").slice(0, 40).replace(/-$/, "");
}

const NAME_OK = /^[A-Z0-9][A-Za-z0-9]*(-[A-Z0-9][A-Za-z0-9]*)*$/;
const bucketFor = (a) => ({ family: "Family", client: "Clients", case: "OSINT" })[a.who] ?? "Personal";
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "project"; // a name with no Latin letters or numbers

// The UI configuration step: three designs side by side, one chosen, for every kind that ends in screens.
// Its prompt is src/prompts/ui-config.md. step.mjs prints it, checks the result and hands the chosen design on.
const UI_STEP = "ui-config", UI_KINDS = ["website", "app", "dashboard", "phone"];
const uiPhase = () => ({
  id: "", step: UI_STEP, title: "Choose the design", expert: "UI designer who works the way Meng To does", result: "Three different designs side by side, and one chosen",
  tasks: ["Read what the project is for and who uses it", "Put three clearly different designs side by side", "Recommend one and ask the owner to choose"],
  proof: "The chosen design is saved in docs/design/ui-chosen.md", keep: true,
});
const DESIGNS_OR_BUILDS = /\b(build|built|working|prototype|coded?|design|drawn?|hero|set the look)\b/i;
// Puts the step right before the first phase that designs or builds. A look-up may move it earlier, never later,
// and cannot reword or drop it.
function withUiStep(phases, kindId) {
  if (UI_KINDS.includes(kindId)) {
    const isUi = (p) => p.step === UI_STEP || p.title === uiPhase().title;
    const asked = phases.findIndex(isUi);
    phases = phases.filter((p) => !isUi(p));
    const first = phases.findIndex((p) => DESIGNS_OR_BUILDS.test(`${p.title} ${p.result}`));
    const latest = first < 0 ? Math.min(1, phases.length) : first;
    phases.splice(asked < 0 ? latest : Math.min(asked, latest), 0, uiPhase());
  }
  return phases.map((p, i) => ({ ...p, id: `p${i + 1}` }));
}

// Something that runs by itself gets a security check before it is switched on, also when a look-up rewrote the plan.
const SAFETY = "Check what it can reach";
function withSafety(phases, kindId) {
  if (kindId !== "automation" || phases.some((p) => /secur|what it can reach/i.test(p.title))) return phases;
  return [...phases.slice(0, -1), { id: "", title: SAFETY, expert: "Security engineer", result: "It can do its own job and nothing else",
    tasks: ["List every account, file and right it can use, and take away what it does not need", "Check that no password or key stands in a file, a log or an alert", "Feed it text that gives it orders, and check that it does not obey", "Have a fresh reviewer read the code and try to misuse it"],
    proof: "The reviewer's list has nothing serious left open", keep: true }, ...phases.slice(-1)];
}

// The starting plan: the kind's phases, adjusted by the answers.
function draftPlan(a) {
  const kind = kindById(a.kind);
  if (!kind) throw new Error(`draftPlan: unknown kind "${a.kind}"`);
  const phases = kind.phases.map(([title, expert, result, tasks, proof], i) => ({
    id: `p${i + 1}`, title, expert, result, tasks: [...tasks], proof, keep: true,
  }));
  const last = phases[phases.length - 1];
  const add = (index, title, expert, result, tasks, proof) => phases.splice(index, 0, { id: "", title, expert, result, tasks, proof, keep: true });
  if (a.fresh === false) add(0, "Read what is there", "Senior reviewer", "A map of the project and what is safe to change", ["Read the notes, the code and the recent history", "Run what already works and record it", "List what must not break"], "A one-page map and a passing starting check");
  if (a.kind === "website" && !a.motion) phases.splice(phases.findIndex((p) => p.title === "Bring it to life"), 1);
  if (a.forms || a.signin || a.accounts) last.tasks.unshift("Check what personal data is kept, where, and who can see it");
  if (a.voice === false) { const s = phases.find((p) => p.title === "Make the sound"); if (s) { s.result = "Music and effects"; s.tasks = s.tasks.filter((t) => !/voice/i.test(t)); } }
  if (a.kids) last.tasks.unshift("Check that it is safe for children and keeps no data");
  if (a.spend === false && a.kind === "video") phases.find((p) => p.title === "Get the shots")?.tasks.push("Use only free or already paid tools");
  if (a.live === false && kind.publishes) last.tasks = last.tasks.filter((t) => !/before (it goes live|publishing|any store)/i.test(t));
  if (a.rush && a.due === "today") for (const p of phases) if (p.tasks.length > 2) p.tasks = p.tasks.slice(0, 2);
  return { goal: String(a.idea || "").trim(), lead: kind.lead, phases: withUiStep(withSafety(phases, kind.id), kind.id), tools: [...kind.tools], notes: [], sources: [], looked: false };
}
