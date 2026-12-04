/* ============================================================
   about.js —— 关于项目（给老师和评审看的项目说明页）
   ============================================================ */
(function (global) {
  'use strict';

  const API_LIST = [
    ['GET', '/api/products', '分页查询商品，支持关键字 / 分类 / 低库存 / 排序'],
    ['GET', '/api/products/:id', '按 ID 查询单个商品'],
    ['POST', '/api/products', '新增商品'],
    ['PUT', '/api/products/:id', '修改商品信息'],
    ['DELETE', '/api/products/:id', '删除商品'],
    ['POST', '/api/products/:id/stocktake', '盘点更新库存并写入变动记录'],
    ['GET', '/api/users', '分页查询员工'],
    ['POST', '/api/users', '添加员工'],
    ['PUT', '/api/users/:id', '修改员工信息'],
    ['DELETE', '/api/users/:id', '删除员工'],
    ['GET', '/api/logs', '查询盘点记录'],
    ['GET', '/api/stats', '仪表盘聚合统计'],
    ['GET', '/api/export/products.csv', '导出商品清单 CSV']
  ];

  function methodClass(method) {
    if (method === 'GET') return 'get';
    if (method === 'POST') return 'post';
    if (method === 'PUT') return 'put';
    return 'del';
  }

  function render(view) {
    view.innerHTML = `
      <div class="about-hero">
        <h2>超市智能库存盘点系统</h2>
        <p>
          本项目来源于我在欣欣批发购物超市的库存管理实习。传统盘点是“纸笔清点 + 手工录入 Excel”，
          速度慢、易出错、难追溯。这个系统把盘点流程搬到浏览器里：商品与员工信息可增删改查，
          每次盘点自动留痕，库存不足立即预警。系统采用前后端分离架构，
          前端负责界面交互，后端提供 RESTful API 并操作数据库。
        </p>
        <div class="about-tags">
          <span>HTML / CSS / JavaScript</span>
          <span>Node.js</span>
          <span>Express</span>
          <span>SQLite</span>
          <span>RESTful API</span>
          <span>Git 版本管理</span>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>项目要解决的问题</h2></div>
          <div class="card-body">
            <div class="info-list">
              <div class="row"><span class="k">效率低</span><span class="v">全场盘点耗时两三小时，纸笔记录后还要二次录入，改为浏览器即时录入。</span></div>
              <div class="row"><span class="k">易出错</span><span class="v">数字写错、漏记难以发现，系统对输入做严格校验，变动超过 30% 二次确认。</span></div>
              <div class="row"><span class="k">难追溯</span><span class="v">不知道谁在什么时候改过库存，系统为每次变动写入盘点记录。</span></div>
              <div class="row"><span class="k">数据孤岛</span><span class="v">数据只在个人电脑的表格里，改为存入数据库，换台电脑打开网页依然是最新数据。</span></div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>技术栈说明</h2></div>
          <div class="card-body">
            <div class="info-list">
              <div class="row"><span class="k">前端</span><span class="v">原生 HTML + CSS + JavaScript，hash 路由实现单页应用，无框架依赖</span></div>
              <div class="row"><span class="k">后端</span><span class="v">Node.js 22 + Express 4，分层组织路由与校验逻辑</span></div>
              <div class="row"><span class="k">数据库</span><span class="v">SQLite（better-sqlite3 驱动），三张表：products / users / stock_logs</span></div>
              <div class="row"><span class="k">接口风格</span><span class="v">RESTful，统一 <code>{ success, message, data }</code> 返回结构</span></div>
              <div class="row"><span class="k">版本管理</span><span class="v">Git，按功能模块分阶段提交，可在 GitHub 查看完整提交历史</span></div>
            </div>
          </div>
        </section>
      </div>

      <section class="card" style="margin-bottom:16px">
        <div class="card-head">
          <h2>系统架构图</h2>
          <span class="sub">浏览器 → Express 服务 → SQLite 数据库</span>
        </div>
        <div class="card-body">
          <img class="arch-img" src="img/architecture.svg" alt="系统架构图">
        </div>
      </section>

      <section class="card" style="margin-bottom:16px">
        <div class="card-head"><h2>RESTful 接口一览</h2><span class="sub">共 13 个业务接口</span></div>
        <div class="table-wrap api-table">
          <table>
            <thead><tr><th style="width:88px">方法</th><th style="width:280px">路径</th><th>说明</th></tr></thead>
            <tbody>
              ${API_LIST.map(([method, path, desc]) => `
                <tr>
                  <td><span class="method ${methodClass(method)}">${method}</span></td>
                  <td><code>${path}</code></td>
                  <td class="cell-sub">${desc}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>本地运行方式</h2></div>
          <div class="card-body">
            <div class="code-block"><span class="cmt"># 1. 安装依赖</span>
npm install

<span class="cmt"># 2. 启动服务（默认 3000 端口）</span>
npm start

<span class="cmt"># 3. 浏览器打开</span>
http://localhost:3000

<span class="cmt"># 4. 需要恢复演示数据时</span>
npm run reset-db</div>
            <p class="health-tip" style="margin-top:10px">
              也可以在 VS Code 中打开本文件夹，按 F5 选择 Node.js 直接调试 server/app.js。
            </p>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>项目目录结构</h2></div>
          <div class="card-body">
            <div class="code-block">supermarket-inventory-system/
├── server/            <span class="cmt"># 后端</span>
│   ├── app.js         <span class="cmt"># 应用入口</span>
│   ├── db.js          <span class="cmt"># 建表与初始化</span>
│   ├── routes/        <span class="cmt"># 四组业务路由</span>
│   └── utils/         <span class="cmt"># 参数校验</span>
├── public/            <span class="cmt"># 前端</span>
│   ├── index.html
│   ├── css/style.css
│   └── js/            <span class="cmt"># 按页面拆分模块</span>
├── test/              <span class="cmt"># 接口自动化测试</span>
├── docs/              <span class="cmt"># 项目文档与架构图</span>
└── data/              <span class="cmt"># SQLite 数据文件</span></div>
          </div>
        </section>
      </div>

      <section class="card" style="margin-top:16px">
        <div class="card-head"><h2>版本管理</h2></div>
        <div class="card-body">
          <div class="info-list">
            <div class="row"><span class="k">代码仓库</span><span class="v">
              <a class="link-btn" href="https://github.com/qiuchunbo08-afk/supermarket-inventory-system" target="_blank" rel="noreferrer">
                github.com/qiuchunbo08-afk/supermarket-inventory-system ↗
              </a>
            </span></div>
            <div class="row"><span class="k">提交规范</span><span class="v">feat / fix / docs / test / chore，按“数据库 → 接口 → 页面 → 文档 → 测试”的顺序分阶段提交</span></div>
            <div class="row"><span class="k">项目文档</span><span class="v">见仓库 docs/ 目录：项目文档、接口文档、数据库设计、测试记录</span></div>
          </div>
        </div>
      </section>
    `;
  }

  global.About = { render };
})(window);