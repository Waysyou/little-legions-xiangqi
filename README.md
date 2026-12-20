<h1 align="center">小小军团 · 象棋战争 (Little Legions: Xiangqi)</h1>

<p align="center">
  <strong>原创 3D 中国象棋自动战斗游戏</strong><br />
  先在木质象棋棋盘上排兵布阵，再观察红黑棋子按各自真实走法自动寻路、移动、炮击与交战
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-2.1.0-16a34a.svg" alt="Version 2.1.0" />
  <img src="https://img.shields.io/badge/Three.js-0.186.1-000000.svg" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vite-8.3.3-646cff.svg" alt="Vite" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" />
</p>

<p align="center">
  <img src="docs/screenshots/classic-setup.png" alt="标准象棋开局布阵" width="100%" />
</p>

---

## ✨ 游戏截图

| 16v16 自动交战 | 80 棋子军团压测 | 移动端自适应 |
| :---: | :---: | :---: |
| <img src="docs/screenshots/battle.png" alt="16v16 交战" /> | <img src="docs/screenshots/eighty-pieces.png" alt="80 棋子同场" /> | <img src="docs/screenshots/mobile.png" alt="移动端布局" /> |

---

## 一、核心特色

- **原创 3D 木质资产**：7 类原创 GLB 棋子模型（兵/卒、仕/士、相/象、马/馬、炮/砲、车/車、帅/将），共 14 种红黑中文棋面；普通棋子合并为 4 个网格、将帅合并为 5 个网格，搭配实例化命中粒子，保证多棋子同场流畅度。
- **保留真实走法与阻挡**：炮必须隔恰好一个炮架攻击，马受马腿阻挡，象受象眼阻挡，车不可穿子；取消过河、九宫和将帅照面限制，支持全盘追击、全歼获胜。
- **固定步长模拟 + 插值渲染**：逻辑模拟以 `1/30s` 固定步长推进，3D 画面按刷新率平滑插值，暂停时完全冻结；命中前二次校验走法与阻挡，移动中的棋子不再无敌。
- **双模式体验**：
  - **8 关战役**：依次引入兵卒、车、马、象、炮与将帅，并包含混合阵容与完整对阵。
  - **自由沙盒**：支持标准开局、随机对阵、自由布阵与本地存档，每方最多 40 枚棋子（80 枚同场）。

---

## 二、操作说明

| 操作 | 功能 |
| :--- | :--- |
| 左侧选子 + 左键交叉点 | 落子并自动吸附（支持 `Shift + 拖动` 连续落子） |
| 右键点击己方棋子 | 移除棋子 |
| 拖动 / 右键拖动 / 滚轮 | 旋转镜头 / 平移 / 缩放（`C` 重置，`V` 俯视） |
| `1–7` / `Ctrl+Z` | 快速选子 / 撤销 |
| `空格` / 倍速按钮 | 开战或暂停，支持 `0.5x / 1x / 2x / 4x` 倍速 |
| 点选交战中棋子 | 查看实时生命、伤害并追踪镜头 |

> 战役星级、设置与沙盒布阵自动保存在浏览器本地。窄屏设备可通过「选择棋子」按钮展开面板。

---

## 三、象棋战斗规则

| 棋子 | 移动与攻击形状 | 阻挡规则 |
| :--- | :--- | :--- |
| **兵／卒** | 上下左右一格 | 目标格有己方棋子不可进入 |
| **仕／士** | 斜走一格 | 同上 |
| **相／象** | 斜走两格 | 象眼有棋子则阻挡 |
| **马／馬** | 日字 | 马腿有棋子则阻挡 |
| **炮／砲** | 直线移动；直线隔子攻击 | 移动不可越子，攻击必须恰好一个炮架 |
| **车／車** | 直线移动与攻击 | 不可穿过任何棋子 |
| **帅／将** | 激活后上下左右一格 | 开局守位，受伤或成为最后一枚友军时永久激活 |

- 每方仅可部署一枚免费将帅，死亡不直接判负；**消灭对方全部棋子**才获胜。
- 除炮外，击败敌子的棋子若路径合法且目标格空闲，会推进到被击败位置并保留攻击冷却。
- 120 秒未分胜负，或双方棋路无法接触并僵持 8 秒，判为平局。

---

## 四、本地运行与开发

开发需要 **Node.js 20.19+**（不要直接双击 `dist/index.html`，GLB 与 ES 模块需通过本地 HTTP 服务加载）。

```powershell
# 安装依赖
npm install

# 启动本地开发服务器 (http://127.0.0.1:5178)
npm run dev

# 重新生成全部 7 个原创 GLB 棋子模型
npm run models

# 运行无头规则与模拟自检
npm run check

# 构建生产包
npm run build
```

> 若使用免安装 Windows 发行包，直接双击 `Play.bat` 即可启动；从源码克隆时请先执行 `npm install && npm run build` 生成 `dist/`。
> `scripts/playtest-*.js` 为验收期 Playwright CLI 浏览器回归脚本，不包含在 `package.json` 依赖中；相关验收说明见 [VALIDATION.md](VALIDATION.md)。

---

## 五、目录结构

```text
little-legions-xiangqi/
├── public/
│   ├── favicon.svg
│   └── models/                # 7 个原创木质 GLB 棋子模型与 manifest.json
├── src/
│   ├── audio.js               # 合成音效
│   ├── chessboard.js          # 棋盘坐标与交互逻辑
│   ├── data.js                # 棋子数值、战役关卡与预设
│   ├── icons.js               # 界面图标
│   ├── main.js                # 应用入口、状态与 UI 联动
│   ├── renderer.js            # Three.js 场景、材质与插值渲染
│   ├── simulation.js          # 1/30s 固定步长战斗与寻路模拟
│   └── style.css              # 响应式界面样式
├── scripts/
│   ├── build-models.mjs       # 程序化生成 GLB 模型
│   ├── check-simulation.mjs   # 走法/阻挡/炮架/胜负自动化测试
│   ├── package-release.py     # 发行包打包脚本
│   ├── playtest-*.js          # Playwright 浏览器验收脚本
│   └── serve.mjs              # 轻量本地静态服务器
├── docs/screenshots/          # README 展示截图
├── licenses/                  # Three.js 与 Vite 许可文件
├── index.html                 # 页面入口
├── package.json               # 项目配置与 npm 脚本
├── package-lock.json          # 依赖锁定文件
├── vite.config.js             # Vite 构建配置
├── DESIGN.md                  # 设计文档
├── VALIDATION.md              # 验证与测试记录
├── Play.bat                   # Windows 发行包启动脚本
├── LICENSE                    # MIT License
└── README.md
```

---

## 六、设计思考：「涌现」的联系

炮架的移动会瞬间形成或切断火线；一枚棋子倒下会腾出车路、马腿或象眼；将帅在受击或孤军奋战时加入战局。所有局势变化均来自通用象棋规则之间的相互作用，而非逐场硬编码预设。

---

## 七、开源协议

本项目代码、棋子模型、棋盘纹理、界面、图标与合成音效基于 **MIT License** 开源（见 [LICENSE](LICENSE)）。  
第三方依赖 [Three.js](https://threejs.org/) 与 [Vite](https://vite.dev/) 遵循各自 MIT 许可（详见 [licenses/](licenses/)）。
