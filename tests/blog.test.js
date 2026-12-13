import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { loadPosts } from '../src/content.js';
import { expeditions } from '../src/site.js';
import { readFile } from 'node:fs/promises';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { galleryBody } from '../src/gallery-page.js';
import { galleryItems } from '../src/gallery-data.js';
import rehypeCodeHighlight from '../src/rehype-code-highlight.js';

process.env.PORT='0';
const {server}=await import('../server.js');
if(!server.listening)await once(server,'listening');
const base=`http://127.0.0.1:${server.address().port}`;
after(()=>new Promise(resolve=>server.close(resolve)));
const posts=await loadPosts();
const paths=['/','/records','/projects','/archive','/about','/gallery','/void','/design-system',...posts.map(p=>'/records/'+p.slug),...expeditions.map(p=>'/projects/'+p.slug)];
const pages=new Map();

test('home particle assets are served and the avatar icon and Explore link remain available', async()=>{
  const html = await (await fetch(base+'/')).text();
  assert.match(html,/id="home-particle-canvas"/);
  for (const title of ['Boundless Gift','Horizon Invitation','Dimensional Fluid','Old Fan','Golden Chalice','Hot Water Kettle']) assert.ok(html.includes(title));
  assert.equal((html.match(/data-home-caption=/g)||[]).length,6);
  assert.equal((html.match(/data-home-caption="[^"]+" hidden/g)||[]).length,5);
  const font = await fetch(base+'/assets/fonts/FarNorthRunes-Regular.woff');
  assert.equal(font.status,200);
  assert.match(font.headers.get('content-type'),/font\/woff/);
  assert.match(html,/<img class="particle-fallback"[^>]* hidden>/);
  assert.match(html,/<noscript><img class="particle-fallback"[^>]*><\/noscript>/);
  assert.match(html,/href="\/records">ENTER \/ EXPLORE/);
  assert.match(html,/href="\/assets\/avatar-icon.png"/);
  assert.doesNotMatch(html,/Between what exists/);
  for (const name of ['home','records','expeditions','archive','gallery','about']) {
    assert.equal((await fetch(base+`/assets/particles/${name}.png`)).status,200);
  }
  for (const name of ['home-particles','particle-engine','particle-motion','particle-sampling']) {
    assert.equal((await fetch(base+`/src/${name}.js`)).status,200);
  }
  assert.doesNotMatch(await (await fetch(base+'/records')).text(),/src="\/src\/home-particles.js"/);
});

test('gallery renders the complete catalog with thumbnail links and escaped captions', () => {
  const body = galleryBody();
  assert.equal((body.match(/data-gallery-open /g) || []).length, galleryItems.length);
  for (const item of galleryItems) {
    assert.ok(body.includes(`href="${item.src}"`));
    assert.ok(body.includes(`src="${item.thumbnail}"`));
    assert.ok(item.width > 0 && item.height > 0);
  }
  const fixture = galleryBody([{type:'photo',src:'/assets/forest.svg', title:'A <scene>', alt:'Trees & water', album:'<Forest>'}]);
  assert.match(fixture,/A &lt;scene&gt;/);
  assert.match(fixture,/Trees &amp; water/);
  assert.doesNotMatch(fixture,/<Forest>|<scene>/);
  assert.match(galleryBody([]),/The drawing collection will appear here/);
});

test('syntax highlighting supports requested languages and preserves exact copy text', () => {
  const samples = {
    c:'int main() { return 0; }', cpp:'int main() { return 0; }', 'C++':'int main() { return 0; }',
    'C#':'public class Example {}', Python:'def hello(): return "hi"', py:'print("hi")',
    html:'<div title="safe">Hello</div>', javascript:'const value = 1;', js:'const value = 1;', javescript:'const value = 1;',
    css:'body { color: red; }', java:'public class Example {}', rust:'fn main() {}',
    react:'const view = <div>Hello</div>;', jsx:'const view = <div>Hello</div>;',
    typescript:'const value: number = 1;', tyscript:'const value: number = 1;', ts:'const value: number = 1;', tsx:'const view = <div>Hello</div>;',
    json:'{"value": 1}', bash:'echo "$HOME"', sql:'SELECT * FROM records;', ini:'[section]\nkey=value',
    url:'https://example.com/path?q=value#section',
  };
  const text = node => node.type === 'text' ? node.value : (node.children || []).map(text).join('');
  for (const [language, sample] of Object.entries(samples)) {
    const source = sample + '\n';
    const code = {type:'element', tagName:'code', properties:{className:[`language-${language}`]}, children:[{type:'text',value:source}]};
    rehypeCodeHighlight()({type:'element',tagName:'pre',children:[code]});
    assert.ok(code.children.some(child=>child.type === 'element'), language);
    assert.equal(text(code), source, language);
  }
  for (const language of ['unknown-language', '']) {
    const code = {type:'element',tagName:'code',properties:{className:[`language-${language}`]},children:[{type:'text',value:'<script> & text'}]};
    const before = structuredClone(code);
    rehypeCodeHighlight()({type:'element',tagName:'pre',children:[code]});
    assert.deepEqual(code, before);
    code.properties.className = ['language-js'];
    const inline = structuredClone(code);
    rehypeCodeHighlight()({type:'element',tagName:'p',children:[code]});
    assert.deepEqual(code, inline);
  }
});

test('Markdown callouts preserve rich content and leave ordinary quotes and code alone', async()=>{
  const directory = await mkdtemp(join(tmpdir(), 'northline-callouts-'));
  try {
    const types = ['TIP','NOTE','WARNING','IMPORTANT','CAUTION'];
    const variants = types.flatMap(type=>[type, type.toLowerCase(), type[0] + type.slice(1).toLowerCase()]);
    const body = variants.map(type=>`> [!${type}]\n> A **bold** message with [a link](https://example.com).\n>\n> - A list item`).join('\n\n');
    await writeFile(join(directory,'callouts.mdx'), `---\ntitle: Callouts\nnumber: "999"\ndate: "2026-10-22"\ncategory: Test\ndescription: Callout fixture\n---\n${body}\n\n> Ordinary reference\n\n> [!UNKNOWN]\n> Unchanged\n\n\`\`\`md\n> [!NOTE]\n\`\`\`\n\n> [!NOTE]\n> Nested:\n>\n> > [!TIP]\n> > Inside\n`);
    const [post] = await loadPosts(pathToFileURL(directory + '/'));
    for (const type of types) {
      const count = (post.html.match(new RegExp(`class="article-callout article-callout-${type.toLowerCase()}"`, 'g')) || []).length;
      assert.equal(count, type === 'TIP' || type === 'NOTE' ? 4 : 3, type);
    }
    assert.equal((post.html.match(/class="article-callout-title"/g)||[]).length,17);
    assert.match(post.html, /<strong>bold<\/strong>/);
    assert.match(post.html, /<a href="https:\/\/example.com">a link<\/a>/);
    assert.match(post.html, /<li>A list item<\/li>/);
    assert.match(post.html, /<blockquote>\s*<p>Ordinary reference<\/p>/);
    assert.match(post.html, /<blockquote>\s*<p>\[!UNKNOWN\]/);
    assert.match(post.html, /<code class="language-md hljs">/);
    assert.match(post.html.replace(/<[^>]*>/g,''), /&gt; \[!NOTE\]/);
  } finally { await rm(directory, { recursive:true, force:true }); }
});



test('all public routes render and unknown routes return a real 404',async()=>{
  for(const path of paths){const response=await fetch(base+path);assert.equal(response.status,200,path);const html=await response.text();pages.set(path,html);assert.match(html,/<html lang="en">/);assert.match(html,/<title>[^<]+<\/title>/);if(path!=='/design-system')assert.equal((html.match(/<h1[ >]/g)||[]).length,1,path);}
  for(const path of ['/404','/not-a-place','/records/missing','/projects/missing','/package.json','/src/site.js','/.git/config']){const response=await fetch(base+path);assert.equal(response.status,404,path);assert.match(await response.text(),/THIS PLACE<br>DOES NOT EXIST/);}
});

test('internal links, images, styles, scripts and article anchors resolve',async()=>{
  const seen=new Set();
  for(const path of paths){const html=pages.get(path)||(await(await fetch(base+path)).text());for(const [,value] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
    if(!value.startsWith('/')&&!value.startsWith('#'))continue;
    const target=new URL(value,base+path);const key=target.pathname+target.hash;if(seen.has(key))continue;seen.add(key);
    const response=await fetch(target);assert.equal(response.status,200,`${path} -> ${value}`);
    // The preserved design-system specimen mounts its sections in the browser.
    if(target.hash && target.pathname!=='/design-system'){const body=await response.text();assert.ok(body.includes(`id="${decodeURIComponent(target.hash.slice(1))}"`),`${path}: missing ${target.hash}`);}
  }}
});

test('MDX supports long prose, math, code, images, tables and footnotes',async()=>{
  assert.ok(posts.length);assert.equal(new Set(posts.map(p=>p.number)).size,posts.length);
  const [fixture]=await loadPosts(new URL('./fixtures/records/',import.meta.url));
  assert.ok(fixture.readingTime>=6);
  for(const pattern of [/<h3/, /<table/, /data-footnote-ref/, /data-footnote-backref/, /class="katex"/, /<math/, /language-python/, /language-bash/])assert.match(fixture.html,pattern);
  assert.doesNotMatch(fixture.html,/katex-error/);
  for(const pattern of [/<figure>/g, /<figcaption>/g, /alt="[^"]+"/g])assert.equal((fixture.html.match(pattern)||[]).length,3);
});

test('published records render valid editable metadata, mathematics and migrated assets',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../docs/POST-MIGRATION.json',import.meta.url),'utf8'));

  // The migration manifest is historical provenance, not a lock on future edits/deletions.
  for(const post of posts){
    assert.ok(post.title.trim());assert.ok(post.html.trim());
    assert.match(post.date,/^\d{4}-\d{2}-\d{2}$/);assert.ok(Number.isFinite(Date.parse(post.date)));
    assert.equal(typeof post.category,'string');assert.ok(post.description);if(post.author)assert.equal(typeof post.author,'string');
    assert.doesNotMatch(post.html,/class="katex-error"|\$withBase\(/,post.slug);
    assert.ok(pages.get('/records/'+post.slug));
  }
  for(const post of posts)assert.doesNotMatch(post.html,/<(?:img|a)[^>]+(?:src|href)="[A-Z]:/i);
  for(const asset of manifest.assets)assert.equal((await fetch(base+asset.url)).status,200,asset.source);
});

test('environmental details preserve content and keep the hidden page out of navigation',()=>{
  const voidHtml=pages.get('/void');assert.match(voidHtml,/It was already here<br>before you arrived/);
  assert.equal((voidHtml.match(/data-cresson/g)||[]).length,1);assert.doesNotMatch(voidHtml,/<nav/);
  for(const [path,html] of pages){assert.doesNotMatch(html,/href="\/void"/,path);if(path.startsWith('/records/')){const prose=html.match(/<article class="prose"[\s\S]*?<\/article>/)?.[0];assert.ok(prose);assert.doesNotMatch(prose,/data-cresson|data-collapse|uncertain-footprints|persona-cresson/);}}
  assert.match(pages.get('/archive'),new RegExp(`aria-hidden="true"><span data-archive-counter>${posts.length}</span>`));
  assert.match(pages.get('/archive'),new RegExp(`class="story-sr-only">${posts.length} records collected`));
  assert.match(pages.get('/about'),/data-persona-cresson aria-label="Cresson flower"/);
});

test('search filters on the server, including no results and escaped input',async()=>{
  const category=posts[0].category;const count=posts.filter(p=>p.category===category).length;
  const code=await(await fetch(base+'/records?category='+encodeURIComponent(category))).text();assert.ok(code.includes(count+' record'+(count===1?'':'s')+'</span>'));assert.equal((code.match(/<article hidden /g)||[]).length,posts.length-count);
  const missing=await(await fetch(base+'/records?q=definitely-no-matching-record')).text();assert.match(missing,/0 records<\/span>/);assert.equal((missing.match(/<article hidden /g)||[]).length,posts.length);
  const escaped=await(await fetch(base+'/records?q=%22%3E%3Cscript%3E')).text();assert.doesNotMatch(escaped,/value=""><script>/);assert.match(escaped,/&quot;&gt;&lt;script&gt;/);
});

test('KaTeX local assets and HEAD requests are served correctly',async()=>{
  const css=await fetch(base+'/vendor/katex/katex.min.css');assert.equal(css.status,200);const text=await css.text();const font=text.match(/url\((?:["'])?(fonts\/[^)"']+\.woff2)/);assert.ok(font);assert.equal((await fetch(base+'/vendor/katex/'+font[1])).status,200);
  const head=await fetch(base+'/records/'+posts[0].slug,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
});

test('Persona composition supplies real responsive assets, a native flower target and isolated motion rules',async()=>{
  const html=pages.get('/about');
  assert.match(html,/<button[^>]+id="persona-cresson"[^>]+data-cresson data-persona-cresson/);
  assert.equal((html.match(/data-persona-cresson/g)||[]).length,1);
  assert.match(html,/media="\(max-width: 600px\)"[^>]+persona-mobile-640.jpg 640w, \/assets\/persona-mobile-960.jpg 960w/);
  assert.match(html,/width="5504" height="3072"/);
  for(const name of ['persona-960','persona-1600','persona-2400','persona-mobile-640','persona-mobile-960']){
    const response=await fetch(base+'/assets/'+name+'.jpg');assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/jpeg');
  }
  const css=await readFile(new URL('../src/story.css',import.meta.url),'utf8');
  const reduced=css.slice(css.lastIndexOf('@media(prefers-reduced-motion:reduce)'));
  assert.match(reduced,/\.persona-scene img[^}]+transition:none;animation:none/);
  assert.match(reduced,/\.persona-center-rings[^}]+transform:none/);
  assert.match(css,/picture:not\(\.persona-flower-light\) img \{ filter:saturate\(\.92\) brightness\(\.96\)/);
  assert.doesNotMatch(css,/qa-persona/);
  const controller=await readFile(new URL('../src/story.js',import.meta.url),'utf8');
  assert.doesNotMatch(controller,/irisResponse|eligibleEye|eyeTimer|forcePortraitEligible/);
});

test("triangle demos keep a readable fallback and load only in the matching article", async () => {
  const post = posts.find(p => p.slug === "2026-12-12-gpu-triangle-counting");
  const html = await (await fetch(base + "/records/" + post.slug)).text();
  assert.match(html, /data-tc-lab="words"/);
  assert.match(html, /data-tc-lab="measurements"/);
  assert.match(html, /data-tc-lab="warp"/);
  assert.match(html, /data-tc-lab="broadcast"/);
  assert.match(html, /8 instead of 14/);
  assert.match(html, /6,311,237/);
  assert.match(html, /3,691,407/);
  assert.match(html, /id="compiled-loads"/);
  assert.match(html, /id="how-can-a-12-word-loop-issue-15-target-loads"/);
  assert.match(html, /0xbb0/);
  assert.match(html, /<details class="tc-assembly">/);
  assert.match(html, /384 visits to 155/);
  assert.match(html, /37\.24, 26\.21, 25\.48 and 24\.93/);
  assert.equal(post.lang, "en");
  assert.doesNotMatch(post.html, /[\u4e00-\u9fff]/);
  for (const ext of ["js", "css"]) {
    const path = "/src/triangle-lab." + ext;
    assert.ok(html.includes(path));
    assert.equal((await fetch(base + path)).status, 200);
    assert.ok(!(await (await fetch(base + "/records")).text()).includes(path));
  }
});

test("the same two triangles survive all word widths and cuts", async () => {
  const { traceWords, results } = await import("../src/triangle-lab.js");
  for (const [width, visits] of [[8, [5,4,2]], [16, [4,4,2]], [32, [2,2,1]], [64, [1,1,1]]]) {
    for (let stage = 0; stage < 3; stage++) {
      const trace = traceWords(width, stage);
      assert.equal(trace.candidates.length, [9,6,4][stage]);
      assert.equal(trace.visits.length, visits[stage]);
      assert.deepEqual(trace.hits, [12,27]);
    }
  }
  assert.deepEqual(traceWords(8, 2).visits, [1,3]);
  assert.deepEqual(results[0][1].map(row => row[2]), [37.24,26.21,25.48,24.93]);
});

test("ex11 replay keeps 32 matched edges and equal final triangle counts", async () => {
  const { traceWarp, warpSamples } = await import("../src/triangle-lab.js");
  const cases = [
    { active: [32,30,24,18,16,11,11,10,3,0,0,0], visits: 155, hits: 404, rounds: 9 },
    { active: [32,29,26,24,22,15,11,10,9,8,7,1], visits: 194, hits: 336, rounds: 12 },
  ];
  assert.equal(warpSamples.length, cases.length);
  warpSamples.forEach((sample, index) => {
    const expected = cases[index];
    assert.equal(sample.lanes.length, 32);
    assert.ok(sample.starts.every(offset => offset % 32 === 0));
    for (const [target, leading, hits] of sample.lanes) {
      assert.ok(target > sample.source && leading >= 0 && hits.length > 0 && leading + hits.length <= 12);
      assert.ok(hits.every(n => Number.isInteger(n) && n >= 0 && n <= 32));
    }
    let count = 0;
    for (let round = 1; round <= 12; round++) {
      const before = traceWarp(sample, false, round);
      const after = traceWarp(sample, true, round);
      count += expected.active[round - 1];
      assert.equal(before.active, 32);
      assert.equal(before.visited, 32 * round);
      assert.equal(after.active, expected.active[round - 1]);
      assert.equal(after.visited, count);
      assert.equal(after.rounds, expected.rounds);
      assert.equal(after.total, expected.visits);
      assert.ok(after.triangles >= before.triangles);
      if (round >= expected.rounds) assert.equal(after.triangles, expected.hits);
      if (round === 12) assert.equal(before.triangles, expected.hits);
    }
  });
  assert.equal(traceWarp(warpSamples[0], false, 9).triangles, 166);
});

test("ex11 sector counts use aligned addresses for each array in each logical round", async () => {
  const { traceWarp, warpSamples } = await import("../src/triangle-lab.js");
  const expected = [
    [36,34,28,20,18,13,13,12,5,0,0,0],
    [36,33,30,28,26,19,15,14,11,10,9,3],
  ];
  warpSamples.forEach((sample, index) => {
    for (let round = 1; round <= 12; round++) {
      const full = traceWarp(sample, false, round).sectors;
      assert.deepEqual([full.columns, full.masks, full.targets, full.total], [1,1,32,34]);
      const {sectors, active} = traceWarp(sample, true, round);
      assert.equal(sectors.targets, active);
      assert.equal(sectors.total, expected[index][round-1]);
      assert.equal(sectors.lanes.filter(Boolean).length, active);
    }
  });
  const last = traceWarp(warpSamples[0], true, 9).sectors;
  assert.equal(last.lanes[0], null);
  assert.deepEqual(last.lanes.slice(1,4).map(l => l.target), [548915,548980,549045]);
  assert.equal(new Set(last.lanes.filter(Boolean).map(l => l.source)).size, 1);
});

test("ex11 round 5 needs four different target words for the first four lanes", async () => {
  const { traceWarp, warpSamples, traceBroadcast } = await import("../src/triangle-lab.js");
  const round = traceWarp(warpSamples[0], true, 5);
  assert.equal(round.active, 16);
  const subset = round.sectors.lanes.slice(0,4);
  assert.deepEqual(subset.map(l => l.column), [352,352,352,352]);
  assert.equal(new Set(subset.map(l => l.source)).size, 1);
  const correct = traceBroadcast("each");
  assert.deepEqual(correct.rows.map(r => r.hits), [2,4,5,3]);
  assert.deepEqual(correct.rows.map(r => r.hits), warpSamples[0].lanes.slice(0,4).map(l => l[2][4]));
  assert.deepEqual(correct.rows.map(r => r.sector), [546629,548904,548969,549034]);
  for (const [mode, expected] of [["each", [1,4,14]], ["one", [1,1,8]], ["four", [4,4,14]]]) {
    const result = traceBroadcast(mode);
    assert.deepEqual([result.loads, result.sectors, result.hits], expected);
  }
});

test("the compiled ex11 replays follow target LDGs and visit each retained word once", async () => {
  const { compiledReplay, traceWarp, warpSamples } = await import("../src/triangle-lab.js");
  for (const [i, sample] of warpSamples.entries()) {
    for (const pruned of [false, true]) {
      const trace = compiledReplay(sample, pruned);
      const last = trace.at(-1);
      const source = traceWarp(sample, pruned, 12);
      const ends = [7, 11, 13, 14];
      const expected = pruned ? [[10,8,13,17],[10,15,17,20]][i] : [32,32,0,0];
      assert.deepEqual(ends.map(k => trace[k].active), expected);
      assert.deepEqual(trace.map(s => s.instruction.pc),
        [0x360,0x390,0x3b0,0x3e0,0x450,0x460,0x470,0x490,0x7e0,0x830,0x840,0x860,0xa60,0xa70,0xbb0]);
      assert.equal(last.issued, pruned ? 15 : 12);
      assert.equal(last.triangles, source.triangles);
      assert.equal(last.visited, source.total);
      assert.equal(last.sectorSum, pruned ? [189,238][i] : 408);
      for (const state of trace) assert.equal(state.active, state.sectors.targets);
      for (const [lane, length] of source.lengths.entries()) {
        const indices = trace.map(s => s.sectors.lanes[lane]).filter(Boolean).map(l => l.index);
        assert.deepEqual(indices.sort((a,b) => a-b), Array.from({length}, (_, k) => k));
      }
    }
  }
});

test("the first two pruned lanes diverge after load 8 and together use all 15 loads", async () => {
  const { compiledReplay, warpSamples } = await import("../src/triangle-lab.js");
  const trace = compiledReplay(warpSamples[1], true);
  const indices = lane => trace.map(s => s.sectors.lanes[lane]?.index ?? null);
  assert.deepEqual(indices(0), [2,1,0,3,5,4,7,6,9,8,10,11,null,null,null]);
  assert.deepEqual(indices(1), [2,1,0,3,5,4,7,6,null,null,null,null,8,9,10]);
  assert.deepEqual(trace.map(s => s.triangles), [7,15,32,41,59,73,94,113,135,170,196,230,247,290,336]);
});
