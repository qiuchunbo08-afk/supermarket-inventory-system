# 超市智能库存盘点系统

> 一个面向中小型超市的库存盘点辅助系统：商品与员工信息增删改查、盘点记录追溯、库存统计看板。
>
> 本项目为 ETUGEN University 软件工程专业实习项目（实习单位：河南省南阳市欣欣批发购物超市，2026.07.01 – 2026.08.15）。

**技术栈**：HTML / CSS / JavaScript（原生） · Node.js · Express · SQLite · RESTful API · Git

**仓库地址**：https://github.com/qiuchunbo08-afk/supermarket-inventory-system

---

## 界面预览

| 仪表盘（库存总览 / 健康度 / 预警） | 商品管理（表单 + 列表 + 分页） |
| --- | --- |
| ![仪表盘](docs/screenshots/dashboard.png) | ![商品管理](docs/screenshots/products.png) |

| 新增商品表单 | 深色模式 |
| --- | --- |
| ![商品表单](docs/screenshots/product-form.png) | ![深色模式](docs/screenshots/dark-mode.png) |

---

## 一、项目简介

传统超市盘点依赖"纸笔清点 + 手工录入 Excel"：一次全场盘点要两三小时，数字写错难发现，改过什么也说不清。本项目把盘点流程搬到浏览器里：

- 商品、员工信息在网页上直接增删改查，数据保存在数据库中，换台电脑打开就是最新数据；
- 每次盘点自动留痕（原数量、新数量、操作人、备注、时间），可以随时回溯；
- 库存低于安全库存自动预警，仪表盘一屏看完库存总量、健康度和分类分布；
- 支持导出 CSV，直接交给供货商或存档。

## 二、功能清单

| 模块 | 功能 | 说明 |
| --- | --- | --- |
| 仪表盘 | 统计卡片 | 在库商品种类、库存总量、低库存种类、员工人数 |
| | 库存健康度 | 由"低库存占比 + 平均库存"计算 0–100 分并给出评级 |
| | 分类分布 / TOP8 | 分类库存条形图、库存数量前 8 名商品 |
| | 低库存预警 | 列出库存 ≤ 安全库存的商品，一键跳转处理 |
| | 最近动态 | 最近 8 条盘点记录时间线 |
| 商品管理 | 新增 / 查看 / 修改 / 删除 | 带表单校验的商品全生命周期管理 |
| | 盘点更新 | 录入实际清点数量，自动写入变动记录；变动超 30% 二次确认 |
| | 搜索与筛选 | 名称/分类/条码搜索、分类筛选、只看低库存、四种排序 |
| | 分页 / 导出 | 每页 8 条，可导出商品清单 CSV |
| 用户管理 | 新增 / 查看 / 修改 / 删除 | 工号唯一校验、岗位与状态管理、删除保护（至少保留一名店长） |
| 盘点记录 | 明细查询 | 按商品名/操作人/备注搜索，按动作类型筛选 |
| | 汇总统计 | 累计记录数、今日盘点次数、累计入库/减少数量 |
| | 导出 | 导出全部盘点记录 CSV |
| 关于项目 | 项目说明 | 技术栈、架构图、接口清单、目录结构、运行方式 |
| 通用 | 深色模式 / 响应式 | 主题记忆；手机端侧边栏抽屉 |

## 三、系统架构

![系统架构图](docs/architecture.svg)

三层结构，前后端分离：

1. **表现层**：原生 HTML/CSS/JS 单页应用，hash 路由切换页面，`core.js` 统一封装 fetch；
2. **应用层**：Express 应用挂载四组路由（商品 / 用户 / 记录 / 统计与导出），路由内做参数校验，业务异常交给全局错误中间件；
3. **数据层**：SQLite 数据库，三张表 `products`、`users`、`stock_logs`，全部通过参数化 SQL 访问。

## 四、快速开始

### 环境要求

- Node.js **18 以上**（开发使用 22.23.2，推荐 ≥ 20）
- 无需单独安装数据库，SQLite 数据文件由程序自动创建

### 安装与启动

```bash
# 1. 安装依赖
npm install

# 2. 启动服务（默认 http://localhost:3000）
npm start

# 3. 浏览器打开
#    http://localhost:3000
```

首次启动会自动建表并写入演示数据：12 种商品、5 名员工、12 条期初入库记录。

### 其他命令

```bash
npm run dev        # 开发模式，修改后端代码自动重启
npm test           # 运行接口自动化测试（45 项，独立测试库，不影响演示数据）
npm run reset-db   # 清空数据库并恢复演示数据
```

### 用 VS Code 打开

1. 用 VS Code 打开本项目文件夹；
2. 打开 `server/app.js`，按 `F5` → 选择 **Node.js** 即可调试后端，可在路由里打断点；
3. 前端页面直接访问 `http://localhost:3000`，浏览器 F12 可调试前端代码。

> 端口被占用时：`set PORT=3001 && npm start`（PowerShell 用 `$env:PORT=3001; npm start`）。

## 五、接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/products` | 分页查询商品（keyword / category / low / sort / order / page / pageSize） |
| GET | `/api/products/:id` | 查询单个商品 |
| POST | `/api/products` | 新增商品 |
| PUT | `/api/products/:id` | 修改商品 |
| DELETE | `/api/products/:id` | 删除商品 |
| POST | `/api/products/:id/stocktake` | 盘点更新并写入记录 |
| GET | `/api/products/categories` | 分类统计 |
| GET | `/api/users` | 分页查询员工 |
| GET | `/api/users/:id` | 查询单个员工 |
| POST | `/api/users` | 添加员工 |
| PUT | `/api/users/:id` | 修改员工 |
| DELETE | `/api/users/:id` | 删除员工 |
| GET | `/api/logs` | 盘点记录查询 |
| GET | `/api/logs/summary` | 盘点记录汇总 |
| GET | `/api/stats` | 仪表盘聚合统计 |
| GET | `/api/export/products.csv` | 导出商品清单 |
| GET | `/api/export/logs.csv` | 导出盘点记录 |

统一返回结构：

```json
{ "success": true, "message": "添加成功", "data": { } }
```

详细参数与示例见 [docs/接口文档.md](docs/接口文档.md)。

## 六、目录结构

```
超市库存盘点系统/
├── server/                 # 后端
│   ├── app.js              # 应用入口：中间件、路由挂载、错误处理
│   ├── db.js               # 建表、初始化演示数据
│   ├── seed.js             # 数据库重置脚本
│   ├── routes/             # 业务路由
│   │   ├── products.js     # 商品 CRUD + 盘点
│   │   ├── users.js        # 用户 CRUD
│   │   ├── logs.js         # 盘点记录查询
│   │   ├── stats.js        # 统计聚合
│   │   └── export.js       # CSV 导出
│   └── utils/validate.js   # 参数校验与业务异常
├── public/                 # 前端
│   ├── index.html          # 页面骨架（导航 + 内容区）
│   ├── css/style.css       # 设计系统与双主题
│   ├── js/
│   │   ├── core.js         # API 客户端 + 公共组件
│   │   ├── app.js          # 路由与主题
│   │   ├── dashboard.js    # 仪表盘
│   │   ├── products.js     # 商品管理
│   │   ├── users.js        # 用户管理
│   │   ├── logs.js         # 盘点记录
│   │   └── about.js        # 关于项目
│   └── img/architecture.svg
├── test/api.test.js        # 接口自动化测试（45 项）
├── docs/                   # 项目文档、接口文档、测试记录、截图
└── data/                   # SQLite 数据文件（已加入 .gitignore）
```

## 七、文档

| 文档 | 内容 |
| --- | --- |
| [docs/项目文档.md](docs/项目文档.md) | 项目目标、解决的问题、技术栈、安装使用、系统架构、数据库设计、结论 |
| [docs/接口文档.md](docs/接口文档.md) | 17 个接口的参数、返回示例、错误码 |
| [docs/数据库设计.md](docs/数据库设计.md) | 表结构与字段说明、索引、关系 |
| [docs/测试记录.md](docs/测试记录.md) | 45 项接口测试用例、手工测试记录、问题修复过程 |

## 八、开发过程（Git 提交）

项目按"数据库 → 接口 → 页面 → 文档 → 测试"的顺序分阶段提交，完整反映开发过程：

```
5b6e802  chore: 初始化项目结构与依赖配置
f5f2763  feat(db): 设计 SQLite 表结构并写入初始化数据
41119d6  feat(api): 实现商品管理 CRUD 与盘点更新接口
5d7d613  feat(api): 实现用户管理与盘点记录查询接口
5c4a716  feat(api): 增加统计看板、CSV 导出与应用入口
b329696  feat(ui): 搭建单页应用骨架与样式系统
c659481  feat(ui): 实现 API 客户端、hash 路由与仪表盘
f5d5444  feat(ui): 完成商品管理页的增删改查交互
29447e0  feat(ui): 增加用户管理、盘点记录与项目说明页
cecff72  fix(ui): 切换路由时清理残留弹窗遮罩
19d728a  test: 补充 45 项接口自动化测试，使用独立测试库
23c9aab  docs: 补全接口文档、数据库设计、测试记录与许可证
8b33964  chore: 锁定依赖版本并统一换行符
```

在仓库的 **Commits** 页面可以逐条查看每次提交改了哪些文件、多少行，完整反映"先数据库、再接口、再页面、最后测试与文档"的开发顺序。

## 九、作者

- 姓名：邱春博（Qiu Chunbo）
- 学号：ESE23D047
- 学校：ETUGEN University · School of Engineering and Technology
- 指导教师：Orgilmaa B

## 十、许可

本项目仅用于教学与实习展示，采用 MIT License。