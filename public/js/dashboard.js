/* ============================================================
   dashboard.js —— 仪表盘
   数据来源：GET /api/stats（一次请求返回所有聚合指标）
   ============================================================ */
(function (global) {
  'use strict';

  const { escapeHtml, shortTime, money } = global.UI;

  function statCard({ icon, tone, value, unit, label }) {
    return `
      <div class="stat-card">
        <div class="stat-icon ${tone}">${icon}</div>
        <div class="stat-meta">
          <div class="stat-value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
          <div class="stat-label">${label}</div>
        </div>
      </div>`;
  }

  function renderCategoryChart(list) {
    if (!list.length) return '<div class="empty"><span class="emoji">○</span><p>暂无分类数据</p></div>';
    const max = Math.max(...list.map((item) => item.quantity), 1);
    return `<div class="cat-chart">
      ${list.map((item) => `
        <div class="cat-row">
          <span class="cat-name" title="${escapeHtml(item.category)}">${escapeHtml(item.category)}</span>
          <div class="cat-track"><div class="cat-fill" style="width:${Math.max(4, (item.quantity / max) * 100)}%"></div></div>
          <span class="cat-num">${item.count} 种 / ${item.quantity}</span>
        </div>`).join('')}
    </div>`;
  }

  function renderTopProducts(list) {
    if (!list.length) return '<div class="empty"><span class="emoji">○</span><p>还没有商品数据</p></div>';
    return `<div class="table-wrap">
      <table>
        <thead><tr><th style="width:38px">#</th><th>商品名称</th><th>分类</th><th class="num">库存</th></tr></thead>
        <tbody>
          ${list.map((item, index) => `
            <tr>
              <td class="cell-sub">${index + 1}</td>
              <td class="cell-strong">${escapeHtml(item.name)}</td>
              <td><span class="badge">${escapeHtml(item.category)}</span></td>
              <td class="num"><strong>${item.quantity}</strong> <span class="cell-sub">${escapeHtml(item.unit)}</span></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  }

  function renderLowStock(list) {
    if (!list.length) {
      return '<div class="empty"><span class="emoji">✓</span><p>所有商品库存充足，无需补货</p></div>';
    }
    return `<div class="low-list">
      ${list.map((item) => `
        <div class="low-item">
          <span class="name">${escapeHtml(item.name)}</span>
          <span class="badge gray">${escapeHtml(item.category)}</span>
          <span class="qty">${item.quantity} / 安全 ${item.threshold}</span>
        </div>`).join('')}
      <a class="link-btn" href="#/products?low=1" style="align-self:flex-end;margin-top:4px;">查看全部低库存 →</a>
    </div>`;
  }

  function renderTimeline(list) {
    if (!list.length) return '<div class="empty"><span class="emoji">○</span><p>暂无盘点记录</p></div>';
    return `<div class="timeline">
      ${list.map((log) => {
        const delta = log.change_qty > 0 ? `+${log.change_qty}` : `${log.change_qty}`;
        const color = log.change_qty > 0 ? 'var(--brand-strong)' : log.change_qty < 0 ? 'var(--danger)' : 'var(--muted)';
        return `
          <div class="tl-item">
            <div class="tl-title">${escapeHtml(log.product_name)}
              <span style="color:${color};font-weight:700;margin-left:6px;font-variant-numeric:tabular-nums;">${log.change_qty === 0 ? '' : delta}</span>
            </div>
            <div class="tl-meta">${escapeHtml(log.action)} · ${escapeHtml(log.operator)} · ${shortTime(log.created_at)}</div>
          </div>`;
      }).join('')}
    </div>`;
  }

  async function render(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div><p>正在读取库存数据…</p></div>';

    let data;
    try {
      data = await API.stats();
    } catch (err) {
      view.innerHTML = `<div class="card"><div class="empty"><span class="emoji">!</span><p>${escapeHtml(err.message)}</p></div></div>`;
      return;
    }

    const { overview, healthScore, healthLabel, categoryStats, topProducts, lowStockList, recentLogs } = data;
    const avgQty = overview.totalProducts ? Math.round(overview.totalQuantity / overview.totalProducts) : 0;

    view.innerHTML = `
      <div class="stat-grid">
        ${statCard({ icon: '▣', tone: '', value: overview.totalProducts, unit: '种', label: '在库商品种类' })}
        ${statCard({ icon: '▤', tone: 'blue', value: overview.totalQuantity.toLocaleString(), unit: '件', label: '库存总量' })}
        ${statCard({ icon: '!', tone: 'red', value: overview.lowStockCount, unit: '种', label: '低库存预警' })}
        ${statCard({ icon: '☺', tone: 'amber', value: overview.userCount, unit: '人', label: '门店员工' })}
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>库存健康度</h2>
            <span class="sub">由低库存占比与平均库存综合计算</span>
          </div>
          <div class="card-body">
            <div class="health-box">
              <div class="health-row">
                <div class="health-score">${healthScore}<span> / 100</span></div>
                <span class="badge ${healthScore >= 80 ? 'green' : healthScore >= 60 ? 'blue' : 'amber'}">${escapeHtml(healthLabel)}</span>
              </div>
              <div class="health-track"><div class="health-fill" style="width:${healthScore}%"></div></div>
              <div class="health-list">
                <li><span>库存总价值</span><b>¥ ${money(overview.totalValue)}</b></li>
                <li><span>平均每种商品库存</span><b>${avgQty} 件</b></li>
                <li><span>低库存商品占比</span><b>${overview.totalProducts ? Math.round((overview.lowStockCount / overview.totalProducts) * 100) : 0}%</b></li>
                <li><span>商品分类数</span><b>${overview.categoryCount} 类</b></li>
              </div>
              <p class="health-tip">提示：低于安全库存的商品会在这里被标记，点击下方“低库存预警”可直接跳到商品管理处理补货。</p>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>分类库存分布</h2>
            <span class="sub">条形长度 = 该分类库存总量</span>
          </div>
          <div class="card-body">${renderCategoryChart(categoryStats)}</div>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>库存数量 TOP 8</h2>
            <span class="sub">按当前库存降序</span>
          </div>
          ${renderTopProducts(topProducts)}
        </section>

        <section class="card">
          <div class="card-head">
            <h2>低库存预警</h2>
            <span class="sub">库存 ≤ 安全库存</span>
          </div>
          <div class="card-body">${renderLowStock(lowStockList)}</div>
        </section>
      </div>

      <section class="card">
        <div class="card-head">
          <h2>最近盘点动态</h2>
          <a class="link-btn" href="#/logs">全部记录 →</a>
        </div>
        <div class="card-body">${renderTimeline(recentLogs)}</div>
      </section>
    `;
  }

  global.Dashboard = { render };
})(window);