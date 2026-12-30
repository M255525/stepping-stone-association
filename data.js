/* 踏石聯想：聯想引擎（瀏覽器 window.SSA，node 可 require）。純函式、不碰 DOM。改了跑 node tools/test_engine.mjs
   一局 g = {start, rounds, every, seed, src, cat, dirs:[{id,text}], steps:[{w,why,src}]}
   every＝每幾輪選一次方向；0＝只選一次，走到底。第 1 輪不看方向，之後第 r 輪屬於第 segOf(r) 段。 */
(function(root){
'use strict';
var W = (typeof module !== 'undefined' && module.exports) ? require('./words.js') : root.SSA_WORDS;
var CATS = W.CATS, MIN = 10, MAX = 100, KEYS = 5, BATCH = 10, MAXLEN = 12;
var DIRS = [
  {id:'O', name:'具體物品', icon:'🧰', hint:'摸得到、拿得起的東西'},
  {id:'P', name:'人與情感', icon:'💬', hint:'人物、關係、心情'},
  {id:'L', name:'場景地點', icon:'📍', hint:'事情發生在哪裡'},
  {id:'N', name:'自然生物', icon:'🌿', hint:'動植物、天氣、地形'},
  {id:'T', name:'科技未來', icon:'🛰', hint:'技術、數位、還沒發生的事'},
  {id:'C', name:'文化生活', icon:'🏮', hint:'節慶、飲食、技藝、日常'},
  {id:'opp', name:'相反轉折', icon:'🔄', hint:'往相反的特質走'},
  {id:'wild', name:'天馬行空', icon:'🎈', hint:'隔一個詞跳過去，距離最遠'}
];
var LEX = {}, LIST = [], BYTAG = {}, OPP = {};
Object.keys(W.RAW).forEach(function(c){ W.RAW[c].split('\n').forEach(function(l){ var p = l.split(':'); if(!p[1]) return; var e = {w:p[0].trim(), c:c, t:p[1].trim().split(',')}; LEX[e.w] = e; LIST.push(e); e.t.forEach(function(t){ (BYTAG[t] = BYTAG[t] || []).push(e); }); }); });
W.OPP.forEach(function(p){ OPP[p[0]] = p[1]; OPP[p[1]] = p[0]; });

// 標籤相鄰表：有詞同時帶 t1、t2，就能從 t1 借道到 t2
var ADJ = {}; LIST.forEach(function(e){ e.t.forEach(function(a){ e.t.forEach(function(b){ if(a !== b) (ADJ[a] = ADJ[a] || {})[b] = 1; }); }); });
function reach(A, B){ return A.t.some(function(a){ return B.t.some(function(b){ return ADJ[a] && ADJ[a][b]; }); }); }
// 每個詞的一步鄰居（共有標籤）與兩步鄰居，用到才算、算過就記住
var NB = {}, FAR = {};
function nbs(P){ return NB[P.w] || (NB[P.w] = LIST.filter(function(x){ return x !== P && shared(P, x).length; })); }
function fars(P){ return FAR[P.w] || (FAR[P.w] = LIST.filter(function(x){ return x !== P && !shared(P, x).length && reach(P, x); })); }
var CANON = {}; LIST.forEach(function(e){ CANON[norm(e.w)] = e.w; });
function nkey(w){ if(LEX[w]) return w; var k = norm(w); return CANON[k] || k; }
function hash(s){ var h = 2166136261; for(var i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; }
function rnd(s){ return hash(s) / 4294967296; }
function norm(s){ return String(s == null ? '' : s).replace(/[\s「」『』“”"'《》【】()（）.,，。、!?！？:：;；・*#`]/g, '').toLowerCase(); }
function cleanWord(s){ return Array.from(String(s == null ? '' : s).replace(/[\r\n\t<>]/g, ' ').replace(/^\s*(?:第?\d+\s*[輪.、:：)]\s*)/, '').replace(/[「」『』“”"*`]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 20).join(''); }
function int(v, lo, hi, d){ v = v === '' || v == null ? NaN : Math.round(Number(v)); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
function normRounds(v){ return int(v, MIN, MAX, 50); }
function normEvery(v){ v = Number(v); return [0, 5, 10, 20].indexOf(v) >= 0 ? v : 10; }
function shared(a, b){ return a && b ? a.t.filter(function(t){ return b.t.indexOf(t) >= 0; }) : []; }

function newGame(o){ o = o || {}; return {start:cleanWord(o.start), rounds:normRounds(o.rounds), every:normEvery(o.every), seed:String(o.seed || '1').slice(0, 12), src:o.src === 'ai' || o.src === 'paste' ? o.src : 'lex', cat:CATS[o.cat] ? o.cat : '', dirs:[], steps:[]}; }
function segOf(r, every){ return every ? Math.floor((r - 1) / every) : 0; }
function segRange(g, i){ if(!g.every) return [1, g.rounds]; return [i * g.every + 1, Math.min(g.rounds, (i + 1) * g.every)]; }
function segCount(g){ return segOf(g.rounds, g.every) + 1; }
function done(g){ return g.steps.length >= g.rounds; }
// 下一輪屬於哪一段、是不是該選方向了（第 1 輪不用）
function needDir(g){ var r = g.steps.length + 1; return !done(g) && r > 1 && !g.dirs[segOf(r, g.every)]; }
function setDir(g, id, text){
  var d = id === 'custom' ? {id:'custom', text:cleanWord(text)} : DIRS.filter(function(x){ return x.id === id; })[0];
  if(!d || (id === 'custom' && !d.text)) return false;
  g.dirs[segOf(g.steps.length + 1, g.every)] = {id:d.id, text:d.text || d.name}; return true;
}
function curDir(g){ return g.dirs[segOf(g.steps.length + 1, g.every)] || null; }
// 目前方向還剩幾輪；AI 一次最多要 BATCH 個
function leftInSeg(g){ if(!g.steps.length) return 1; return segRange(g, segOf(g.steps.length + 1, g.every))[1] - g.steps.length; }
// 退回第 i 段的選方向點：第 0 段保留第 1 輪
function rewind(g, i){ g.steps = g.steps.slice(0, Math.max(1, i * (g.every || 0))); g.dirs = g.dirs.slice(0, i); return g; }

// 起點不在詞庫時找接點：包含關係 → 兩字以上相同 → 單字相同；都沒有回 null（請玩家選類別）
function anchor(word){
  var s = norm(word), best = null; if(!s) return null;
  if(CANON[s]) return {e:LEX[CANON[s]], how:'same', key:s};
  LIST.forEach(function(e){
    var k = '', L = e.w.length;
    for(var n = Math.min(L, s.length); n >= 1 && !k; n--) for(var i = 0; i + n <= L; i++) if(s.indexOf(e.w.substr(i, n)) >= 0){ k = e.w.substr(i, n); break; }
    if(!k) return; var sc = k.length * 10 + (k.length === L ? 5 : 0) - L * .1;
    if(!best || sc > best.sc) best = {e:e, how:k.length === L ? 'has' : 'part', key:k, sc:sc};
  });
  // 只靠一個字相同時，那個字必須真的帶意思，不能是「小、大、的」這類
  if(best && best.key.length === 1 && !/[雨水火光風海山花樹茶書音夢星月雪貓狗魚鳥車船橋畫錢家藥衣糖酒]/.test(best.key)) best = null;
  return best;
}
// 自己寫的方向 → 詞庫看得懂的特質：常見說法對照＋直接寫到特質＋寫到詞庫裡的詞；都沒有回 null（畫面要請玩家換說法，不可假裝看懂）
var ALIAS = [
  [/環保|永續|減碳|綠能|回收|淨零|ESG/i, '節省,修復,種植,樹'], [/健康|養生|保健|醫療|運動|健身|長照|照護/, '健康,身體,療癒'], [/舒壓|紓壓|放鬆|心靈|身心|冥想/, '療癒,安靜,緩慢'],
  [/親子|兒童|小孩|孩子|幼兒/, '童年,遊戲,家'], [/家庭|居家|家人|親情/, '家,陪伴'], [/長輩|樂齡|銀髮|高齡|懷舊|復古/, '回憶,老舊,陪伴'], [/寵物|毛孩/, '動物,陪伴'],
  [/商業|賺錢|銷售|行銷|理財|投資|省錢|創業|電商/, '金錢,交換,信任,工作'], [/職場|上班|辦公|效率/, '工作,合作,時間'], [/教育|教學|課程|培訓|校園|知識/, '學習,成長,書寫'],
  [/美食|餐飲|料理|烹飪|小吃|甜點|烘焙|吃/, '食物,香氣,甜'], [/飲品|咖啡|茶|酒/, '飲料,香氣'], [/旅遊|觀光|出國|露營|戶外|登山/, '旅行,冒險,山'], [/海洋|海邊|海底|水域/, '海,水'],
  [/藝術|美學|設計|美感|繪畫/, '色彩,圖案,想像'], [/工藝|手工|DIY/i, '手作,編織,修復'], [/時尚|穿搭|流行|美妝/, '服裝,色彩'], [/音樂|歌|聲音/, '音樂,聲音'], [/戲劇|電影|影視|舞台|娛樂/, '表演,故事'], [/文學|閱讀|寫作|小說/, '故事,書寫,想像'],
  [/愛情|浪漫|婚禮|約會/, '溫柔,承諾,祝福'], [/友情|社群|社區|團隊|人際/, '分享,合作,連結'], [/感恩|送禮|禮物/, '祝福,分享,驚喜'], [/慶典|過年|節日|派對/, '節慶,熱鬧'], [/科技|數位|AI|智慧|程式|網路/i, '自動,資料,訊號'],
  [/太空|宇宙|星/, '遠方,黑夜,飛行'], [/安全|防災|資安/, '保護,預測,信任'], [/恐怖|懸疑|推理|神秘/, '秘密,黑夜,隱藏'], [/勵志|挑戰|競爭/, '勇氣,夢想,比賽'], [/極簡|簡單|收納/, '清潔,輕盈,節省'], [/農業|園藝|田園|植物/, '種植,樹,花'], [/幽默|搞笑|好玩|有趣/, '遊戲,驚喜'], [/創新|未來/, '未來,想像,改變']
];
var FOCUS = {};
function focus(text){
  var s = norm(text); if(!s) return null; if(FOCUS[s] !== undefined) return FOCUS[s];
  var t = [], c = ''; function add(x){ if(BYTAG[x] && t.indexOf(x) < 0) t.push(x); }
  Object.keys(BYTAG).forEach(function(k){ if(k.length > 1 ? s.indexOf(k) >= 0 : s === k) add(k); });
  ALIAS.forEach(function(a){ if(a[0].test(s)) a[1].split(',').forEach(add); });
  DIRS.forEach(function(d){ if(CATS[d.id] && s === norm(d.name)) c = d.id; });
  if(!t.length && !c){ var h = anchor(text); if(h && (h.how !== 'part' || h.key.length > 1)) h.e.t.forEach(add); }
  return FOCUS[s] = t.length || c ? {tags:t.slice(0, 6), cat:c} : null;
}
function needCat(g){ return g.src === 'lex' && !g.steps.length && !g.cat && !anchor(g.start); }

// 兩詞之間的理由：只說標籤裡真的有的關係
function explain(a, b, dir, r){
  var A = LEX[a], B = LEX[b]; if(!B) return '';
  var v = hash(a + '>' + b), s = shared(A, B);
  if(A && dir === 'opp') for(var i = 0; i < A.t.length; i++) if(B.t.indexOf(OPP[A.t[i]]) >= 0) return '「' + a + '」帶著「' + A.t[i] + '」，反過來就是「' + OPP[A.t[i]] + '」的「' + b + '」';
  if(s.length){ var t = s[v % s.length]; if(t === a || t === b) return '「' + a + '」讓人直接想到「' + b + '」'; return [ '兩個都讓人想到「' + t + '」', '從「' + a + '」的「' + t + '」接過來', '「' + t + '」是它們的共同點' ][v % 3]; }
  if(A){ var m = middle(A, B); if(m) return '先由「' + m.t1 + '」想到「' + m.e.w + '」，' + (m.t2 === b ? '接著就想到「' + b + '」' : '再由「' + m.t2 + '」跳到「' + b + '」'); }
  var h = anchor(a);
  if(h && h.e.w === b) return h.how === 'has' ? '「' + a + '」裡面就有「' + b + '」' : '兩個詞都有「' + h.key + '」這' + (h.key.length > 1 ? '個詞' : '個字');
  return '換個角度，從「' + CATS[B.c] + '」裡挑一個新的落腳點';
}
function middle(A, B){
  var best = null;
  A.t.forEach(function(t1){ BYTAG[t1].forEach(function(e){ if(e === A || e === B) return; B.t.forEach(function(t2){ if(t2 !== t1 && e.t.indexOf(t2) >= 0){ var x = hash(A.w + e.w + B.w) + (e.w === t1 || e.w === t2 ? 4294967296 : 0); if(!best || x < best.x) best = {e:e, t1:t1, t2:t2, x:x}; } }); }); });
  return best;
}
function usedSet(g){ var u = {}; u[nkey(g.start)] = 1; g.steps.forEach(function(s){ u[nkey(s.w)] = 1; }); return u; }

function nextWord(g){
  var r = g.steps.length + 1, prev = r > 1 ? g.steps[r - 2].w : g.start, d = curDir(g), dir = r === 1 ? '' : (d ? d.id : ''), u = usedSet(g);
  function free(e){ return !u[e.w]; }
  var P = LEX[prev], key = [g.seed, r, prev, dir].join('|');
  function out(e){ return {w:e.w, why:explain(prev, e.w, dir), src:'lex'}; }
  if(!P){
    var h = anchor(prev);
    if(h && free(h.e)) return out(h.e);
    var c0 = r === 1 && g.cat || (CATS[dir] ? dir : ''), pool0 = LIST.filter(function(e){ return free(e) && (!c0 || e.c === c0); });
    if(!pool0.length) pool0 = LIST.filter(free);
    return out(pool0[Math.floor(rnd(key) * pool0.length)]);
  }
  // 最近幾步用過的標籤降權，避免一直在同一個特徵打轉
  var recent = {}; g.steps.slice(-4).concat([{w:g.start}]).forEach(function(s, i, arr){ var e = LEX[s.w], n = arr[i + 1] && LEX[arr[i + 1].w]; shared(e, n).forEach(function(t){ recent[t] = (recent[t] || 0) + 1; }); });
  function pick(list, score){ var b = null, bs = -1e9; list.forEach(function(e){ var s = score(e) + rnd(key + e.w) * 2; if(s > bs){ bs = s; b = e; } }); return b; }
  function near(e){ var s = shared(P, e); return Math.min(s.length, 2) - s.reduce(function(a, t){ return a + (recent[t] || 0); }, 0) * .7; }
  var one = nbs(P).filter(free);
  var e = null, two = function(){ return fars(P).filter(free); };
  if(dir === 'opp'){
    // 剛用過的相反組合先不用，免得在「自由↔規則」之間來回
    var ru = {}; g.steps.slice(-6).forEach(function(s, i, arr){ var m = /帶著「(.+?)」，反過來就是「(.+?)」/.exec(s.why || ''); if(m){ ru[m[1]] = 1; ru[m[2]] = 1; } });
    e = pick(LIST.filter(function(x){ return free(x) && P.t.some(function(t){ return OPP[t] && x.t.indexOf(OPP[t]) >= 0; }); }), function(x){ var t = P.t.filter(function(t){ return x.t.indexOf(OPP[t]) >= 0; })[0]; return (ru[t] ? -5 : 0) + (x.t.some(function(y){ return OPP[y] && y !== OPP[t] && !ru[y]; }) ? 3 : 0); }) ||
        pick(one, function(x){ return near(x) + (x.t.some(function(t){ return OPP[t]; }) ? 3 : 0); });
  } else if(dir === 'wild'){
    e = pick(two(), function(x){ return x.c !== P.c ? 1.5 : 0; });
  } else if(dir === 'custom' && focus(d.text)){
    // 先挑帶有方向特質的鄰居，沒有就借道一個詞過去，再沒有就先往相鄰的特質靠近
    var F = focus(d.text), hit = function(x){ return x.t.filter(function(t){ return F.tags.indexOf(t) >= 0; }).length + (x.c === F.cat ? 1 : 0); }, next = function(x){ return x.t.filter(function(t){ return F.tags.some(function(f){ return ADJ[t] && ADJ[t][f]; }); }).length; };
    e = pick(one.filter(hit), function(x){ return near(x) + hit(x); }) || pick(two().filter(hit), hit) || pick(one.filter(next), function(x){ return near(x) + next(x) * .5; });
  } else if(CATS[dir]){
    e = pick(one.filter(function(x){ return x.c === dir; }), near) || pick(two().filter(function(x){ return x.c === dir; }), function(){ return 0; });
  }
  e = e || pick(one, near) || pick(two(), function(){ return 0; }) || pick(LIST.filter(free), function(){ return 0; });
  return out(e);
}
function step(g){ if(done(g) || needDir(g) || needCat(g)) return null; var s = nextWord(g); g.steps.push(s); return s; }
function walkSegment(g){ var n = 0; while(step(g)) n++; return n; }

/* ---------- 關鍵字組：全程平均分 5 段，每段 1 個 ---------- */
function keySpan(n, i){ return [Math.floor(i * n / KEYS), Math.floor((i + 1) * n / KEYS)]; }
function pickKeywords(g){
  var S0 = LEX[g.start] || (g.steps[0] && LEX[g.steps[0].w]), cats = {}, out = [], n = g.steps.length; if(n < KEYS) return [];
  for(var i = 0; i < KEYS; i++){
    var r = keySpan(n, i), b = -1, bs = -1e9;
    for(var k = r[0]; k < r[1]; k++){
      var e = LEX[g.steps[k].w], chars = Array.from(norm(g.start)).some(function(c){ return g.steps[k].w.indexOf(c) >= 0; });
      var s = (chars ? -2 : 0) - shared(S0, e).length * 2 + (e ? (cats[e.c] ? -1.5 * cats[e.c] : 1) : 0) + (k - r[0]) / (r[1] - r[0]) + rnd(g.seed + g.steps[k].w) * .5;
      if(s > bs){ bs = s; b = k; }
    }
    out.push(b); var x = LEX[g.steps[b].w]; if(x) cats[x.c] = (cats[x.c] || 0) + 1;
  }
  return out;
}
// 點鏈上的詞替換：換掉同一段的那一個，維持每段 1 個
function swapKey(keys, idx, n){ for(var i = 0; i < KEYS; i++){ var r = keySpan(n, i); if(idx >= r[0] && idx < r[1]){ var k = keys.slice(); k[i] = idx; return k; } } return keys; }

function q(w){ return '「' + w + '」'; }
var FORMS = [
  ['做成產品', function(s, k){ return '以' + q(s) + '為核心，借用' + q(k[0]) + '的樣子和' + q(k[1]) + '的特質，設計一個和' + q(k[2]) + '有關的東西；用' + q(k[3]) + '當使用方式，讓人用完記得' + q(k[4]) + '。'; }],
  ['做成課程', function(s, k){ return '一堂從' + q(s) + '出發的課：用' + q(k[0]) + '開場，拿' + q(k[1]) + '當比喻，在' + q(k[2]) + '的情境裡練習，用' + q(k[3]) + '當作業，最後帶走' + q(k[4]) + '。'; }],
  ['做成活動', function(s, k){ return '辦一場' + q(s) + '主題活動：報到就遇見' + q(k[0]) + '，中段加入' + q(k[1]) + '和' + q(k[2]) + '，高潮是' + q(k[3]) + '，伴手禮跟' + q(k[4]) + '有關。'; }]
];
function buildIdea(g, keys){
  var k = keys.map(function(i){ return g.steps[i].w; }), a = hash(g.seed + k.join()) % 5, b = (a + 1 + hash(k.join('|')) % 4) % 5;
  return {ideas:FORMS.map(function(f){ return {title:f[0], text:f[1](g.start, k)}; }), questions:[
    '如果' + q(g.start) + '只能保留' + q(k[a]) + '的一個特點，你會留哪一個？為什麼？',
    q(k[a]) + '和' + q(k[b]) + '放在一起，誰會第一個掏錢或報名？',
    '拿掉' + q(k[4]) + '以後，這個點子還成立嗎？少了什麼？'], src:'rule'};
}

/* ---------- AI ---------- */
var RULES = '規則：使用繁體中文（台灣用語）；每個詞 2～8 個字，是名詞或名詞片語；不可重複；不要出現真實人物、既有作品角色或品牌名稱。';
function chainPrompt(g, n){
  var all = [g.start].concat(g.steps.map(function(s){ return s.w; })), d = g.steps.length ? curDir(g) : null;   // 第 1 輪不看方向
  return '我們在玩聯想接龍。起點是「' + g.start + '」。\n目前的鏈：' + all.join(' → ') + '\n' +
    (g.steps.length && d ? '這一段的發展方向：' + d.text + '\n' : '') +
    '請從最後一個詞「' + all[all.length - 1] + '」接下去，連續聯想 ' + n + ' 個詞。每個詞都從「前一個詞」聯想出來' + (g.steps.length && d ? '，並往上面的方向發展' : '') + '；避開太理所當然的答案，但理由要說得通。\n' + RULES +
    '\n只回傳 JSON，不要其他文字：{"chain":[{"w":"詞","why":"20 字內說明怎麼從前一個詞想到它"}]}';
}
function ideaPrompt(g, keys){
  return '我從「' + g.start + '」開始連續聯想 ' + g.steps.length + ' 輪，留下這 5 個關鍵字：' + keys.map(function(i){ return g.steps[i].w; }).join('、') + '。\n請用這 5 個關鍵字，替「' + g.start + '」想 3 個具體可執行的新點子（產品、課程、活動各一），每個 60～100 字，5 個關鍵字都要用到；再提 3 個值得往下想的問題。不要編造數據、市場規模或真實案例，也不要出現真實人物、既有作品角色或品牌名稱。使用繁體中文（台灣用語）。\n只回傳 JSON，不要其他文字：{"ideas":[{"title":"點子名稱","text":"說明"}],"questions":["問題"]}';
}
function parse(raw){
  if(raw && typeof raw === 'object') return raw;
  var t = String(raw || '').replace(/```(?:json)?/g, ''), c = [[t.indexOf('{'), t.lastIndexOf('}')], [t.indexOf('['), t.lastIndexOf(']')]];
  for(var i = 0; i < 2; i++) if(c[i][0] >= 0 && c[i][1] > c[i][0]) try{ return JSON.parse(t.slice(c[i][0], c[i][1] + 1)); }catch(e){}
  return null;
}
// 整理 AI 回傳：去重、去太長、去空白；只收 need 個。格式看不懂回空陣列
function cleanChain(raw, g, need, src){
  var j = parse(raw), a = Array.isArray(j) ? j : j && Array.isArray(j.chain) ? j.chain : [], u = usedSet(g), out = [];
  a.forEach(function(x){
    if(out.length >= need) return;
    var o = x && typeof x === 'object' ? x : {w:x}, w = typeof o.w === 'string' ? cleanWord(o.w) : '', k = nkey(w);
    if(!k || u[k] || Array.from(w).length > MAXLEN) return;
    u[k] = 1; out.push({w:w, why:typeof o.why === 'string' ? Array.from(o.why.replace(/\s+/g, ' ').trim()).slice(0, 60).join('') : '', src:src || 'ai'});
  });
  return out;
}
function cleanIdea(raw){
  var j = parse(raw); if(!j || !Array.isArray(j.ideas)) return null;
  var I = j.ideas.filter(function(x){ return x && typeof x.text === 'string' && x.text.trim(); }).slice(0, 3).map(function(x, i){ return {title:String(x.title || '點子 ' + (i + 1)).slice(0, 40), text:x.text.trim().slice(0, 600)}; });
  return I.length ? {ideas:I, questions:(Array.isArray(j.questions) ? j.questions : []).filter(function(x){ return typeof x === 'string' && x.trim(); }).slice(0, 3).map(function(x){ return x.trim().slice(0, 200); }), src:'ai'} : null;
}

/* ---------- 存檔、分享、輸出 ---------- */
function sanitize(o){
  if(!o || typeof o !== 'object' || !cleanWord(o.start)) return null;
  var g = newGame(o), u = usedSet(g);
  (Array.isArray(o.steps) ? o.steps : []).slice(0, g.rounds).forEach(function(s){ var w = cleanWord(s && s.w), k = nkey(w); if(!k || u[k]) return; u[k] = 1; g.steps.push({w:w, why:String(s.why || '').slice(0, 120), src:['ai', 'paste'].indexOf(s.src) >= 0 ? s.src : 'lex'}); });
  (Array.isArray(o.dirs) ? o.dirs : []).slice(0, segCount(g)).forEach(function(d){ if(!d) return; var x = DIRS.filter(function(y){ return y.id === d.id; })[0]; g.dirs.push(x ? {id:x.id, text:x.name} : {id:'custom', text:cleanWord(d.text) || '自訂方向'}); });
  if(Array.isArray(o.keys) && o.keys.length === KEYS && done(g) && o.keys.every(function(k, i){ var r = keySpan(g.steps.length, i); return Number.isInteger(k) && k >= r[0] && k < r[1]; })) g.keys = o.keys.slice();
  if(o.idea){ var id = cleanIdea(o.idea); if(id && o.idea.src === 'ai') g.idea = id; }
  if(o.at) g.at = String(o.at).slice(0, 16);
  return g;
}
function b64(s){ var b = unescape(encodeURIComponent(s)); return (typeof btoa === 'function' ? btoa(b) : Buffer.from(b, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64(s){ s = s.replace(/-/g, '+').replace(/_/g, '/'); return decodeURIComponent(escape(typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'))); }
// 分享只帶詞、方向與關鍵字；詞庫的理由打開時重算，AI 的理由不帶（網址太長）
function encodeShare(g){ return b64(JSON.stringify([1, g.start, g.rounds, g.every, g.seed, g.dirs.map(function(d){ return d.id === 'custom' ? '=' + d.text : d.id; }), g.steps.map(function(s){ return (s.src === 'lex' ? '' : '*') + s.w; }), g.keys || pickKeywords(g)])); }
function decodeShare(s){
  try{
    var a = JSON.parse(unb64(s)); if(a[0] !== 1) return null;
    var g = sanitize({start:a[1], rounds:a[2], every:a[3], seed:a[4], keys:a[7], dirs:a[5].map(function(d){ return d[0] === '=' ? {id:'custom', text:d.slice(1)} : {id:d}; }), steps:a[6].map(function(w){ return w[0] === '*' ? {w:w.slice(1), src:'ai'} : {w:w, src:'lex'}; })});
    if(!g || !g.steps.length) return null;
    g.steps.forEach(function(x, i){ if(x.src === 'lex') x.why = explain(i ? g.steps[i - 1].w : g.start, x.w, i ? (g.dirs[segOf(i + 1, g.every)] || {}).id : ''); });
    return g;
  }catch(e){ return null; }
}
function toMarkdown(g, keys, idea){
  var m = '# 踏石聯想：' + g.start + '\n\n共 ' + g.steps.length + ' 輪\n\n## 關鍵字組\n\n' + keys.map(function(i){ return '- **' + g.steps[i].w + '**（第 ' + (i + 1) + ' 輪）'; }).join('\n') + '\n\n## 新點子\n\n' + idea.ideas.map(function(x){ return '### ' + x.title + '\n\n' + x.text; }).join('\n\n');
  if(idea.questions.length) m += '\n\n## 往下想\n\n' + idea.questions.map(function(x, i){ return (i + 1) + '. ' + x; }).join('\n');
  m += '\n\n## 聯想過程\n\n起點：' + g.start + '\n';
  g.steps.forEach(function(s, i){ var sg = segOf(i + 1, g.every), first = i === 1 || (i > 1 && segRange(g, sg)[0] === i + 1); if(first && g.dirs[sg]) m += '\n**方向：' + g.dirs[sg].text + '**\n\n'; m += (i + 1) + '. ' + s.w + (s.why ? '：' + s.why : '') + '\n'; });
  return m + '\n> 聯想結果是發想素材，不是事實或建議。\n';
}

var API = {CATS:CATS, DIRS:DIRS, LEX:LEX, LIST:LIST, BYTAG:BYTAG, MIN:MIN, MAX:MAX, KEYS:KEYS, BATCH:BATCH, cleanWord:cleanWord, normRounds:normRounds, normEvery:normEvery, newGame:newGame, segOf:segOf, segRange:segRange, segCount:segCount, done:done, needDir:needDir, setDir:setDir, curDir:curDir, leftInSeg:leftInSeg, rewind:rewind, anchor:anchor, focus:focus, needCat:needCat, explain:explain, nextWord:nextWord, step:step, walkSegment:walkSegment, keySpan:keySpan, pickKeywords:pickKeywords, swapKey:swapKey, buildIdea:buildIdea, chainPrompt:chainPrompt, ideaPrompt:ideaPrompt, cleanChain:cleanChain, cleanIdea:cleanIdea, sanitize:sanitize, encodeShare:encodeShare, decodeShare:decodeShare, toMarkdown:toMarkdown};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.SSA = API;
})(this);
