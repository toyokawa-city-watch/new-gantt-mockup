---
name: using-git-worktrees
description: 利用者の作業や別の作業との隔離が必要なときにworktreeを使う。
---

# 作業を隔離する

`git status` と `git worktree list` を先に調べる。既存の利用者差分・ブランチ・worktreeを保護する必要がある場合は、最新の対象baseと専用branchで新しいworktreeを作る。既存の変更を退避・リセットせず、新しいworktreeで検証を開始する。統合を確認した自分の作業資源だけ整理する。
