# UI設計原則

New Gantt UI
Use semantic colors and reusable screen components. Keep display density separate from scheduling semantics.
Use the same geometry for dragging, previewing and committing. Keep input focus, selection and the current
record/time when comparing settings. Preserve readable card backgrounds and honor reduced motion.
Use the data source for record identity, permissions and persistence. Keep fixture and Sites behavior outside the UI.

無彩色の作業面に、主操作・現在の選択・リンクを示すアクセントを置く。業務状態にはラベルや形を併用する。面の階層に明度差を使い、浮遊面にだけ影を使う。高密度の既存寸法を基準とし、フォーカス・押下・選択で周囲の位置を変えない。

通常文字は4.5:1、大きな文字と必要な操作境界は3:1を目安に確認する。強制カラーでも、枠とフォーカスで操作対象を判断できるようにする。
