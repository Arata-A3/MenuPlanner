// ファイルの中身だけで確かめるテスト（版の番号・変更の記録・アイコン・絵文字・説明文）
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const errors = [];
const check = (label, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + label); if (!cond) errors.push(label); };

const versionJson = JSON.parse(read('version.json'));
const V = versionJson.version;
const html = read('index.html');
const app = read('app.js');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));

// 版の番号が 1 か所にそろっている
check(`version.json は 2 段の版: ${V}`, /^\d+\.\d+$/.test(V));
check('app.js の APP_VERSION が version.json と同じ', app.includes(`const APP_VERSION = '${V}';`));
check('sw.js の VERSION が version.json と同じ', sw.includes(`const VERSION = '${V}';`));
const htmlVs = [...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]);
check(`index.html の ?v= がすべて ${V}（${htmlVs.length} か所）`, htmlVs.length >= 10 && htmlVs.every(x => x === V));
const local = [...html.matchAll(/(?:src|href)="([^"#:]+?\.(?:js|css|png|webmanifest))"/g)].map(m => m[1]);
check(`index.html の読み込みに ?v= の付け忘れがない: ${local.join(', ') || 'なし'}`, local.length === 0);
check('manifest のアイコンに同じ ?v=', manifest.icons.every(i => i.src.endsWith(`?v=${V}`)));

// 変更の記録
const hist = versionJson.history;
check('記録の先頭が今の版', hist[0].version === V);
const num = v => v.split('.').map(Number);
const newerThan = (a, b) => { const [a1, a2] = num(a), [b1, b2] = num(b); return a1 !== b1 ? a1 > b1 : a2 > b2; };
check('記録は新しい順で、番号が重ならない', hist.every((h, i) => i === 0 || newerThan(hist[i - 1].version, h.version)));
const items = hist.flatMap(h => h.changes.map(c => (typeof c === 'object' ? c.text : c)));
const long = items.filter(t => [...t].length > 30);
check(`記録の項目は 30 字まで: ${long.join(' / ') || 'OK'}`, long.length === 0);
const paren = items.filter(t => /[（(]/.test(t));
check(`記録の項目に括弧がない: ${paren.join(' / ') || 'OK'}`, paren.length === 0);

// アイコン（PNG の大きさ）
const pngSize = f => { const b = fs.readFileSync(path.join(ROOT, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
for (const i of manifest.icons) {
    const f = i.src.split('?')[0];
    check(`manifest のアイコン ${f} が ${i.sizes}`, fs.existsSync(path.join(ROOT, f)) && pngSize(f) === i.sizes);
}
check('manifest に maskable のアイコンがある', manifest.icons.some(i => i.purpose === 'maskable'));
check('apple-touch-icon.png が 180px', pngSize('apple-touch-icon.png') === '180x180');

// サービスワーカーが保存するファイルがある
const cached = [...sw.matchAll(/`\.\/([^`$]+)\$\{V\}`/g)].map(m => m[1]);
check(`sw.js の保存の一覧のファイルがある（${cached.length} 個）`, cached.length > 10 && cached.every(f => fs.existsSync(path.join(ROOT, f))));

// 説明文と名前がそろっている
const desc = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1];
check('description が index.html と manifest で同じ', desc && desc === manifest.description);
const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
check(`名前がそろっている: ${title}`, title === manifest.name && title === manifest.short_name && (html.match(/<h1>([^<]+)<\/h1>/) || [])[1] === title);

// 絵文字がない
const files = ['index.html', 'app.js', 'data.js', 'data-extra.js', 'meta.js', 'enrich.js', 'icons.js', 'version-history.js', 'version.json', 'style.css'];
const emoji = files.flatMap(f => read(f).split('\n').map((l, i) => /\p{Extended_Pictographic}/u.test(l) ? `${f}:${i + 1}` : null).filter(Boolean));
check(`絵文字がない: ${emoji.join(', ') || 'OK'}`, emoji.length === 0);

if (errors.length) {
    console.log('\nERRORS:\n' + errors.join('\n'));
    process.exitCode = 1;
}
