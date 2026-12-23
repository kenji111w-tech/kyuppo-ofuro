# キュッポのおふろ — 作業メモ（ステージ 100 への 道）

持ち主の 依頼：ステージを 見直して 30 → 100 に。3回に 分けて 作る。全体の 計画は docs/stages-plan.md、仕様は docs/spec.md（v3）。

## 1回目（2026-12-23・できた）
- 1〜30 の 見直し（12面 作りなおし・★の きまりを ステージごとに）、31〜60（第4章 いわ・第5章 かめ・第6章 せん）。
- ステージえらび 1ページ 2章、記録の 引きつぎ（ofuro.rev＝3・ofuro.reach・ofuro.stars.v2・ofuro.notice）。
- tests/test_stages100.py（しかけ・ページ・引きつぎ・音楽・ボット）。

## 2回目（61〜80）・3回目（81〜100）で やること
1. js/stages.js の list に st(...) を 足す → CHAPTERS に 章の 名前、CH_RU に 章の お湯（キー＝章番号−1）を 足す。COUNT は 自動。
   ステージえらび・タイトルの「★ / n」・テストは COUNT から 計算するので 直さなくて よい（test_stages100 は 60 以上・10 の 倍数を 見る）。
2. 新しい しかけ（計画：第7章 じゅんばん `goal.k='order'`、第8章 しきり `walls`、第9章 ひよこ `chick`）は js/sim.js に 足す。
   - エンドレス／今日の1回 を 変えない：乱数（this.rand）を 新しく 呼ばない。test_stages100 の「今日の1回 の 並びは v2 と 同じ」が 見張っている。
   - tools/bot.js の clone は「new Sim → 持ち物を 上書き」。Sim に 配列や オブジェクトの 持ち物を 足したら clone でも 写すこと（いわ rocks は 変わらないので 共有）。
   - 新しい お題は goalValue・goalText・goalShort・bot の evalState（進みは ×400 で 入る）に 足す。お題の 帯は 320px で はみ出さない 長さに（テストあり）。
3. 調整の 手順（1面 10〜40秒。2本 同時に 走らせると 早い）：
   ```
   node tools/tune.js 61 80 16 12 2 > /tmp/a.txt &  node tools/tune.js 62 80 16 12 2 > /tmp/b.txt &
   LIMS=61:30 node tools/tune-report.js /tmp/a.txt /tmp/b.txt        # 表を 見る（TARGET に 章の ねらいを 足す）
   node tools/tune-report.js /tmp/a.txt /tmp/b.txt | tail -1 | python3 tools/apply-limits.py 61,62,...   # 書きこむ（番号を 必ず 指定＝1〜60 を 変えない）
   node tools/verify.js 61 80
   ```
   - ねらい：章の はじめ 95〜100% → おわり 55% 前後、章の 最後は 難関 35〜45%。91〜100 は 平均 45%、100 は 30% くらい。random は 25% 以下。
   - 分かったこと：「あわを n回」「n点」は ばらつきが 小さく 調整しやすい。「○○を n個」は 出る順の 運が 大きく random でも 進む
     （小さい せっけん・おふね を お題に して、set に 2回 入れて 多めに 出すと ましに なる。ぷかどり・おけ・スポンジは 大きくて でたらめでも くっつく）。
     かめ は 底に 集まるので「かめを n個」は やさしい（底の いわで 分けると 少し むずかしく なる）。
     いわを 横に 3つ 並べると（すき間 56）大きい おもちゃが 引っかかって 山に なり、greedy でも 半分 はみ出す → 2つまで／たがいちがいに。
     第6章の お湯（水位 170〜200・1秒 +0.6〜1.0・せん −20〜18）で random は ほぼ はみ出し。
4. 1〜60 の ルールを 変えた ときだけ 引きつぎが いる（CHANGED と rev を 上げる）。足すだけなら いらない。
5. さいごに：docs/spec.md の 表（/tmp で 作った table.js と 同じ 形）、index.html の description、ポータルの catalog.json（ステージ数）。
