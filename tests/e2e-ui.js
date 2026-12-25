// 画面の共通の決まり（通知がダイアログより手前に出る・日本語の改行・変更の記録の一覧・明るさ）
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    fs.readFile(path.join(ROOT, p), (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
        res.end(data);
    });
});

(async () => {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = `http://localhost:${server.address().port}/`;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
    const errors = [];
    const check = (label, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + label); if (!cond) errors.push(label); };

    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
    const page = await ctx.newPage();
    const outside = [];
    page.on('request', r => { if (!r.url().startsWith(url)) outside.push(r.url()); });
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(url);
    await page.waitForSelector('.ingredient-tag');

    // 字体はアプリの中のものを使う
    await page.evaluate(() => document.fonts.ready);
    const font = await page.evaluate(() => document.fonts.check('700 16px "Zen Maru Gothic"', '献立'));
    check('字体をアプリの中から読み込む', font);
    check(`外のサイトに取りに行かない: ${outside.join(', ') || 'なし'}`, outside.length === 0);

    // ホーム画面から開いたときの合図で、字体を全部保存する
    const fontCount = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        reg.active.postMessage({ type: 'cache-fonts' });
        for (let i = 0; i < 100; i++) {
            const keys = await (await caches.open('menu-planner-fonts-v1')).keys();
            if (keys.length >= 244) return keys.length;
            await new Promise(r => setTimeout(r, 200));
        }
        return (await (await caches.open('menu-planner-fonts-v1')).keys()).length;
    });
    check(`字体を全部オフライン用に保存: ${fontCount} 個`, fontCount === 244);

    // 日本語の改行
    const wb = await page.evaluate(() => { const s = getComputedStyle(document.body); return { wb: s.wordBreak, lb: s.lineBreak }; });
    check(`日本語を文節で折り返す: ${wb.wb} / ${wb.lb}`, wb.wb === 'auto-phrase' && wb.lb === 'strict');

    // 設定を開いたまま通知を出しても、ダイアログより手前に出る
    await page.click('#open-settings');
    await page.evaluate(() => showToast('バックアップファイルを書き出しました'));
    await page.waitForTimeout(350);
    const toast = await page.evaluate(() => ({ open: document.getElementById('toast').matches(':popover-open'), op: getComputedStyle(document.getElementById('toast')).opacity }));
    check('設定を開いたまま出した通知が手前の層に出る', toast.open && toast.op === '1');
    const tr = await page.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { cx: r.left + r.width / 2, b: innerHeight - r.bottom, w: innerWidth }; });
    check(`通知が画面の下の真ん中に出る: 中心 ${Math.round(tr.cx)} / 下から ${Math.round(tr.b)}`, Math.abs(tr.cx - tr.w / 2) < 2 && tr.b > 0 && tr.b < 120);
    await page.screenshot({ path: path.join(OUT, 'ui-1-toast-over-dialog.png') });
    await page.waitForTimeout(2700);
    check('通知は時間がたつと消える', !(await page.evaluate(() => document.getElementById('toast').matches(':popover-open'))));
    await page.click('#settings-close');

    // 変更の記録の一覧（ライトとダーク）
    for (const theme of ['light', 'dark']) {
        await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
        await page.click('#app-version');
        await page.waitForSelector('.vh-dialog .vh-day');
        const c = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.vh-dialog')); return { bg: s.backgroundColor, fg: s.color }; });
        const body = await page.evaluate(() => getComputedStyle(document.body).color);
        check(`変更の記録の一覧がアプリの色に合う (${theme}): ${c.bg}`, c.fg === body);
        await page.screenshot({ path: path.join(OUT, `ui-2-history-${theme}.png`) });
        await page.click('.vh-dialog .vh-close');
    }

    // 狭い画面の下の欄
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, 'ui-3-footer-320.png') });
    const pos = await page.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { cx: r.left + r.width / 2, w: innerWidth }; });
    await page.evaluate(() => showToast('「おろしポン酢の鶏の唐揚げ」はもう出しません。記録タブで戻せます'));
    await page.waitForTimeout(350);
    const t = await page.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { l: r.left, r: r.right, cx: r.left + r.width / 2, w: innerWidth }; });
    check(`狭い画面でも通知が真ん中で画面に収まる: ${Math.round(t.l)}〜${Math.round(t.r)}`, t.l >= 0 && t.r <= t.w && Math.abs(t.cx - t.w / 2) < 2);
    await page.screenshot({ path: path.join(OUT, 'ui-4-toast-320.png') });

    check(`エラーなし ${errors.filter(e => e.startsWith('page') || e.startsWith('console')).join(' / ')}`, !errors.some(e => e.startsWith('page') || e.startsWith('console')));
    await browser.close();
    server.close();
    if (errors.length) { console.log('\nERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
})();
