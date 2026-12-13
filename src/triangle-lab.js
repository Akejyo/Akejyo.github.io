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
  root.replaceChildren(el("div", "tc-title", "04  /  Measured kernel time · 32 bits"),
    choices("Select a graph", results.map(row => row[0]), draw), chart);
}

// Two matched warps from ex11, degree then ID order, 32-bit whole-graph B1/B2.
// starts gives the zero-based descriptor offsets before and after pruning.
// wordBase indexes both compressed source arrays. columns maps each nonempty
// source word to its dense column in the aligned ex11 target table.
// Lane records hold [target rank, leading words skipped, popcounts of kept words].
// Each full row has 12 nonempty words. Dropped words all have zero matches.
export const warpSamples = [
  {
    source: 7355, starts: [249632, 242240],
    wordBase: 89610, columns: [229,230,262,263,265,322,351,352,437,441,442,446],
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
    wordBase: 36536, columns: [99,100,199,200,206,207,216,234,235,285,286,287],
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
const rowStride = Math.ceil(16614 / 32);
const sectorOf = wordIndex => Math.floor(wordIndex / 8); // 32 B / 4 B

// (Target LDG.E byte offset, entry within the group) in instruction order
// from count_rows<unsigned int> in the profiled sm_120 build. Both matched
// samples have at most 12 entries per lane, hence at most one 8-word group.
const loadGroups = [
  [[0x360,2],[0x390,1],[0x3b0,0],[0x3e0,3],[0x450,5],[0x460,4],[0x470,7],[0x490,6]],
  [[0x7e0,1],[0x830,0],[0x840,2],[0x860,3]],
  [[0xa60,0],[0xa70,1]],
  [[0xbb0,0]],
];
const targetLoads = loadGroups.flatMap(group => group.map(([pc, offset], index) =>
  ({pc, offset, index, size: group.length})));

// One column load, one mask load and the corresponding target load. An
// address shared by lanes counts once per instruction, including cache hits.
function sectorTrace(sample, pruned, round, instruction) {
  const sources = new Set(), targets = new Set();
  const lanes = sample.lanes.map(([row, start, counts]) => {
    const length = pruned ? counts.length : fullLength;
    let index = round - 1;
    if (instruction) {
      const {size, offset} = instruction;
      if (!(length & size)) return null;
      // Earlier groups consume the higher bits of this lane's length.
      index = length - length % (2 * size) + offset;
    } else if (round > length) return null;
    const j = index + (pruned ? start : 0);
    const column = sample.columns[j];
    const source = sectorOf(sample.wordBase + j);
    const target = sectorOf(row * rowStride + column);
    sources.add(source);
    targets.add(target);
    return {column, source, target, index, hits: counts[j - start] ?? 0};
  });
  // Column IDs and masks have the same indices but live in separate arrays.
  return {lanes, columns: sources.size, masks: sources.size, targets: targets.size,
    total: 2 * sources.size + targets.size};
}

export function compiledReplay(sample, pruned) {
  const lengths = sample.lanes.map(([, , counts]) => pruned ? counts.length : fullLength);
  const total = lengths.reduce((a, b) => a + b, 0);
  let triangles = 0, visited = 0, sectorSum = 0, issued = 0;
  return targetLoads.map(instruction => {
    const sectors = sectorTrace(sample, pruned, null, instruction);
    const participants = sectors.lanes.filter(Boolean);
    if (participants.length) issued++;
    visited += participants.length;
    sectorSum += sectors.total;
    // Attribute matches to the words loaded so far. The POPCs are separate.
    for (const lane of participants) triangles += lane.hits;
    return {instruction, lengths, sectors, active: participants.length,
      total, visited, issued, sectorSum, triangles};
  });
}

export function traceWarp(sample, pruned, round) {
  const lengths = sample.lanes.map(([, , counts]) => pruned ? counts.length : fullLength);
  let triangles = 0;
  sample.lanes.forEach(([, start, counts]) => {
    const reached = round - (pruned ? 0 : start);
    for (let i = 0; i < counts.length && i < reached; i++) triangles += counts[i];
  });
  return {
    lengths, triangles,
    sectors: sectorTrace(sample, pruned, round),
    active: lengths.filter(n => n >= round).length,
    visited: lengths.reduce((total, n) => total + Math.min(n, round), 0),
    total: lengths.reduce((total, n) => total + n, 0),
    rounds: Math.max(...lengths),
  };
}

function sectorMeter() {
  const box = el("div", "tc-sectors");
  const title = el("div", "tc-sector-title");
  const heading = el("b");
  title.append(heading, el("span", "", "1 tile = 32 bytes"));
  const grid = el("div", "tc-sector-grid");
  grid.setAttribute("role", "img");
  for (const name of ["", "Column", "Mask", "Target", "Total"]) grid.append(el("span", "", name));
  const rows = ["Full row", "Pruned"].map(name => {
    grid.append(el("b", "", name));
    const fields = ["columns", "masks", "targets"].map(key => {
      const field = el("div", "tc-sector-field " + key);
      const track = el("div", "tc-sector-track");
      track.setAttribute("aria-hidden", "true");
      const number = el("span");
      const tiles = Array.from({length: key === "targets" ? 32 : 2}, () => {
        const tile = el("i");
        track.append(tile);
        return tile;
      });
      field.append(track, number);
      grid.append(field);
      return {key, number, tiles};
    });
    const total = el("b", "tc-sector-total");
    grid.append(total);
    return {fields, total};
  });
  const delta = el("div", "tc-sector-delta");
  box.append(title, grid, delta);
  function draw(round, states, compiled) {
    heading.textContent = "Memory sectors · " + (compiled ? "load " : "round ") + round;
    rows.forEach(({fields, total}, i) => {
      const s = states[i].sectors;
      total.textContent = s.total;
      for (const {key, tiles, number} of fields) {
        number.textContent = s[key];
        tiles.forEach((tile, j) => tile.classList.toggle("filled", j < s[key]));
      }
    });
    const [before, after] = states.map(s => s.sectors);
    const describe = s => "column " + s.columns + ", mask " + s.masks + ", target " + s.targets + ", total " + s.total;
    grid.setAttribute("aria-label", "Full row, " + describe(before) + ". Pruned, " + describe(after) + ".");
    if (compiled) {
      delta.textContent = "Sectors so far, including column and mask reads · " +
        states[0].sectorSum + " full / " + states[1].sectorSum + " pruned.";
      return;
    }
    const saved = before.total - after.total;
    delta.textContent = (saved ? Math.abs(saved) + (saved > 0 ? " fewer" : " more") +
      (Math.abs(saved) === 1 ? " sector" : " sectors") : "Same sector count") +
      " this round. " + (after.targets === 0 ? "The pruned warp has finished." :
        after.targets === 1 ? "Lane 0 reads one sector from each of the three arrays." :
        after.columns > before.columns ? "Different starting points spread the source reads across two sectors per array." :
        "The active lanes share one sector per source array.");
  }
  return {box, draw};
}

// Align the two runs by target instruction. Widths 2 and 1 are absent in
// the full scan. The two example lanes below are from the pruned run.
function loadTimeline(seek) {
  const box = el("div", "tc-loads");
  const equation = el("div", "tc-equation");
  const grid = el("div", "tc-paths");
  grid.append(el("span", "", "Group"));
  let start = 1;
  const buttons = loadGroups.map(group => {
    const first = start;
    start += group.length;
    const jump = el("button", "", group.length);
    jump.type = "button";
    jump.title = "Jump to the " + group.length + "-word group";
    jump.setAttribute("aria-label", jump.title);
    jump.addEventListener("click", () => seek(first));
    grid.append(jump);
    return jump;
  });
  grid.append(el("span", "", "Total"));
  const rows = ["Full row", "Pruned", "Lane", "Lane"].map(name => {
    const label = el("span", "", name);
    grid.append(label);
    const cells = loadGroups.flatMap(group => {
      const strip = el("div", "tc-path");
      strip.setAttribute("aria-hidden", "true");
      grid.append(strip);
      return group.map(() => {
        const tile = el("i");
        strip.append(tile);
        return tile;
      });
    });
    const total = el("b");
    grid.append(total);
    return {label, cells, total};
  });
  const pc = el("div", "tc-pc");
  const hint = el("div", "tc-hint");
  hint.setAttribute("role", "status");
  box.append(equation, grid, pc, hint);
  function draw(traces, round, sample) {
    const [full, cut] = traces;
    const pair = sample === warpSamples[1] ? [0, 1] : [1, 10];
    const now = cut[round - 1];
    const {size, pc: address, index} = now.instruction;
    equation.replaceChildren(el("span", "", "Full  8 + 4 = " + full.at(-1).issued),
      el("span", "", "→   Pruned  8 + 4 + 2 + 1 = " + cut.at(-1).issued));
    buttons.forEach((button, i) => button.setAttribute("aria-current", String(loadGroups[i].length === size)));
    rows.forEach(({label, cells, total}, i) => {
      const lane = i >= 2 ? pair[i - 2] : null;
      if (i >= 2) label.textContent = "Lane " + lane;
      const trace = i === 0 ? full : cut;
      const uses = state => i < 2 ? state.active > 0 : !!state.sectors.lanes[lane];
      const count = trace.filter(uses).length;
      total.textContent = count;
      total.setAttribute("aria-label", count + (i < 2 ? " target loads" : " words after pruning"));
      cells.forEach((cell, k) => {
        cell.className = !uses(trace[k]) ? "removed" :
          k + 1 === round ? "now" : k < round ? "done" : "pending";
      });
    });
    pc.textContent = "0x" + address.toString(16) + "  LDG.E   ·   " + size + "-word group   ·   load " + (index + 1) + "/" + size;
    const [a, b] = pair;
    const active = pair.filter(lane => now.sectors.lanes[lane]);
    const text = active.length === 2 ? "Lanes " + a + " and " + b + " load together." :
      "Lane " + active[0] + " loads. Lane " + (active[0] === a ? b : a) + " skips this group.";
    hint.textContent = text + (round > fullLength ? " The full scan is finished." :
      " The full scan still uses all 32 lanes.");
  }
  return {box, draw};
}

function warp(root) {
  let sample = warpSamples[0], round = 1, timer = null;
  let compiled = false, traces;
  const limit = () => compiled ? targetLoads.length : fullLength;
  const meter = sectorMeter();
  const timeline = loadTimeline(seek);
  const note = el("div", "tc-note");
  let states;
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
  const address = el("span", "tc-address");
  const edge = el("span");
  detail.append(edge, address);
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
    play.textContent = round === limit() ? "Replay" : "Play";
  }
  function seek(to) {
    round = Math.max(1, Math.min(limit(), to));
    stop();
    draw();
  }
  const play = action("Play", () => {
    if (timer !== null) return stop();
    if (round === limit()) seek(1);
    play.textContent = "Pause";
    timer = setInterval(() => {
      round++;
      if (round === limit()) stop();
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
      picker.value = index ? "0" : compiled ? "1" : "31";
      configure();
    });
  const views = choices("Replay view", ["Source loop", "Compiled loads"], index => {
    compiled = index === 1;
    configure();
  });
  const controls = el("div", "tc-controls");
  controls.append(presets, views);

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
    edge.textContent = "Edge " + sample.source + " → " + target + " · Visits 12 → " +
      counts.length + " · " + hits + (hits === 1 ? " triangle" : " triangles");
    const numbers = states.map(s => s.sectors.lanes[lane]?.target ?? "idle");
    address.textContent = "Target sector · " + numbers.join(" → ");
    if (compiled) {
      const path = loadGroups.map(g => g.length).filter(k => counts.length & k);
      address.textContent += " · Pruned path " + path.join(" + ");
    }
    for (const {columns} of panels) {
      columns.forEach((col, i) => col.classList.toggle("selected", i === lane));
    }
  }
  picker.addEventListener("change", inspect);
  function draw() {
    label.textContent = (compiled ? "Load " : "Round ") + round + " / " + limit();
    step.value = round;
    step.setAttribute("aria-valuetext", label.textContent);
    prev.disabled = round === 1;
    next.disabled = round === limit();
    states = compiled ? traces.map(trace => trace[round - 1]) :
      [traceWarp(sample, false, round), traceWarp(sample, true, round)];
    if (compiled) timeline.draw(traces, round, sample);
    meter.draw(round, states, compiled);
    panels.forEach(({columns, active, visits, matches}, i) => {
      const state = states[i];
      active.textContent = state.active + "/32 active";
      visits.textContent = state.visited + " / " + state.total + " visits";
      matches.textContent = state.triangles + (state.triangles === 1 ? " triangle" : " triangles");
      columns.forEach((column, lane) => {
        const n = state.lengths[lane];
        column.title = "Lane " + lane + " · " + n + " visits";
        if (compiled) {
          const read = state.sectors.lanes[lane];
          column.firstChild.className = read ? "now" : "removed";
          column.title += read ? " · column " + read.column : " · idle";
          return;
        }
        for (let r = 1; r <= fullLength; r++) {
          column.children[r-1].className = r > n ? "removed" :
            r < round ? "done" : r === round ? "now" : "pending";
        }
      });
    });
    const [full, cut] = states;
    if (compiled) {
      feedback.textContent = round === limit() ?
        "Both scans find " + cut.triangles + " triangles. Target loads rise from " + full.issued + " to " +
          cut.issued + ", while target sectors fall from " + full.visited + " to " + cut.visited + "." :
        "Target sectors so far · " + full.visited + " full / " + cut.visited + " pruned. " +
          "Each active lane reads a different target sector.";
      inspect();
      return;
    }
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
  const current = el("span");
  for (const [name, text] of [["done","Done"],["now",""],["pending","Later"],["removed","Skipped"]]) {
    const key = el("span", "", text);
    key.prepend(el("i", name));
    if (name === "now") key.append(current);
    legend.append(key);
  }
  function configure() {
    root.classList.toggle("tc-compiled", compiled);
    timeline.box.hidden = !compiled;
    current.textContent = compiled ? "This load" : "This round";
    step.max = limit();
    step.setAttribute("aria-label", compiled ? "Target load instruction" : "Loop round");
    if (compiled) traces = [compiledReplay(sample, false), compiledReplay(sample, true)];
    for (const {columns} of panels) {
      for (const col of columns) {
        const label = col.lastChild;
        col.replaceChildren(...Array.from({length: compiled ? 1 : fullLength}, () => el("i")), label);
      }
    }
    note.textContent = compiled ?
      "Each step follows one target load in the compiled code. The meter includes the associated column and mask reads. Triangle counts credit the loaded words. Playback speed is illustrative." :
      "Select a lane to see its target sector. The tiles count sectors touched in one logical round. Cache hits still count. GPU instructions can group visits differently.";
    seek(1);
  }
  root.replaceChildren(el("div", "tc-title", "02  /  Warp replay · ex11"), controls, toolbar,
    legend, timeline.box, ...panels.map(p => p.panel), meter.box, inspector, feedback, note);
  configure();
  // The walkthrough links directly to the first differing group.
  function openWalkthrough() {
    presets.children[1].click();
    views.children[1].click();
    seek(9);
  }
  for (const link of document.querySelectorAll('a[href="#compiled-loads"]')) {
    link.addEventListener("click", openWalkthrough);
  }
  if (location.hash === "#compiled-loads") openWalkthrough();
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
}

// A real four-lane slice of sample A, pruned round 5. These are the 32-bit
// masks at column 352. Show only the five bits set in the shared source.
const sourceMask = 0x06000e00;
const targetMasks = [0x00000c00, 0x03000f00, 0x06000e00, 0x04000c00];
const bitPositions = Array.from({length: 32}, (_, i) => i).filter(i => (sourceMask >>> i) & 1);
export function traceBroadcast(mode) {
  const sample = warpSamples[0];
  const accesses = sectorTrace(sample, true, 5).lanes;
  const rows = targetMasks.map((_, lane) => {
    const from = mode === "one" ? 0 : lane;
    const bits = bitPositions.map(i => (targetMasks[from] >>> i) & 1);
    return {target: sample.lanes[from][0], sector: accesses[from].target, bits,
      hits: bits.reduce((a, b) => a + b, 0)};
  });
  return {rows, sectors: new Set(rows.map(row => row.sector)).size,
    loads: mode === "four" ? rows.length : 1, hits: rows.reduce((n, row) => n + row.hits, 0)};
}

function broadcast(root) {
  const modes = ["each", "one", "four"];
  const notes = [
    "One warp load reaches four different target sectors. Each lane gets its own word.",
    "All four lanes now use row 8409. Six matches disappear because the other three rows differ.",
    "Lane 0 loads four separate words and sends each to its lane. This restores all 14 matches and still touches four sectors.",
  ];
  const grid = el("div", "tc-bit-grid");
  grid.setAttribute("role", "img");
  const summary = el("div", "tc-broadcast-summary");
  summary.setAttribute("role", "status");
  function draw(index) {
    const {rows, sectors, loads, hits} = traceBroadcast(modes[index]);
    grid.setAttribute("aria-label", rows.map((r, i) =>
      "Lane " + i + " reads row " + r.target + " and finds " + r.hits + " matches.").join(" "));
    grid.replaceChildren();
    for (const name of ["Lane", "Row read", ...bitPositions, "Hits"]) grid.append(el("span", "", name));
    rows.forEach(({target, bits, hits}, i) => {
      grid.append(el("b", "", i), el("span", "", target));
      for (const bit of bits) grid.append(el("span", bit ? "tc-one" : "tc-zero", bit));
      grid.append(el("b", "", hits));
    });
    const stats = el("div", "tc-counts");
    for (const [title, value] of [["Warp loads", loads], ["Sectors", sectors], ["Matches", hits + " / 14"]]) {
      const item = el("span", "", title);
      item.append(el("b", "", value));
      stats.append(item);
    }
    summary.replaceChildren(stats, el("div", "tc-note", notes[index]));
  }
  draw(0);
  root.replaceChildren(el("div", "tc-title", "03  /  Four lanes · target reads only"),
    choices("Who reads the target words?", ["Each reads its own", "Lane 0 reads one", "Lane 0 reads four"], draw),
    el("div", "tc-bit-label", "Column 352 · bit positions set in the source word"), grid, summary);
}

if (typeof document !== "undefined") {
  for (const root of document.querySelectorAll("[data-tc-lab]")) {
    if (root.dataset.tcLab === "words") words(root);
    if (root.dataset.tcLab === "warp") warp(root);
    if (root.dataset.tcLab === "broadcast") broadcast(root);
    if (root.dataset.tcLab === "measurements") measurements(root);
  }
}
