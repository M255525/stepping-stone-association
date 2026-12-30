/* 踏石聯想：畫面
   範本產生的骨架：跑馬燈、⚙ 常用設定（收合式）、首訪警語、手冊／創作者／加入主畫面／訪客數、
   備份還原、大字、列印浮水印都已接好。功能寫在「主功能」區塊（mainHTML／refresh）。 */
(function(){
'use strict';
var D = window.SSA, PFX = 'ssa.';
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); }catch(e){} }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

var COUNTER = 'https://visitor-badge.laobi.icu/badge?page_id=m255525.steppingstoneassociation';
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
var TABS = [['main', '踏石過河'], ['log', '走過的路'], ['about', '說明']];
var V = {tab:lsGet('tab') || 'main'};
if(!TABS.some(function(t){ return t[0] === V.tab; })) V.tab = 'main';

/* ---------- 資料 ---------- */
var SRC = {lex:'內建詞庫', ai:'AI 聯想', paste:'複製貼上'}, SPEED = {slow:1500, mid:700, fast:180}, EXAMPLES = ['咖啡', '雨傘', '老街', '長照', '機器人'];
function defaults(){ return {form:{start:'', rounds:50, every:10, src:'lex', dir:'', dirText:''}, speed:'mid', game:null, log:[]}; }
function dirOf(id){ return D.DIRS.filter(function(d){ return d.id === id; })[0]; }
function clean(s){
  var d = defaults(); if(!s || typeof s !== 'object') return d;
  var f = s.form || {}; d.form = {start:D.cleanWord(f.start), rounds:D.normRounds(f.rounds), every:D.normEvery(f.every), src:SRC[f.src] ? f.src : 'lex', dir:dirOf(f.dir) ? f.dir : '', dirText:D.cleanWord(f.dirText)};
  if(f.dir === 'custom' && d.form.dirText) d.form.dir = 'custom';
  if(SPEED[s.speed]) d.speed = s.speed;
  d.game = s.game ? D.sanitize(s.game) : null;
  d.log = (Array.isArray(s.log) ? s.log : []).map(D.sanitize).filter(function(g){ return g && D.done(g); }).slice(0, 10);
  return d;
}
var S = clean(lsJson('state', null));
function save(){ lsSet('state', JSON.stringify(S)); }

/* ---------- 畫面 ---------- */
function render(){
  var licTop = '';
  var h ='<div class="print-head"><h1>踏石聯想</h1><div class="small">列印日期 ' + today() + '</div></div>' +
    '<div class="bar"><h1><span class="seal">踏</span>踏石聯想<small>輸入關鍵字、選發展方向，連續聯想 10～100 輪，走出一組創意關鍵字</small></h1>' +
    licTop + '<a class="ibtn noprint" href="manual.html">📖 操作手冊</a><button class="ibtn" data-act="pdf">⬇ 輸出 PDF</button><button class="ibtn" data-act="print">🖨 列印</button><button class="ibtn" data-act="clear">🗑 清除</button><button class="ibtn" data-act="settings" aria-label="常用設定">⚙</button></div>' +
    '<p class="warn-line">聯想結果是發想素材，不是事實或建議；使用前請自行查證與確認權利。<button data-act="warn">⚠ 使用警語</button></p>' +
    '<div class="livebox"><div id="live" role="status" aria-label="目前進度" hidden><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><b id="liveText"></b><span id="liveSec" class="num" aria-hidden="true"></span></div></div>' +
    '<nav class="tabs" role="tablist">' + TABS.map(function(t){ return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (V.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
    TABS.map(function(t){ return '<section class="panel" data-p="' + t[0] + '" id="panel-' + t[0] + '"' + (V.tab === t[0] ? '' : ' hidden') + '></section>'; }).join('') +
    '<footer class="foot">👤 創作者 Mark Tsai（蔡豐全）・<a href="manual.html">📖 操作手冊</a>・<a href="#" data-act="warn">⚠ 使用警語</a>' + (standalone ? '' : '・<a href="#" data-act="install">📲 加入主畫面</a>') +
    '<br><img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle;margin-top:.4rem"></footer>';
  $('app').innerHTML = h;
  $('panel-about').innerHTML = aboutHTML();
  drawLog(); drawMain(); drawPickN(); drawLive();
}
var walking = false, timer = null, job = 0, queue = [], msg = '', errText = '', lastNew = -1, sel = -1;
/* 即時狀態：走路、AI 思考、產生 PDF 時顯示跳動的標示與已用秒數，每秒更新，讓人知道還在運作 */
var live = null, liveT = null;
function setLive(text){
  if(!text){ clearInterval(liveT); live = null; liveT = null; drawLive(); return; }
  if(!live){ live = {t:Date.now()}; liveT = setInterval(drawLive, 1000); }
  live.text = text; drawLive();
}
function drawLive(){
  var e = $('live'); if(!e) return; e.hidden = !live; document.documentElement.classList.toggle('is-live', !!live); if(!live) return;
  $('liveText').textContent = live.text; $('liveSec').textContent = '已 ' + Math.floor((Date.now() - live.t) / 1000) + ' 秒';
}
function game(){ return V.view || S.game; }
function drawMain(){ $('panel-main').innerHTML = game() ? playHTML() : setupHTML(); if(game()){ drawRiver(); drawDock(); drawEnd(); } }

/* ---------- 出發 ---------- */
function chips(k, opts, val){ return '<div class="chips">' + opts.map(function(o){ return '<button class="chip" data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(o[0]) === String(val)) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
function picks(){ var f = S.form; return D.segCount({rounds:D.normRounds(f.rounds), every:f.every}); }
function setupHTML(){
  var f = S.form, multi = f.every > 0;
  return '<div class="card"><h3>從哪個詞出發？</h3>' +
    '<label class="fld"><input class="start-in" id="start" maxlength="20" autocomplete="off" placeholder="輸入一個關鍵字" aria-label="起點關鍵字" value="' + esc(f.start) + '"></label>' +
    '<div class="chips">' + EXAMPLES.map(function(x){ return '<button class="chip" data-ex="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
    '<div class="setg"><b>走幾輪</b><div class="chips" style="align-items:center">' + [10, 20, 30, 50, 100].map(function(n){ return '<button class="chip" data-set="rounds" data-v="' + n + '" aria-pressed="' + (n === f.rounds) + '">' + n + '</button>'; }).join('') +
      '<label>自訂 <input class="num-in" id="rounds" type="number" inputmode="numeric" min="10" max="100" value="' + f.rounds + '"> 輪（10～100）</label></div></div>' +
    '<div class="setg"><b>發展方向</b>' + chips('mode', [['once', '一次：定一個方向走到底'], ['multi', '多次：中途可以轉向']], multi ? 'multi' : 'once') +
      (multi ? chips('every', [[5, '每 5 輪選一次'], [10, '每 10 輪選一次'], [20, '每 20 輪選一次']], f.every) : '') +
      '<p style="margin:.7rem 0 0"><b>' + (multi ? '第一段' : '全程') + '往哪個方向走？</b><span class="small">（可以現在選，也可以出發後再選）</span></p>' + dirTiles('data-set="dir" data-v', f.dir) +
      '<div class="inl"><input id="fdir" maxlength="20" autocomplete="off" placeholder="✏ 或自己填一個方向，例如：環保" aria-label="自己填方向" value="' + esc(f.dirText) + '"></div><p class="small" id="pickN" style="margin-top:.5rem"></p></div>' +
    '<div class="setg"><b>誰來聯想</b>' + chips('src', [['lex', '內建詞庫（免金鑰）'], ['ai', 'AI 聯想（用自己的金鑰）'], ['paste', '複製提示詞，貼回 AI 的回答']], f.src) +
      '<p class="small">' + {lex:'內建 ' + D.LIST.length + ' 個詞，每一步都說得出理由。你的起點不在詞庫裡時，會先找最接近的詞接上。', ai:TOOL_AI.ready() ? '目前使用 ' + esc(TOOL_AI.status()) + '，任何起點都能接。' : '還沒有設定金鑰，請先到 ⚙ 常用設定 →「🤖 AI 設定」填入。', paste:'每次最多 10 輪，要來回貼幾次；不需要金鑰。'}[f.src] + '</p></div>' +
    '<div class="btns"><button class="btn" data-act="go">出發</button></div></div>';
}
function dirTiles(attr, on){ return '<div class="dirs">' + D.DIRS.map(function(d){ return '<button ' + attr + '="' + d.id + '"' + (on == null ? '' : ' aria-pressed="' + (d.id === on) + '"') + '>' + d.icon + ' ' + d.name + '<small>' + d.hint + '</small></button>'; }).join('') + '</div>'; }
function drawPickN(){
  var e = $('pickN'), f = S.form, own = f.dir === 'custom', d = own ? {name:f.dirText} : dirOf(f.dir), n = picks() - 1; if(!e) return;
  $('fdir').classList.toggle('on', own); e.classList.toggle('err', own && !knows(f.src, f.dirText));
  if(own && !knows(f.src, f.dirText)){ e.textContent = NOIDEA(f.dirText); return; }
  e.textContent = !d ? '走完 ' + D.normRounds(f.rounds) + ' 輪，會請你選 ' + picks() + ' 次方向。' : n ? '先往「' + d.name + '」走，之後還會請你選 ' + n + ' 次方向。' : '全程往「' + d.name + '」走，中途不再問。';
  e.textContent += !d ? '' : own ? focusText(f.src, f.dirText) : '再按一次可以取消。';
}
// 自己填的方向：AI 直接看文字；詞庫要先對得上特質
function knows(src, t){ return src !== 'lex' || !!D.focus(t); }
function NOIDEA(t){ return '內建詞庫看不懂「' + t + '」這個方向。請換個常見的說法（例如環保、親子、美食、旅行），或改用 AI 聯想。'; }
function focusText(src, t){ var F = src === 'lex' && D.focus(t); return F && F.tags.length ? '會多找帶有「' + F.tags.join('、') + '」的詞。' : ''; }

/* ---------- 過河 ---------- */
function playHTML(){
  var g = game();
  return (V.view ? '<div class="card"><b>你正在看別人分享的聯想</b><p class="small">不會動到你自己的進度。分享連結不含 AI 寫的理由。</p><div class="btns"><button class="btn" data-act="mine">從「' + esc(g.start) + '」自己走一次</button><button class="btn alt" data-act="leave">關閉分享</button></div></div>' : '') +
    '<div id="end"></div><div id="river"></div><div id="dock" role="region" aria-label="操作列"></div><div class="card"><h3>走過的每一步</h3><ol class="trail" id="trail"></ol></div>';
}
function wrap(w){ var a = Array.from(w), n = a.length, k = n <= 4 ? 1 : n <= 8 ? 2 : 3, m = Math.ceil(n / k), o = []; for(var i = 0; i < n; i += m) o.push(a.slice(i, i + m).join('')); return o; }
function rock(cx, cy, rx, ry, i){ // 每顆石頭形狀略不同，但同一輪固定
  var p = [], n = 8; for(var k = 0; k < n; k++){ var t = k / n * Math.PI * 2, j = 1 + ((i * 37 + k * 53) % 17 - 8) / 90; p.push([cx + Math.cos(t) * rx * j, cy + Math.sin(t) * ry * j]); }
  function mid(a, b){ return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  var s = mid(p[n - 1], p[0]), d = 'M' + s.map(Math.round).join(' '); p.forEach(function(q, k){ d += 'Q' + q.map(Math.round).join(' ') + ' ' + mid(q, p[(k + 1) % n]).map(Math.round).join(' '); }); return d + 'Z';
}
// forPdf：不畫重走按鈕與選取框；cuts＝可以換頁的 y 位置
function riverSVG(g, W, forPdf){
  var cuts = [], cols = W >= 860 ? 10 : W >= 520 ? 5 : 3; if(g.every === 5) cols = Math.min(cols, 5);   // 一段剛好一排
  var cw = W / cols, rh = 92, y = 0, h = '', pts = [], flip = 0, keys = g.keys || [];
  h += '<path d="M0 0H' + W + 'V44Q' + W * .75 + ' 62 ' + W / 2 + ' 48T0 52Z" fill="var(--moss)"/><text x="' + W / 2 + '" y="31" text-anchor="middle" font-size="20" fill="#fff">起點：' + esc(g.start) + '</text>';
  y = 66;
  var segs = forPdf && !D.done(g) ? D.segOf(g.steps.length, g.every) + 1 : D.segCount(g);   // 沒走完的 PDF 只畫到目前這一段
  for(var s = 0; s < segs; s++){
    var r = D.segRange(g, s), dir = g.dirs[s], can = !forPdf && !V.view && dir && g.steps.length > Math.max(1, r[0] - 1);
    var lab = '第 ' + r[0] + '～' + r[1] + ' 輪　' + (dir ? '往「' + dir.text + '」' : '方向未定'), lw = Math.min(W - 8, Array.from(lab).length * 14 + 40);
    h += '<path d="M4 ' + (y + 4) + 'h' + (lw - 14) + 'l14 14l-14 14h-' + (lw - 14) + 'z" fill="' + (dir ? 'var(--accent)' : '#8FA9AC') + '"/><text x="16" y="' + (y + 23) + '" font-size="14" fill="#fff">' + esc(lab) + '</text>';
    if(can) h += W > 520 ? '<g class="st" role="button" tabindex="0" data-post="' + s + '"><rect class="rock" x="' + (lw + 10) + '" y="' + (y + 3) + '" width="112" height="30" rx="6" fill="#F3F6F4"/><text x="' + (lw + 66) + '" y="' + (y + 23) + '" text-anchor="middle" font-size="13" fill="#1D2B30">↩ 從這裡重走</text></g>'
      : '<g class="st" role="button" tabindex="0" data-post="' + s + '" aria-label="從這裡重走"><rect class="rock" x="' + (W - 58) + '" y="' + (y + 1) + '" width="56" height="34" rx="6" fill="#F3F6F4"/><text x="' + (W - 30) + '" y="' + (y + 23) + '" text-anchor="middle" font-size="13" fill="#1D2B30">重走</text></g>';
    if(s) cuts.push(y - 4);
    y += 42;
    for(var k = r[0]; k <= r[1]; k++){ var n = k - r[0], row = Math.floor(n / cols), c = n % cols; if((flip + row) % 2) c = cols - 1 - c; pts[k - 1] = [cw * (c + .5), y + row * rh + rh / 2 + Math.sin(k * 1.9) * 7]; }
    var rows = Math.ceil((r[1] - r[0] + 1) / cols); flip += rows; for(var w = 1; w < rows; w++) cuts.push(y + w * rh); y += rows * rh + 8;   // 下一段從這一段結束的那側接著走
  }
  var walk = g.steps.length, ln = pts.slice(0, walk).map(function(p, i){ return (i ? 'L' : 'M') + Math.round(p[0]) + ' ' + Math.round(p[1]); }).join('');
  if(ln) h = '<path d="' + ln + '" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".9"/>' + h;
  pts.forEach(function(p, i){
    var st = g.steps[i], rx = Math.min(cw * .46, 56), ry = 32;
    if(!st){ h += (walking && !forPdf && i === walk ? '<path class="next" d="' + rock(p[0], p[1], rx * .86, ry * .8, i) + '" fill="none" stroke="var(--accent)" stroke-width="3"/>' : '') + '<path d="' + rock(p[0], p[1], rx * .72, ry * .62, i) + '" fill="#A9C6C7"/><text x="' + p[0] + '" y="' + (p[1] + 5) + '" text-anchor="middle" font-size="13" fill="#4A5D64">' + (i + 1) + '</text>'; return; }
    var key = keys.indexOf(i) >= 0, L = wrap(st.w), fs = Math.min(17, (rx * 2 - 14) / Math.max.apply(null, L.map(function(t){ return Array.from(t).reduce(function(a, ch){ return a + (ch.charCodeAt(0) < 256 ? .62 : 1); }, 0); })));
    h += '<g class="st' + (i === lastNew ? ' new' : '') + '" role="button" tabindex="0" data-stone="' + i + '" aria-label="第 ' + (i + 1) + ' 輪：' + esc(st.w) + (key ? '（關鍵字）' : '') + '"><title>' + esc(st.why) + '</title>' +
      '<path d="' + rock(p[0], p[1] + 6, rx, ry, i) + '" fill="#8DB1B4"/><path class="rock" d="' + rock(p[0], p[1], rx, ry, i) + '" fill="' + (key ? 'var(--accent)' : 'var(--stone)') + '" stroke="' + (!forPdf && (i === sel || (i === walk - 1 && !D.done(g))) ? '#fff' : 'none') + '" stroke-width="3"/>' +
      L.map(function(t, q){ return '<text x="' + p[0] + '" y="' + (p[1] + fs * .36 + (q - (L.length - 1) / 2) * fs * 1.15) + '" text-anchor="middle" font-size="' + fs.toFixed(1) + '" fill="#fff">' + esc(t) + '</text>'; }).join('') + '</g>';
  });
  h += '<path d="M0 ' + (y + 60) + 'V' + (y + 18) + 'Q' + W * .25 + ' ' + (y + 2) + ' ' + W / 2 + ' ' + (y + 14) + 'T' + W + ' ' + (y + 10) + 'V' + (y + 60) + 'Z" fill="var(--moss)"/><text x="' + W / 2 + '" y="' + (y + 44) + '" text-anchor="middle" font-size="18" fill="#fff">' + (D.done(g) ? '對岸，到了' : forPdf ? '走到這裡，還沒過河' : '對岸') + '</text>';
  cuts.push(y + 60);
  return {svg:h, w:W, h:y + 60, cuts:cuts};
}
function drawRiver(){
  var box = $('river'), g = game(); if(!box || !g) return;
  var foc = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.stone : null;
  var R = riverSVG(g, Math.max(300, box.clientWidth || 1000));
  box.innerHTML = '<svg viewBox="0 0 ' + R.w + ' ' + R.h + '" aria-label="聯想石頭路，共 ' + g.rounds + ' 顆">' + R.svg + '</svg>';
  if(foc != null){ var fe = box.querySelector('[data-stone="' + foc + '"]'); if(fe) fe.focus({preventScroll:true}); }
  $('trail').innerHTML = g.steps.map(function(st, i){ var sg = D.segOf(i + 1, g.every), first = i === 1 || (i > 1 && D.segRange(g, sg)[0] === i + 1); return (first && g.dirs[sg] ? '<li class="d">方向：' + esc(g.dirs[sg].text) + '</li>' : '') + '<li>' + (i + 1) + '. <b>' + esc(st.w) + '</b> <small>' + esc(st.why) + (g.src !== 'lex' && st.src === 'lex' ? '（詞庫補）' : '') + '</small></li>'; }).join('') || '<li><small>還沒出發</small></li>';
}
function follow(){ // 自動走時讓最新的石頭留在畫面裡
  var e = $('river').querySelector('[data-stone="' + (game().steps.length - 1) + '"]'); if(!e) return;
  var b = e.getBoundingClientRect(), dk = $('dock').getBoundingClientRect().top; if(b.top < 60 || b.bottom > Math.min(innerHeight, dk) - 10) e.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
}
function drawDock(){
  var g = game(), el = $('dock'); if(!el) return; if(V.view){ el.hidden = true; return; }
  var n = g.steps.length, i = sel >= 0 && sel < n ? sel : n - 1, st = g.steps[i], fin = D.done(g), h = ''; el.classList.toggle('fin', fin); el.classList.toggle('pick', !fin && D.needDir(g));
  var sg = D.segOf(Math.min(n + (fin ? 0 : 1), g.rounds), g.every), dir = g.dirs[sg];
  h += '<div class="now" aria-live="' + (walking ? 'off' : 'polite') + '">' + (st ? esc(i ? g.steps[i - 1].w : g.start) + ' → <b>' + esc(st.w) + '</b><div class="small">' + esc(st.why || '（沒有附理由）') + '</div>' : '從 <b>' + esc(g.start) + '</b> 出發') + '</div>' +
    '<div class="prog"><i style="width:' + n / g.rounds * 100 + '%"></i></div><div class="small">第 ' + n + '／' + g.rounds + ' 輪・' + SRC[g.src] + (msg ? '・' + esc(msg) : '') + '</div>' + (g.src === 'ai' && !fin && !errText && TOOL_AI.note() ? '<div class="small" id="aiNote">' + esc(TOOL_AI.note()) + '</div>' : '') +
    (dir && n ? '<div class="dirnow">方向：<b>' + esc((dirOf(dir.id) || {icon:'✏'}).icon + ' ' + dir.text) + '</b>' + (dir.id === 'custom' && focusText(g.src, dir.text) ? '<span class="small">' + esc(focusText(g.src, dir.text)) + '</span>' : '') + '<button class="chip" data-post="' + sg + '">↩ 改方向</button>' + (!fin && g.every && D.segRange(g, sg)[1] < g.rounds ? '<span class="small">第 ' + (D.segRange(g, sg)[1] + 1) + ' 輪再請你選</span>' : '') + '</div>' : '');
  if(errText) h += errText + '<div class="btns"><button class="btn" data-act="walk">再試一次</button><button class="btn alt" data-act="useLex">改用內建詞庫走</button><button class="btn alt" data-act="settings">⚙ AI 設定</button><button class="btn alt" data-act="quit">重新開始</button></div>';
  else if(fin) h += '<div class="btns"><button class="btn" data-act="toEnd">看關鍵字組</button>' + (g.rounds < D.MAX ? '<button class="btn alt" data-act="more">再走 ' + Math.min(10, D.MAX - g.rounds) + ' 輪</button>' : '') + '<button class="btn alt" data-act="quit">換個起點</button></div><p class="small">點河上的石頭，可以換掉同一段的關鍵字。</p>';
  else if(D.needCat(g)) h += '<p><b>詞庫裡找不到和「' + esc(g.start) + '」相近的詞。</b>它比較像哪一類？</p><div class="dirs">' + Object.keys(D.CATS).map(function(c){ return '<button data-cat="' + c + '">' + D.CATS[c] + '</button>'; }).join('') + '</div><div class="btns"><button class="btn alt" data-act="quit">換個起點</button></div>';
  else if(D.needDir(g)){
    var r = D.segRange(g, D.segOf(n + 1, g.every));
    h += '<p style="margin:.4rem 0 0"><b>接下來往哪個方向走？</b>（第 ' + (n + 1) + '～' + r[1] + ' 輪）</p>' + dirTiles('data-dir') +
      '<div class="inl"><input id="cdir" maxlength="20" autocomplete="off" placeholder="✏ 或自己填" aria-label="自己填方向"><button class="btn" data-act="cdir">往這走</button></div>' + '<div class="btns"><button class="btn alt" data-act="quit">換個起點</button></div>';
  } else if(g.src === 'paste'){
    h += '<p style="margin:.4rem 0 0">1. 複製提示詞貼到你常用的 AI　2. 把回答整段貼回來</p><div class="btns" style="margin-top:.4rem"><button class="btn" data-act="copyChain">📋 複製提示詞</button></div><textarea id="pasteBox" aria-label="AI 的回答" placeholder="貼上 AI 的回答"></textarea><div class="btns"><button class="btn" data-act="pasteChain">接上去</button><button class="btn alt" data-act="useLex">改用內建詞庫走</button><button class="btn alt" data-act="quit">換個起點</button></div>';
  } else h += '<div class="btns"><button class="btn" data-act="' + (walking ? 'pause' : 'walk') + '">' + (walking ? '⏸ 暫停' : '▶ 繼續走') + '</button><button class="btn alt" data-act="skip">⏭ 走到' + (D.segRange(g, D.segOf(n + 1, g.every))[1] >= g.rounds ? '對岸' : '下個路口') + '</button>' +
      '<select class="chip" id="speed" aria-label="速度">' + [['slow', '慢慢走'], ['mid', '一般速度'], ['fast', '快走']].map(function(x){ return '<option value="' + x[0] + '"' + (S.speed === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select><button class="btn alt" data-act="quit">換個起點</button></div>';
  el.innerHTML = h;
}
function idea(g){ return g.idea || D.buildIdea(g, g.keys); }
function drawEnd(){
  var g = game(), el = $('end'); if(!el) return; if(!D.done(g)){ el.innerHTML = ''; return; }
  if(!g.keys) g.keys = D.pickKeywords(g);
  var I = idea(g);
  el.innerHTML = '<div class="card"><h3>從「' + esc(g.start) + '」走了 ' + g.rounds + ' 輪，留下這 5 個關鍵字</h3><div class="keys">' + g.keys.map(function(k){ return '<div>' + esc(g.steps[k].w) + '<small>第 ' + (k + 1) + ' 輪</small></div>'; }).join('') + '</div>' +
    '<p class="small">' + (I.src === 'ai' ? '以下點子由 AI 撰寫，請自行查證。' : '以下是用句型把關鍵字串起來的草稿，拿來刺激想法用。') + '</p>' + I.ideas.map(function(x){ return '<div class="idea"><b>' + esc(x.title) + '</b><br>' + esc(x.text) + '</div>'; }).join('') +
    (I.questions.length ? '<div class="idea"><b>往下想</b><ol style="margin:.2rem 0;padding-left:1.4em">' + I.questions.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' : '') +
    '<div class="btns"><button class="btn" data-act="copyMd">📋 複製結果</button><button class="btn alt" data-act="pdf">⬇ 輸出 PDF</button><button class="btn alt" data-act="md">下載 Markdown</button><button class="btn alt" data-act="share">🔗 分享連結</button><button class="btn alt" data-act="print">🖨 列印</button></div>' +
    (V.view ? '' : '<div class="btns"><button class="btn alt" data-act="aiIdea">✨ 請 AI 寫點子</button><button class="btn alt" data-act="aiCopy">📋 複製提示詞</button><button class="btn alt" data-act="ideaPaste">貼回 AI 的回答</button></div><div id="aiOut" class="small" role="status"></div>') + '</div>';
}

/* ---------- 輸出 PDF ---------- */
var pdfBusy = false;
function savePdf(){
  var g = game(); if(!g || !g.steps.length){ toast('還沒有內容，先走幾步再輸出 PDF'); return; }
  if(pdfBusy) return; if(walking) ACT.pause(); pdfBusy = true; setLive('正在產生 PDF');
  var fin = D.done(g), I = fin ? idea(g) : null, R = riverSVG(g, 1000, true), cs = getComputedStyle(document.documentElement), trail = [];
  R.svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + R.w * 1.5 + '" height="' + R.h * 1.5 + '" viewBox="0 0 ' + R.w + ' ' + R.h + '" font-family="Noto Sans TC,Microsoft JhengHei,PingFang TC,sans-serif" font-weight="700">' + R.svg.replace(/var\((--[a-z]+)\)/g, function(_, k){ return cs.getPropertyValue(k).trim(); }) + '</svg>';
  g.steps.forEach(function(s, i){ var sg = D.segOf(i + 1, g.every); if((i === 1 || (i > 1 && D.segRange(g, sg)[0] === i + 1)) && g.dirs[sg]) trail.push({dir:g.dirs[sg].text}); trail.push({n:i + 1, w:s.w, why:s.why + (g.src !== 'lex' && s.src === 'lex' ? '（詞庫補）' : '')}); });
  return SSA_PDF.make({onStep:function(m){ setLive('正在產生 PDF：' + m); }, title:'踏石聯想：' + g.start, meta:'走了 ' + g.steps.length + '／' + g.rounds + ' 輪・' + SRC[g.src] + '・輸出日期 ' + today(), keys:fin ? g.keys.map(function(k){ return {w:g.steps[k].w, n:k + 1}; }) : [],
    ideas:I ? I.ideas : [], questions:I ? I.questions : [], note:I && I.src === 'ai' ? '以下點子由 AI 撰寫，請自行查證。' : '以下是用句型把關鍵字串起來的草稿，拿來刺激想法用。', river:R, trail:trail, foot:'踏石聯想　m255525.github.io/stepping-stone-association'
  }).then(function(b){ download(fileName(g) + '.pdf', b, 'application/pdf'); toast('PDF 已下載'); }, function(e){ toast('PDF 產生失敗，請改用「🖨 列印」另存 PDF'); console.error(e); }).then(function(){ pdfBusy = false; setLive(''); });
}
function fileName(g){ return '踏石聯想-' + g.start.replace(/[\\/:*?"<>|]/g, '') + '-' + today(); }

/* ---------- 走路 ---------- */
function stopWalk(){ walking = false; setLive(''); clearTimeout(timer); job++; queue = []; msg = ''; errText = ''; }
function startWalk(){ if(!S.game || V.view) return; if(S.game.src === 'paste'){ redraw(); return; } errText = ''; walking = true; clearTimeout(timer); setLive('聯想進行中'); tick(); }
function redraw(){ drawRiver(); drawDock(); drawEnd(); }
function halt(){ walking = false; msg = ''; setLive(''); var g = S.game; if(D.done(g)){ g.keys = D.pickKeywords(g); record(); } save(); redraw(); if(D.done(g)) $('end').scrollIntoView({block:'start'}); }
function tick(){
  var g = S.game; if(!walking || !g) return;
  if(D.done(g) || D.needDir(g) || D.needCat(g)){ halt(); return; }
  if(g.src === 'lex') D.step(g);
  else if(queue.length) g.steps.push(queue.shift());
  else { fetchBatch(); return; }
  lastNew = g.steps.length - 1; sel = -1; save(); drawRiver(); lastNew = -1; 
  if(D.done(g) || D.needDir(g)){ halt(); if(!D.done(g)) follow(); return; }
  setLive('聯想進行中，第 ' + (g.steps.length + 1) + '／' + g.rounds + ' 輪'); drawDock(); follow(); timer = setTimeout(tick, SPEED[S.speed]);
}
// AI：一次要一段；數量不夠再要一次，還不夠由詞庫補上並標示
async function fetchBatch(){
  var g = S.game, id = ++job;
  if(!TOOL_AI.ready()){ fail('還沒有設定 AI 金鑰，請到 ⚙ 常用設定 →「🤖 AI 設定」填入。'); return; }
  var need = Math.min(D.BATCH, D.leftInSeg(g)), t = JSON.parse(JSON.stringify(g)), base = g.steps.length;
  msg = 'AI 正在想第 ' + (base + 1) + (need > 1 ? '～' + (base + need) : '') + ' 輪'; setLive(msg); drawRiver(); drawDock();
  try{
    for(var k = 0; k < 2 && t.steps.length < base + need; k++){
      var left = base + need - t.steps.length, raw = await TOOL_AI.callLLM(D.chainPrompt(t, left), null, true, function(m){ if(id === job){ msg = m; setLive(m); drawDock(); } });
      if(id !== job) return;
      t.steps = t.steps.concat(D.cleanChain(raw, t, left, 'ai'));
    }
    if(t.steps.length === base) throw new Error('AI 的回答看不出聯想的詞，請再試一次或換個模型。');
    while(t.steps.length < base + need) t.steps.push(D.nextWord(t));
    queue = t.steps.slice(base); msg = ''; if(walking) tick(); else { setLive(''); drawDock(); }
  }catch(e){ if(id === job) fail(e); }
}
function fail(t){ walking = false; setLive(''); queue = []; msg = ''; errText = typeof t === 'string' ? '<p class="err">' + esc(t) + '</p>' : TOOL_AI.errHTML(t); drawRiver(); drawDock(); }
function record(){ var g = JSON.parse(JSON.stringify(S.game)); if(!g.at){ var d = new Date(); g.at = S.game.at = today() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  S.log = [g].concat(S.log.filter(function(x){ return !(x.at === g.at && x.start === g.start && x.seed === g.seed); })).slice(0, 10); save(); drawLog(); }
function changed(){ if(!V.view) record(); redraw(); }
function drawLog(){
  $('panel-log').innerHTML = '<div class="card"><h3>走過的路</h3><p class="small">保留最近 10 次走完的結果，只存在這台裝置。</p>' + (S.log.length ? S.log.map(function(g, i){ return '<div class="logi"><div><b>' + esc(g.start) + '</b>　<span class="small">' + g.rounds + ' 輪・' + esc(g.at || '') + '</span><br>' + (g.keys || D.pickKeywords(g)).map(function(k){ return esc(g.steps[k].w); }).join('、') + '</div><button class="btn alt" data-log="' + i + '">打開</button><button class="btn alt" data-del="' + i + '" aria-label="刪除 ' + esc(g.start) + '">刪除</button></div>'; }).join('')  + '<div class="btns"><button class="btn alt" data-act="clearLog">🗑 清除全部紀錄</button></div>' : '<p>還沒有走完的紀錄。</p>') + '</div>';
}
function readHash(){ var m = /^#s=(.+)/.exec(location.hash); if(!m) return false; var g = D.decodeShare(m[1]); if(!g){ setTimeout(function(){ toast('這個分享連結不完整，打不開'); }, 300); return false; } stopWalk(); V.view = g; V.tab = 'main'; return true; }
function leave(){ V.view = null; if(location.hash) history.replaceState(null, '', location.pathname + location.search); }
function showTab(t){ V.tab = t; lsSet('tab', t); document.querySelectorAll('.tabs button').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === t); }); document.querySelectorAll('.panel').forEach(function(s){ s.hidden = s.dataset.p !== t; }); if(t === 'main') drawRiver(); }
function copyText(text, m){
  function fb(){ var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var k = false; try{ k = document.execCommand('copy'); }catch(e){} toast(k ? m : '複製失敗，請手動選取'); ta.remove(); }
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function(){ toast(m); }, fb); else fb();
}
function aboutHTML(){
  return '<div class="card"><h3>這是什麼</h3><p>給一個關鍵字，工具接第二個詞，你決定方向，再一輪一輪聯想下去。走得夠遠，就會遇到一開始想不到的詞。最後留下 5 個關鍵字，串成新點子的草稿。</p>' +
    '<p>輪數可以設 10～100 輪。方向可以一次定到底，也可以每 5、10 或 20 輪轉一次。第一個方向在出發前或出發後選都行，走到一半也能按「改方向」。</p><p>內建詞庫、同樣的起點、方向與這一局的代碼，走出來的路會一樣；重新出發會換一組代碼。</p><p class="small">詳細步驟請看 <a href="manual.html">📖 操作手冊</a>。</p></div>';
}

/* ---------- 彈窗、警語、設定 ---------- */
function openModal(h){ $('modalBox').innerHTML = h; $('modal').classList.add('show'); $('modalBox').scrollTop = 0; var f = $('modalBox').querySelector('button,a,input'); if(f) f.focus(); }
function closeModal(){ $('modal').classList.remove('show'); }
var toastT;
function toast(m){ var o = document.querySelector('.toast'); if(o) o.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, 3000); }
// 使用警語：頁面上看得到（warn-line、頁尾、⚙），首次造訪自動跳出一次
var WARN_HTML = '<h2>⚠ 使用警語</h2><ul>' +
  '<li>聯想結果是發想素材，不是事實或建議；使用前請自行查證與確認權利。</li>' +
  '<li>資料只存在這台裝置的瀏覽器，不會上傳；換裝置前請先在 ⚙ 下載備份檔。</li>' +
  '<li>內建詞庫的關聯是自己整理的一般印象，不是學術分類；走出來的點子還沒有驗證過市場或可行性。</li>' +
  '<li>選「AI 聯想」時，起點、方向和目前的詞會傳給你選的 AI 服務，費用算在你的金鑰上。請不要輸入個資或公司機密。</li>' +
  '<li>AI 產生的內容可能有錯，也可能碰巧和別人的名稱或作品相近，拿去使用前請自行確認商標與著作權。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="vstack"><button class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function openSettings(){
  var xl = lsGet('fsize') === 'xl';
  openModal('<div class="bar"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button class="ibtn" data-act="foldall">全部展開／收合</button></div>' +
    sec('data', '資料', '只存在這台裝置', '<p class="small">換電腦或手機前先下載備份檔，再到新裝置還原。</p><div class="vstack"><button class="btn" data-act="backup">下載備份檔</button><button class="btn alt" data-act="restore">從備份檔還原</button><button class="btn red" data-act="wipe">清除全部資料</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden>') +
    sec('ai', '🤖 AI 設定', window.TOOL_AI ? TOOL_AI.status() : '', window.TOOL_AI ? TOOL_AI.settingsHTML() : '') +
    sec('view', '顯示', xl ? '大字' : '標準字', '<div class="vstack"><button class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div>') +
    sec('about', '關於本工具', '', '<p>👤 創作者 Mark Tsai（蔡豐全）<br><a href="manual.html#creator">創作者資料與聯絡方式</a></p><div class="vstack"><a class="btn alt" href="manual.html">📖 操作手冊</a><button class="btn alt" data-act="warn">⚠ 使用警語</button>' +
      (standalone ? '' : '<button class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="vstack"><button class="btn" data-act="close">關閉</button></div>');
  var open = lsJson('fold', []);
  document.querySelectorAll('.set-sec').forEach(function(d){ d.open = open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
  $('restoreFile').addEventListener('change', restoreFile);
  if(window.TOOL_AI) TOOL_AI.bind(function(){ openSettings(); var d = document.querySelector('.set-sec[data-sec="ai"]'); if(d) d.open = true; });
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fsize = lsGet('fsize') === 'xl' ? 'xl' : 'm'; }

/* ---------- 檔案 ---------- */
function download(name, text, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function restoreFile(ev){
  var f = ev.target.files[0]; if(!f) return;
  var rd = new FileReader();
  rd.onload = function(){
    try{ var j = JSON.parse(rd.result); if(j.app !== 'stepping-stone-association' || !j.state || !j.state.form) throw 0; stopWalk(); S = clean(j.state); V.view = null; save(); closeModal(); render(); toast('已還原備份'); }
    catch(e){ toast('這不是踏石聯想的備份檔'); }
  };
  rd.readAsText(f);
}

/* ---------- 事件 ---------- */
var ACT = {
  settings:openSettings, close:closeModal, warn:showWarn, print:function(){ window.print(); },
  foldall:function(){ var d = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(d, function(x){ return !x.open; }); d.forEach(function(x){ x.open = any; }); saveFold(); },
  go:function(){
    var f = S.form; f.start = D.cleanWord($('start').value); f.rounds = D.normRounds($('rounds').value); save();
    if(!f.start){ toast('請先輸入一個關鍵字'); $('start').focus(); return; }
    if(f.src === 'ai' && !TOOL_AI.ready()){ toast('還沒有設定 AI 金鑰，請先到 ⚙ 填入，或改用內建詞庫'); return; }
    if(f.dir === 'custom' && !knows(f.src, f.dirText)){ toast(NOIDEA(f.dirText)); $('fdir').focus(); return; }
    stopWalk(); sel = -1; S.game = D.newGame({start:f.start, rounds:f.rounds, every:f.every, src:f.src, seed:Math.random().toString(36).slice(2, 8)}); if(f.dir) D.setDir(S.game, f.dir, f.dirText); save(); drawMain(); startWalk();
  },
  walk:startWalk,
  pause:function(){ walking = false; setLive(''); clearTimeout(timer); msg = ''; drawRiver(); drawDock(); },
  skip:function(){
    var g = S.game; clearTimeout(timer); walking = true; setLive('聯想進行中');
    if(g.src === 'lex'){ D.walkSegment(g); sel = -1; halt(); return; }
    if(queue.length){ g.steps = g.steps.concat(queue); queue = []; }
    sel = -1; redraw(); tick();
  },
  useLex:function(){ var c = D.curDir(S.game); if(c && c.id === 'custom' && !D.focus(c.text)) toast('內建詞庫看不懂「' + c.text + '」，這一段先照一般聯想走'); stopWalk(); S.game.src = 'lex'; save(); redraw(); startWalk(); },
  quit:function(){
    if(S.game && S.game.steps.length > 1 && !D.done(S.game)) openModal('<h2>放棄這條路？</h2><p>還沒走完，目前的進度不會留在「走過的路」。</p><div class="vstack"><button class="btn" data-act="quitYes">放棄，換個起點</button><button class="btn alt" data-act="close">繼續走</button></div>');
    else ACT.quitYes();
    ACT.pause();
  },
  quitYes:function(){ stopWalk(); S.game = null; sel = -1; save(); closeModal(); drawMain(); drawPickN(); $('start').focus(); },
  more:function(){ var g = S.game; g.rounds = Math.min(D.MAX, g.rounds + 10); delete g.keys; delete g.idea; delete g.at; sel = -1; save(); redraw(); startWalk(); },
  pdf:savePdf,
  // 清除：起點與目前這條路；輪數、方向次數等設定和「走過的路」都留著
  clear:function(){
    if(V.view){ leave(); drawMain(); drawPickN(); toast('已關閉分享內容'); return; }
    if(S.game && S.game.steps.length){ ACT.pause(); openModal('<h2>清除目前的內容？</h2><p>會清掉起點「' + esc(S.game.start) + '」和這條路，無法復原。' + (D.done(S.game) ? '這次走完的結果仍留在「走過的路」。' : '這條路還沒走完，不會留下紀錄。') + '</p><div class="vstack"><button class="btn red" data-act="clearYes">清除</button><button class="btn alt" data-act="close">取消</button></div>'); return; }
    if(!S.game && !S.form.start && !S.form.dirText){ toast('目前沒有要清除的內容'); return; }
    ACT.clearYes();
  },
  clearYes:function(){ S.form.start = ''; S.form.dirText = ''; if(S.form.dir === 'custom') S.form.dir = ''; showTab('main'); ACT.quitYes(); toast('已清除，可以輸入新的關鍵字'); },
  clearLog:function(){ openModal('<h2>清除全部紀錄？</h2><p>「走過的路」的 ' + S.log.length + ' 筆紀錄都會刪掉，無法復原。</p><div class="vstack"><button class="btn red" data-act="clearLogYes">清除全部紀錄</button><button class="btn alt" data-act="close">取消</button></div>'); },
  clearLogYes:function(){ S.log = []; save(); closeModal(); drawLog(); toast('已清除紀錄'); },
  toEnd:function(){ $('end').scrollIntoView({block:'start', behavior:'smooth'}); },
  cdir:function(){ var t = D.cleanWord($('cdir').value); if(t && !knows(S.game.src, t)){ toast(NOIDEA(t)); return; } if(!D.setDir(S.game, 'custom', $('cdir').value)){ toast('請寫下方向'); return; } save(); redraw(); startWalk(); },
  copyChain:function(){ copyText(D.chainPrompt(S.game, Math.min(D.BATCH, D.leftInSeg(S.game))), '已複製提示詞，貼到你常用的 AI'); },
  pasteChain:function(){
    var g = S.game, a = D.cleanChain($('pasteBox').value, g, Math.min(D.BATCH, D.leftInSeg(g)), 'paste');
    if(!a.length){ toast('看不出聯想的詞，請把 AI 的回答整段貼上'); return; }
    g.steps = g.steps.concat(a); sel = -1; halt(); if(!D.done(g)) follow(); toast('接上 ' + a.length + ' 個詞');
  },
  mine:function(){ var g = V.view; leave(); S.form.start = g.start; stopWalk(); S.game = null; save(); drawMain(); drawPickN(); },
  leave:function(){ leave(); drawMain(); drawPickN(); },
  copyMd:function(){ var g = game(); copyText(D.toMarkdown(g, g.keys, idea(g)), '已複製結果'); },
  md:function(){ var g = game(); download(fileName(g) + '.md', D.toMarkdown(g, g.keys, idea(g)), 'text/markdown'); },
  share:function(){ copyText(location.href.split('#')[0] + '#s=' + D.encodeShare(game()), '已複製分享連結'); },
  aiCopy:function(){ copyText(D.ideaPrompt(S.game, S.game.keys), '已複製提示詞，可以貼到任何 AI'); },
  aiIdea:function(){
    var out = $('aiOut'), g = S.game, k = JSON.stringify(g.keys);
    if(!TOOL_AI.ready()){ out.textContent = '還沒有設定 AI 金鑰：到 ⚙ 常用設定 →「🤖 AI 設定」填入，或按「📋 複製提示詞」貼到任何 AI。'; return; }
    out.textContent = 'AI 思考中…'; setLive('AI 正在寫點子');
    TOOL_AI.callLLM(D.ideaPrompt(g, g.keys), null, true, function(m){ out.textContent = m; setLive(m); }).then(function(t){
      setLive('');
      if(S.game !== g || JSON.stringify(g.keys) !== k) return;   // 等待時換了關鍵字，這份就不適用
      var I = D.cleanIdea(t); if(!I) throw new Error('AI 的回答格式不對，請再試一次'); g.idea = I; changed();
    }).catch(function(e){ setLive(''); out.innerHTML = TOOL_AI.errHTML(e); });
  },
  ideaPaste:function(){ openModal('<h2>貼回 AI 的回答</h2><textarea class="idea-paste" id="ideaBox" aria-label="AI 的回答" placeholder="把 AI 的回答整段貼上"></textarea><div class="vstack"><button class="btn" data-act="ideaPasteOk">套用</button><button class="btn alt" data-act="close">取消</button></div>'); $('ideaBox').focus(); },
  ideaPasteOk:function(){ var I = D.cleanIdea($('ideaBox').value); if(!I){ toast('看不出點子內容，請把 AI 的回答整段貼上'); return; } S.game.idea = I; closeModal(); changed(); },
  backup:function(){ download('踏石聯想備份-' + today() + '.json', JSON.stringify({app:'stepping-stone-association', v:1, saved:new Date().toISOString(), state:S}, null, 1), 'application/json'); },
  restore:function(){ $('restoreFile').click(); },
  wipe:function(){ openModal('<h2>清除全部資料？</h2><p>這台裝置上的資料都會刪掉，無法復原。建議先下載備份檔。</p><div class="vstack"><button class="btn red" data-act="wipeYes">確定清除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  wipeYes:function(){ stopWalk(); lsDel('state'); S = defaults(); V.view = null; closeModal(); render(); toast('已清除'); },
  install:function(){
    var m = ios ? '請按 Safari 下方的「分享」圖示，選「加入主畫面」。' : '請按瀏覽器網址列右側的安裝圖示，或右上角選單的「安裝應用程式／加到主畫面」。';
    if(window._dp){ window._dp.prompt(); window._dp.userChoice.then(function(){ window._dp = null; }); }
    else openModal('<h2>📲 加入主畫面</h2><p>' + m + '</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>');
  }
};
document.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-act],[data-tab],[data-fontsize],[data-dir],[data-stone],[data-set],[data-ex],[data-cat],[data-post],[data-log],[data-del]');
  if(!el){ if(ev.target.id === 'modal') closeModal(); return; }
  var ds = el.dataset;
  if(ds.act){ if(el.tagName === 'A') ev.preventDefault(); if(ACT[ds.act]) ACT[ds.act](); return; }
  if(ds.tab){ showTab(ds.tab); return; }
  if(pickClick(ds)) return;
  if(ds.fontsize){ lsSet('fsize', ds.fontsize); applyView(); openSettings(); return; }
});
function pickClick(ds){
  var g = S.game, f = S.form;
  if(ds.ex){ f.start = ds.ex; $('start').value = ds.ex; save(); return true; }
  if(ds.set){
    if(ds.set === 'mode') f.every = ds.v === 'once' ? 0 : (f.every || 10); else if(ds.set === 'src') f.src = ds.v; else if(ds.set === 'dir') { f.dir = f.dir === ds.v ? '' : ds.v; f.dirText = ''; } else f[ds.set] = Number(ds.v);
    save(); drawMain(); drawPickN(); var b = document.querySelector('[data-set="' + ds.set + '"][data-v="' + ds.v + '"]'); if(b) b.focus(); return true;
  }
  if(ds.cat){ g.cat = ds.cat; save(); startWalk(); return true; }
  if(ds.dir){ if(D.setDir(g, ds.dir)){ save(); redraw(); startWalk(); } return true; }
  if(ds.post){ ACT.pause(); V.post = Number(ds.post); openModal('<h2>換個方向，從這個路口重走？</h2><p>會保留前 ' + Math.max(1, V.post * g.every) + ' 輪的詞，後面的重新選方向再走。</p><div class="vstack"><button class="btn" data-act="rewindYes">重走</button><button class="btn alt" data-act="close">取消</button></div>'); return true; }
  if(ds.stone){
    var v = game(), i = Number(ds.stone); sel = i;
    if(!V.view && D.done(v)){ var k = D.swapKey(v.keys, i, v.steps.length); if(k.join() !== v.keys.join()){ v.keys = k; delete v.idea; toast('關鍵字換成「' + v.steps[i].w + '」'); changed(); return true; } }
    if(V.view) toast(v.steps[i].w + '：' + (v.steps[i].why || '（分享連結不含 AI 的理由）'));
    drawRiver(); drawDock(); return true;
  }
  if(ds.log){ stopWalk(); leave(); sel = -1; S.game = JSON.parse(JSON.stringify(S.log[Number(ds.log)])); save(); showTab('main'); drawMain(); return true; }
  if(ds.del){ S.log.splice(Number(ds.del), 1); save(); drawLog(); toast('已刪除'); return true; }
  return false;
}
ACT.rewindYes = function(){ var g = S.game; stopWalk(); D.rewind(g, V.post); if(g.keys) delete g.keys; delete g.idea; delete g.at; sel = -1; save(); closeModal(); redraw(); };
document.addEventListener('input', function(ev){
  var t = ev.target;
  if(t.id === 'start'){ S.form.start = t.value; save(); }
  if(t.id === 'fdir'){ S.form.dirText = D.cleanWord(t.value); S.form.dir = S.form.dirText ? 'custom' : ''; save(); drawPickN(); document.querySelectorAll('[data-set=dir]').forEach(function(b){ b.setAttribute('aria-pressed', 'false'); }); }
  if(t.id === 'rounds'){ S.form.rounds = D.normRounds(t.value); save(); drawPickN(); document.querySelectorAll('[data-set=rounds]').forEach(function(b){ b.setAttribute('aria-pressed', Number(b.dataset.v) === S.form.rounds); }); }
});
document.addEventListener('change', function(ev){
  var t = ev.target;
  if(t.id === 'rounds' && t.value !== String(S.form.rounds)) t.value = S.form.rounds;
  if(t.id === 'speed'){ S.speed = t.value; save(); }
});
document.addEventListener('keydown', function(e){
  if(e.key === 'Enter' && !e.isComposing){ if(e.target.id === 'start' || e.target.id === 'fdir') ACT.go(); else if(e.target.id === 'cdir') ACT.cdir(); }
  if((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('g.st')){ e.preventDefault(); e.target.closest('g.st').dispatchEvent(new MouseEvent('click', {bubbles:true})); }
});
document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('modal').classList.contains('show')) closeModal(); });

/* ---------- 跑馬燈（工作區共用公告，不可關） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 60, 12) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

/* ---------- 啟動 ---------- */
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
(function(){ if(!window.TOOL_WATERMARK) return; var w = document.createElement('div'); w.id = 'pdfWatermark'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img alt="" src="' + window.TOOL_WATERMARK + '">'; document.body.appendChild(w); })();
applyView(); readHash(); render(); initMarquee();
window.addEventListener('hashchange', function(){ if(readHash()) render(); });
var rsT, lastW = innerWidth; window.addEventListener('resize', function(){ if(innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rsT); rsT = setTimeout(drawRiver, 150); });
if(!lsGet('warnSeen')){ lsSet('warnSeen', '1'); showWarn(); }
// 測試掛鉤
window._tool = {render:render, stop:stopWalk, get S(){ return S; }, get V(){ return V; }};
})();
