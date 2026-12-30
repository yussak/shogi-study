# Souther で着手評価のテスト漏れを調べる

[Issue #6](https://github.com/yussak/shogi-study/issues/6) の実験。
[grade](../../src/frontend/services/feedback.ts) の点差判定を `gradeLoss` に切り出し、
第1候補や詰みの判定を `grade` に残した。詰みの手数は判定に影響しないので、
着手側から見た通常評価・詰ませる・詰まされるの3種類にまとめた。
手番の変換や探索深度による判定保留は対象外。

## 再現手順

[JDK 25 と Souther 0.5.1](https://github.com/souther-lang/souther/releases/tag/v0.5.1) を使用。
このディレクトリで実行する。アプリのビルドには不要。

```sh
souther examples grade.sou
work=$(mktemp -d)
souther compile grade.sou -d "$work/out"

# Vitest の点差8件から51だけを省いた状態を再現
sed -e '/| (49) /d' -e '/| (51) /d' -e '/| (602) /d' grade.sou > "$work/gap.sou"
souther examples "$work/gap.sou" --generate

# 詰みの組み合わせを1件省く
sed '/false, LoseMate, Cp/d' grade.sou > "$work/mate.sou"
souther examples "$work/mate.sou"
```

## 結果

- [Vitest の点差8件](../../src/frontend/services/feedback.test.ts) で判定区分は 5/5、境界の検査項目は 14/16。51を省いても区分は 5/5 だが、境界は 12/16 に下がる。`--generate` は51に加え、最初と最後の境界から外側に一歩離れた49と602を提案した。期待値は人が記入する。
- 詰みの例を1件省くと、全分岐を通っていても組み合わせは 11/12。最善手が被詰み、実際の手が通常評価という組み合わせが残る。現行の判定は「相手に詰み筋」。この入力が同じ探索で発生するかは別途検討が必要。
- 補完後は境界 16/16、組み合わせ 12/12 で `adequacy: satisfied`。全18例の期待値を現行の TypeScript と照合して一致した。測定対象の網羅は将棋の判断自体の正しさを保証しない。

## 採用判断

点差だけなら既存の Vitest でも境界の両側を読める。Souther が役立ったのは、
「詰みを逃す」と「詰みを許す」が重なると後者を優先する、といった仕様を
例で確認し、分岐をすべて通しても残る組み合わせを探す場面だった。
しきい値を変えると TypeScript と Souther の両方でルールと例を更新する手間がかかる。
当面は仕様レビュー時の実験に留め、継続して守りたい例は Vitest に追加する方針を勧める。
