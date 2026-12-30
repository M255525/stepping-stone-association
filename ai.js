/* 踏石聯想：AI 助手（BYOK：使用者自己的金鑰，只存在這台瀏覽器，直接傳給選的 AI 服務）
   7 家的請求格式與 geminiModelFix 照抄 政府補助認證產生器/shop-opening-checklist/ai.js（工作區正本），改那邊時這裡也要跟著改。
   沒有金鑰也能用：每個 AI 功能都要有「📋 複製提示詞」。AI 只做解說與文字，數字與判斷一律由 data.js 的規則決定。 */
(function(){
'use strict';
var PFX = 'ssa.';
function lsJson(k, d){ try{ var v = JSON.parse(localStorage.getItem(PFX + k)); return v == null ? d : v; }catch(e){ return d; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); }catch(e){} }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }

// Google 下架舊模型後，舊設定自動換成現行模型（2026-11 體檢）
function geminiModelFix(m){ var r = {'gemini-2.5-flash':'gemini-3.6-flash', 'gemini-2.5-flash-lite':'gemini-3.5-flash-lite', 'gemini-2.5-pro':'gemini-3.8-flash', 'gemini-2.0-flash':'gemini-3.6-flash', 'gemini-2.0-flash-001':'gemini-3.6-flash', 'gemini-2.0-flash-lite':'gemini-3.1-flash-lite', 'gemini-1.5-flash':'gemini-3.6-flash', 'gemini-1.5-pro':'gemini-3.1-pro-preview', 'gemini-3-pro':'gemini-3.1-pro-preview', 'gemini-3-pro-preview':'gemini-3.1-pro-preview', 'gemini-3.5-pro':'gemini-3.1-pro-preview', 'gemini-3.1-flash-lite-preview':'gemini-3.1-flash-lite'}; m = String(m || '').trim().replace(/^models\//, ''); return r[m] || m; }
var PROVIDERS = {
  gemini: {label:'Gemini（Google AI Studio）', vision:true, models:[['gemini-3.6-flash', 'Gemini 3.6 Flash（均衡，推薦）'], ['gemini-3.8-flash', 'Gemini 3.8 Flash'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite（快速省錢）'], ['gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite（省錢）'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-helium', 'Gemini Helium'], ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro 預覽版（要付費方案）']], backup:['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'], any:true},
  openai: {label:'OpenAI', vision:true, url:'https://api.openai.com/v1/chat/completions', models:[['gpt-6.1-terra', 'GPT-6.1 Terra（均衡，推薦）'], ['gpt-6.3-astra', 'GPT-6.3 Astra（最強）'], ['gpt-6.2-sol', 'GPT-6.2 Sol'], ['gpt-6-luna', 'GPT-6 Luna（快速省錢）']], backup:['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna']},
  claude: {label:'Claude（Anthropic）', vision:true, models:[['claude-sonnet-5-5', 'Claude Sonnet 5.5（均衡，推薦）'], ['claude-opus-5-5', 'Claude Opus 5.5（最強）'], ['claude-haiku-5-5', 'Claude Haiku 5.5（快速省錢）']], backup:['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']},
  openrouter: {label:'OpenRouter', vision:true, url:'https://openrouter.ai/api/v1/chat/completions', models:[['google/gemini-3.6-flash', 'Google Gemini 3.6 Flash（推薦）'], ['anthropic/claude-sonnet-5.6', 'Anthropic Claude Sonnet 5.6'], ['openai/gpt-6.1-terra', 'OpenAI GPT-6.1 Terra'], ['openai/gpt-6-luna', 'OpenAI GPT-6 Luna（省錢）']], backup:['anthropic/claude-sonnet-5.6', 'openai/gpt-6.1-terra', 'google/gemini-3.6-flash', 'openai/gpt-6-luna']},
  xai: {label:'xAI Grok', vision:true, url:'https://api.x.ai/v1/chat/completions', models:[['grok-4.7', 'Grok 4.7（推薦）'], ['grok-4.5', 'Grok 4.5'], ['grok-4.3', 'Grok 4.3（較省錢）']], backup:['grok-4.7', 'grok-4.5', 'grok-4.3']},
  deepseek: {label:'DeepSeek（只支援文字）', vision:false, url:'https://api.deepseek.com/chat/completions', models:[['deepseek-flash', 'DeepSeek Flash（推薦）'], ['deepseek-v4-pro', 'DeepSeek V4 Pro']], backup:['deepseek-v4-pro', 'deepseek-flash']},
  custom: {label:'自訂（OpenAI 相容端點，例如 Ollama、LM Studio）', vision:true, models:[]}
};
function cfg(){ var c = lsJson('ai', {}); if(!PROVIDERS[c.provider]) c.provider = 'gemini'; if(c.model && !PROVIDERS[c.provider].models.some(function(m){ return m[0] === c.model; })) c.model = ''; return c; }   // 選單已拿掉的舊模型改用預設
function aiModel(c){ c = c || cfg(); return (c.modelCustom || '').trim() || c.model || ((PROVIDERS[c.provider].models[0]) || [''])[0]; }
function customUrl(base){ base = (base || '').trim().replace(/\/+$/, ''); return /\/chat\/completions$/.test(base) ? base : base + '/chat/completions'; }
function ready(){ var c = cfg(); return c.provider === 'custom' ? !!(c.base || '').trim() && !!aiModel(c) : !!c.key; }
function status(){ var c = cfg(); return ready() ? PROVIDERS[c.provider].label.replace(/（.*/, '') + '・' + aiModel(c) : '未設定'; }

/* ---------- 錯誤說明與備援模型（這個工具自己加的，正本沒有） ----------
   額度是每個模型分開算，所以某個模型用完時，換同一家的其他模型常常還能用；餘額、金鑰、地區問題換模型沒用，直接說明原因。 */
function modelName(p, m){ var x = PROVIDERS[p].models.filter(function(a){ return a[0] === m; })[0]; return x ? x[1].replace(/（.*/, '') : m; }
// 這兩個名稱會自動轉到新模型，額度也算在新模型上，不能當成兩個模型用
function realModel(p, m){ if(p !== 'gemini') return m; m = geminiModelFix(m); return {'gemini-3.5-flash':'gemini-3.6-flash', 'gemini-3.7-flash':'gemini-3.8-flash'}[m] || m; }
// 選的模型排第一；其他家只往更便宜的換，Gemini 清單內都有免費額度，所以全部都能當備援
function candidates(c){
  var P = PROVIDERS[c.provider], m = realModel(c.provider, aiModel(c)), b = P.backup || [], i = b.indexOf(m);
  return [m].concat(c.noBackup ? [] : P.any || i < 0 ? b.filter(function(x){ return x !== m && (P.any || x !== b[0]); }) : b.slice(i + 1));
}
function resting(){ var r = lsJson('aiRest', {}), o = {}; Object.keys(r).forEach(function(k){ if(r[k] > Date.now()) o[k] = r[k]; }); return o; }
function setRest(p, m, t){ var r = resting(); r[p + '|' + m] = t; lsSet('aiRest', JSON.stringify(r)); }
function when(t){ var d = new Date(t), n = new Date(), k = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return (k === 0 ? '今天' : k === 1 ? '明天' : (d.getMonth() + 1) + '/' + d.getDate()) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function pacificLeft(){ try{ var p = new Date().toLocaleTimeString('en-GB', {timeZone:'America/Los_Angeles'}).split(':').map(Number); return 86400 - (p[0] % 24 * 3600 + p[1] * 60 + p[2]); }catch(e){ return 6 * 3600; } }   // Google 的每日額度在太平洋時間午夜重算
function retrySec(t){ var m = /(?:retry|try again) in ((?:[\d.]+\s*(?:ms|h|m|s)\s*)+)/i.exec(t), s = 0; if(!m) return 0; m[1].replace(/([\d.]+)\s*(ms|h|m|s)/gi, function(_, n, u){ s += Number(n) * {ms:.001, h:3600, m:60, s:1}[u.toLowerCase()]; }); return Math.ceil(s); }
// 狀態碼＋原文 → 白話原因、怎麼辦、換模型有沒有用（next）、多久後恢復（until）
function classify(status, text, p, m){
  var n = modelName(p, m), who = PROVIDERS[p].label.replace(/（.*/, ''), s = retrySec(text), lim = /limit:\s*(\d+)/.exec(text);
  function r(kind, why, fix, next, sec){ return {kind:kind, status:status, why:why, fix:fix, next:!!next, until:sec ? Date.now() + sec * 1000 : 0}; }
  if(/api[_ ]key[_ ]not[_ ]valid|api_key_invalid|(invalid|incorrect)[^.]{0,20}api[- _]?key|invalid_api_key/i.test(text) || status === 401) return r('key', who + ' 不接受這把金鑰，可能貼錯、少了字，或金鑰已經刪除。', '到 ⚙「🤖 AI 設定」重新貼上金鑰，並確認選的 AI 服務和金鑰是同一家。');
  if(/location is not supported|country, region|unsupported_country/i.test(text)) return r('region', who + ' 不提供你目前所在地區使用。', '關掉 VPN 再試，或改用其他家 AI 服務。');
  if(status === 402 || /insufficient_quota|credit_balance|credit balance|insufficient balance|spend[_ ]limit|spending (limit|cap)|usage[_ ]limit/i.test(text)) return r('billing', '你的 ' + who + ' 帳號餘額不足，或已達到花費上限。同一個帳號的其他模型也不能用。', '到 ' + who + ' 後台儲值或調高上限，或改用其他家 AI 服務。');
  if(status === 404 || /model_not_found|model[^.]{0,80}(not found|does not exist|not supported|no longer available|deprecated)|not a valid model/i.test(text)) return r('model', '「' + n + '」已下架、名稱打錯，或你的帳號不能用這個模型。', '到 ⚙「🤖 AI 設定」換一個模型。', true);
  if(status === 429){
    if(lim && lim[1] === '0') return r('nofree', '「' + n + '」沒有免費額度，要付費方案才能用。', '換一個有免費額度的模型，或替帳號開啟付費。', true, 6 * 3600);
    if(/per ?day|daily/i.test(text)){ if(s < 600) s = p === 'gemini' ? pacificLeft() : 6 * 3600; return r('day', '「' + n + '」' + (/free/i.test(text) ? '的免費額度' : '的額度') + '今天用完了' + (lim ? '（每天 ' + lim[1] + (/token/i.test(text) ? ' 個 token' : ' 次') + '）' : '') + '，約' + when(Date.now() + s * 1000) + ' 恢復。這不是工具故障，你的金鑰也沒有壞。', '等額度恢復、換一個模型，或替帳號開啟付費方案。額度是整個專案共用，在別的工具用同一個專案的金鑰也會算進去。', true, s); }
    return r('minute', '短時間內呼叫太多次，超過「' + n + '」每分鐘的上限。', '等一兩分鐘再試。', true, s || 60);
  }
  if(status === 403) return r('perm', '這把金鑰沒有權限使用 ' + who + ' 的這項服務。', '到 ' + who + ' 後台檢查金鑰的權限或使用限制。');
  if(status >= 500) return r('busy', who + ' 的伺服器忙碌或暫時故障，不是你的設定有問題。', '過幾分鐘再試。', true);
  if(status === 413) return r('long', '送出的內容太長。', '減少輪數後再試。');
  return r('other', who + ' 拒絕了這次請求（代碼 ' + status + '）。', '看下面的原始訊息，或換一個模型再試。');
}
var used = null;   // 上一次成功用的是哪個模型；換過才有 why
function note(){ return used && used.why ? '備援中：' + used.why + '，改用「' + used.name + '」' : ''; }
var KIND = {day:'今天額度用完', minute:'呼叫太頻繁', nofree:'沒有免費額度', model:'不能使用', busy:'忙碌中'};
function errHTML(e){
  var i = e && e.info, net = e && e.name === 'TypeError' && /fetch|network|load failed/i.test(e.message);
  if(e && e.name === 'TimeoutError') i = {why:'AI 太久沒有回應，已經停止等待。', fix:'再試一次，或換一個比較快的模型。'};
  if(net) i = {why:'連不到 AI 服務。可能是網路斷線、被防火牆或擋廣告外掛擋住' + (cfg().provider === 'custom' ? '，或自訂端點沒有啟動、沒有允許網頁連線' : '') + '。', fix:'檢查網路後再試。'};
  if(!i) return '<div class="err">AI 沒有成功：' + esc(e && e.message || e) + '</div>';
  return '<div class="errbox"><p class="err">AI 沒有成功：' + esc(i.why) + '</p>' + (e.tried && e.tried.length > 1 ? '<p>也試過備援模型，都不能用：' + e.tried.map(function(t){ return esc(t.name + '（' + (KIND[t.kind] || '失敗') + '）'); }).join('、') + '。</p>' : '') +
    '<p><b>怎麼辦：</b>' + esc(i.fix) + '</p><details><summary>原始錯誤訊息</summary><p class="small">' + esc(e.message) + '</p></details></div>';
}
async function callLLM(prompt, images, wantJson, onStatus){
  var c = cfg(), p = c.provider, all = candidates(c), r = resting(), list = all.filter(function(m){ return !r[p + '|' + m]; }), tried = [], first = null;
  if(!list.length) list = all;   // 全部都在休息時仍照順序試，使用者可能剛升級方案
  var why = list[0] !== all[0] ? '「' + modelName(p, all[0]) + '」額度還沒恢復' : '';
  for(var i = 0; i < list.length; i++){
    var name = modelName(p, list[i]);
    try{
      var t = await callModel(c, list[i], prompt, images, wantJson, onStatus, i < list.length - 1);
      used = {name:name, why:list[i] === all[0] ? '' : why || '「' + modelName(p, all[0]) + '」' + (KIND[tried[0] && tried[0].kind] || '不能用')}; return t;
    }catch(e){
      if(!e.info) throw e;
      if(e.info.until) setRest(p, list[i], e.info.until);
      tried.push({name:name, kind:e.info.kind}); first = first || e;
      if(!e.info.next){ e.tried = tried.length > 1 ? tried : null; throw e; }
      if(i < list.length - 1 && onStatus) onStatus('「' + name + '」' + KIND[e.info.kind] + '，改用「' + modelName(p, list[i + 1]) + '」');
    }
  }
  first.tried = tried; throw first;
}
async function callModel(c, model, prompt, images, wantJson, onStatus, more){
  var provider = c.provider, key = c.key, url, headers, body, extract;
  images = PROVIDERS[provider].vision === false ? [] : (images || []);
  if(provider === 'claude'){
    url = 'https://api.anthropic.com/v1/messages';
    headers = {'content-type':'application/json', 'x-api-key':key, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'};
    var content = images.map(function(im){ return {type:'image', source:{type:'base64', media_type:im.mime, data:im.b64}}; });
    content.push({type:'text', text:prompt});
    body = {model:model, max_tokens:4000, messages:[{role:'user', content:content}]};
    extract = function(d){ return (d.content || []).filter(function(b){ return b.type === 'text'; }).map(function(b){ return b.text; }).join(''); };
  } else if(provider !== 'gemini'){
    url = provider === 'custom' ? customUrl(c.base) : PROVIDERS[provider].url;
    headers = {'content-type':'application/json'};
    if(key) headers.authorization = 'Bearer ' + key;
    var msg = images.length ? [{type:'text', text:prompt}].concat(images.map(function(im){ return {type:'image_url', image_url:{url:im.dataUrl}}; })) : prompt;
    body = {model:model, messages:[{role:'user', content:msg}]};
    extract = function(d){ return d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content; };
  } else {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(geminiModelFix(model)) + ':generateContent';
    headers = {'content-type':'application/json', 'x-goog-api-key':key};
    var parts = images.map(function(im){ return {inline_data:{mime_type:im.mime, data:im.b64}}; });
    parts.push({text:prompt});
    body = {contents:[{parts:parts}]};
    if(wantJson) body.generationConfig = {responseMimeType:'application/json'};
    extract = function(d){ var ps = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []; return ps.map(function(p){ return p.text || ''; }).join(''); };
  }
  for(var attempt = 1; attempt <= 3; attempt++){
    var resp = await fetch(url, {method:'POST', headers:headers, body:JSON.stringify(body), signal:AbortSignal.timeout(150000)});
    var raw = await resp.text();
    if(resp.ok){ var t = extract(JSON.parse(raw)); if(!t) throw new Error('回應中沒有文字內容'); return t; }
    var code = '';
    var em = raw.slice(0, 200);
    try{ var e = JSON.parse(raw); em = (e.error && e.error.message) || e.message || em; if(e.error && typeof e.error === 'object') code = [e.error.code, e.error.type, e.error.status].join(' '); }catch(x){}
    var info = classify(resp.status, em + ' ' + code + ' ' + (resp.status === 429 ? raw.slice(0, 4000) : ''), provider, model), again = info.kind === 'busy' ? (more ? 2 : 3) : info.kind === 'minute' && !more ? 3 : 1;   // 有備援就不久等
    if(attempt < again){ if(onStatus) onStatus('服務忙碌（' + resp.status + '），' + attempt * 6 + ' 秒後重試…'); await new Promise(function(r){ setTimeout(r, attempt * 6000); }); continue; }
    var err = new Error('HTTP ' + resp.status + '：' + em); err.info = info; throw err;
  }
}
function parseJson(txt){ var s = txt.indexOf('{'), e = txt.lastIndexOf('}'); if(s < 0 || e < s) throw new Error('AI 回傳的不是 JSON'); return JSON.parse(txt.slice(s, e + 1)); }

/* ---------- ⚙ 常用設定裡的「🤖 AI 設定」 ---------- */
function settingsHTML(){
  var c = cfg(), P = PROVIDERS[c.provider];
  return '<p class="small">用你自己的 AI 金鑰（BYOK）。金鑰<b>只存在這台瀏覽器</b>，按 AI 按鈕時直接傳給你選的 AI 服務，不會經過本站。沒有金鑰也可以按「📋 複製提示詞」貼到任何 AI。</p>' +
    '<label class="fld">AI 服務<select id="aiProv">' + Object.keys(PROVIDERS).map(function(k){ return '<option value="' + k + '"' + (k === c.provider ? ' selected' : '') + '>' + esc(PROVIDERS[k].label) + '</option>'; }).join('') + '</select></label>' +
    (c.provider === 'custom' ? '<label class="fld">端點網址<input type="url" id="aiBase" value="' + esc(c.base || '') + '" placeholder="http://localhost:11434/v1"></label>' : '') +
    '<label class="fld">模型' + (P.models.length ? '<select id="aiModel">' + P.models.map(function(m){ return '<option value="' + m[0] + '"' + (m[0] === c.model ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select>' : '') +
      '<input type="text" id="aiModelCustom" value="' + esc(c.modelCustom || '') + '" placeholder="' + (P.models.length ? '或自己輸入模型名稱（選填）' : '模型名稱') + '"></label>' +
    (P.models.length ? '<label class="small" style="display:block;margin:.5rem 0"><input type="checkbox" id="aiBackup"' + (c.noBackup ? '' : ' checked') + '> <b>備援模型</b>：額度用完、忙碌或下架時，自動換同一家的其他模型</label><p class="small" id="aiChain">' + esc(chainText()) + '</p>' : '') +
    '<label class="fld">API 金鑰' + (c.provider === 'custom' ? '（選填）' : '') + '<input type="password" id="aiKey" autocomplete="off" value="' + esc(c.key || '') + '"></label>' +
    '<div class="vstack"><button class="btn" data-ai-test="1">測試連線</button><button class="btn alt" data-ai-clear="1">清除金鑰</button></div><p class="small" id="aiTestMsg">' + esc(status()) + '</p>';
}
function chainText(){
  var c = cfg(), r = resting(), a = candidates(c);
  return (a.length > 1 ? '順序：' : c.noBackup ? '只用：' : '這已經是最省錢的模型，不會自動換成更貴的：') + a.map(function(m){ var t = r[c.provider + '|' + m]; return modelName(c.provider, m) + (t ? '（暫停到' + when(t) + '）' : ''); }).join(' → ') + (a.length > 1 && !PROVIDERS[c.provider].any ? '。只會換成更省錢的模型。' : '');
}
function save(patch){ var c = cfg(); Object.keys(patch).forEach(function(k){ c[k] = patch[k]; }); lsSet('ai', JSON.stringify(c)); }
// 設定區塊在彈窗裡，每次打開都要重新綁定
function bind(rerender){
  var $ = function(id){ return document.getElementById(id); };
  if(!$('aiProv')) return;
  $('aiProv').addEventListener('change', function(){ save({provider:this.value, model:'', modelCustom:''}); used = null; rerender(); });
  if($('aiModel')) $('aiModel').addEventListener('change', function(){ save({model:this.value}); $('aiChain').textContent = chainText(); $('aiTestMsg').textContent = status(); });
  if($('aiBackup')) $('aiBackup').addEventListener('change', function(){ save({noBackup:!this.checked}); $('aiChain').textContent = chainText(); });
  ['aiModelCustom', 'aiKey', 'aiBase'].forEach(function(id){ if($(id)) $(id).addEventListener('input', function(){ var p = {}; p[{aiModelCustom:'modelCustom', aiKey:'key', aiBase:'base'}[id]] = this.value.trim(); save(p); if(id === 'aiKey') lsSet('aiRest', '{}'); if($('aiChain')) $('aiChain').textContent = chainText(); $('aiTestMsg').textContent = status(); }); });
}
document.addEventListener('click', async function(ev){
  var t = ev.target.closest('[data-ai-test],[data-ai-clear]'); if(!t) return;
  var m = document.getElementById('aiTestMsg');
  if(t.dataset.aiClear){ save({key:''}); var k = document.getElementById('aiKey'); if(k) k.value = ''; m.textContent = '已清除金鑰'; return; }
  if(!ready()){ m.textContent = '請先填金鑰'; return; }
  m.textContent = '測試中…';
  try{ var r = await callLLM('請只回答「OK」兩個字。'); m.textContent = '✅ 連線成功：' + r.slice(0, 20) + (note() ? '（' + note() + '）' : ''); }catch(e){ m.innerHTML = errHTML(e); }
  var ch = document.getElementById('aiChain'); if(ch) ch.textContent = chainText();
});

window.TOOL_AI = {PROVIDERS:PROVIDERS, geminiModelFix:geminiModelFix, cfg:cfg, ready:ready, status:status, callLLM:callLLM, classify:classify, candidates:candidates, note:note, errHTML:errHTML, parseJson:parseJson, settingsHTML:settingsHTML, bind:bind};
})();
