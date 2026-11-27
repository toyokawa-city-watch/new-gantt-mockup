# New GanttのUI設計

UI変更では [共通原則](principles.md)、[トークン](tokens.md)、[基本部品](components.md) と対象パターンを参照する。既存の業務仕様と承認済み指示を適用した上で、共通部品を優先する。

| パターン | 利用画面 |
|---|---|
| [作業面・ペイン](patterns/workspace-and-panes.md) | シェル、ホーム、各画面の補助領域 |
| [データ表](patterns/data-grid.md) | ガント、活動、業務分担 |
| [インライン編集](patterns/inline-edit.md) | 単票、TODO、コメント |
| [活動フィード](patterns/activity-feed.md) | 通知、コメント |
| [ガント](patterns/gantt.md) | 固定列と時間軸 |
| [カレンダーとカード](patterns/calendar-and-cards.md) | ホーム、担当者カレンダー |
| [ドラッグ](patterns/drag-and-drop.md) | ガント、カレンダー |

[出典・例外・本体への引き渡し](references.md) に、共通規則から外れる理由、適用箇所、影響と確認方法を書く。設定値の試行・比較・採否は画面設定で管理する。
