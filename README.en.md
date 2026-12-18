<p align="center">
  <a href="https://wordbrawl.wuxie.space/"><img src="docs/media/cover.jpg" width="100%" alt="Word Brawl · Play in your browser"></a>
</p>

<h3 align="center">One screen. Two players. Three correct answers unlock a super.</h3>
<p align="center">
  <a href="https://wordbrawl.wuxie.space/"><strong>Play now</strong></a> ·
  <a href="https://wuxie888.github.io/word-brawl/">Backup site</a> ·
  <a href="https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl.html">Download the offline game</a> ·
  <a href="https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl-match.mp4">Watch a match</a> ·
  <a href="README.md">中文</a>
</p>

Word Brawl is a local two-player English vocabulary game with a Chinese interface. Share a keyboard or tap the answers on one screen. Each player gets a separate question, four choices and an independent timer. Pick the right answer to attack. A mistake breaks the combo, clears your energy and heals the opponent.

<p align="center"><a href="https://wordbrawl.wuxie.space/"><img src="docs/media/gameplay.webp" width="768" alt="Match highlights with the two quiz panels, punches, kicks and special moves"></a></p>

## Start a match

Click **开始对战** to choose two fighters and an arena. Click a move name to preview it, then **开战** to fight. Both players use the same device.

| Player | Answer keys | Super |
| --- | --- | --- |
| Orange | <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> | <kbd>Q</kbd> |
| Blue | <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>;</kbd> | <kbd>P</kbd> |

A shield saves you from one lethal ordinary strike. A super breaks the shield. Press <kbd>Esc</kbd> to pause. After a match, review missed words or click **回放** to replay moves at 1×, 0.5× or 0.25× speed.

## Bring your own vocabulary

The game includes nine lists with 146 words and phrases. The first four support picture questions. Every list supports translation in both directions and mixed text prompts.

Under **词表管理** (word lists), choose **新建词表** to paste a two-column table of English words and Chinese meanings. Use at least four distinct meanings. You can also import [this example](examples/arena.json) with **导入 JSON**. Lists are stored in the current browser. Export them as JSON before moving devices.

The [offline edition](https://github.com/wuxie888/word-brawl/releases/latest/download/word-brawl.html) embeds the game and artwork in a single HTML file. Music and effects are synthesized with Web Audio. Optional pronunciation uses the browser's speech service, which may need a network connection.

## Run and build

Use Node.js 22. No package installation is needed.

```sh
git clone https://github.com/wuxie888/word-brawl.git
cd word-brawl
npm run dev
```

Open [the local game](http://127.0.0.1:4180/). In another terminal, run `npm test`, `npm run build` and `npm run verify`. Deploy `dist/site/` to a static host or open `dist/单词大作战.html` as a standalone game.

The Canvas 2D renderer uses 456 poses across 50 fighters. Each lead has 36 poses and the other fighters have eight apiece. Damage rules are shared across the roster. See the [guide](docs/guide.md), [art prompts](docs/art-prompts.json) and [contribution notes](CONTRIBUTING.md).

On the live site, the walk-in animation overlaps remaining downloads. Both sides wait for decoded cards and combat effects before the question timers start. On slow connections the production site can fetch static sheets from the project's GitHub Pages mirror without cookies, referrer or gameplay data. The client verifies the size and SHA-256 digest. Data Saver, self-hosted and offline editions skip this mirror.

## License

[MIT](LICENSE). Artwork was created with ImageGen. Button Press and Click Spark are adapted from Motion Anything under [Apache 2.0](docs/licenses/Motion-Anything-Apache-2.0.txt). Volume, mute and lightning icons are from Reicon under its [MIT license](docs/licenses/Reicon-MIT.txt).
