# 将棋研究室のアーキテクチャ

[README に戻る](../README.md) · [機能仕様と画面遷移](specification.md) · [例題の画面](images/board.png)

将棋研究室は、ブラウザとローカルの Node.js サーバーで動く。ブラウザは棋譜と検討手順を保持し、サーバーはリクエストごとに局面を復元する。棋譜や解析結果を保存するデータベースは使わない。

## 1. システム構成

```mermaid
flowchart TB
    subgraph Browser["ブラウザ"]
        UI["盤面・棋譜・検討手順"]
        Feedback["形勢表示・着手判定"]
        UI <--> Feedback
    end
    subgraph Server["Node.js 26"]
        API["Hono API"]
        KIF["棋譜の復元・合法手の列挙"]
        Engine["エンジンの起動・通信"]
        Analysis["探索結果の検証・読み筋の表記変換"]
        Hints["着手前後の変化から解説を生成"]
        API --> Game["棋譜読み込み・局面復元"]
        API --> Study["解析の排他制御・結果の組み立て"]
        API --> Compare["手順比較・形勢解説"]
        Compare --> Facts["手順の再現・盤上の変化の抽出"]
        Study --> Notes["盤面解説・候補の傾向"]
        Game --> KIF
        Game --> Notes
        Study --> Engine
        Engine --> Analysis
        Analysis --> Hints
        Game --> Hints
    end
    UI <-->|HTTP / JSON| API
    Engine <-->|USI・標準入出力| AI["子プロセス<br/>やねうら王 WASM + 水匠Petite"]
```

フロントとバックエンドは一つのリポジトリと `package.json` で管理する。両者をつなぐのは HTTP と [共通の型定義](../src/shared/types/contracts.ts) で、互いの実装は直接 import しない。

バックエンドでは `routes` が HTTP 入力を検証し、`services` を呼び出す。サービスは `domain` の将棋ロジックを使い、探索が必要な場合は `infrastructure/engine` に依頼する。CLI も同じ解析サービスを使う。

| 処理 | 実装 |
| --- | --- |
| 画面遷移 | [navigation.ts](../src/frontend/navigation.ts) がホームと各機能の表示を切り替え、URLとブラウザの履歴を管理する。詰め将棋の問題番号は [練習画面](../src/frontend/tsume/main.ts) と共有する。 |
| 画面・操作 | [main.ts](../src/frontend/main.ts) が局面移動と解析を制御し、[board.ts](../src/frontend/components/board.ts) が盤面を描画する。[候補手](../src/frontend/components/candidates.ts) と [形勢](../src/frontend/components/balance.ts) も個別に描画する。 |
| 解析と状態管理 | [解析サービス](../src/frontend/services/analysis.ts) が探索を順番に実行し、[キャッシュ](../src/frontend/state/state.ts) が局面ごとの解析結果と比較用の着手を保持する。 |
| 通信と型 | [api.ts](../src/frontend/services/api.ts) が棋譜と解析のリクエストを送り、サーバーと [contracts.ts](../src/shared/types/contracts.ts) の型を共有する。 |
| 配信 | Vite が [index.html](../src/frontend/index.html) と TypeScript、CSS を `dist/` にビルドし、Hono が配信する。 |
| HTTP | [server.ts](../src/backend/server.ts) がサーバーを起動し、[app.ts](../src/backend/app.ts) が画面を配信して [API ルート](../src/backend/routes/api.ts) を登録する。 |
| 棋譜と局面 | [game.ts](../src/backend/services/game.ts) が棋譜と検討手順から局面を復元し、合法手と盤面解説をまとめる。 |
| 解析制御 | [analysis.ts](../src/backend/services/analysis.ts) が探索を同時に一つに制限し、評価値だけの応答と候補手を含む応答を組み立てる。 |
| 手順比較と形勢解説 | [comparison.ts](../src/backend/services/comparison.ts) が手順を比較し、[outlook.ts](../src/backend/services/outlook.ts) が候補手と読み筋から形勢の根拠をまとめる。 |
| 将棋のルール | [kif.ts](../src/backend/domain/kif.ts) が tsshogi で棋譜を読み、検討手順の合法性を確認する。 |
| 探索と検証 | [engine.ts](../src/backend/infrastructure/engine/engine.ts) がやねうら王を起動する。[analysis.ts](../src/backend/infrastructure/engine/analysis.ts) が候補手を取り出し、tsshogi で読み筋を一手ずつ再生する。 |
| 盤面解説 | [positionNotes.ts](../src/backend/domain/positionNotes.ts) が手数や玉周辺の利きから進行度や問いを生成する。解析後は候補の共通点や評価差も集計する。 |
| 指し手の解説 | [hints.ts](../src/backend/domain/hints.ts) が駒取り、王手、駒の利きの変化などを調べ、該当する説明文を返す。 |

通常起動では同じPC上でサーバーと将棋エンジンが動く。[Docker](../Dockerfile) を使う場合は両方が同じコンテナ内で動く。探索には実行環境のCPUを使い、外部の解析サービスやLLMは呼び出さない。

## 2. 棋譜を貼ってから候補手が出るまで

初回に例題を開いたときの流れを示す。棋譜の読み込み、局面の取得、解析には同じサーバーの `POST /api/kif` を使う。

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant A as Hono API
    participant S as tsshogi
    participant Y as やねうら王
    B->>A: 棋譜を送信
    A->>S: KIF本譜を検証・再生
    A-->>B: 各手の局面と対局結果
    B->>A: 棋譜、手数、検討手順、positionOnly=true
    A->>S: 指定局面の復元と合法手の列挙
    A-->>B: 局面、合法手、盤面解説、直前の手の解説
    B->>B: 盤面と持ち駒を表示
    opt 未解析の局面で操作が300ミリ秒止まり、自動応手がない
        B->>A: 現在の局面、scoreOnly=true
        A->>Y: MultiPV 1で探索
        A-->>B: 評価値または終局情報
        B->>B: 形勢バーを更新
    end
    B->>B: 「候補手を見る」を押す
    B->>A: 棋譜、手数、検討手順
    A->>S: 同じ局面を再構築
    A->>Y: 開始局面と手順を渡して探索
    Y-->>A: 候補別の評価値と読み筋、最善手
    A->>S: 読み筋の合法性を確認
    A-->>B: 最大3候補、各手の解説、候補の傾向
    B->>B: 形勢と候補カードを表示
    opt 着手判定に必要な一手前の解析が未取得
        B->>A: 一手前の局面を解析
        A-->>B: 比較基準となる候補手と評価値
    end
```

局面復元と探索は別のリクエストで行う。ブラウザは局面と解析結果を個別に再利用する。局面が記憶されていれば、手順を戻すときにも棋譜を再送せずに盤面を表示できる。

## 3. APIとデータ構造

### POST /api/kif

`ply` の有無と `positionOnly`、`scoreOnly` の値で処理を分ける。固定局面の動作確認には別の `GET /api/analysis` を使う。

| 操作 | リクエストの主な項目 | レスポンスの主な項目 |
| --- | --- | --- |
| 棋譜を開く | `kif` | `frames`（各局面の `sfen`、表示用の `label`、指し手 `move`）と `result` |
| 局面を表示 | `kif`、`ply`、`variation`、`positionOnly: true` | `sfen`、検討手順の `labels`、選べる手 `legal`、直前の手の説明 `lastReason`、盤面解説 `notes` |
| 形勢の自動更新 | `kif`、`ply`、`variation`、`scoreOnly: true` | `score` または `terminal`。候補手や読み筋は返さない。 |
| 手動解析・着手前の解析 | `kif`、`ply`、`variation`、`otherTurn` | 候補 `candidates`、傾向 `trends`。合法手がない場合は候補が空で、`terminal` が `mate` または `noMoves` になる |

### ブラウザが持つ状態

| データ | 内容と更新のタイミング |
| --- | --- |
| `frames` と `ply` | 本譜の開始局面を0とする配列と選択中の添字。検討中は添字が起点の手数に留まる。 |
| `variation` | 起点から試した手の配列。空なら本譜上にいる。通常はUSI形式で、手番を切り替えて指す手に限り先頭に `!` を付ける。 |
| `current` と `reverse` | 現在の局面を表すSFEN文字列と盤面の向き。SFENは盤上の配置、手番、持ち駒、手数を含む。自分が後手のときは reverse が true になる。自分側の変更でSFENや手順は変化しない。 |
| `latest` と `reviewState` | 表示中の解析結果と比較対象。局面の取得を始めると両方をクリアする。 |
| `positions` | 本譜の手数と検討手順ごとに局面・合法手・盤面解説を最大32件保持する。別の棋譜や例題を開くと破棄し、移動前の遅い応答は保存しない。 |
| `analyses` と `trials` | 解析結果を最大100件、比較履歴を最大256局面分保持する。棋譜や例題の読み込み成功時とページ更新時に消える。 |
| `version` | 局面の取得を始めるたびに増える番号。応答が届いたときに番号が古ければ表示に使わない。 |

### 本譜から一手試したときのリクエスト

例題の本譜は **▲７六歩 △８四歩 ▲２六歩**。ここから△３四歩を試すと、ブラウザは次のJSONを送る。

```json
{
  "kif": "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ８四歩(83)\n3 ２六歩(27)\n4 中断",
  "ply": 3,
  "variation": ["3c3d"],
  "positionOnly": true
}
```

ブラウザはKIFの先手・後手欄で「プレイヤー」（レーティング付きの「プレイヤー(R939)」「プレイヤー（R939）」も含む）が一方だけに指定されていれば自分側と判定し、対局者名やコメントなどを取り除いて `kif` を送る。`3c3d` は３三から３四への移動を表す。サーバーは本譜の3手目までを復元し、そこから検討手順を再生する。上の例から `positionOnly` を省くと、同じ局面の解析を要求できる。

### 手番をまたぐ検討

通常の手は USI 表記のまま扱う。手番と反対側の駒を動かす場合は、検討用の `legal` と `variation` で手の先頭に `!` を付ける。例題の後手番から先手の歩を続けて動かす場合は `["!2f2e", "!2e2d"]` となる。サーバーは王手中の手番変更を拒否し、着手する側で合法性を検証する。

例として序盤の例題で先手の歩を２六から２五に進めると、`ply = 3`、`variation = ["!2f2e"]` になる。サーバーは後手番を先手番に切り替え、▲２五歩を再生する。着手前を評価するときは `ply = 3`、`variation = []`、`otherTurn = true` で先手の候補を取得する。

エンジンには最後に手番を変更した局面の SFEN と、そこから交互に指した手順だけを渡す。`!` は送らない。変更前の履歴は千日手の判定に含まれない。

## 4. 探索結果の処理

1. `engine.ts` は手番側の合法手数と3の小さい方を MultiPV に指定し、深さ8で探索を要求する。
2. `infrastructure/engine/analysis.ts` は各順位の読み筋が同じ深さで揃うこと、初手が重複せず第1候補が最善手と一致することを検証する。各手を再生して日本語表記に変換し、初手と応手を `explainMove` に渡す。
3. `feedback.ts` は手番側の評価値を表示用に盤面下側の視点へ変換する。着手判定では指した側の視点に揃える。候補外の手で通常の点数を比較する場合は、着手前後の探索深さの一致を確認する。
4. `main.ts` の `reviewMove` は、着手直前の本譜手数・検討手順・手番変更の有無をキーに、今回の手と直近の異なる一手を保持する。一手前の解析取得だけが失敗しても、現在の解析結果は破棄しない。

## 5. 遅延とエラーへの対応

| 状況 | 動作 |
| --- | --- |
| 入力が不正 | リクエスト本文が256 KiBを超えるとHTTP 413。棋譜、手数、検討手順の検証失敗はHTTP 400。 |
| 解析結果を再利用 | `analyses` のキーは本譜の手数、検討手順、`otherTurn` の値。待機中に同じ解析結果が得られた場合も再利用する。 |
| 局面を変更 | 実行中の探索はサーバー側で続く。ブラウザは `version` で古い応答を除外する。 |
| 解析が重なる | サーバープロセスごとに同時探索は1件。混雑時は HTTP 429 を返し、ブラウザは同じ局面なら300ミリ秒ごとに最大10回再試行する。 |
| 合法手がない | 探索を省略し、王手の有無から詰みとそれ以外を区別して返す。 |
| 探索が15秒を超える、または結果が不整合 | タイムアウト時は子プロセスを終了する。候補の重複、不正な読み筋、最善手との不一致なども解析失敗として扱い、HTTP 503 を返す。 |

## 関連テスト

- [解析結果の検証](../src/backend/infrastructure/engine/analysis.test.ts) · [棋譜と検討手順](../src/backend/routes/study.test.ts) · [評価値と判定](../src/frontend/services/feedback.test.ts)
- [盤面解説](../src/backend/domain/positionNotes.test.ts) · [ブラウザでの操作と表示](../e2e/study.spec.ts) · [テストの実行方法](../README.md#開発テスト)
