// Logical visits for one oriented edge. Boundary masks are shared by all edges.
const source = [2, 8, 10, 12, 15, 25, 27, 44, 63];
const target = [12, 27, 35];
const stages = ["Full row", "Skip prefix", "Clip tail"];
const widths = [8, 16, 32, 64];

export function traceWords(width, step) {
  const candidates = source.filter(v =>
    (step === 0 || v > 10) && (step < 2 || v <= target.at(-1)));
  const column = v => Math.floor(v / width);
  const visits = [...new Set(candidates.map(column))];
  const hits = source.filter(v => visits.includes(column(v)) && target.includes(v));
  return { candidates, visits, hits };
}

// Columns are Q, W and resident count time (µs). Rows use the same 32-bit
// count_rows kernel. The first panel contains geometric means, rounded for display.
export const results = [
  ["32 graphs", [[7745222,2246129,37.24],[3835058,1151867,26.21],
              [3626304,1083840,25.48],[3390550,1021484,24.93]]],
  ["ex11", [[19837805,5216743,72.64],[9661904,2619110,42.82],
            [9660181,2618325,42.11],[8926862,2485248,40.67]]],
  ["net75", [[15367490,10495658,98.72],[11416520,9082757,88.45],
             [11414310,9080547,88.61],[7727605,5395372,59.58]]],
  ["TSC_OPF_300", [[22449664,1310163,20.14],[11080682,691089,18.19],
                   [2959631,185141,9.90],[2944104,183228,9.79]]],
  ["sme3Db", [[39118039,33784038,1142.46],[19203264,16069365,330.43],
              [19200798,16067733,331.04],[18863497,15859558,329.28]]],
];
const steps = ["Full row", "Skip prefix", "Reject disjoint", "Clip tail"];
const fmt = n => n.toLocaleString("en-US");

function el(tag, name, text) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text !== undefined) node.textContent = text;
  return node;
}

function choices(label, items, onChange) {
  const group = el("div", "tc-options");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  items.forEach((item, i) => {
    const button = el("button", "", item);
    button.type = "button";
    button.setAttribute("aria-pressed", String(i === 0));
    button.addEventListener("click", () => {
      for (const other of group.children) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      onChange(i);
    });
    group.append(button);
  });
  return group;
}

function words(root) {
  let width = 8, stage = 0;
  const grid = el("div", "tc-grid");
  grid.setAttribute("aria-hidden", "true");
  const summary = el("div", "tc-summary");
  summary.setAttribute("role", "status");
  const legend = el("div", "tc-legend");
  for (const [type, label] of [["hit", "Match"], ["miss", "Other"], ["off", "Pruned"]]) {
    legend.append(el("span", type, label));
  }
  function draw() {
    const {candidates, visits, hits} = traceWords(width, stage);
    grid.replaceChildren();
    grid.style.setProperty("--tc-cols", Math.min(4, 64 / width));
    for (let c = 0; c < 64 / width; c++) {
      const low = c * width, high = low + width - 1;
      const inWord = v => low <= v && v <= high;
      const values = source.filter(inWord);
      const active = visits.includes(c);
      const cell = el("div", active ? "tc-cell visited" : "tc-cell");
      const tokens = el("div", "tc-tokens");
      for (const v of values) {
        const kind = hits.includes(v) ? "hit" : candidates.includes(v) ? "miss" : "off";
        tokens.append(el("span", kind, v));
      }
      if (!values.length) tokens.append(el("span", "", "Empty"));
      cell.append(el("div", "tc-range", low + "–" + high), tokens,
        el("div", "tc-read", active ? "1 visit" : "Skip"));
      grid.append(cell);
    }
    const counts = el("div", "tc-counts");
    for (const [text, n] of [["Candidates Q", candidates.length], ["Visits W", visits.length], ["Triangles", hits.length]]) {
      const field = el("span", "", text);
      field.append(el("b", "", n));
      counts.append(field);
    }
    summary.replaceChildren(counts, el("div", "tc-note",
      (visits.length === 1 ? "Word " : "Words ") + visits.join(", ") +
      " (numbered from 0). Both 12 and 27 match."));
  }
  const controls = el("div", "tc-controls");
  controls.append(choices("Pruning step", stages, i => {stage = i; draw();}),
    choices("Bits per word", widths.map(w => w+" bits"), i => {width = widths[i]; draw();}));
  draw();
  root.replaceChildren(el("div", "tc-title", "01  /  One edge at a time"), controls, grid, legend, summary);
}

function measurements(root) {
  const chart = el("div", "tc-chart");
  chart.setAttribute("role", "status");
  function draw(index) {
    const [name, rows] = results[index];
    const largest = Math.max(...rows.map(row => row[2]));
    chart.replaceChildren();
    rows.forEach(([q,w,us], i) => {
      const row = el("div", "tc-row");
      const track = el("div", "tc-track");
      const bar = el("div", "tc-fill");
      bar.style.width = (100 * us / largest) + "%";
      track.append(bar);
      const time = us.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
      row.append(el("span", "tc-step", steps[i]), track, el("b", "", time + " µs"),
        el("div", "tc-work", "Q " + fmt(q) + "   ·   W " + fmt(w)));
      chart.append(row);
    });
    const largestDrop = Math.max(...rows.slice(1).map((r,i) => rows[i][2] - r[2]));
    const best = rows.findIndex((r,i) => i && rows[i-1][2] - r[2] === largestDrop);
    chart.append(el("div", "tc-note",
      (index ? name : "Geometric mean across 32 graphs") + " · " +
      steps[best] + " saved the most time (" + largestDrop.toFixed(2) + " µs vs. the previous step)."));
  }
  draw(0);
  root.replaceChildren(el("div", "tc-title", "03  /  Measured kernel time · 32 bits"),
    choices("Select a graph", results.map(row => row[0]), draw), chart);
}

// Two matched warps from ex11, degree then ID order, 32-bit whole-graph B1/B2.
// starts gives the zero-based descriptor offsets before and after pruning.
// Lane records hold [target rank, leading words skipped, popcounts of kept words].
// Each full row has 12 nonempty words. Dropped words all have zero matches.
export const warpSamples = [
  {
    source: 7355, starts: [249632, 242240],
    lanes: [
      [8409, 3, [3, 0, 1, 1, 2, 4, 2, 2]],
      [8444, 3, [1, 4, 0, 1, 4, 5, 3, 0, 5]],
      [8445, 3, [2, 6, 1, 1, 5, 7, 4, 2, 7]],
      [8446, 3, [1, 4, 1, 1, 3, 4, 2, 2, 5]],
      [8447, 4, [4, 1, 1, 3, 4, 2, 2, 5]],
      [8482, 4, [3, 0, 0, 4, 0, 3, 0, 5]],
      [8483, 4, [2, 0, 0, 4, 0, 3, 0, 5]],
      [8484, 4, [3, 0, 0, 5, 0, 4, 2, 7]],
      [8485, 4, [2, 0, 0, 5, 0, 4, 2, 7]],
      [8486, 4, [1, 0, 0, 3, 0, 2, 2, 5]],
      [8487, 5, [0, 0, 3, 0, 2, 2, 5]],
      [10333, 6, [0, 2, 4, 2, 2]],
      [11247, 7, [3, 7, 4, 2]],
      [11273, 7, [2, 5, 3, 0, 5]],
      [11274, 7, [2, 7, 4, 2, 7]],
      [11275, 7, [2, 7, 4, 2, 7]],
      [11289, 7, [0, 0, 3, 0, 5]],
      [11290, 8, [0, 2, 2, 5]],
      [13991, 8, [4, 3]],
      [13992, 8, [3, 3]],
      [13993, 8, [2, 3]],
      [13994, 8, [3, 4, 2]],
      [13995, 8, [2, 4, 2]],
      [13996, 8, [1, 2, 2]],
      [13997, 9, [2, 2]],
      [14140, 9, [2, 0, 5]],
      [14141, 9, [1, 0, 5]],
      [14142, 9, [1, 2, 7]],
      [14143, 10, [2, 5]],
      [14144, 10, [1, 5]],
      [14145, 11, [5]],
      [14295, 11, [4]],
    ],
  },
  {
    source: 3169, starts: [98784, 95552],
    lanes: [
      [3173, 0, [1, 4, 1, 1, 1, 1, 2, 6, 1, 0, 2, 3]],
      [3174, 1, [4, 1, 1, 1, 1, 2, 6, 1, 0, 2, 3]],
      [3207, 1, [3, 0, 0, 0, 1, 3, 1, 2, 0, 2, 3]],
      [3208, 1, [2, 0, 0, 0, 1, 3, 1, 2, 0, 2, 3]],
      [3211, 1, [3, 0, 1, 1, 1, 3, 2, 2, 0, 3, 5]],
      [3212, 1, [2, 0, 1, 1, 1, 3, 2, 2, 0, 3, 5]],
      [3215, 1, [1, 0, 1, 1, 1, 1, 2, 1, 0, 2, 3]],
      [3216, 2, [0, 1, 1, 1, 1, 2, 1, 0, 2, 3]],
      [6399, 3, [0, 1, 0, 1, 5, 0, 0, 2, 0]],
      [6406, 4, [1, 1, 1, 2, 1, 0, 2, 3]],
      [6618, 5, [0, 2, 5, 1, 0, 2, 3]],
      [6626, 6, [3, 2, 2, 0, 3, 5]],
      [6927, 6, [2, 6, 0, 2, 3, 0]],
      [6935, 6, [1, 4, 2, 2, 2, 3]],
      [6936, 6, [1, 4, 1, 2, 2, 3]],
      [6939, 7, [7, 2, 2, 3, 5]],
      [7489, 7, [3, 0, 2, 2, 0]],
      [7492, 7, [5, 0, 2, 3, 0]],
      [7493, 7, [4, 0, 2, 3, 0]],
      [7494, 7, [3, 0, 0, 2, 0]],
      [7495, 7, [2, 0, 0, 2, 0]],
      [7512, 7, [1, 2, 2, 3, 5]],
      [7513, 8, [1, 0, 2, 3]],
      [7524, 8, [1, 0, 2, 3]],
      [7526, 9, [0, 3, 5]],
      [9130, 9, [1, 2, 0]],
      [9131, 10, [2, 0]],
      [9158, 10, [1, 3]],
      [9160, 10, [1, 5]],
      [9162, 11, [3]],
      [9189, 11, [2]],
      [9190, 11, [1]],
    ],
  },
];
const fullLength = 12;

export function traceWarp(sample, pruned, round) {
  const lengths = sample.lanes.map(([, , counts]) => pruned ? counts.length : fullLength);
  let triangles = 0;
  sample.lanes.forEach(([, start, counts]) => {
    const reached = round - (pruned ? 0 : start);
    for (let i = 0; i < counts.length && i < reached; i++) triangles += counts[i];
  });
  return {
    lengths, triangles,
    active: lengths.filter(n => n >= round).length,
    visited: lengths.reduce((total, n) => total + Math.min(n, round), 0),
    total: lengths.reduce((total, n) => total + n, 0),
    rounds: Math.max(...lengths),
  };
}

function warp(root) {
  let sample = warpSamples[0], round = 1, timer = null;
  const toolbar = el("div", "tc-playback");
  const step = el("input", "tc-scrub");
  step.type = "range";
  step.min = 1;
  step.max = fullLength;
  step.setAttribute("aria-label", "Loop round");
  const label = el("span", "tc-position");
  const feedback = el("div", "tc-warp-note");
  feedback.setAttribute("aria-live", "polite");
  const inspector = el("div", "tc-inspect");
  const picker = el("select");
  picker.setAttribute("aria-label", "Inspect a lane");
  const detail = el("span");
  for (let i = 0; i < 32; i++) {
    picker.append(new Option("Lane " + i, String(i)));
  }
  picker.value = "31";
  inspector.append(picker, detail);

  function action(text, run) {
    const button = el("button", "", text);
    button.type = "button";
    button.addEventListener("click", run);
    return button;
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    play.textContent = round === fullLength ? "Replay" : "Play";
  }
  function seek(to) {
    round = Math.max(1, Math.min(fullLength, to));
    stop();
    draw();
  }
  const play = action("Play", () => {
    if (timer !== null) return stop();
    if (round === fullLength) seek(1);
    play.textContent = "Pause";
    timer = setInterval(() => {
      round++;
      if (round === fullLength) stop();
      draw();
    }, 850);
  });
  const prev = action("Back", () => seek(round - 1));
  const next = action("Next", () => seek(round + 1));
  const reset = action("Reset", () => seek(1));
  step.addEventListener("input", () => seek(Number(step.value)));
  toolbar.append(play, prev, next, reset, step, label);
  const presets = choices("Choose a group of edges from ex11",
    ["Shorter loop", "One long lane"], index => {
      sample = warpSamples[index];
      picker.value = index ? "0" : "31";
      seek(1);
    });

  const panels = ["Full row", "Pruned"].map(title => {
    const panel = el("div", "tc-panel");
    const head = el("div", "tc-panel-head");
    const active = el("strong"), visits = el("span"), matches = el("span");
    head.append(el("b", "", title), active, visits, matches);
    const matrix = el("div", "tc-matrix");
    // The select below provides the keyboard equivalent for the narrow columns.
    matrix.setAttribute("aria-hidden", "true");
    const columns = Array.from({length: 32}, (_, lane) => {
      const column = el("div", "tc-lane");
      for (let r = 0; r < fullLength; r++) column.append(el("i"));
      column.append(el("span", "", lane));
      column.addEventListener("click", () => {
        picker.value = String(lane);
        inspect();
      });
      matrix.append(column);
      return column;
    });
    panel.append(head, matrix);
    return {panel, columns, active, visits, matches};
  });

  function inspect() {
    const lane = Number(picker.value);
    const [target, , counts] = sample.lanes[lane];
    const hits = counts.reduce((a, b) => a + b, 0);
    detail.textContent = "Edge " + sample.source + " → " + target + " · Visits 12 → " +
      counts.length + " · " + hits + (hits === 1 ? " triangle" : " triangles");
    for (const {columns} of panels) {
      columns.forEach((col, i) => col.classList.toggle("selected", i === lane));
    }
  }
  picker.addEventListener("change", inspect);
  function draw() {
    label.textContent = "Round " + round + " / " + fullLength;
    step.value = round;
    step.setAttribute("aria-valuetext", label.textContent);
    prev.disabled = round === 1;
    next.disabled = round === fullLength;
    const states = [traceWarp(sample, false, round), traceWarp(sample, true, round)];
    panels.forEach(({columns, active, visits, matches}, i) => {
      const state = states[i];
      active.textContent = state.active + "/32 active";
      visits.textContent = state.visited + " / " + state.total + " visits";
      matches.textContent = state.triangles + " triangles";
      columns.forEach((column, lane) => {
        const n = state.lengths[lane];
        column.title = "Lane " + lane + " · " + n + " visits";
        for (let r = 1; r <= fullLength; r++) {
          column.children[r-1].className = r > n ? "removed" :
            r < round ? "done" : r === round ? "now" : "pending";
        }
      });
    });
    const [full, cut] = states;
    const remaining = cut.rounds - round;
    const message = remaining > 0
      ? cut.active + " lanes still checking words after pruning."
      : "Pruned loop finished in round " + cut.rounds + ".";
    if (round === fullLength) {
      const saved = full.total - cut.total;
      const outcome = cut.rounds === full.rounds
        ? "Even with " + saved + " fewer visits, lane 0 still needed all 12 rounds."
        : "Pruning saved " + saved + " visits and " + (full.rounds - cut.rounds) + " rounds.";
      feedback.textContent = "Both found " + cut.triangles + " triangles. " + outcome;
    } else {
      feedback.textContent = message + " " + cut.triangles +
        " matches so far vs. " + full.triangles + " in the full scan.";
    }
    inspect();
  }
  const legend = el("div", "tc-key");
  for (const [name, text] of [["done","Done"],["now","This round"],["pending","Later"],["removed","Skipped"]]) {
    const key = el("span", "", text);
    key.prepend(el("i", name));
    legend.append(key);
  }
  draw();
  root.replaceChildren(el("div", "tc-title", "02  /  Warp replay · ex11"), presets, toolbar,
    legend, ...panels.map(p => p.panel), inspector, feedback,
    el("div", "tc-note", "Read down each column. Select a lane to see its total work. Each round shows one loop iteration, independent of GPU clock time."));
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
}

if (typeof document !== "undefined") {
  for (const root of document.querySelectorAll("[data-tc-lab]")) {
    if (root.dataset.tcLab === "words") words(root);
    if (root.dataset.tcLab === "warp") warp(root);
    if (root.dataset.tcLab === "measurements") measurements(root);
  }
}
