/* ============================================================
   logs.js —— 盘点记录（库存变动追溯）
   对应接口：/api/logs、/api/logs/summary
   ============================================================ */
(function (global) {
  'use strict';

  const { escapeHtml, fullTime, debounce, toast, pagerHtml, bindPager } = global.UI;

  const ACTIONS = ['全部', '初始入库', '新增商品', '盘点更新', '编辑修改', '删除商品'];
  const state = { keyword: '', action: '', page: 1, pageSize: 10 };
  let viewEl = null;

  function shell() {
    return `
      <div class="stat-grid" id="logStats">
        <div class="stat-card"><div class="stat-icon">▤</div><div class="stat-meta"><div class="stat-value" id="lsTotal">—</div><div class="stat-label">累计变动记录</div></div></div>
        <div class="stat-card"><div class="stat-icon blue">◷</div><div class="stat-meta"><div class="stat-value" id="lsToday">—</div><div class="stat-label">今日盘点次数</div></div></div>
        <div class="stat-card"><div class="stat-icon">↑</div><div class="stat-meta"><div class="stat-value" id="lsIn">—</div><div class="stat-label">累计入库数量</div></div></div>
        <div class="stat-card"><div class="stat-icon red">↓</div><div class="stat-meta"><div class="stat-value" id="lsOut">—</div><div class="stat-label">累计减少数量</div></div></div>
      </div>

      <div class="page-head">
        <div class="filters">
          <input class="input search" id="lKeyword" placeholder="搜索商品 / 操作人 / 备注">
          <select class="select" id="lAction">
            ${ACTIONS.map((a) => `<option value="${a}">${a === '全部' ? '全部类型' : a}</option>`).join('')}
          </select>
        </div>
        <div class="page-actions">
          <button class="btn ghost" id="lExport" type="button">导出记录 CSV</button>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <h2>变动明细</h2>
          <span class="sub" id="lSummary">—</span>
        </div>
        <div id="lTable"><div class="loading-block"><div class="spinner"></div><p>加载记录…</p></div></div>
        <div id="lPager"></div>
      </section>`;
  }

  function tableHtml(data) {
    if (!data.list.length) {
      return `<div class="empty"><span class="emoji">▢</span><p>暂无盘点记录，去「商品管理」做一次盘点试试</p></div>`;
    }
    return `<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:130px">时间</th>
            <th>商品名称</th>
            <th style="width:98px">类型</th>
            <th style="width:68px" class="num">原数量</th>
            <th style="width:68px" class="num">新数量</th>
            <th style="width:72px" class="num">变动</th>
            <th style="width:88px">操作人</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          ${data.list.map((log) => {
            const delta = log.change_qty;
            const deltaText = delta > 0 ? `+${delta}` : `${delta}`;
            const color = delta > 0 ? 'var(--brand-strong)' : delta < 0 ? 'var(--danger)' : 'var(--muted)';
            const tone = log.action === '删除商品' ? 'red' : log.action === '初始入库' || log.action === '新增商品' ? 'green' : 'blue';
            return `
              <tr>
                <td class="cell-sub">${fullTime(log.created_at)}</td>
                <td class="cell-strong">${escapeHtml(log.product_name)}</td>
                <td><span class="badge ${tone}">${escapeHtml(log.action)}</span></td>
                <td class="num">${log.old_quantity}</td>
                <td class="num">${log.new_quantity}</td>
                <td class="num"><strong style="color:${color}">${deltaText}</strong></td>
                <td class="cell-sub">${escapeHtml(log.operator)}</td>
                <td class="cell-sub">${escapeHtml(log.note || '—')}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  async function loadSummary() {
    try {
      const s = await API.logs.summary();
      viewEl.querySelector('#lsTotal').textContent = s.total;
      viewEl.querySelector('#lsToday').textContent = s.today;
      viewEl.querySelector('#lsIn').textContent = s.increase;
      viewEl.querySelector('#lsOut').textContent = s.decrease;
    } catch (err) {
      /* 汇总失败不影响明细展示 */
    }
  }

  async function loadList() {
    const table = viewEl.querySelector('#lTable');
    const pager = viewEl.querySelector('#lPager');
    try {
      const data = await API.logs.list({
        keyword: state.keyword,
        action: state.action,
        page: state.page,
        pageSize: state.pageSize
      });
      state.page = data.page;
      table.innerHTML = tableHtml(data);
      pager.innerHTML = pagerHtml(data);
      viewEl.querySelector('#lSummary').textContent = `共 ${data.total} 条记录 · 第 ${data.page}/${data.totalPages} 页`;
    } catch (err) {
      table.innerHTML = `<div class="empty"><span class="emoji">!</span><p>${escapeHtml(err.message)}</p></div>`;
      pager.innerHTML = '';
    }
  }

  function bind() {
    viewEl.querySelector('#lKeyword').addEventListener('input', debounce((e) => {
      state.keyword = e.target.value.trim();
      state.page = 1;
      loadList();
    }, 320));

    viewEl.querySelector('#lAction').addEventListener('change', (e) => {
      state.action = e.target.value;
      state.page = 1;
      loadList();
    });

    viewEl.querySelector('#lExport').addEventListener('click', () => {
      window.location.href = '/api/export/logs.csv';
      toast('正在导出盘点记录 CSV');
    });

    bindPager(viewEl.querySelector('#lPager'), (page) => {
      state.page = page;
      loadList();
    });
  }

  async function render(view) {
    viewEl = view;
    state.keyword = '';
    state.action = '';
    state.page = 1;
    view.innerHTML = shell();
    bind();
    await Promise.all([loadSummary(), loadList()]);
  }

  global.Logs = { render };
})(window);