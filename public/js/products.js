/* ============================================================
   products.js —— 商品管理（增删改查 + 盘点更新）
   对应接口：/api/products
   ============================================================ */
(function (global) {
  'use strict';

  const { escapeHtml, shortTime, fullTime, debounce, toast, openModal, confirmDialog, pagerHtml, bindPager, money } = global.UI;

  const SORTS = {
    latest: { sort: 'updated_at', order: 'desc' },
    qty_desc: { sort: 'quantity', order: 'desc' },
    qty_asc: { sort: 'quantity', order: 'asc' },
    name: { sort: 'name', order: 'asc' }
  };

  const state = {
    keyword: '',
    category: '',
    low: false,
    sortKey: 'latest',
    page: 1,
    pageSize: 8
  };

  let viewEl = null;

  /* ---------------- 页面骨架 ---------------- */
  function shell() {
    return `
      <div class="page-head">
        <div class="filters">
          <input class="input search" id="pKeyword" placeholder="搜索商品名称 / 分类 / 条码" value="${escapeHtml(state.keyword)}">
          <select class="select" id="pCategory"><option value="">全部分类</option></select>
          <select class="select" id="pSort">
            <option value="latest">最近更新</option>
            <option value="qty_desc">库存从高到低</option>
            <option value="qty_asc">库存从低到高</option>
            <option value="name">按名称排序</option>
          </select>
          <label class="check"><input type="checkbox" id="pLow" ${state.low ? 'checked' : ''}> 只看低库存</label>
        </div>
        <div class="page-actions">
          <button class="btn ghost" id="pExport" type="button">导出 CSV</button>
          <button class="btn primary" id="pCreate" type="button">＋ 新增商品</button>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <h2>商品清单</h2>
          <span class="sub" id="pSummary">—</span>
        </div>
        <div id="pTable"><div class="loading-block"><div class="spinner"></div><p>加载商品…</p></div></div>
        <div id="pPager"></div>
      </section>`;
  }

  /* ---------------- 表格 ---------------- */
  function tableHtml(data) {
    if (!data.list.length) {
      return `<div class="empty"><span class="emoji">▢</span><p>没有找到符合条件的商品，试试更换关键字或筛选条件</p></div>`;
    }

    return `<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:44px">#</th>
            <th>商品信息</th>
            <th style="width:88px">分类</th>
            <th style="width:120px">当前库存</th>
            <th style="width:90px" class="num">安全库存</th>
            <th style="width:92px" class="num">单价</th>
            <th style="width:118px">最后更新</th>
            <th style="width:186px" class="num">操作</th>
          </tr>
        </thead>
        <tbody>
          ${data.list.map((item) => {
            const low = item.quantity <= item.threshold;
            return `
            <tr data-id="${item.id}">
              <td class="cell-sub">${item.id}</td>
              <td>
                <div class="cell-strong">${escapeHtml(item.name)}</div>
                <div class="cell-sub">${escapeHtml(item.barcode || '无条码')} · ${escapeHtml(item.remark || '无备注')}</div>
              </td>
              <td><span class="badge">${escapeHtml(item.category)}</span></td>
              <td>
                <span class="qty-pill ${low ? 'low' : 'normal'}">${item.quantity}</span>
                <span class="cell-sub">${escapeHtml(item.unit)}</span>
              </td>
              <td class="num cell-sub">${item.threshold}</td>
              <td class="num">¥${money(item.price)}</td>
              <td class="cell-sub">${shortTime(item.updated_at)}</td>
              <td>
                <div class="row-actions">
                  <button class="link-btn" data-act="stocktake" data-id="${item.id}">盘点</button>
                  <button class="link-btn" data-act="edit" data-id="${item.id}">编辑</button>
                  <button class="link-btn danger" data-act="delete" data-id="${item.id}">删除</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  /* ---------------- 数据加载 ---------------- */
  async function loadList() {
    const table = viewEl.querySelector('#pTable');
    const pager = viewEl.querySelector('#pPager');
    table.classList.add('is-loading');

    const sorter = SORTS[state.sortKey] || SORTS.latest;

    try {
      const data = await API.products.list({
        keyword: state.keyword,
        category: state.category,
        low: state.low ? '1' : '',
        sort: sorter.sort,
        order: sorter.order,
        page: state.page,
        pageSize: state.pageSize
      });

      state.page = data.page;
      table.innerHTML = tableHtml(data);
      pager.innerHTML = pagerHtml(data);

      const summary = viewEl.querySelector('#pSummary');
      summary.textContent = `共 ${data.total} 种商品 · 第 ${data.page}/${data.totalPages} 页`;
    } catch (err) {
      table.innerHTML = `<div class="empty"><span class="emoji">!</span><p>${escapeHtml(err.message)}</p></div>`;
      pager.innerHTML = '';
    }
  }

  async function loadCategories() {
    const select = viewEl.querySelector('#pCategory');
    try {
      const list = await API.products.categories();
      const options = list.map((item) => `<option value="${escapeHtml(item.category)}">${escapeHtml(item.category)}（${item.count}）</option>`).join('');
      select.innerHTML = `<option value="">全部分类</option>${options}`;
      if (state.category) select.value = state.category;
    } catch (err) {
      /* 分类加载失败不阻断主流程 */
    }
  }

  /* ---------------- 新增 / 编辑表单 ---------------- */
  function formHtml(product) {
    const p = product || { name: '', category: '', barcode: '', unit: '件', quantity: 0, threshold: 10, price: 0, remark: '' };
    return `
      <form id="productForm" novalidate>
        <div class="form-grid">
          <div class="field">
            <label>商品名称 <span class="req">*</span></label>
            <input class="input" name="name" maxlength="50" value="${escapeHtml(p.name)}" placeholder="例如：康师傅红烧牛肉面" required>
          </div>
          <div class="field">
            <label>分类 <span class="req">*</span></label>
            <input class="input" name="category" maxlength="20" value="${escapeHtml(p.category)}" placeholder="例如：食品 / 饮品 / 日化" required>
          </div>
          <div class="field">
            <label>库存数量 <span class="req">*</span></label>
            <input class="input" name="quantity" type="number" min="0" step="1" value="${p.quantity}" required>
            <span class="hint">盘点时以实际清点数量为准</span>
          </div>
          <div class="field">
            <label>安全库存</label>
            <input class="input" name="threshold" type="number" min="0" step="1" value="${p.threshold}">
            <span class="hint">库存低于该值时触发预警</span>
          </div>
          <div class="field">
            <label>单位</label>
            <input class="input" name="unit" maxlength="10" value="${escapeHtml(p.unit)}" placeholder="件 / 瓶 / 袋">
          </div>
          <div class="field">
            <label>单价（元）</label>
            <input class="input" name="price" type="number" min="0" step="0.01" value="${p.price}">
          </div>
          <div class="field full">
            <label>商品条码</label>
            <input class="input" name="barcode" maxlength="30" value="${escapeHtml(p.barcode || '')}" placeholder="选填，扫描枪可直接录入">
          </div>
          <div class="field full">
            <label>备注</label>
            <textarea class="textarea" name="remark" maxlength="200" placeholder="选填，例如：临期需重点关注">${escapeHtml(p.remark || '')}</textarea>
          </div>
        </div>
        <div class="form-error" id="formError"></div>
      </form>`;
  }

  function readForm(form) {
    const data = new FormData(form);
    return {
      name: (data.get('name') || '').toString().trim(),
      category: (data.get('category') || '').toString().trim(),
      quantity: Number(data.get('quantity')),
      threshold: Number(data.get('threshold')),
      price: Number(data.get('price')),
      unit: (data.get('unit') || '件').toString().trim(),
      barcode: (data.get('barcode') || '').toString().trim(),
      remark: (data.get('remark') || '').toString().trim()
    };
  }

  function openProductForm(product) {
    const isEdit = Boolean(product);
    const modal = openModal({
      title: isEdit ? '编辑商品' : '新增商品',
      subtitle: isEdit ? `商品编号 ${product.id} · 最后更新 ${fullTime(product.updated_at)}` : '带 * 的为必填项，提交后会立即写入数据库',
      wide: true,
      body: formHtml(product),
      footer: `
        <button class="btn ghost" data-act="cancel" type="button">取消</button>
        <button class="btn primary" data-act="save" type="button">${isEdit ? '保存修改' : '确认添加'}</button>
      `
    });

    const form = modal.root.querySelector('#productForm');
    const errorBox = modal.root.querySelector('#formError');
    const saveBtn = modal.root.querySelector('[data-act="save"]');

    modal.root.querySelector('[data-act="cancel"]').addEventListener('click', modal.close);

    const submit = async () => {
      errorBox.classList.remove('show');

      const payload = readForm(form);
      if (!payload.name) return showError('请填写商品名称');
      if (!payload.category) return showError('请填写商品分类');
      if (!Number.isInteger(payload.quantity) || payload.quantity < 0) return showError('库存数量必须是不小于 0 的整数');
      if (!Number.isInteger(payload.threshold) || payload.threshold < 0) return showError('安全库存必须是不小于 0 的整数');
      if (Number.isNaN(payload.price) || payload.price < 0) return showError('单价必须是不小于 0 的数字');

      saveBtn.disabled = true;
      saveBtn.textContent = '保存中…';

      try {
        if (isEdit) {
          await API.products.update(product.id, payload);
          toast(`「${payload.name}」已更新`);
        } else {
          await API.products.create(payload);
          toast(`「${payload.name}」已添加`);
        }
        modal.close();
        await loadCategories();
        await loadList();
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? '保存修改' : '确认添加';
        showError(err.message);
      }
    };

    function showError(message) {
      errorBox.textContent = message;
      errorBox.classList.add('show');
    }

    saveBtn.addEventListener('click', submit);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });
  }

  /* ---------------- 盘点更新 ---------------- */
  function openStocktake(product) {
    const modal = openModal({
      title: '盘点更新',
      subtitle: `${product.name} · 当前库存 ${product.quantity} ${product.unit}`,
      body: `
        <form id="stocktakeForm" novalidate>
          <div class="field">
            <label>实际盘点数量 <span class="req">*</span></label>
            <input class="input" name="quantity" type="number" min="0" step="1" value="${product.quantity}" required>
            <span class="hint">盘点后系统会自动记录本次变动，可在「盘点记录」中追溯</span>
          </div>
          <div class="field" style="margin-top:14px">
            <label>操作人</label>
            <input class="input" name="operator" maxlength="20" value="邱春博" placeholder="填写盘点人姓名">
          </div>
          <div class="field" style="margin-top:14px">
            <label>备注</label>
            <textarea class="textarea" name="note" maxlength="200" placeholder="例如：晚间例行盘点 / 发现破损 3 件"></textarea>
          </div>
          <div class="form-error" id="formError"></div>
        </form>`,
      footer: `
        <button class="btn ghost" data-act="cancel" type="button">取消</button>
        <button class="btn primary" data-act="save" type="button">确认盘点</button>
      `
    });

    const form = modal.root.querySelector('#stocktakeForm');
    const errorBox = modal.root.querySelector('#formError');
    const saveBtn = modal.root.querySelector('[data-act="save"]');
    modal.root.querySelector('[data-act="cancel"]').addEventListener('click', modal.close);

    saveBtn.addEventListener('click', async () => {
      const data = new FormData(form);
      const quantity = Number(data.get('quantity'));
      errorBox.classList.remove('show');

      if (!Number.isInteger(quantity) || quantity < 0) {
        errorBox.textContent = '盘点数量必须是不小于 0 的整数';
        errorBox.classList.add('show');
        return;
      }

      const changeRate = product.quantity > 0 ? Math.abs(quantity - product.quantity) / product.quantity : 1;
      if (changeRate > 0.3) {
        const ok = await confirmDialog({
          title: '变动幅度较大',
          message: `「${escapeHtml(product.name)}」库存将从 <strong>${product.quantity}</strong> 变为 <strong>${quantity}</strong>，变动超过 30%，确认提交吗？`,
          confirmText: '确认提交'
        });
        if (!ok) return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = '提交中…';

      try {
        const result = await API.products.stocktake(product.id, {
          quantity,
          operator: (data.get('operator') || '').toString().trim(),
          note: (data.get('note') || '').toString().trim()
        });
        toast(`盘点完成：${product.quantity} → ${quantity}`, 'success');
        modal.close();
        await loadList();
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = '确认盘点';
        errorBox.textContent = err.message;
        errorBox.classList.add('show');
      }
    });
  }

  /* ---------------- 删除 ---------------- */
  async function removeProduct(id) {
    let product;
    try {
      product = await API.products.get(id);
    } catch (err) {
      toast(err.message, 'error');
      return;
    }

    const ok = await confirmDialog({
      title: '删除商品',
      message: `确定要删除「<strong>${escapeHtml(product.name)}</strong>」吗？<br>当前库存 ${product.quantity} ${escapeHtml(product.unit)}，删除后商品会下架，历史盘点记录仍会保留。`,
      confirmText: '确认删除',
      danger: true
    });
    if (!ok) return;

    try {
      await API.products.remove(id);
      toast(`已删除「${product.name}」`);
      await loadCategories();
      await loadList();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    viewEl.querySelector('#pKeyword').addEventListener('input', debounce((e) => {
      state.keyword = e.target.value.trim();
      state.page = 1;
      loadList();
    }, 320));

    viewEl.querySelector('#pCategory').addEventListener('change', (e) => {
      state.category = e.target.value;
      state.page = 1;
      loadList();
    });

    viewEl.querySelector('#pSort').addEventListener('change', (e) => {
      state.sortKey = e.target.value;
      state.page = 1;
      loadList();
    });

    viewEl.querySelector('#pLow').addEventListener('change', (e) => {
      state.low = e.target.checked;
      state.page = 1;
      loadList();
    });

    viewEl.querySelector('#pCreate').addEventListener('click', () => openProductForm(null));

    viewEl.querySelector('#pExport').addEventListener('click', () => {
      window.location.href = '/api/export/products.csv';
      toast('正在导出商品清单 CSV');
    });

    viewEl.querySelector('#pTable').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const act = btn.dataset.act;

      if (act === 'delete') return removeProduct(id);

      try {
        const product = await API.products.get(id);
        if (act === 'edit') openProductForm(product);
        if (act === 'stocktake') openStocktake(product);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    bindPager(viewEl.querySelector('#pPager'), (page) => {
      state.page = page;
      loadList();
      viewEl.querySelector('#pTable').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ---------------- 入口 ---------------- */
  async function render(view, params) {
    viewEl = view;
    state.keyword = '';
    state.category = '';
    state.low = params && params.low === '1';
    state.sortKey = 'latest';
    state.page = 1;

    view.innerHTML = shell();
    viewEl.querySelector('#pSort').value = state.sortKey;
    bind();
    await loadCategories();
    await loadList();
  }

  global.Products = { render };
})(window);