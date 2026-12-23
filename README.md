# 将棋ヒント学習アプリ ｜ 解析の技術検証

平手から▲７六歩 △３四歩と進んだ先手番を解析する。CLI と HTTP で同じ JSON を返す。盤面で候補手を選ぶと移動元・移動先と読み筋を確認できる。自由入力・文章解説は次の段階で追加する。[実行例](example.json) と [設計・開発計画](PLAN.md) を参照。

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

## 結果の読み方

- GET /api/analysis は入力不要。sfen が対象局面、bestmove がエンジンの推奨手。失敗時は HTTP 503。
- candidates は rank 順。move は USI 形式の初手。例として 2g2f は２七から２六への移動。pv は初手を含む読み筋で、notation は対応する日本語表記。相手の応手は予想の一例。
- score は解析開始時の手番視点。cp の正値は今回は先手寄り。勝率には換算しない。mate は別単位で、手数不明なら符号だけの場合もある。
- depth は探索深さ。読み筋の長さとは異なる。深さ8の短い探索なので順位や小さな点差を断定的に扱わない。

## 実装の確認箇所

- src/engine.ts が子プロセスに usi → usiok → オプション設定 → isready → readyok → usinewgame → position sfen → go depth 8 の順で指示し、bestmove まで収集する。定跡を無効化し、1スレッド、ハッシュ32 MiB、15秒で打ち切る。
- src/analysis.ts が指定深さの各順位の最新の確定値を選び、上限・下限のみの行を除外。候補不足、初手重複、推奨手の不一致、違法な読み筋はエラーとする。合法手が3手未満の局面や終局は未対応。
- src/app.ts は同時に届いた固定局面のリクエストで1回の解析を共有する。結果の永続保存はしない。
- [やねうら王](https://github.com/yaneurao/YaneuraOu) の [第三者による WASM パッケージ](https://www.npmjs.com/package/@mizarjp/yaneuraou.k-p) を利用。NNUE K-P、水匠Petite 2021-11 内蔵。GPLv3 表記あり。配布前に本体・評価関数の条件とソース提供方法を確認する。
