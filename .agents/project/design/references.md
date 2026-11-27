# 出典と引き渡し

2026-11-28確認。

- [Fluent 2のデザイントークン](https://fluent2.microsoft.design/design-tokens/) と [Web Componentsの開発ガイド](https://fluent2.microsoft.design/get-started/develop/)。
- [Microsoft Fluent UI](https://github.com/microsoft/fluentui) の `@fluentui/tokens@1.0.0-alpha.25` の公開エクスポート `teamsLightTheme`。公式公開テーマを参照し、Teams製品内部の値とは独立して扱う。
- [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons/tree/a3de63245b4fa49c30e20d9838593a105affe774) の Settings 16 Regular。トークンとアイコンのMIT表記は生成HTMLに同梱する。アイコン原本はリポジトリ内に保存する。
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)。

本体へは `src/ui/tokens`、`src/ui/components`、`src/ui/patterns` の対応関係と、テーマ切替時の矩形・座標・状態保持の検証条件を引き継げる。モックのhub、保存、画面設定のシナリオ、Sites配信はモック側の実装。

業務色、休日、固定列境界、時間罫線、既存の密度には画面固有の役割がある。色の確認では期限超過・完了・親バー・ドラフトを比較し、レイアウトの検証では座標と罫線の刻みを確認する。設定アイコンはFluentテーマで表示し、旧UI比較時の表示幅を維持する。

外部フォントへの接続を除去した。旧UIのフォント指定順は維持するため、InterやIBM Plex Sans JPがローカルにある環境ではその書体を使用し、他の環境では従来のシステムフォールバックで描画する。オンラインだった旧版と比較すると、端末によって文字の幅や折り返しが変わる場合がある。
