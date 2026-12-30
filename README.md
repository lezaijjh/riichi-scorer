# 立直麻将算分器

网页版日本立直麻将工具：拍照识别手牌并自动算番，支持三人/四人、东风/半庄，同一桌的人可以用各自的手机同步记分。

## 功能

- **拍照识别**：在浏览器里用本地模型识别牌面（照片不会上传）。识别后请核对，并可逐张修改。赤五由牌面颜色判断。
- **手动选牌**：拍照不便时，用牌面键盘录入。支持吃、碰、明杠、暗杠，以及宝牌 / 里宝牌指示牌。
- **算番**：覆盖常见役与役满，比较多种拆牌取最高分，显示符数明细和点数。
- **对局记分**：本场、立直棒、一炮多响、流局罚符、途中流局、包牌、击飞、终局马点与返点。记错可以删除该条记录，之后的点数会重算。
- **多人同步**：开局后把 6 位房间码发给同桌，各自手机打开即可看分、记分。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

开发服务器默认在 [http://localhost:3000](http://localhost:3000)。未设置 `DATABASE_URL` 时，对局数据保存在本地的 `.pglite/` 目录，无需另外安装数据库。

```bash
npm test          # 算番与记分的单元测试
npm run build     # 生产构建
npm start
```

与 Python `mahjong` 库对照的随机对局测试（需先按 `scripts/oracle/requirements.txt` 准备虚拟环境）：

```bash
ORACLE=1 npm test
```

## 使用提示

- 拍照时把手牌横排摆开，和了牌稍微隔开；副露放在手牌旁边。光线均匀、牌面朝上时识别更稳。
- 识别模型不区分普通五和赤五之外的花色差异时，请在确认页改牌。
- 房间数据保存在服务器上，知道房间码的人都可以查看和记分，请只发给同桌的人。

## 第三方材料

- 牌面图案来自 [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)，CC0 公有领域。
- 识别模型来自 [mad4mahjong/mad4mahjong-v2-yolo26-nano](https://huggingface.co/mad4mahjong/mad4mahjong-v2-yolo26-nano)，AGPL-3.0。在网页中向用户提供该模型时，本应用的源码需按 AGPL-3.0 向使用者提供。详见 `public/models/README.md`。
