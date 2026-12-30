// node tools/test_engine.mjs [--show]
// 詞庫全掃分給多個執行緒同時跑，涵蓋範圍不變
import {createRequire} from 'node:module';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
const M = createRequire(import.meta.url)('../data.js');
let n = 0, bad = 0;
function ok(name, c, x){ n++; if(!c){ bad++; if(bad < 25) console.log('✗', name, x === undefined ? '' : x); } }
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
function run(o, dirs){ const g = M.newGame(o); let i = 0, guard = 0; while(!M.done(g) && guard++ < 300){ if(M.needDir(g)) M.setDir(g, dirs[i++ % dirs.length]); M.walkSegment(g); } g.picks = i; return g; }
const uniq = g => new Set([g.start, ...g.steps.map(s => s.w)]).size === g.steps.length + 1;

function sweep(I, N){
// 每個詞 × 8 方向：走滿、不重複、都有理由
for(const [k, e] of M.LIST.entries()) if(k % N === I) for(const d of M.DIRS){ const g = run({start:e.w, rounds:50, every:0, seed:e.w.length}, [d.id]); ok('走滿 ' + e.w + d.id, g.steps.length === 50 && uniq(g) && g.steps.every(s => s.why && !/undefined/.test(s.why))); }
// 100 輪同方向、多種子
for(let s = I; s < 40; s += N) for(const d of M.DIRS){ const g = run({start:'雨傘', rounds:100, every:0, seed:s}, [d.id]); ok('100 輪 ' + d.id + s, g.steps.length === 100 && uniq(g)); if(M.CATS[d.id]) ok('方向有效 ' + d.id + s, g.steps.slice(1, 50).filter(x => M.LEX[x.w].c === d.id).length >= 45); }
}
if(!isMainThread){ sweep(workerData.i, workerData.n); parentPort.postMessage([n, bad]); }
else {
const N = 4, jobs = Array.from({length:N}, (_, i) => new Promise((res, rej) => { const w = new Worker(new URL(import.meta.url), {workerData:{i, n:N}}); w.on('message', res); w.on('error', rej); }));
// 詞庫
eq('沒有重複詞', M.LIST.length, new Set(M.LIST.map(e => e.w)).size);
for(const t in M.BYTAG) ok('標籤至少 3 個詞 ' + t, M.BYTAG[t].length >= 3);
// 輪數與方向次數
eq('輪數範圍', [5, 10, 55, 999, '', 'x'].map(M.normRounds), [10, 10, 55, 100, 50, 50]);
eq('方向間隔', [0, 5, 10, 20, 7, 'x'].map(M.normEvery), [0, 5, 10, 20, 10, 10]);
for(const [r, e, want] of [[50, 10, 5], [50, 0, 1], [50, 5, 10], [50, 20, 3], [10, 10, 1], [11, 10, 2], [100, 20, 5], [100, 0, 1]]) eq(`${r} 輪、每 ${e} 輪選方向的次數`, run({start:'咖啡', rounds:r, every:e}, ['O', 'P']).picks, want);
{ const g = M.newGame({start:'咖啡'}); M.step(g); ok('第 1 輪後要選方向', M.needDir(g) && M.step(g) === null); M.setDir(g, 'N'); eq('走到第 10 輪停下', (M.walkSegment(g), g.steps.length), 10); }
// 理由說的關係真的存在；相反方向多數真的相反
{ let opp = 0; for(let s = 0; s < 30; s++){ const g = run({start:'月亮', seed:s}, ['opp']); opp += g.steps.filter(x => /反過來/.test(x.why)).length; } ok('相反方向有一半以上真的反轉', opp / 1500 > .5, opp / 1500); }
// 決定性、退回
const D = ['O', 'P', 'T', 'wild', 'opp'];
eq('同代碼結果相同', run({start:'咖啡', seed:7}, D).steps, run({start:'咖啡', seed:7}, D).steps);
ok('不同代碼結果不同', JSON.stringify(run({start:'咖啡', seed:7}, D).steps) !== JSON.stringify(run({start:'咖啡', seed:8}, D).steps));
{ const g = run({start:'咖啡', seed:7}, D), a = g.steps.slice(0, 20); M.rewind(g, 2); eq('退回第 3 段保留前 20 輪', g.steps, a); ok('要重選方向', M.needDir(g) && g.dirs.length === 2); M.rewind(g, 0); eq('退回第 1 段保留第 1 輪', g.steps.length, 1); }
{ const g = run({start:'咖啡', rounds:30, every:0}, ['O']); M.rewind(g, 0); ok('一次性退回', g.steps.length === 1 && M.needDir(g)); }
// 詞庫外的詞
eq('包含', M.anchor('手沖咖啡').e.w, '咖啡'); ok('理由', /裡面就有/.test(run({start:'手沖咖啡'}, D).steps[0].why));
ok('完全沒有線索要選類別', M.needCat(M.newGame({start:'xyz'})) && M.step(M.newGame({start:'xyz'})) === null);
eq('選了類別就能走', M.LEX[run({start:'xyz', cat:'T'}, D).steps[0].w].c, 'T');
ok('很空的起點', M.sanitize({start:'  '}) === null);
// 關鍵字組
for(const r of [10, 11, 37, 50, 100]) for(let s = 0; s < 20; s++){ const g = run({start:'咖啡', rounds:r, seed:s}, D), k = M.pickKeywords(g); ok('每段各 1 個', k.length === 5 && k.every((x, i) => x >= M.keySpan(r, i)[0] && x < M.keySpan(r, i)[1])); const idea = M.buildIdea(g, k); ok('點子用到 5 個詞', idea.ideas.every(t => k.every(i => t.text.includes(g.steps[i].w))) && idea.questions.length === 3); }
eq('替換同段', M.swapKey([1, 12, 23, 34, 45], 15, 50), [1, 15, 23, 34, 45]);
// AI 回傳整理
{ const g = M.newGame({start:'咖啡', src:'ai'});
  eq('正常', M.cleanChain('```json\n{"chain":[{"w":"早晨","why":"起床"},{"w":"咖啡"},{"w":"早晨"},{"w":"1. 鬧鐘"},{"w":""},{"w":5},null,"日光",{"w":"一二三四五六七八九十一二三四"}]}\n```', g, 10).map(x => x.w), ['早晨', '鬧鐘', '日光']);
  eq('只收需要的數量', M.cleanChain('["甲","乙","丙"]', g, 2).length, 2);
  eq('亂格式', M.cleanChain('抱歉我不會', g, 5), []); eq('物件缺 chain', M.cleanChain('{"a":1}', g, 5), []);
  g.steps = M.cleanChain('["量子糾纏"]', g, 1); M.setDir(g, 'custom', '海底'); ok('AI 詞後面詞庫也接得下去', M.step(g).why); ok('提示詞帶自訂方向', M.chainPrompt(g, 8).includes('海底'));
  ok('點子格式錯回 null', M.cleanIdea('x') === null && M.cleanIdea('{"ideas":[]}') === null); }
// 分享與存檔
{ const g = run({start:'手沖咖啡', seed:3}, D); g.keys = M.pickKeywords(g); const h = M.decodeShare(M.encodeShare(g)); eq('分享還原', [h.steps, h.dirs, h.keys, h.start], [g.steps, g.dirs, g.keys, g.start]); console.log('分享網址長度', M.encodeShare(g).length);
  ok('壞連結', M.decodeShare('abc') === null && M.decodeShare('') === null); ok('Markdown', M.toMarkdown(g, g.keys, M.buildIdea(g, g.keys)).split('**方向：').length === 6);
  eq('存檔清理 keys 越界', M.sanitize({...g, keys:[0, 0, 0, 0, 999]}).keys, undefined); }
// 自己填的方向（詞庫）
for(const t of ['環保', '親子', '海洋保育', '美食', '健康', '商業', '旅行', '雨傘', '推理', '愛情']){ const F = M.focus(t); ok('看得懂 ' + t, F && F.tags.length); let a = 0, b = 0;
  for(let s = 0; s < 12; s++){ const st = ['咖啡', '老街', '機器人'][s % 3], hit = g => g.steps.slice(1).filter(x => M.LEX[x.w].t.some(y => F.tags.includes(y))).length;
    const go = id => { const g = M.newGame({start:st, rounds:30, every:0, seed:s}); M.setDir(g, id, t); M.walkSegment(g); return g; }, g = go('custom'), h = go('wild');
    ok('自填走滿 ' + t, g.steps.length === 30 && uniq(g) && g.steps.every(x => x.why && !/換個角度/.test(x.why)), g.steps.map(x => x.w).join()); a += hit(g); b += hit(h); if(!s && process.argv.includes('--show')) console.log(t, F.tags.join('、'), '｜', g.steps.map(x => x.w).join('→')); }
  ok('自填真的有往方向走 ' + t, a / (12 * 29) > .5 && a > b * 1.5, (a / 348).toFixed(2) + ' 對照 ' + (b / 348).toFixed(2)); }
ok('看不懂就說看不懂', ['xyz', 'qwerty', '', '＊＊'].every(t => M.focus(t) === null)); eq('分類名稱', M.focus('科技未來').cat, 'T');
{ const g = M.newGame({start:'咖啡', rounds:20, every:0, seed:5}); M.setDir(g, 'custom', '環保'); M.walkSegment(g); const h = M.decodeShare(M.encodeShare(g)); eq('自填方向分享還原', [h.dirs, h.steps], [g.dirs, g.steps]); }
if(process.argv.includes('--show')) ['咖啡', '手沖咖啡', '創業', '貓', '長照', '圖書館', '機器人', '雨傘', '區塊鏈', '老街'].forEach((s, i) => { const g = run({start:s, seed:i, cat:'P', rounds:50}, [M.DIRS[i % 8].id, M.DIRS[(i + 3) % 8].id, 'wild', 'opp', 'T']); console.log('\n' + s + ' | ' + g.steps.map(x => x.w + '（' + x.why + '）').join(' → ') + '\n★ ' + M.pickKeywords(g).map(k => g.steps[k].w).join('、')); });
for(const [a, b] of await Promise.all(jobs)){ n += a; bad += b; }
console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' 通過'); process.exit(bad ? 1 : 0);
}
