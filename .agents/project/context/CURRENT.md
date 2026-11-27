# 現行構成

Node.js 22以上で `npm run dev` を実行すると、生成された `index.html` をローカルHTTPで確認できる。`src/` と `scripts/build.mjs` が生成物の入力。

| 対象 | 実装の入口 |
|---|---|
| 共有状態、操作者、仮登録、保存 | [hub.js](../../../src/shell/scripts/hub.js)、[mount-screens.js](../../../src/shell/scripts/mount-screens.js) |
| ホーム、カレンダー | [src/calendar](../../../src/calendar/) |
| タスク、ガント、単票、TODO | [src/gantt](../../../src/gantt/)、[todo-tasks.js](../../../src/shell/scripts/todo-tasks.js) |
| 活動、業務分担 | [src/kousu](../../../src/kousu/)、[activity-model.js](../../../src/shell/scripts/activity-model.js) |
| 通知 | [src/inbox](../../../src/inbox/) |
| 画面設定・比較 | [src/ui](../../../src/ui/) |

画面間の状態更新はshellのhubに集約する。画面設定と業務データの保存領域は分ける。業務・操作の参照先は [仕様索引](../specs/README.md)、検証は [ブラウザ受入](../tests/browser-test-checklist.md) を参照する。
