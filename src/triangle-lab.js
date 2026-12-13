// Logical visits for one oriented edge. Boundary masks are shared by all edges.
const source = [2, 8, 10, 12, 15, 25, 27, 44, 63];
const target = [12, 27, 35];
const stages = ["整行扫描", "跳过前缀", "截去尾部"];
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
  ["32 张图", [[7745222,2246129,37.24],[3835058,1151867,26.21],
              [3626304,1083839,25.48],[3390550,1021484,24.93]]],
  ["net75", [[15367490,10495658,98.72],[11416520,9082757,88.45],
             [11414310,9080547,88.61],[7727605,5395372,59.58]]],
  ["TSC_OPF_300", [[22449664,1310163,20.14],[11080682,691089,18.19],
                   [2959631,185141,9.90],[2944104,183228,9.79]]],
  ["sme3Db", [[39118039,33784038,1142.46],[19203264,16069365,330.43],
              [19200798,16067733,331.04],[18863497,15859558,329.28]]],
];
const steps = ["整行扫描", "跳过前缀", "排除不相交", "截去尾部"];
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
  for (const [type, label] of [["hit", "共同邻居"], ["miss", "其余候选"], ["off", "已剪掉"]]) {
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
      if (!values.length) tokens.append(el("span", "", "空"));
      cell.append(el("div", "tc-range", low + "–" + high), tokens,
        el("div", "tc-read", active ? "查 1 次" : "跳过"));
      grid.append(cell);
    }
    const counts = el("div", "tc-counts");
    for (const [text, n] of [["候选 Q", candidates.length], ["查询 W", visits.length], ["三角形", hits.length]]) {
      const field = el("span", "", text);
      field.append(el("b", "", n));
      counts.append(field);
    }
    summary.replaceChildren(counts, el("div", "tc-note",
      "访问位字 " + visits.join("、") + "（从 0 编号），共同邻居始终是 " + hits.join(" 和 ") + "。"));
  }
  const controls = el("div", "tc-controls");
  controls.append(choices("剪枝步骤", stages, i => {stage = i; draw();}),
    choices("位字宽度", widths.map(w => w+" 位"), i => {width = widths[i]; draw();}));
  draw();
  root.replaceChildren(el("div", "tc-title", "01  /  一条边的查询过程"), controls, grid, legend, summary);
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
      (index ? name : "32 张图的几何平均") + "，省时最多的一步是「" + steps[best] +
      "」，比上一步少 " + largestDrop.toFixed(2) + " µs。"));
  }
  draw(0);
  root.replaceChildren(el("div", "tc-title", "02  /  32 位实测，横条越短越快"),
    choices("切换实测图", results.map(row => row[0]), draw), chart);
}

if (typeof document !== "undefined") {
  for (const root of document.querySelectorAll("[data-tc-lab]")) {
    if (root.dataset.tcLab === "words") words(root);
    if (root.dataset.tcLab === "measurements") measurements(root);
  }
}
