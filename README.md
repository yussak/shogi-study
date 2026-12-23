# 将棋ヒント学習アプリ ｜ 検討モード

ぴよ将棋の「棋譜をクリップボードにコピー」で KIF 形式を選び、「棋譜を貼り付け」から全文を読み込む。中断時は最終着手、投了時は開始局面を開く。KIF にはコピー時に表示していた手数がないので、盤下の手数選択で移動できる。手番側を手前に表示し、候補を選ぶと移動先と読み筋が切り替わる。

画面の例題は▲７六歩 △８四歩 ▲２六歩。CLI と GET /api/analysis は引き続き▲７六歩 △３四歩を解析する。[実行例](example.json) と [設計](PLAN.md) を参照。

## 指し手を試す

1. 棋譜の手数を選び、候補をタップして矢印と読み筋を確認する。
2. 「指す」を押すか、盤上の駒や持ち駒を選び、強調された移動先をタップする。成りが任意なら「成る」「成らず」を選ぶ。
3. 検討中は盤の向きを保ち、相手の候補を自動で解析する。応手も自分で選べる。
4. 「一手戻る」で直前の手を取り消す。「検討開始に戻る」で検討手順を消し、本譜の元の局面から別の候補を試せる。

検討手順は最大256手。別の棋譜を読み込むかページを更新すると消える。自動対局や履歴の保存は行わない。

## 手元で試す

Node.js 24 と npm を用意し、プロジェクトのルートで実行する。Node の TypeScript 型除去を使う。初回の依存取得後はオフラインで解析でき、API キーは不要。

```sh
npm ci
npm run --silent analyze
npm run check
npm test
npm start
```

最後のコマンドでサーバーが起動する。[将棋盤](http://127.0.0.1:3000/) をブラウザで開く。JSON を取得する場合は別のターミナルから以下を実行する。終了は Ctrl+C。

```sh
curl -fsS http://127.0.0.1:3000/api/analysis
```

## ブラウザテスト

`npx playwright install chromium` の後に `npm run e2e` を実行する。既存の Chromium を使う場合は環境変数 `CHROMIUM_PATH` で実行ファイルを指定する。テスト用サーバーはポート3123で自動起動する。

## Docker だけで試す

Docker BuildKit 対応環境で以下を実行する。ホストでの npm ci は不要。

```sh
docker build -t shogi-hint .
docker run --rm shogi-hint node src/cli.ts
docker run --rm -p 127.0.0.1:3000:3000 shogi-hint
```

API の確認方法は上と同じ。TLS プロキシがある環境では、信頼済み CA バンドルをビルド時に渡せる。以下は Linux での例。

```sh
docker build --secret id=ca,src=/etc/ssl/certs/ca-certificates.crt -t shogi-hint .
```

## 棋譜の扱い

POST /api/kif に JSON で `{"kif":"棋譜本文"}` を送ると本譜の各局面が返る。`ply` を加えると指定手数までを解析する（0 は開始局面）。ブラウザは対局者名やコメントなどを除いて同一サーバーに送信する。分岐なしの本譜、終局行込み512手以内、256 KiB まで。局面図と持ち駒に対応。

`variation` に指定手数からの検討手順を USI 形式の配列で渡せる。`positionOnly: true` の場合はエンジンを起動せず、検討後の SFEN・手順表記・合法手を返す。

解説は盤上の利きの変化、駒取り、王手、序盤の形などに基づく定型文で、外部 LLM は使用しない。

## 結果の読み方

- GET /api/analysis は入力不要。sfen が対象局面、bestmove がエンジンの推奨手。失敗時は HTTP 503。
- candidates は rank 順。move は USI 形式の初手。例として 2g2f は２七から２六への移動。pv は初手を含む読み筋で、notation は対応する日本語表記。相手の応手は予想の一例。
- score は解析開始時の手番視点。cp の正値は手番側に有利。勝率には換算しない。mate は別単位で、手数不明なら符号だけの場合もある。
- depth は探索深さ。読み筋の長さとは異なる。深さ8の短い探索なので順位や小さな点差を断定的に扱わない。

## 実装の確認箇所

- src/engine.ts が子プロセスに usi → usiok → オプション設定 → isready → readyok → usinewgame → position sfen → go depth 8 の順で指示し、bestmove まで収集する。定跡を無効化し、1スレッド、ハッシュ32 MiB、15秒で打ち切る。
- src/analysis.ts が指定深さの各順位の最新の確定値を選び、上限・下限のみの行を除外。候補不足、初手重複、推奨手の不一致、違法な読み筋はエラーとする。合法手が少ない場合は候補数を減らす。
- src/app.ts は同時解析を1件に制限する。結果の永続保存はしない。
- [やねうら王](https://github.com/yaneurao/YaneuraOu) の [第三者による WASM パッケージ](https://www.npmjs.com/package/@mizarjp/yaneuraou.k-p) を利用。NNUE K-P、水匠Petite 2021-11 内蔵。GPLv3 表記あり。配布前に本体・評価関数の条件とソース提供方法を確認する。
