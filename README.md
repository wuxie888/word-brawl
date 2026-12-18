<p align="center">
  <a href="https://wordbrawl.wuxie.space/"><img src="docs/media/cover.jpg" width="100%" alt="单词大作战 · Word Brawl — 铆钉对跳线，点击进入游戏"></a>
</p>

<h3 align="center">两个人，一块屏幕。答对出招，连对三题放必杀。</h3>

<p align="center">
  <a href="https://wordbrawl.wuxie.space/"><strong>▶ 在线开战</strong></a>　·　
  <a href="https://wuxie888.github.io/word-brawl/">备用入口</a>　·　
  <a href="https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl.html"><strong>下载离线版</strong></a>　·　
  <a href="https://github.com/wuxie888/word-brawl/releases/latest">实战录像</a>　·　
  <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/wuxie888/word-brawl/actions/workflows/pages.yml"><img alt="测试与部署" src="https://github.com/wuxie888/word-brawl/actions/workflows/pages.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT 许可" src="https://img.shields.io/badge/license-MIT-23c9bb?style=flat-square"></a>
  <a href="https://github.com/wuxie888/word-brawl/releases"><img alt="最新版本" src="https://img.shields.io/github/v/release/wuxie888/word-brawl?color=ff8224&amp;style=flat-square"></a>
</p>

**单词大作战** 是一款双人同屏英语词汇格斗游戏。左边刚认出菠萝，右边已经出拳。两个人各有一道题、四个选项和自己的倒计时，谁都不用等另一边。打完一局，两边可以各自复习错词，再慢放刚才那记 KO。

<p align="center">
  <a href="https://wordbrawl.wuxie.space/"><img src="docs/media/gameplay.webp" width="768" alt="实战节选。两边各自看图答题，铆钉打出熔核爆裂拳，跳线腾空还以雷闪回旋踢。"></a>
  <br>
  <sub>落日天台 · 铆钉 vs 跳线　/　<a href="https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl-match.mp4">看完整 12 秒对局，带游戏原声</a></sub>
</p>

## 第一局怎么玩

打开游戏，点「开始对战」，选好角色和场景后点「开战」。用同一台设备上的键盘或触屏就能玩，无需注册。两个玩家要坐在一起，手机建议横放。

| 玩家 | 四个答案 | 满三格后 |
| :-- | :-- | :-- |
| 🟠 1P · 铆钉 | <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> | <kbd>Q</kbd> 熔核爆裂拳 |
| 🔵 2P · 跳线 | <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>;</kbd> | <kbd>P</kbd> 雷闪回旋踢 |

- **连击**　连续答对提高伤害。答错或超时会中断连击，清空能量，还会给对手回血。
- **破盾**　护盾能挡一次致命普攻。必杀能直接破盾。想先看招式，在选角页点带 ▶ 的招式名。
- **回放**　结算页可以跳到上一招或下一招。切到 0.25 倍速，按方向键逐帧看双方什么时候出手。
- **暂停**　按 <kbd>Esc</kbd> 暂停或继续。「对战设置」里可以关闭音乐、减少动态或取消答题限时。

## 把这一课变成一场对战

内置 9 份词表，包含 146 个单词和短语。水果摊、动物伙伴、教室百宝箱、天气与野外配有 64 张图卡。其他词表也能玩英文选中文、中文选英文和混合文字题。

下载[擂台英语示例](https://github.com/wuxie888/word-brawl/releases/latest/download/arena.json)，到「词表管理」点「导入 JSON」。也可以点「新建词表」，从 Excel 粘贴英文、中文两列。每份词表至少需要四种不同的中文释义。

```text
punch	出拳
kick	踢腿
dodge	闪避
fight back	还击
```

错词会在本局稍后再次出现。结算时能看到哪些词后来答对了、哪些还要复习。词表保存在当前浏览器，换设备前请导出 JSON。[查看词表示例源码](examples/arena.json)

**教室没有网络？** 提前下载 [word-brawl.html](https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl.html)，拷到教室电脑后用现代浏览器打开。图片、程序和合成音效都在文件里。可选的英语朗读取决于设备和浏览器提供的语音。

## 本地开发

使用 Node.js 22，无需安装依赖。

```sh
git clone https://github.com/wuxie888/word-brawl.git
cd word-brawl
npm run dev
```

打开 [127.0.0.1:4180](http://127.0.0.1:4180/)。在另一个终端运行以下命令完成测试、打包和校验。

```sh
npm test
npm run build
npm run verify
```

| 输出 | 用途 |
| --- | --- |
| `dist/site/` | 静态网站，按需加载带内容哈希的 WebP 资源 |
| `dist/单词大作战.html` | 单文件离线版，可直接复制到其他设备 |

[GitHub Actions](.github/workflows/pages.yml) 在合并请求上执行测试。推送到 `main` 后，检查通过才发布 `dist/site/` 到 GitHub Pages。香港主站定期读取发布清单，校验文件的 SHA-256 后再切换版本。

### 首局加载

选人时优先加载当前两名格斗家和场景，入场动画与剩余下载并行。等双方题卡和全部战斗特效准备好，才会开放答题。正式站在下载持续缓慢或重试时可以从本项目的 GitHub Pages 备用站请求静态图集，校验文件大小及 SHA-256。备用请求不附带登录凭据、来源网址或对战内容。浏览器启用节省流量模式时只走本站。自行部署和离线单文件版不会调用这个备用站。

## 游戏是怎么做的

Canvas 2D 绘制角色与特效，Web Audio 合成音乐和打击声。5 支队伍有 50 位格斗家。铆钉、跳线各有 36 个独立姿势，其余 48 位各有 8 个，合计 456 个。所有角色遵循相同的伤害和蓄力规则。

[玩法与代码导览](docs/guide.md) · [美术提示词](docs/art-prompts.json) · [参与开发](CONTRIBUTING.md) · [反馈问题](https://github.com/wuxie888/word-brawl/issues/new/choose)

## 许可与致谢

项目采用 [MIT 许可](LICENSE)。美术由 ImageGen 生成。按压反馈和命中火花改编自 Motion Anything 的 Button Press 与 Click Spark，遵循 [Apache 2.0](docs/licenses/Motion-Anything-Apache-2.0.txt)。音量、静音和闪电图标采用 Reicon，遵循其 [MIT 许可](docs/licenses/Reicon-MIT.txt)。两种构建都包含许可声明。
