/* ============================================================
   users.js —— 用户（门店员工）管理
   对应接口：/api/users，完整演示增、删、改、查
   ============================================================ */
(function (global) {
  'use strict';

  const { escapeHtml, fullTime, debounce, toast, openModal, confirmDialog, pagerHtml, bindPager } = global.UI;

  const ROLES = ['店长', '收银员', '理货员', '库存管理员', '实习'];
  const STATUSES = ['在职', '实习', '离职'];

  const state = { keyword: '', status: '', page: 1, pageSize: 8 };
  let viewEl = null;

  function statusBadge(status) {
    const tone = status === '在职' ? 'green' : status === '实习' ? 'blue' : 'gray';
    return `<span class="badge ${tone}">${escapeHtml(status)}</span>`;
  }

  /* ---------------- 页面骨架 ---------------- */
  function shell() {
    return `
      <div class="page-head">
        <div class="filters">
          <input class="input search" id="uKeyword" placeholder="搜索姓名 / 工号 / 电话">
          <select class="select" id="uStatus">
            <option value="">全部状态</option>
            ${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}
          </select>
        </div>
        <div class="page-actions">
          <button class="btn primary" id="uCreate" type="button">＋ 添加用户</button>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <h2>员工信息</h2>
          <span class="sub" id="uSummary">—</span>
        </div>
        <div id="uTable"><div class="loading-block"><div class="spinner"></div><p>加载用户…</p></div></div>
        <div id="uPager"></div>
      </section>`;
  }

  /* ---------------- 表格 ---------------- */
  function tableHtml(data) {
    if (!data.list.length) {
      return `<div class="empty"><span class="emoji">▢</span><p>没有符合条件的员工，点击右上角「添加用户」新增</p></div>`;
    }
    return `<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:92px">工号</th>
            <th>姓名</th>
            <th style="width:110px">岗位</th>
            <th style="width:130px">联系电话</th>
            <th style="width:80px" class="center">状态</th>
            <th style="width:120px">创建时间</th>
            <th style="width:170px" class="num">操作</th>
          </tr>
        </thead>
        <tbody>
          ${data.list.map((user) => `
            <tr>
              <td class="cell-strong">${escapeHtml(user.employee_no)}</td>
              <td class="cell-strong">${escapeHtml(user.name)}</td>
              <td><span class="badge">${escapeHtml(user.role)}</span></td>
              <td class="cell-sub">${escapeHtml(user.phone || '—')}</td>
              <td class="center">${statusBadge(user.status)}</td>
              <td class="cell-sub">${fullTime(user.created_at).slice(0, 10)}</td>
              <td>
                <div class="row-actions">
                  <button class="link-btn" data-act="view" data-id="${user.id}">查看</button>
                  <button class="link-btn" data-act="edit" data-id="${user.id}">编辑</button>
                  <button class="link-btn danger" data-act="delete" data-id="${user.id}">删除</button>
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  }

  /* ---------------- 数据加载 ---------------- */
  async function loadList() {
    const table = viewEl.querySelector('#uTable');
    const pager = viewEl.querySelector('#uPager');
    try {
      const data = await API.users.list({
        keyword: state.keyword,
        status: state.status,
        page: state.page,
        pageSize: state.pageSize
      });
      state.page = data.page;
      table.innerHTML = tableHtml(data);
      pager.innerHTML = pagerHtml(data);
      viewEl.querySelector('#uSummary').textContent = `共 ${data.total} 名员工 · 第 ${data.page}/${data.totalPages} 页`;
    } catch (err) {
      table.innerHTML = `<div class="empty"><span class="emoji">!</span><p>${escapeHtml(err.message)}</p></div>`;
      pager.innerHTML = '';
    }
  }

  /* ---------------- 表单 ---------------- */
  function formHtml(user) {
    const u = user || { employee_no: '', name: '', role: '理货员', phone: '', status: '在职' };
    return `
      <form id="userForm" novalidate>
        <div class="form-grid">
          <div class="field">
            <label>员工工号 <span class="req">*</span></label>
            <input class="input" name="employee_no" maxlength="20" value="${escapeHtml(u.employee_no)}" placeholder="例如：XX006" required>
            <span class="hint">字母、数字或短横线，系统内唯一</span>
          </div>
          <div class="field">
            <label>姓名 <span class="req">*</span></label>
            <input class="input" name="name" maxlength="20" value="${escapeHtml(u.name)}" placeholder="员工姓名" required>
          </div>
          <div class="field">
            <label>岗位</label>
            <select class="select" name="role">
              ${ROLES.map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>状态</label>
            <select class="select" name="status">
              ${STATUSES.map((s) => `<option value="${s}" ${s === u.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field full">
            <label>联系电话</label>
            <input class="input" name="phone" maxlength="20" value="${escapeHtml(u.phone || '')}" placeholder="选填，例如：13800000000">
          </div>
        </div>
        <div class="form-error" id="uFormError"></div>
      </form>`;
  }

  function openUserForm(user) {
    const isEdit = Boolean(user);
    const modal = openModal({
      title: isEdit ? '编辑用户信息' : '添加用户',
      subtitle: isEdit ? `员工工号 ${user.employee_no}` : '新增员工后可参与盘点记录登记',
      body: formHtml(user),
      footer: `
        <button class="btn ghost" data-act="cancel" type="button">取消</button>
        <button class="btn primary" data-act="save" type="button">${isEdit ? '保存修改' : '确认添加'}</button>
      `
    });

    const form = modal.root.querySelector('#userForm');
    const errorBox = modal.root.querySelector('#uFormError');
    const saveBtn = modal.root.querySelector('[data-act="save"]');
    modal.root.querySelector('[data-act="cancel"]').addEventListener('click', modal.close);

    function showError(message) {
      errorBox.textContent = message;
      errorBox.classList.add('show');
    }

    saveBtn.addEventListener('click', async () => {
      const data = new FormData(form);
      const payload = {
        employee_no: (data.get('employee_no') || '').toString().trim(),
        name: (data.get('name') || '').toString().trim(),
        role: (data.get('role') || '理货员').toString(),
        status: (data.get('status') || '在职').toString(),
        phone: (data.get('phone') || '').toString().trim()
      };

      errorBox.classList.remove('show');
      if (!payload.employee_no) return showError('请填写员工工号');
      if (!payload.name) return showError('请填写姓名');

      saveBtn.disabled = true;
      saveBtn.textContent = '保存中…';

      try {
        if (isEdit) {
          await API.users.update(user.id, payload);
          toast(`「${payload.name}」信息已更新`);
        } else {
          await API.users.create(payload);
          toast(`已添加用户「${payload.name}」`);
        }
        modal.close();
        await loadList();
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? '保存修改' : '确认添加';
        showError(err.message);
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveBtn.click();
    });
  }

  /* ---------------- 查看详情 ---------------- */
  function openUserDetail(user) {
    const modal = openModal({
      title: `${user.name} 的员工信息`,
      subtitle: `工号 ${user.employee_no}`,
      body: `
        <div class="info-list">
          <div class="row"><span class="k">员工工号</span><span class="v">${escapeHtml(user.employee_no)}</span></div>
          <div class="row"><span class="k">姓名</span><span class="v">${escapeHtml(user.name)}</span></div>
          <div class="row"><span class="k">岗位</span><span class="v">${escapeHtml(user.role)}</span></div>
          <div class="row"><span class="k">状态</span><span class="v">${statusBadge(user.status)}</span></div>
          <div class="row"><span class="k">联系电话</span><span class="v">${escapeHtml(user.phone || '未填写')}</span></div>
          <div class="row"><span class="k">创建时间</span><span class="v">${fullTime(user.created_at)}</span></div>
          <div class="row"><span class="k">最近更新</span><span class="v">${fullTime(user.updated_at)}</span></div>
        </div>`,
      footer: `<button class="btn ghost" data-act="close" type="button">关闭</button>`
    });
    modal.root.querySelector('[data-act="close"]').addEventListener('click', modal.close);
  }

  /* ---------------- 删除 ---------------- */
  async function removeUser(id) {
    let user;
    try {
      user = await API.users.get(id);
    } catch (err) {
      return toast(err.message, 'error');
    }

    const ok = await confirmDialog({
      title: '删除用户',
      message: `确定删除员工「<strong>${escapeHtml(user.name)}</strong>」（${escapeHtml(user.employee_no)}）吗？删除后不可恢复。`,
      confirmText: '确认删除',
      danger: true
    });
    if (!ok) return;

    try {
      await API.users.remove(id);
      toast(`已删除用户「${user.name}」`);
      await loadList();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------------- 事件 ---------------- */
  function bind() {
    viewEl.querySelector('#uKeyword').addEventListener('input', debounce((e) => {
      state.keyword = e.target.value.trim();
      state.page = 1;
      loadList();
    }, 320));

    viewEl.querySelector('#uStatus').addEventListener('change', (e) => {
      state.status = e.target.value;
      state.page = 1;
      loadList();
    });

    viewEl.querySelector('#uCreate').addEventListener('click', () => openUserForm(null));

    viewEl.querySelector('#uTable').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const act = btn.dataset.act;

      if (act === 'delete') return removeUser(id);

      try {
        const user = await API.users.get(id);
        if (act === 'edit') openUserForm(user);
        if (act === 'view') openUserDetail(user);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    bindPager(viewEl.querySelector('#uPager'), (page) => {
      state.page = page;
      loadList();
    });
  }

  async function render(view) {
    viewEl = view;
    state.keyword = '';
    state.status = '';
    state.page = 1;
    view.innerHTML = shell();
    bind();
    await loadList();
  }

  global.Users = { render };
})(window);