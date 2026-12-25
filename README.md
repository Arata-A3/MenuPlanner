# 今日の献立

冷蔵庫の材料、ルーレット、気分の質問、最近の食事と栄養バランスから、今日の献立を決めるアプリ。

https://arata-a3.github.io/MenuPlanner/

ブラウザだけで動き、データはその端末のブラウザに保存する。ホーム画面に追加すると、オフラインでも使える。

## ファイル

| ファイル | 中身 |
| --- | --- |
| `index.html` / `style.css` / `app.js` | 画面と動き |
| `data.js` / `data-extra.js` | 料理と材料のデータ |
| `meta.js` / `enrich.js` | 料理の分類・条件・栄養の目安 |
| `icons.js` | 画面で使う線画のアイコン（SVG） |
| `version.json` | 版の番号と変更の記録 |
| `version-history.js` | 変更の記録の一覧を出す部品 |
| `sw.js` | オフライン用の保存と更新の受け取り |
| `fonts/` | 字体 Zen Maru Gothic |
| `tools/make_icons.py` | アイコンの書き出し |

## 更新するとき

版の番号は `version.json` の `version` が元。上げるときは次をそろえる（`tests/static.test.js` で確かめる）。

- `version.json` の `version` と `history` の先頭に足す記録
- `app.js` の `APP_VERSION`
- `sw.js` の `VERSION`
- `index.html` と `manifest.webmanifest` の `?v=`

## テスト

```sh
npm ci
npm test
```

Playwright のブラウザを入れていないときは、手元の Chrome を使う。

```sh
CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" npm test
```

GitHub にプッシュすると、GitHub Actions でも同じテストが動く。

## アイコン

元の絵は `icon.png`（512px）。直したら次で書き出す。

```sh
python tools/make_icons.py
```

## 字体

[Zen Maru Gothic](https://fonts.google.com/specimen/Zen+Maru+Gothic) を `fonts/` に入れて使っている。ライセンスは SIL Open Font License 1.1（`fonts/OFL.txt`）。
