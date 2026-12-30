# 立直麻将算分器

网页版日本立直麻将工具：拍照识别手牌并自动算番，支持三人、四人，东风战和半庄战。同一桌的人可以用各自的手机，通过房间码同步记分。

在线使用：<https://riichi-scorer.apps.grok.bot>

源码：<https://github.com/lezaijjh/riichi-scorer>

## 功能

- **拍照识别**：在浏览器本地运行牌面检测模型，照片不会上传。识别结果需要确认，之后可以逐张修改。模型本身不区分赤五，程序根据牌面上红色的比例把五标成赤五。
- **手动选牌**：用牌面键盘录入。支持吃、碰、明杠、暗杠，以及宝牌、里宝牌指示牌。
- **算番**：覆盖常见役和役满。同一手牌若有多种拆法，取点数最高的一种，并显示符数明细。
- **对局记分**：处理本场、立直棒、一炮多响、流局罚符、途中流局、包牌、击飞，以及终局的马点和返点。删掉一条记错的记录后，后面的局数和点数会重算。
- **多人同步**：开局后把 6 位房间码发给同桌。各人手机打开同一房间即可看分、记分。知道房间码的人都可以改分，请只发给同桌。

## 怎么用

1. 打开首页，选择「单局算番」只算一手牌，或「新建对局」开始记一整场。
2. 算番时把手牌横排摆开再拍照，和了牌稍微隔开。被叫的牌如果横放，程序会尝试把它认成副露。照片排得乱时，所有牌会按从左到右、从上到下放入，需要自己整理。
3. 对局里点「和了」，可以按牌面算番，也可以直接填写番数和符数。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

开发服务器在 <http://localhost:3000>。没有设置 `DATABASE_URL` 时，对局数据写在本地的 `.pglite/` 目录，不必另装数据库。

```bash
npm test
npm run build
npm start
```

生产构建同样可以不设 `DATABASE_URL`，此时数据只留在当前进程里。要长期保存对局，需要提供 Postgres 连接串 `DATABASE_URL`，并在构建时执行迁移。

与 Python [`mahjong`](https://github.com/MahjongRepository/mahjong) 库对照的随机对局测试：

```bash
python3 -m venv scripts/oracle/.venv
scripts/oracle/.venv/bin/pip install -r scripts/oracle/requirements.txt
ORACLE=1 npm test
```

## 计分约定

规则有分歧的地方，本项目采用下面的算法，开局时可以关掉其中一部分：

- 四人：荣和时庄家收 6 倍基本点、闲家收 4 倍，均向上取整到百位。自摸时庄家每家收 2 倍；闲家自摸时庄家付 2 倍、其余闲家各付 1 倍。
- 三人自摸默认「自摸损」：各家仍按四人的份额支付，缺席那一家的份额不付。关闭后改为折半，由剩下的两家分担。
- 本场按雀魂的算法：四人荣和每本场加 300，自摸每家加 100；三人荣和每本场加 1000，自摸每家加 500。
- 默认开启食断、赤宝牌、累计役满、双倍役满和役满复合。切上满贯默认关闭。
- 三人麻将去掉二万到八万。宝牌指示牌为一万时，宝牌是九万。

## 项目结构

- `src/lib/mahjong/`：算番引擎，不依赖界面。
- `src/lib/game/`：对局进程、点数转移和终局结算。
- `src/lib/vision/`：浏览器内的牌面检测、赤五判断和手牌分组。
- `src/app/api/rooms/`：房间的创建、读取和记分同步。
- `public/models/tiles.onnx`：牌面检测模型。
- `public/tiles/`：牌面图案。

## 开源许可

本项目以 [GNU Affero 通用公共许可证第 3 版](LICENSE)（AGPL-3.0）发布。

这样选择，是因为仓库里附带的识别模型以 AGPL-3.0 发布，而网页会把这个模型提供给使用者。按该许可证，通过网络向用户提供本程序时，需要同时让这些用户能够获得对应的源码。

第三方材料：

- 牌面图案来自 [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)，CC0 公有领域。
- 识别模型来自 [mad4mahjong/mad4mahjong-v2-yolo26-nano](https://huggingface.co/mad4mahjong/mad4mahjong-v2-yolo26-nano)，AGPL-3.0。导出方式和输入输出见 `public/models/README.md`。
- 界面组件使用 [shadcn/ui](https://ui.shadcn.com/)。
