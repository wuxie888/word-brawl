# 参与单词大作战

有新的词表、角色想法或遇到游戏问题，都可以在 [Issues](https://github.com/wuxie888/word-brawl/issues) 交流。提交画面前请遮掉真实姓名和学生资料。

## 提交改动

1. Fork 仓库，从 `main` 创建分支。使用 Node.js 22 运行 `npm run dev`。
2. 在 [本地页面](http://127.0.0.1:4180/) 走一遍改动涉及的流程。战斗改动请试一下两人同时按键、暂停再继续、击倒和回放。
3. 执行 `npm test`、`npm run build`、`npm run verify`。构建产物留在 `dist/`。
4. 在 Pull Request 里写清问题、改动和验证方式。调整动作时附一段原速录像，便于判断出招和受击的时机。

## 词表和美术

- 参考 [arena.json](examples/arena.json) 制作词表。用「词表管理 → 导入 JSON」检查中文选英文和英文选中文两种题型。
- 新增角色或图卡前阅读[代码导览](docs/guide.md)，注意同步更新图集边界、素材清单和测试。
- 请提交有权公开分发的素材，并附必要的作者与许可信息。
