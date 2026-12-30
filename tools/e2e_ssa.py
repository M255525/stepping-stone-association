# 端對端測試：python tools/e2e_ssa.py [截圖資料夾]
# 自己在 port 8955 起靜態伺服器（不佔用正式預覽的 8945）
# 範本產生的部分只驗標準配備；這個工具自己的功能測試加在「主功能」那段。
import sys, io, os, json, subprocess, time, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', '_shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8955
BASE = 'http://127.0.0.1:%d/' % PORT
fails = []
def ok(name, cond, extra=''):
    print(('✓ ' if cond else '✗ ') + name + (('  ' + str(extra)) if extra and not cond else ''))
    if not cond: fails.append(name)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(40):
    try: urllib.request.urlopen(BASE, timeout=1); break
    except Exception: time.sleep(.25)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        # 擋掉訪客計數器，測試不灌「工具使用分析」的數字
        ctx.route('**/visitor-badge.laobi.icu/**', lambda r: r.abort())
        # 擋掉意見回饋後端（測試不寫進使用者回饋收集箱）
        ctx.route('https://script.google.com/macros/s/AKfycbw9fE*/**', lambda r: r.abort())
        ctx.set_default_timeout(6000)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(700)

        # ---------- 標準配備 ----------
        ok('首次造訪跳出警語', pg.locator('#modal.show').count() == 1 and '使用警語' in pg.inner_text('#modalBox'))
        pg.click('#modalBox [data-act=close]')
        ok('重新整理不再跳警語', (pg.reload(), pg.wait_for_timeout(500), pg.locator('#modal.show').count() == 0)[2])
        ok('沒有 JS 錯誤', not errs, errs)
        ok('頁面上看得到警語入口', pg.locator('.warn-line [data-act=warn]').count() == 1)
        ok('頁尾有創作者、手冊、計數器', '創作者' in pg.inner_text('.foot') and pg.locator('.foot a[href="manual.html"]').count() == 1 and pg.locator('.foot img[src*="page_id=m255525.steppingstoneassociation"]').count() == 1)
        ok('跑馬燈存在且沒有關閉鈕', pg.locator('#marqueeBar #marqueeTrack').count() == 1 and pg.locator('#marqueeBar button').count() == 0)
        css = pg.evaluate("Array.from(document.styleSheets).map(s=>{try{return Array.from(s.cssRules).map(r=>r.cssText).join('\\n')}catch(e){return ''}}).join('\\n')")
        ok('跑馬燈滑鼠移入暫停', 'paused' in css and '#marqueeBar:hover' in css)
        ok('[hidden] 有 !important', '[hidden] { display: none !important; }' in css)

        pg.click('[data-act=settings]')
        ok('⚙ 常用設定是收合式', pg.locator('#modalBox details.set-sec').count() >= 3 and pg.locator('#modalBox details.set-sec[open]').count() == 0)
        ok('設定裡沒有跑馬燈開關', '跑馬燈' not in pg.inner_text('#modalBox'))
        pg.click('#modalBox details[data-sec=about] > summary')
        about = pg.inner_text('#modalBox details[data-sec=about]')
        ok('關於本工具集中五項入口', all(k in about for k in ('創作者', '操作手冊', '使用警語', '加入主畫面', '訪客數')), about)
        pg.click('[data-act=close]'); pg.click('[data-act=settings]')
        ok('記住展開狀態', pg.locator('#modalBox details[data-sec=about][open]').count() == 1)
        pg.click('#modalBox details[data-sec=view] > summary'); pg.click('[data-fontsize=xl]')
        ok('大字', pg.evaluate("document.documentElement.dataset.fsize") == 'xl')
        pg.click('[data-fontsize=m]'); pg.click('[data-act=close]')

        # ---------- 主功能 ----------
        S = lambda e: pg.evaluate('_tool.S.' + e)
        T = lambda sel: pg.inner_text(sel)
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        clip = lambda: pg.evaluate('navigator.clipboard.readText()')
        pg.click('[data-act=go]'); ok('空白不能出發', S('game') is None)
        pg.click('.bar [data-act=clear]'); ok('沒內容時清除只提示', '沒有要清除' in T('.toast'))
        pg.click('.bar [data-act=pdf]'); ok('沒內容不輸出 PDF', '還沒有內容' in T('.toast'))
        pg.fill('#start', '雨傘'); pg.click('.bar [data-act=clear]'); ok('清除起點', pg.input_value('#start') == '' and S('form.start') == '')
        ok('預設 50 輪選 5 次', '50 輪，會請你選 5 次' in T('#pickN'))
        pg.click('[data-v=once]'); ok('一次性只選 1 次', '選 1 次' in T('#pickN') and pg.locator('[data-set=every]').count() == 0)
        pg.click('[data-v=multi]'); pg.click('[data-set=every][data-v="5"]'); ok('每 5 輪＝10 次', '選 10 次' in T('#pickN'))
        pg.fill('#rounds', '500'); pg.press('#rounds', 'Tab'); ok('輪數上限', pg.input_value('#rounds') == '100')
        pg.fill('#rounds', '25'); ok('自訂輪數', '25 輪，會請你選 5 次' in T('#pickN'))
        pg.click('[data-set=rounds][data-v="50"]'); pg.click('[data-set=every][data-v="10"]')
        ok('出發頁列出 8 個方向', pg.locator('[data-set=dir]').count() == 8)
        pg.click('[data-set=dir][data-v=N]'); ok('先選方向', '先往「自然生物」走，之後還會請你選 4 次' in T('#pickN') and pg.get_attribute('[data-set=dir][data-v=N]', 'aria-pressed') == 'true')
        pg.screenshot(path=os.path.join(SHOTS, 'setup.png'))
        pg.reload(); pg.wait_for_timeout(300); ok('先選的方向會記住', S('form.dir') == 'N')
        pg.fill('#start', '雨傘'); pg.click('[data-act=go]'); pg.wait_for_timeout(1700); ok('先選方向就直接往下走', S('game.steps.length') >= 2 and S('game.dirs[0].id') == 'N' and '自然生物' in T('.dirnow'), S('game.steps.length'))
        ok('走路時看得到方向與下次何時選', pg.locator('#dock .dirnow [data-post]').is_visible() and '第 11 輪再請你選' in T('.dirnow'))
        pg.click('#dock [data-act=skip]'); pg.wait_for_timeout(100); ok('走到第二段路口', S('game.steps.length') == 10 and pg.locator('[data-dir]').count() == 8)
        pg.click('[data-dir=T]'); pg.wait_for_timeout(200); w10 = S('game.steps.slice(0,10).map(s=>s.w)'); pg.click('#dock .dirnow [data-post]'); pg.click('[data-act=rewindYes]')
        ok('改方向只退回這一段', S('game.steps.map(s=>s.w)') == w10 and pg.locator('[data-dir]').count() == 8 and S('game.dirs.length') == 1)
        pg.click('#dock [data-act=quit]'); pg.click('[data-act=quitYes]')
        pg.click('[data-v=once]'); ok('一次性先選就不再問', '全程往「自然生物」走，中途不再問' in T('#pickN'))
        pg.fill('#start', '雨傘'); pg.click('[data-act=go]'); pg.wait_for_timeout(200); pg.click('#dock [data-act=skip]'); ok('一次性直接走完', S('game.steps.length') == 50 and '自然生物' in T('.dirnow'))
        pg.click('#dock .dirnow [data-post]'); pg.click('[data-act=rewindYes]'); ok('走完也能改方向', S('game.steps.length') == 1 and pg.locator('[data-dir]').count() == 8)
        pg.evaluate("document.documentElement.dataset.fsize='xl'"); pg.set_viewport_size({'width': 390, 'height': 560}); pg.wait_for_timeout(300)
        ok('矮手機大字 8 個方向都看得到', pg.evaluate("[...document.querySelectorAll('[data-dir]')].filter(b=>{const r=b.getBoundingClientRect(),y=r.top+r.height/2;return y>34&&b.contains(document.elementFromPoint(r.left+12,y))}).length") == 8); pg.screenshot(path=os.path.join(SHOTS, 'msmall.png'))
        pg.evaluate("document.documentElement.dataset.fsize='m'"); pg.set_viewport_size({'width': 390, 'height': 800}); pg.click('#dock [data-act=quit]')
        pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(SHOTS, 'msetup.png'), full_page=True); ok('出發頁手機不橫向溢出', pg.evaluate('document.documentElement.scrollWidth<=innerWidth')); pg.set_viewport_size({'width': 1280, 'height': 900})
        pg.click('[data-set=dir][data-v=N]'); ok('再按一次取消', S('form.dir') == ''); pg.click('[data-v=multi]'); pg.click('[data-set=every][data-v="10"]')
        pg.fill('#fdir', 'xyz'); ok('看不懂的方向會說明', '看不懂「xyz」' in T('#pickN')); pg.fill('#start', '咖啡'); pg.click('[data-act=go]'); ok('看不懂就不出發', S('game') is None)
        pg.click('[data-set=dir][data-v=O]'); ok('點方向會清掉自填', pg.input_value('#fdir') == '' and S('form.dir') == 'O')
        pg.fill('#fdir', '<i>環保</i>'); pg.fill('#fdir', '環保'); ok('自填取代方向按鈕', S('form.dir') == 'custom' and pg.locator('[data-set=dir][aria-pressed=true]').count() == 0 and '先往「環保」走' in T('#pickN') and '節省' in T('#pickN'), T('#pickN'))
        pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(SHOTS, 'own.png')); pg.reload(); pg.wait_for_timeout(300); ok('自填會記住', pg.input_value('#fdir') == '環保')
        pg.press('#fdir', 'Enter'); pg.wait_for_timeout(1000); ok('用自填方向出發', S('game.dirs[0].text') == '環保' and '環保' in T('.dirnow')); pg.screenshot(path=os.path.join(SHOTS, 'own2.png'))
        pg.click('#dock [data-act=skip]'); pg.fill('#cdir', 'xyz'); pg.click('[data-act=cdir]'); ok('路口看不懂不前進', S('game.steps.length') == 10 and S('game.dirs.length') == 1)
        pg.screenshot(path=os.path.join(SHOTS, 'own3.png')); pg.fill('#cdir', '親子'); pg.press('#cdir', 'Enter'); pg.click('#dock [data-act=skip]'); ok('路口也能自己填', S('game.steps.length') == 20 and S('game.dirs[1].text') == '親子')
        pg.click('.bar [data-act=clear]'); pg.click('[data-act=clearYes]'); ok('清除也清掉自填', pg.input_value('#fdir') == '' and S('form.dir') == '')
        pg.evaluate("()=>{_tool.S.log=[]}")
        pg.fill('#start', '咖啡'); pg.press('#start', 'Enter'); pg.wait_for_timeout(200)
        ok('第 1 輪後請選方向', S('game.steps.length') == 1 and pg.locator('[data-dir]').count() == 8)
        ok('等你選方向時不顯示進行中', pg.locator('#live').is_hidden())
        pg.click('[data-dir=N]'); pg.wait_for_timeout(1300); ok('走路時顯示即時狀態', pg.locator('#live').is_visible() and '進行中' in T('#liveText') and '已 1 秒' in T('#liveSec') and pg.locator('#river .next').count() == 1, T('#live')); pg.screenshot(path=os.path.join(SHOTS, 'live.png'))
        ok('即時狀態不蓋到按鈕', pg.evaluate("(()=>{const a=document.querySelector('#live').getBoundingClientRect();return [...document.querySelectorAll('.bar .ibtn,.tabs button')].every(b=>{const r=b.getBoundingClientRect();return r.right<=a.left||r.left>=a.right||r.bottom<=a.top||r.top>=a.bottom})})()"))
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(900); pg.evaluate('scrollTo(0,0)'); pg.screenshot(path=os.path.join(SHOTS, 'mlive.png')); ok('手機操作列按鈕沒被回饋按鈕擋住', pg.evaluate("[...document.querySelectorAll('#dock .btn')].every(b=>{const r=b.getBoundingClientRect();return [r.left+10,(r.left+r.right)/2,r.right-10].every(x=>b.contains(document.elementFromPoint(x,r.top+r.height/2)))})")); pg.evaluate('scrollTo(0,500)'); ok('手機往下捲仍看得到即時狀態', pg.evaluate("(()=>{const r=document.querySelector('#live').getBoundingClientRect();return r.top>=30&&r.bottom<120})()")); pg.set_viewport_size({'width': 1280, 'height': 900})
        pg.click('[data-act=pause]'); n = S('game.steps.length')
        pg.wait_for_timeout(1000); ok('暫停後收起即時狀態', pg.locator('#live').is_hidden() and pg.locator('#river .next').count() == 0); ok('逐步走、可暫停', 1 < n < 10 and S('game.steps.length') == n, n)
        pg.reload(); pg.wait_for_timeout(400); ok('重新整理後接得上', S('game.steps.length') == n)
        pg.click('[data-act=skip]'); ok('走到路口', S('game.steps.length') == 10 and pg.locator('[data-dir]').count() == 8)
        pg.screenshot(path=os.path.join(SHOTS, 'walk.png'))
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(700); pg.screenshot(path=os.path.join(SHOTS, 'mwalk.png'))
        ok('手機選方向的按鈕沒被回饋按鈕擋住', pg.evaluate("[...document.querySelectorAll('[data-dir]')].every(b=>{b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.left+8,r.right-8].every(x=>b.contains(document.elementFromPoint(x,r.top+r.height/2)))})"))
        pg.set_viewport_size({'width': 1280, 'height': 900}); pg.wait_for_timeout(300)
        for i, d in enumerate(['T', 'opp', 'wild', 'C']):
            pg.click('[data-dir=%s]' % d); pg.click('[data-act=skip]'); ok('第 %d 段' % (i + 2), S('game.steps.length') == 20 + i * 10)
        ok('走完有 5 個關鍵字與 3 個點子', pg.locator('.keys div').count() == 5 and pg.locator('.idea').count() == 4 and pg.locator('#trail li:not(.d)').count() == 50)
        ok('走完後操作列不蓋住成果', pg.evaluate("getComputedStyle(document.getElementById('dock')).position") == 'static')
        keys = S('game.keys'); j = next(x for x in range(10, 20) if x != keys[1])
        pg.focus('[data-stone="%d"]' % j); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
        ok('鍵盤替換同段關鍵字', S('game.keys')[1] == j and S('game.steps[%d].w' % j) in T('.idea >> nth=0'))
        pg.click('[data-act=share]'); pg.wait_for_timeout(200); url = clip(); ok('分享連結', '#s=' in url)
        pg.click('[data-act=copyMd]'); pg.wait_for_timeout(200); ok('複製結果', clip().count('**方向：') == 5)
        import fitz
        def pdf(name):
            t0 = time.time(); pg.evaluate("()=>{if(!window._mk){window._mk=SSA_PDF.make;SSA_PDF.make=async o=>{const t=performance.now();const b=await _mk(o);window._ms=performance.now()-t;return b}}}")
            try:
                with pg.expect_download(timeout=20000) as dl: pg.click('.bar [data-act=pdf]')
            except Exception:
                print('PDF 沒下載：', pg.locator('.toast').all_inner_texts(), S('game.steps.length'), pg.locator('#modal.show').count(), errs); raise
            print('  %s 產生 %.1f 秒（含測試等待 %.1f 秒）各階段毫秒 %s' % (name, pg.evaluate('_ms') / 1000, time.time() - t0, pg.evaluate('_mk.log')))
            ok('輸出完即時狀態收起', pg.locator('#live').is_hidden())
            f = os.path.join(SHOTS, name + '.pdf'); dl.value.save_as(f); d = fitz.open(f)
            for i, q in enumerate(d): q.get_pixmap(dpi=70).save(os.path.join(SHOTS, '%s-%d.png' % (name, i + 1)))
            ok('PDF %s 是 A4、檔名正確' % name, len(d) >= 1 and abs(d[0].rect.width - 595) < 1 and abs(d[0].rect.height - 842) < 1 and dl.value.suggested_filename.startswith('踏石聯想-') and '踏石聯想' in (d.metadata.get('title') or ''), d.metadata)
            return len(d)
        n50 = pdf('pdf50'); ok('50 輪 PDF 有多頁', n50 >= 2, n50)
        with pg.expect_download() as dl: pg.click('[data-act=md]')
        ok('下載 Markdown', dl.value.suggested_filename.endswith('.md'))
        pg.evaluate('scrollTo(0,0)'); pg.screenshot(path=os.path.join(SHOTS, 'done.png'), full_page=True)
        v = ctx.new_page(); v.on('pageerror', lambda e: errs.append(str(e))); v.goto(url); v.wait_for_timeout(500)
        ok('分享頁內容相同', v.inner_text('.keys') == T('.keys') and v.locator('[data-post]').count() == 0)
        v.click('[data-act=leave]'); ok('關閉分享回到自己的進度', '#s=' not in v.url and v.locator('.keys').count() == 1); v.close()
        head = S('game.steps.slice(0,20).map(s=>s.w)'); pg.click('[data-post="2"]'); pg.click('[data-act=rewindYes]')
        ok('退回第 3 段', S('game.steps.map(s=>s.w)') == head and pg.locator('[data-dir]').count() == 8 and pg.locator('.keys').count() == 0)
        pg.click('[data-act=quit]'); pg.click('[data-act=quitYes]')
        ok('走過的路有 1 筆', S('log.length') == 1)
        # 一次性＋再走 10 輪＋詞庫外的詞
        pg.click('[data-v=once]'); pg.click('[data-set=rounds][data-v="10"]'); pg.fill('#start', 'qwerty'); pg.click('[data-act=go]')
        ok('詞庫外的詞請選類別', pg.locator('[data-cat]').count() == 6)
        pg.click('[data-cat=T]'); pg.wait_for_timeout(100); pg.click('[data-dir=P]'); pg.click('[data-act=skip]')
        ok('10 輪一次方向走完', S('game.steps.length') == 10 and S('game.dirs.length') == 1)
        pg.click('[data-act=more]'); pg.click('[data-act=skip]'); ok('再走 10 輪沿用方向', S('game.steps.length') == 20 and S('game.dirs.length') == 1 and S('log.length') == 2 or S('log.length') == 3, S('log.length'))
        # 貼上
        pg.click('[data-act=quit]'); pg.click('[data-set=src][data-v=paste]'); pg.fill('#start', '<b>長照</b>'); pg.click('[data-act=go]')
        ok('起點不會變成標籤', pg.locator('#river b').count() == 0)
        pg.click('[data-act=copyChain]'); pg.wait_for_timeout(200); ok('提示詞', '連續聯想 1 個詞' in clip())
        pg.fill('#pasteBox', '抱歉'); pg.click('[data-act=pasteChain]'); ok('貼錯不會前進', S('game.steps.length') == 0)
        pg.fill('#pasteBox', '好的！{"chain":[{"w":"散步路線","why":"<img src=x onerror=alert(1)>"}]}'); pg.click('[data-act=pasteChain]')
        ok('貼上成功且跳脫', S('game.steps.length') == 1 and pg.locator('#dock img, #trail img').count() == 0)
        pg.fill('#cdir', '社區共餐'); pg.press('#cdir', 'Enter'); pg.click('[data-act=copyChain]'); pg.wait_for_timeout(200); ok('自訂方向進提示詞', '社區共餐' in clip())
        pg.click('[data-act=useLex]'); pg.click('[data-act=skip]'); ok('中途改用詞庫走完', S('game.steps.length') == 10)
        # AI（假回應，不連外）
        pg.click('[data-act=quit]'); pg.click('[data-set=src][data-v=ai]'); pg.fill('#start', '長照'); pg.click('[data-act=go]'); ok('沒金鑰擋下', S('game') is None)
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=ai][open]').count() == 0: pg.click('#modalBox details[data-sec=ai] > summary')
        ok('AI 設定有 7 家', pg.locator('#aiProv option').count() == 7)
        pg.fill('#aiKey', 'sample-value-123'); ok('金鑰只存本機', 'sample-value-123' in (pg.evaluate("localStorage.getItem('ssa.ai')") or '') and 'sample-value' not in (pg.evaluate("localStorage.getItem('ssa.state')") or ''))
        pg.click('#modalBox [data-act=close]')
        mode = {'m': 'ok', 'n': 0}
        hits = []; QUOTA = 'You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: %s, description: Generate content requests per day limit exceeded on Free Tier. Please retry in 6h11m12.735324915s.'
        def fake(route):
            mode['n'] += 1; import re as _re
            if mode['m'] == 'ok' and mode['n'] == 1: time.sleep(1.5)
            pr = json.loads(route.request.post_data)['contents'][0]['parts'][0]['text']
            if mode['m'] == 'http': return route.fulfill(status=400, content_type='application/json', body='{"error":{"message":"bad key"}}')
            mdl = _re.search(r'models/([^:]+):', route.request.url).group(1); hits.append(mdl)
            if mode['m'] in ('quota', 'allquota') and (mode['m'] == 'allquota' or mdl == 'gemini-3.6-flash'): return route.fulfill(status=429, content_type='application/json', body=json.dumps({'error': {'code': 429, 'status': 'RESOURCE_EXHAUSTED', 'message': QUOTA % mdl}}))
            if mode['m'] == 'bad': t = '我不確定'
            elif '新點子' in pr: t = json.dumps({'ideas': [{'title': '甲案', 'text': 'AI 內容'}], 'questions': ['問一']})
            else:
                k = int(_re.search(r'連續聯想 (\d+) 個詞', pr).group(1)); k = min(k, 3) if mode['m'] == 'few' else k
                t = json.dumps({'chain': [{'w': '詞%d之%d' % (mode['n'], i), 'why': '理由'} for i in range(k)]})
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'candidates': [{'content': {'parts': [{'text': t}]}}]}))
        ctx.route('https://generativelanguage.googleapis.com/**', fake)
        pg.click('[data-set=rounds][data-v="20"]'); pg.evaluate("()=>{window._lv=[];new MutationObserver(()=>_lv.push(document.querySelector('#live').innerText)).observe(document.querySelector('#live'),{childList:true,subtree:true,characterData:true})}")
        pg.click('[data-act=go]'); pg.wait_for_selector('[data-dir]')
        lv = ' '.join(pg.evaluate('_lv')); ok('AI 思考時顯示第幾輪與秒數', 'AI 正在想第 1 輪' in lv and '已 1 秒' in lv, lv)
        ok('AI 第 1 輪', S('game.steps[0].src') == 'ai')
        mode['m'] = 'http'; pg.click('[data-dir=O]'); pg.wait_for_selector('.err'); ok('AI 錯誤時收起即時狀態', pg.locator('#live').is_hidden()); ok('AI 錯誤有說明', '拒絕了這次請求' in T('.err') and 'bad key' in pg.text_content('.errbox details') and S('game.steps.length') == 1)
        mode['m'] = 'bad'; pg.click('[data-act=walk]'); pg.wait_for_timeout(400); ok('AI 格式錯', '看不出' in T('.err'))
        mode['m'] = 'few'; pg.click('[data-act=walk]'); pg.wait_for_timeout(400); pg.click('[data-act=skip]'); pg.wait_for_function('_tool.S.game.steps.length>=11')
        ok('AI 數量不夠由詞庫補', S("game.steps.slice(1,11).filter(s=>s.src==='lex').length") == 4 and '詞庫補' in T('#trail'))
        # 錯誤分類與備援順序
        C = lambda st, tx, p='gemini', m='gemini-3.6-flash': pg.evaluate('a=>TOOL_AI.classify(...a)', [st, tx, p, m])
        q = C(429, QUOTA % 'gemini-3.6-flash'); ok('每日額度說明', q['kind'] == 'day' and q['next'] and '每天 20 次' in q['why'] and '免費額度今天用完' in q['why'] and abs(q['until'] / 1000 - time.time() - 22273) < 5, q)
        for st, tx, p, kind, nxt in [(429, 'Quota exceeded, limit: 0, per day free_tier', 'gemini', 'nofree', True), (429, 'per minute. Please retry in 31.5s', 'gemini', 'minute', True), (429, 'You exceeded your current quota, please check your plan and billing details. insufficient_quota', 'openai', 'billing', False), (429, 'x credit_balance_exhausted', 'openai', 'billing', False), (429, 'Rate limit reached rate_limit_exceeded', 'openai', 'minute', True), (400, 'Your credit balance is too low', 'claude', 'billing', False), (402, 'Insufficient Balance', 'deepseek', 'billing', False), (400, 'API key not valid. Please pass a valid API key.', 'gemini', 'key', False), (401, 'x', 'claude', 'key', False), (400, 'User location is not supported for the API use.', 'gemini', 'region', False), (404, 'models/x is not found', 'gemini', 'model', True), (503, 'overloaded', 'gemini', 'busy', True), (529, 'Overloaded', 'claude', 'busy', True)]:
            q = C(st, tx, p, 'm'); ok('分類 %s %s' % (st, kind), q['kind'] == kind and q['next'] == nxt, q)
        cand = lambda o: pg.evaluate('c=>TOOL_AI.candidates(c)', o)
        ok('Gemini 備援含同家其他模型、舊名共用額度', cand({'provider': 'gemini', 'modelCustom': 'gemini-3.5-flash'}) == cand({'provider': 'gemini', 'model': 'gemini-3.6-flash'}) and len(cand({'provider': 'gemini'})) == 6)
        ok('其他家只往便宜的換', cand({'provider': 'openai', 'model': 'gpt-6.1-terra'}) == ['gpt-6.1-terra', 'gpt-6-luna'] and cand({'provider': 'claude', 'model': 'claude-haiku-5-5'}) == ['claude-haiku-5-5'] and len(cand({'provider': 'gemini', 'noBackup': True})) == 1)
        # 額度用完自動換模型
        pg.click('[data-act=pause]') if pg.locator('[data-act=pause]').count() else None
        R = "()=>TOOL_AI.callLLM('連續聯想 1 個詞',null,true).then(()=>'ok',e=>TOOL_AI.errHTML(e))"
        mode['m'] = 'quota'; hits.clear(); r = pg.evaluate(R); ok('額度用完自動換同家模型', r == 'ok' and hits == ['gemini-3.6-flash', 'gemini-3.8-flash'] and '改用「Gemini 3.8 Flash」' in pg.evaluate('TOOL_AI.note()'), hits)
        hits.clear(); pg.evaluate(R); ok('額度恢復前不再重試用完的模型', hits == ['gemini-3.8-flash'], hits)
        pg.click('[data-act=settings]'); ok('AI 設定列出備援順序與暫停時間', '順序：Gemini 3.6 Flash（暫停到' in T('#aiChain'), pg.text_content('#aiChain')); pg.screenshot(path=os.path.join(SHOTS, 'aiset.png'))
        pg.uncheck('#aiBackup'); ok('可以關掉備援', T('#aiChain').startswith('只用：')); pg.check('#aiBackup'); pg.click('#modalBox [data-act=close]')
        mode['m'] = 'ok'; pg.click('[data-act=walk]'); pg.wait_for_selector('#aiNote'); ok('操作列寫出備援模型', 'Gemini 3.8 Flash' in T('#aiNote')); pg.screenshot(path=os.path.join(SHOTS, 'ainote.png'))
        pg.evaluate("localStorage.setItem('ssa.aiRest','{}')"); mode['m'] = 'allquota'; hits.clear(); r = pg.evaluate(R); ok('全部用完時說明試過哪些', len(hits) == 6 and '也試過備援模型' in r and '怎麼辦' in r, r)
        pg.evaluate("h=>{const d=document.createElement('div');d.id='tmpErr';d.className='card';d.innerHTML=h;document.querySelector('#panel-main').prepend(d)}", r); pg.locator('#tmpErr').screenshot(path=os.path.join(SHOTS, 'aierr.png')); pg.evaluate("()=>{tmpErr.remove();localStorage.setItem('ssa.aiRest','{}')}")
        mode['m'] = 'ok'; pg.wait_for_function('_tool.S.game.steps.length>=12'); pg.click('[data-act=skip]'); pg.wait_for_selector('.keys'); ok('AI 走完 20 輪', S('game.steps.length') == 20)
        pg.click('[data-act=aiIdea]'); pg.wait_for_function("document.querySelector('#end').innerText.includes('甲案')"); ok('AI 點子', '由 AI 撰寫' in T('#end'))
        pg.click('.tabs [data-tab=log]'); c = pg.locator('.logi').count(); pg.click('[data-del="0"]'); ok('刪除紀錄', pg.locator('.logi').count() == c - 1)
        pg.locator('[data-log]').last.click(); ok('打開紀錄', S('game.start') == '咖啡' and pg.locator('.keys').count() == 1)
        # 清除與長路線 PDF
        L = S('log.length'); pg.click('.bar [data-act=clear]'); pg.click('#modalBox [data-act=close]'); ok('取消清除不動內容', S('game.start') == '咖啡')
        pg.click('.bar [data-act=clear]'); pg.click('[data-act=clearYes]')
        ok('清除後回到出發畫面、設定與紀錄還在', S('game') is None and pg.input_value('#start') == '' and S('log.length') == L and S('form.rounds') == 20)
        pg.click('[data-set=src][data-v=lex]'); pg.click('[data-v=multi]'); pg.click('[data-set=every][data-v="5"]'); pg.click('[data-set=rounds][data-v="100"]'); pg.fill('#start', '茶'); pg.click('[data-act=go]'); pg.wait_for_timeout(200)
        for i in range(3): pg.click('[data-dir]:nth-child(%d)' % (i + 1)); pg.click('[data-act=skip]')
        pdf('pdfpart')
        for i in range(17): pg.click('[data-dir]:nth-child(%d)' % (i % 8 + 1)); pg.click('[data-act=skip]')
        ok('100 輪走完', S('game.steps.length') == 100); pdf('pdf100')
        pg.click('.tabs [data-tab=log]'); pg.click('[data-act=clearLog]'); pg.click('[data-act=clearLogYes]'); ok('清除全部紀錄', S('log.length') == 0 and S('game') is not None); pg.click('.tabs [data-tab=main]')
        # 備份還原
        def data_sec():
            pg.click('.bar [data-act=settings]')
            if pg.locator('#modalBox details[data-sec=data][open]').count() == 0: pg.click('#modalBox details[data-sec=data] > summary')
        data_sec()
        with pg.expect_download() as dl: pg.click('[data-act=backup]')
        path = os.path.join(SHOTS, 'backup.json'); dl.value.save_as(path); before = S('game')
        ok('備份不含金鑰', 'sample-value' not in open(path, encoding='utf-8').read())
        pg.click('[data-act=wipe]'); pg.click('[data-act=wipeYes]'); ok('清除', S('game') is None and S('log.length') == 0)
        data_sec(); pg.set_input_files('#restoreFile', path); pg.wait_for_timeout(300); ok('還原', S('game') == before)

        # ---------- PWA、手冊、列印 ----------
        pg.wait_for_timeout(800)
        ok('service worker 已註冊', pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)"))
        mf = json.loads(urllib.request.urlopen(BASE + 'manifest.json').read().decode('utf-8'))
        ok('manifest 圖示', len(mf.get('icons', [])) == 3 and all(os.path.exists(os.path.join(ROOT, i['src'])) for i in mf['icons']))
        sw = open(os.path.join(ROOT, 'service-worker.js'), encoding='utf-8').read()
        ok('SW 只刪自己前綴的快取', "k.indexOf(CACHE_NAME.replace(" in sw)
        pg.emulate_media(media='print')
        ok('列印有浮水印', pg.evaluate("getComputedStyle(document.getElementById('pdfWatermark')).display") == 'flex')
        ok('列印只有結果與過程', pg.locator('#river').is_hidden() and pg.locator('#dock').is_hidden() and pg.locator('.keys').is_visible() and pg.locator('#trail').is_visible())
        pg.pdf(path=os.path.join(SHOTS, 'print.pdf'), prefer_css_page_size=True)
        pg.emulate_media(media='screen')
        mp = ctx.new_page(); mp.goto(BASE + 'manual.html')
        ok('手冊有完整版創作者資料', mp.locator('#creator .mk-creator').count() == 1 and len(mp.inner_text('#creator')) > 400)
        ok('手冊有手冊計數器', mp.locator('img[src*="m255525.steppingstoneassociation.manual"]').count() == 1)
        mp.close()

        # ---------- 手機寬度 ----------
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(200)
        ok('390px 不橫向捲動', pg.evaluate("document.documentElement.scrollWidth <= 391"))
        ok('手機河道 3 欄', pg.locator('#river svg').evaluate('e=>e.viewBox.baseVal.width') < 400)
        pg.screenshot(path=os.path.join(SHOTS, 'mobile.png'), full_page=True)
        pg.set_viewport_size({'width': 1280, 'height': 900}); pg.screenshot(path=os.path.join(SHOTS, 'desktop.png'), full_page=True)
        ok('全程沒有 JS 錯誤', not errs, errs)
        b.close()
finally:
    srv.terminate()

print('\n' + ('全部通過' if not fails else '失敗 %d 項：%s' % (len(fails), '、'.join(fails))))
sys.exit(1 if fails else 0)
