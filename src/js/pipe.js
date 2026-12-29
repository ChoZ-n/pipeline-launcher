// The pipe: one SVG path per length, drawn as stacked strokes so it reads as a moulded tube with
// liquid inside. Lengths are real buttons laid over the drawing, so they can be reached by keyboard.

const SVG = "http://www.w3.org/2000/svg";
const RISE = [0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0]; // which lengths sit high
const BEND = 30;
const RUNOUT = 22; // straight pipe after a bend, so the shifted shine still ends under the joint

function svgEl(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

// The width of a screen's column; .view in app.css uses the same rule.
const viewWidth = (w) => w;

class Pipe {
  // root: a positioned element. onPick(id): a length was pressed.
  constructor(root, onPick) {
    this.root = root;
    this.onPick = onPick;
    this.svg = svgEl("svg", { "aria-hidden": "true", focusable: "false" });
    this.track = document.createElement("div");
    this.track.className = "pipe-track";
    this.list = document.createElement("ol");
    this.list.className = "pipe-list";
    this.track.append(this.svg, this.list);
    root.append(this.track);
    this.seen = new Map();
    this.spec = null;
    new ResizeObserver(() => { if (this.spec) this.draw(this.spec); }).observe(root);
  }

  // spec: { mode: "ask" | "plan" | "run", parts: [{id, label, sub, state, level}], current, goal }
  draw(spec) {
    this.spec = spec;
    this.root.hidden = spec.mode === "ask" && !spec.parts.length; // an empty pipe is only empty space
    const real = this.root.clientWidth;
    if (!real) return;
    // The pipe grows with the window, and starts where the screen below it starts.
    const k = Math.min(1.35, Math.max(1, real / 1600)), width = real / k;
    this.track.style.zoom = k;
    const small = width < 700;
    const n = spec.parts.length;
    const least = small ? 156 : 146;
    const most = small ? 168 : 900;
    const pad = parseFloat(getComputedStyle(document.getElementById("stage")).paddingLeft);
    const column = spec.mode === "run" ? real : Math.min(real, viewWidth(real) + pad * 2); // the live screen uses the whole window
    const inset = Math.max(8, ((real - column) / 2 + pad) / k - 10);
    const room = width - (small ? 70 : inset * 2 + 104);
    const long = spec.mode === "ask" ? (small ? 156 : 212) : Math.min(most, Math.max(least, room / Math.max(n, 1)));
    const top = 32, step = 0; // one straight line. For bends again, step must be at least two bend radii
    const y = (i) => top + (RISE[i % RISE.length] ? 0 : step);
    const total = n * long;
    // The groove the next lengths will drop into: it shows the way ahead while he answers.
    const ahead = spec.mode === "ask" ? Math.max(spec.ahead ?? 0, 0) : 0;
    this.svg.replaceChildren();
    this.svg.setAttribute("width", total + ahead * long + 240);
    this.svg.setAttribute("height", top + step + 90);
    this.root.style.setProperty("--pipe-h", `${(top + step + 78) * k}px`);

    const groove = svgEl("g"), shade = svgEl("g", { class: "pipe-shade" }), body = svgEl("g"), joints = svgEl("g");
    this.svg.append(groove, shade, body, joints);
    const route = (i, last) => {
      const x0 = i * long + inset, x1 = x0 + long, y0 = y(i), next = last ? y0 : y(i + 1);
      if (next === y0) return { x0, x1, y0, next, lean: 0, d: `M ${x0} ${y0} H ${x1}` };
      const s = next > y0 ? 1 : -1, mid = x1 - BEND - RUNOUT;
      return { x0, x1, y0, next, lean: s, d: `M ${x0} ${y0} H ${mid - BEND} Q ${mid} ${y0} ${mid} ${y0 + s * BEND} V ${next - s * BEND} Q ${mid} ${next} ${mid + BEND} ${next} H ${x1}` };
    };
    if (ahead) {
      const d = Array.from({ length: ahead }, (_, k) => route(n + k, k === ahead - 1).d).join(" ").replace(/ M [\d.]+ [\d.]+/g, "");
      groove.append(svgEl("path", { class: "g-light", d, transform: "translate(0 2)" }), svgEl("path", { class: "g-edge", d }), svgEl("path", { class: "g-floor", d, transform: "translate(0 2)" }));
    }
    const items = [];
    const fresh = new Map();
    // The way in: a stub from the left edge.
    this.tube(shade, body, `M -60 ${y(0)} H ${inset}`, { state: "done", enter: false });

    spec.parts.forEach((part, i) => {
      const { x0, x1, y0, next, lean, d } = route(i, i + 1 === n && !ahead);
      const before = this.seen.get(part.id);
      const level = part.state === "done" ? 1 : part.state === "todo" ? 0 : Math.max(0.12, part.level ?? 0.12);
      this.tube(shade, body, d, { lean, x1, state: part.state, level, from: before?.level ?? 0, enter: !before && spec.mode === "ask" });
      fresh.set(part.id, { level });
      joints.append(this.joint(x0, y0, spec.current === part.id));

      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pipe-stop";
      button.dataset.state = part.state;
      button.id = `stop-${part.id}`;
      const flat = next > y0 ? long - BEND * 2 - RUNOUT : long; // a bend that goes down runs through the label's space
      button.style.cssText = `left:${x0 + 6}px;top:${y0 - 30}px;width:${flat - 12}px`;
      if (spec.current === part.id) button.setAttribute("aria-current", "step");
      const dot = document.createElement("span");
      dot.className = "pipe-gauge";
      dot.append(gaugeMark(part));
      const label = document.createElement("span");
      label.className = "pipe-label";
      label.textContent = part.label;
      button.append(dot, label);
      if (part.sub) {
        const sub = document.createElement("span");
        sub.className = "pipe-sub";
        sub.textContent = part.sub;
        button.append(sub);
      }
      button.addEventListener("click", () => this.onPick(part.id));
      li.append(button);
      items.push(li);
    });

    const endX = total + inset, endY = ahead ? y(n) : y(Math.max(0, n - 1));
    if (spec.mode === "ask") {
      joints.append(this.joint(endX, endY), svgEl("ellipse", { class: "pipe-mouth", cx: endX + 7, cy: endY, rx: 7, ry: 15 }));
    } else {
      const g = svgEl("g", { class: "pipe-goal", "data-state": spec.goal });
      g.append(svgEl("circle", { class: "goal-rim", cx: endX + 40, cy: endY, r: 40 }), svgEl("circle", { class: "goal-well", cx: endX + 40, cy: endY, r: 29 }));
      const flag = iconSvg("flag-pennant-fill", 28);
      flag.setAttribute("x", endX + 26); flag.setAttribute("y", endY - 14);
      g.append(flag);
      joints.append(this.joint(endX, endY), g);
    }
    this.seen = fresh;
    this.keepFocus(items);
    this.frame(width, total, long, small, inset);
  }

  keepFocus(items) {
    const held = this.list.contains(document.activeElement) ? document.activeElement.id : null;
    this.list.replaceChildren(...items);
    if (held) document.getElementById(held)?.focus({ preventScroll: true });
  }

  // Slides the pipe so the open end (or the current length) stays in view.
  frame(width, total, long, small, inset) {
    const { spec } = this;
    let shift = 0;
    if (spec.mode === "ask") shift = Math.min(0, width * (small ? 0.62 : 0.7) - total);
    else if (total + inset + 90 > width) {
      const at = Math.max(0, spec.parts.findIndex((p) => p.id === spec.current));
      shift = Math.min(0, Math.max(width - total - inset - 90, width / 2 - (at + 0.5) * long));
    }
    this.track.style.transform = `translateX(${Math.round(shift)}px)`;
  }

  joint(x, y, chosen = false) {
    const g = svgEl("g", { class: chosen ? "pipe-joint chosen" : "pipe-joint" });
    g.append(svgEl("rect", { class: "joint-body", x: x - 8, y: y - 29, width: 16, height: 58, rx: 5 }), svgEl("rect", { class: "joint-light", x: x - 5, y: y - 26, width: 4, height: 52, rx: 2 }));
    return g;
  }

  // lean: 1 when the length bends down, -1 up, 0 straight. The shine keeps to one side of the tube
  // round a bend only if it also shifts sideways with it.
  tube(shade, body, d, { state, level = state === "done" ? 1 : 0, from = level, enter, lean = 0, x1 = 0 }) {
    const stroke = (cls, off = 0) => {
      const side = -lean * off; // take the sideways shift back off both ends
      return svgEl("path", { class: cls, d: side ? d.replace(/^M ([\d.-]+)/, (_, x) => `M ${x - side}`).replace(/H [\d.-]+$/, `H ${x1 - side}`) : d, pathLength: 1, ...(off ? { transform: `translate(${side} ${off})` } : {}) });
    };
    const under = svgEl("path", { class: "t-shadow", d, transform: "translate(0 12)" });
    const g = svgEl("g", { class: "tube", "data-state": state });
    g.append(stroke("t-edge"), stroke("t-wall"), stroke("t-inside"));
    if (level > 0) {
      for (const [cls, shift] of [["t-liquid", 0], ["t-liquid-light", -6]]) {
        const p = stroke(cls, shift);
        p.style.strokeDasharray = `${level} 2`;
        if (from !== level) {
          p.style.setProperty("--from", level - from);
          p.classList.add("t-flow");
        }
        g.append(p);
      }
    }
    g.append(stroke("t-gloss", -19), stroke("t-under", 20));
    if (enter) { g.classList.add("t-enter"); under.classList.add("t-enter-shade"); }
    shade.append(under);
    body.append(g);
  }
}

function gaugeMark(part) {
  if (part.state === "done") return icon("check-bold");
  if (part.state === "failed") return icon("x-bold");
  if (part.state === "needs") return icon("question-bold");
  if (part.state === "off") return icon("minus-bold");
  const dot = document.createElement("i");
  return dot;
}
