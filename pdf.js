/* 踏石聯想：輸出 PDF（A4 直式，全部在瀏覽器內畫，不用外部套件、不上傳、離線可用）
   每頁先畫到 canvas，再以 JPEG 包進 PDF，所以文字不能選取；要可複製的文字請用「下載 Markdown」。 */
(function(){
'use strict';
var W = 1240, H = 1754, M = 90, Z = 1.4, FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', SERIF = '"Noto Serif TC","PMingLiU",serif';
var C = {ink:'#1D2B30', sub:'#4A5D64', main:'#1C4F5C', accent:'#B8461B', line:'#A5C1C3'};
var NOHEAD = /[，。、；：！？」』）》…～)\],.!?]/;
function img(src){ return new Promise(function(ok, no){ var i = new Image(); i.onload = function(){ ok(i); }; i.onerror = function(){ no(new Error('圖片載入失敗')); }; i.src = src; }); }
// 逐字斷行：英數字盡量不拆開，標點不放在行首
function wrap(c, text, w){
  var out = [], line = '';
  (String(text).match(/[A-Za-z0-9][A-Za-z0-9.'%-]*|[\s\S]/gu) || []).forEach(function(t){
    if(t === '\n'){ out.push(line); line = ''; return; }
    if(line && c.measureText(line + t).width > w && !NOHEAD.test(t)){ var op = /[「『（《(]+$/.exec(line), k = op && op[0].length < line.length ? op[0] : ''; out.push(line.slice(0, line.length - k.length)); line = k + (t === ' ' ? '' : t); }
    else line += t;
    while(c.measureText(line).width > w * 1.08){ var a = Array.from(line), n = a.length; while(n > 1 && c.measureText(a.slice(0, n).join('')).width > w) n--; out.push(a.slice(0, n).join('')); line = a.slice(n).join(''); }
  });
  if(line) out.push(line); return out;
}
// o＝{title, meta, keys:[{w,n}], ideas, questions, note, river:{svg,w,h,cuts}, trail:[{dir}|{n,w,why}], foot}
async function make(o){
  var last = performance.now(), log = make.log = [];
  async function stage(m){ var n = performance.now(); log.push(Math.round(n - last)); if(o.onStep) o.onStep(m); await new Promise(function(r){ setTimeout(r, 0); }); last = performance.now(); }
  await stage('載入字型');
  // 網頁字型依字分檔下載，要用整份內容的字去載入；最多等 4 秒，等不到就用系統字型
  var all = Array.from(new Set(JSON.stringify([o.title, o.meta, o.keys, o.ideas, o.questions, o.note, o.trail]) + '留下的個關鍵字新點子往下想踏石路線走過每一步方向第輪聯想結果是發想素材，不是事實或建議；使用前請自行查證與確認權利。')).join('');
  if(document.fonts && document.fonts.load) await Promise.race([new Promise(function(r){ setTimeout(r, 4000); }), Promise.all(['900 40px "Noto Serif TC"', '500 22px "Noto Sans TC"', '700 22px "Noto Sans TC"'].map(function(f){ return document.fonts.load(f, all).catch(function(){}); }))]);
  var wm = window.TOOL_WATERMARK ? await img(window.TOOL_WATERMARK).catch(function(){ return null; }) : null, pages = [], c, y;
  function page(){ var v = document.createElement('canvas'); v.width = W * Z; v.height = H * Z; c = v.getContext('2d', {willReadFrequently:true}); c.scale(Z, Z); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic'; pages.push(v); y = M; }
  function room(h){ if(y + h > H - M) page(); }
  function text(s, size, o2){ o2 = o2 || {}; var x = o2.x || M, f = (o2.weight || 500) + ' ' + size + 'px ' + (o2.serif ? SERIF : FONT), lh = Math.round(size * 1.6); c.font = f;
    wrap(c, s, W - M - x).forEach(function(l){ room(lh); c.font = f; c.fillStyle = o2.color || C.ink; c.fillText(l, x, y + size * 1.15); y += lh; }); }
  function head(s){ y += 22; room(110); text(s, 28, {weight:900, serif:true, color:C.main}); c.fillStyle = C.main; c.fillRect(M, y + 2, W - 2 * M, 2); y += 16; }
  await stage('排關鍵字與點子');
  page();
  text(o.title, 42, {weight:900, serif:true, color:C.main}); text(o.meta, 20, {color:C.sub});
  if(o.keys.length){
    head('留下的 5 個關鍵字');
    var gap = 16, bw = (W - 2 * M - gap * 4) / 5; room(130);
    o.keys.forEach(function(k, i){ var x = M + i * (bw + gap); c.fillStyle = C.main; c.beginPath(); c.moveTo(x + 26, y); c.arcTo(x + bw, y, x + bw, y + 112, 26); c.arcTo(x + bw, y + 112, x, y + 112, 26); c.arcTo(x, y + 112, x, y, 26); c.arcTo(x, y, x + bw, y, 26); c.fill();
      var s = 32; do{ c.font = '900 ' + s + 'px ' + SERIF; s--; }while(s > 10 && c.measureText(k.w).width > bw - 20);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(k.w, x + bw / 2, y + 60); c.font = '500 17px ' + FONT; c.fillText('第 ' + k.n + ' 輪', x + bw / 2, y + 92); c.textAlign = 'left'; });
    y += 124;
    head('新點子'); text(o.note, 18, {color:C.sub});
    o.ideas.forEach(function(i){ y += 8; room(80); text(i.title, 22, {weight:700, color:C.accent}); text(i.text, 21); });
    if(o.questions.length){ head('往下想'); o.questions.forEach(function(q, i){ text((i + 1) + '. ' + q, 21); }); }
  }
  // 河道圖：只在石頭列之間換頁，不切到石頭
  await stage('畫石頭路線');
  var R = o.river, im = await img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(R.svg)), z = (W - 2 * M) / R.w, at = 0;
  if(R.h * z > H - M - y - 90 && y > H * .45) page();
  head('踏石路線');
  while(at < R.h - 1){
    var fit = R.cuts.filter(function(k){ return k > at && (k - at) * z <= H - M - y; }).pop();
    if(!fit){ page(); fit = R.cuts.filter(function(k){ return k > at && (k - at) * z <= H - 2 * M; }).pop() || R.h; }
    var dh = (fit - at) * z; c.save(); c.beginPath(); c.rect(M, y, W - 2 * M, dh); c.clip(); c.fillStyle = '#CFE3E2'; c.fillRect(M, y, W - 2 * M, dh); c.drawImage(im, M, y - at * z, W - 2 * M, R.h * z); c.restore();
    y += dh; at = fit; if(at < R.h - 1) page();
  }
  await stage('整理每一步');
  head('走過的每一步');
  o.trail.forEach(function(t){
    if(t.dir){ y += 8; room(80); text('方向：' + t.dir, 21, {weight:700, color:C.accent}); return; }
    c.font = '700 20px ' + FONT; var a = t.n + '. ' + t.w, x = M + c.measureText(a).width + 14;
    if(!t.why || x > W * .55){ text(a, 20, {weight:700}); if(t.why) text(t.why, 18, {x:M + 34, color:C.sub}); return; }
    room(34); c.font = '700 20px ' + FONT; c.fillStyle = C.ink; c.fillText(a, M, y + 23); text(t.why, 18, {x:x, color:C.sub}); y += 3;
  });
  y += 14; text('聯想結果是發想素材，不是事實或建議；使用前請自行查證與確認權利。', 17, {color:C.sub});
  await stage('輸出 ' + pages.length + ' 頁');
  pages.forEach(function(v, i){ var k = v.getContext('2d'); if(wm){ var w = W * .42, h = w * wm.height / wm.width; k.globalAlpha = .11; k.drawImage(wm, (W - w) / 2, (H - h) / 2, w, h); k.globalAlpha = 1; }
    k.fillStyle = C.sub; k.font = '500 16px ' + FONT; k.fillText(o.foot, M, H - 42); k.textAlign = 'right'; k.fillText((i + 1) + ' / ' + pages.length, W - M, H - 42); k.textAlign = 'left'; });
  var pics = await Promise.all(pages.map(function(v){ return new Promise(function(ok, no){ v.toBlob(function(b){ var vw = v.width, vh = v.height; v.width = v.height = 0; if(b) b.arrayBuffer().then(function(a){ ok({d:new Uint8Array(a), w:vw, h:vh}); }, no); else no(new Error('畫面太大')); }, 'image/jpeg', .88); }); }));
  await stage('存檔'); return pack(pics, o.title);
}
function pack(imgs, title){
  var parts = [], len = 0, off = [], enc = new TextEncoder();
  function put(x){ var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }
  function obj(n, x){ off[n] = len; put(n + ' 0 obj\n'); [].concat(x).forEach(put); put('\nendobj\n'); }
  var hex = 'FEFF' + title.split('').map(function(ch){ return ('000' + ch.charCodeAt(0).toString(16)).slice(-4); }).join('');
  put('%PDF-1.4\n%\u00e2\u00e3\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Count ' + imgs.length + '/Kids[' + imgs.map(function(_, i){ return (4 + i * 3) + ' 0 R'; }).join(' ') + ']>>'); obj(3, '<</Title<' + hex + '>>>');
  imgs.forEach(function(m, i){ var n = 4 + i * 3, s = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    obj(n, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ' + (n + 2) + ' 0 R>>>>/Contents ' + (n + 1) + ' 0 R>>');
    obj(n + 1, '<</Length ' + s.length + '>>stream\n' + s + '\nendstream');
    obj(n + 2, ['<</Type/XObject/Subtype/Image/Width ' + m.w + '/Height ' + m.h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + m.d.length + '>>stream\n', m.d, '\nendstream']); });
  var x = len, n = 4 + imgs.length * 3; put('xref\n0 ' + n + '\n0000000000 65535 f \n'); for(var i = 1; i < n; i++) put(('0000000000' + off[i]).slice(-10) + ' 00000 n \n');
  put('trailer\n<</Size ' + n + '/Root 1 0 R/Info 3 0 R>>\nstartxref\n' + x + '\n%%EOF'); return new Blob(parts, {type:'application/pdf'});
}
window.SSA_PDF = {make:make};
})();
