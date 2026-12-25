// 変更の記録の一覧（version.json を読んで開く）。ほかのファイルに頼らずに動く。
// 使い方: <script src="version-history.js?v=X.Y"></script> を読み込み、
//   VersionHistory.attach(版を表示している要素, 'version.json');
// version.json の形: { "version": "1.2", "history": [{ "version", "date", "changes": [...] }] }（新しいものが先頭）
//   changes の項目は文字列。「〜を追加」「〜に変更」「〜を修正」で終わると、その種類の札が付く。
//   終わり方で決まらない項目は { "type": "追加" | "変更" | "修正" | "ほか", "text": "..." } と書く。書かなければ「ほか」の札が付く。
// 一覧は日付ごとにまとめ、同じ日の同じ文の項目は 1 回だけ出し、「軽微な修正」「バグ修正」だけの版は 1 行にまとめる。上のボタンで種類を絞り込める。
(function () {
    'use strict';
    const STYLE = `
.vh-dialog { margin: auto; width: min(92vw, 440px); height: min(80vh, 640px); padding: 0; border: 1px solid var(--line, rgba(255,255,255,.15)); border-radius: 16px;
  background: var(--panel, #1e1f2b); color: var(--text, #f2f2f6); box-shadow: 0 10px 40px rgba(0,0,0,.45); font-family: inherit; }
.vh-dialog[open] { display: flex; flex-direction: column; }
.vh-dialog::backdrop { background: rgba(0,0,0,.55); }
.vh-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 10px 10px 18px; border-bottom: 1px solid var(--line, rgba(255,255,255,.1)); }
.vh-head h2 { margin: 0; font-size: 16px; }
.vh-close { width: 36px; height: 36px; display: grid; place-items: center; border: none; border-radius: 8px; background: none; color: inherit; cursor: pointer; }
.vh-close:hover { background: var(--surface, rgba(255,255,255,.1)); }
.vh-tabs { display: flex; gap: 6px; padding: 10px 18px 2px; }
.vh-tab { font: inherit; font-size: 12px; padding: 5px 12px; border: none; border-radius: 99px; background: rgba(127,127,127,.18); color: inherit; cursor: pointer; }
.vh-tab[aria-pressed="true"] { background: #4a5af0; color: #fff; }
.vh-body { flex: 1; min-height: 0; padding: 0 18px 18px; overflow-y: auto; }
.vh-day { margin: 16px 0 0; padding-bottom: 3px; border-bottom: 1px solid var(--line, rgba(255,255,255,.12)); font-size: 13px; font-weight: 700; }
.vh-day span { font-weight: 400; font-size: 12px; opacity: .65; margin-left: 8px; }
.vh-body ul { margin: 6px 0 0; padding: 0; list-style: none; font-size: 13px; line-height: 1.6; }
.vh-body li { display: flex; gap: 6px; align-items: baseline; margin: 2px 0; }
.vh-tag { flex: none; font-size: 11px; line-height: 18px; padding: 0 6px; border-radius: 4px; color: #fff; }
.vh-t-add { background: #2e7d4f; }
.vh-t-chg { background: #3d5fa8; }
.vh-t-fix { background: #8a5a2b; }
.vh-t-etc { background: #6b6b78; }
.vh-minor { margin: 6px 0 0; font-size: 12px; opacity: .6; }
.vh-empty { margin: 24px 0; text-align: center; opacity: .6; font-size: 13px; }
.vh-link { cursor: pointer; }
.vh-link:hover { text-decoration: underline; }`;
    const KINDS = [['all', 'すべて'], ['追加', '追加'], ['変更', '変更'], ['修正', '修正'], ['ほか', 'ほか']];
    const TAG_CLASS = { '追加': 'vh-t-add', '変更': 'vh-t-chg', '修正': 'vh-t-fix', 'ほか': 'vh-t-etc' };
    const MINOR = /^(軽微な修正|バグ修正)$/;
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let dialog = null;
    let history = [];
    let filter = 'all';

    const textOf = (c) => (c && typeof c === 'object' ? c.text : String(c));
    function kindOf(c) {
        if (c && typeof c === 'object' && TAG_CLASS[c.type]) return c.type;
        const t = textOf(c);
        if (/追加$/.test(t)) return '追加';
        if (/変更$/.test(t)) return '変更';
        if (/修正$/.test(t)) return '修正';
        return 'ほか';
    }
    const isMinor = (h) => h.changes.length > 0 && h.changes.every((c) => MINOR.test(textOf(c)));

    function dayLabel(date) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
        if (!m) return date || '';
        const md = `${Number(m[2])}月${Number(m[3])}日`;
        return Number(m[1]) === new Date().getFullYear() ? md : `${m[1]}年${md}`;
    }

    // 新しい順の記録を、日付ごとのまとまりにする
    function groupByDay(list) {
        const days = [];
        for (const h of list) {
            const last = days[days.length - 1];
            if (last && last.date === h.date) last.versions.push(h);
            else days.push({ date: h.date, versions: [h] });
        }
        return days;
    }

    function minorLine(vs) {
        const texts = new Set(vs.flatMap((h) => h.changes.map(textOf)));
        const label = texts.size > 1 ? '軽微な修正・バグ修正' : [...texts][0];
        const names = vs.length <= 3 ? vs.map((h) => `v${h.version}`).reverse().join('・') : `${vs.length}回`;
        return `<p class="vh-minor">${esc(names)}　${esc(label)}</p>`;
    }

    function item(c) {
        const k = kindOf(c);
        return `<li><span class="vh-tag ${TAG_CLASS[k]}">${k}</span><span>${esc(textOf(c))}</span></li>`;
    }

    function render() {
        const body = dialog.querySelector('.vh-body');
        dialog.querySelectorAll('.vh-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === filter)));
        let html = '';
        for (const day of groupByDay(history)) {
            const minor = day.versions.filter(isMinor);
            // 同じ日に同じ文の項目が何度あっても、1回だけ出す（新しい版の分を残す）
            const seen = new Set();
            const items = day.versions.filter((h) => !isMinor(h)).flatMap((h) => h.changes)
                .filter((c) => { const t = textOf(c); if (seen.has(t)) return false; seen.add(t); return true; })
                .filter((c) => filter === 'all' || kindOf(c) === filter);
            const showMinor = filter === 'all' && minor.length > 0;
            if (!items.length && !showMinor) continue;
            const vs = day.versions;
            const range = vs.length > 1 ? `v${vs[vs.length - 1].version} – v${vs[0].version}` : `v${vs[0].version}`;
            html += `<h3 class="vh-day">${esc(range)}<span>${esc(dayLabel(day.date))}</span></h3>`;
            if (items.length) html += `<ul>${items.map(item).join('')}</ul>`;
            if (showMinor) html += minorLine(minor);
        }
        body.innerHTML = html || '<p class="vh-empty">この種類の変更はありません</p>';
        body.scrollTop = 0;
    }

    // 見た目の指定は最初に一度だけ入れる（attach の時点で入れないと、開く前は押せる見た目にならない）
    let styled = false;
    function ensureStyle() {
        if (styled) return;
        styled = true;
        const st = document.createElement('style');
        st.textContent = STYLE;
        document.head.appendChild(st);
    }

    function build() {
        ensureStyle();
        dialog = document.createElement('dialog');
        dialog.className = 'vh-dialog';
        dialog.innerHTML = '<div class="vh-head"><h2>変更の記録</h2><button type="button" class="vh-close" aria-label="閉じる">'
            + '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
            + '</button></div><div class="vh-tabs" role="group" aria-label="種類で絞り込む">'
            + KINDS.map(([k, label]) => `<button type="button" class="vh-tab" data-kind="${k}" aria-pressed="false">${label}</button>`).join('')
            + '</div><div class="vh-body"></div>';
        document.body.appendChild(dialog);
        dialog.querySelector('.vh-close').addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
        dialog.querySelectorAll('.vh-tab').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.kind; render(); }));
    }

    async function open(url) {
        if (!dialog) build();
        const body = dialog.querySelector('.vh-body');
        body.textContent = '読み込み中…';
        filter = 'all';
        if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
        try {
            const res = await fetch(url, { cache: 'no-cache' });
            const data = await res.json();
            history = Array.isArray(data.history) ? data.history : [];
            render();
        } catch (_) {
            body.textContent = '変更の記録を読み込めませんでした。';
        }
    }

    function attach(el, url) {
        if (!el) return;
        ensureStyle();
        el.classList.add('vh-link');
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', '変更の記録を見る');
        el.addEventListener('click', () => open(url));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(url); } });
    }

    window.VersionHistory = { open, attach };
})();
