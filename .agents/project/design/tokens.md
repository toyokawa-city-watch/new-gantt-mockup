# トークン

[fluent.mjs](../../../src/ui/tokens/fluent.mjs) が公式 Teams ライトテーマから用途別プロパティを生成する。面は workspace / panel / subtle、文字は primary / secondary、境界は divider / control-border、操作は accent / selected / focus を使用する。新規の共通部品はこの対応表を使う。

画面設定は基底テーマ、全体、部品群、部品、画面の順で解決する。公式色をモデルに渡すため、設定表示と出力は同じ基底値を参照する。画面設定の上書きは既存の調整用変数を渡す。既存の current と保存済みのプリセットには従来のCSSを適用する。

npm ci、npm run build の順で、公式値とライセンスを含む単一HTMLを生成する。npm run check で追跡成果物と照合する。
