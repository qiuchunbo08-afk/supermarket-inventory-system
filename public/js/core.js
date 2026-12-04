/* ============================================================
   core.js —— 前端基础能力
   1) API 客户端：统一封装 fetch，统一处理错误与返回结构
   2) UI 工具：转义、提示、弹窗、确认框、分页、日期格式化
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- API 客户端 ---------------- */
  const BASE = '/api';

  async function request(path, options = {}) {
    const { method = 'GET', body, query } = options;
    let url = BASE + path;

    if (query) {
      const qs = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') qs.append(key, value);
      });
      const str = qs.toString();
      if (str) url += `?${str}`;
    }

    const config = { method, headers: {} };
    if (body !== undefined) {
      config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(url, config);
    } catch (err) {
      throw new Error('无法连接服务器，请确认后端已启动（npm start）');
    }

    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch (err) {
      throw new Error('服务器返回了无法解析的内容');
    }

    if (!res.ok || json.success === false) {
      throw new Error(json.message || `请求失败（HTTP ${res.status}）`);
    }
    return json.data === undefined ? json : json.data;
  }

  const API = {
    stats: () => request('/stats'),
    health: () => request('/health'),

    products: {
      list: (query) => request('/products', { query }),
      get: (id) => request(`/products/${id}`),
      create: (data) => request('/products', { method: 'POST', body: data }),
      update: (id, data) => request(`/products/${id}`, { method: 'PUT', body: data }),
      remove: (id) => request(`/products/${id}`, { method: 'DELETE' }),
      stocktake: (id, data) => request(`/products/${id}/stocktake`, { method: 'POST', body: data }),
      categories: () => request('/products/categories')
    },

    users: {
      list: (query) => request('/users', { query }),
      get: (id) => request(`/users/${id}`),
      create: (data) => request('/users', { method: 'POST', body: data }),
      update: (id, data) => request(`/users/${id}`, { method: 'PUT', body: data }),
      remove: (id) => request(`/users/${id}`, { method: 'DELETE' })
    },

    logs: {
      list: (query) => request('/logs', { query }),
      summary: () => request('/logs/summary')
    }
  };

  /* ---------------- 通用工具 ---------------- */
  /** 转义 HTML，防止商品名/备注里的特殊字符破坏页面（XSS 防护） */
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 只保留 "MM-DD HH:mm" 这种紧凑时间 */
  function shortTime(value) {
    if (!value) return '—';
    return String(value).slice(5, 16);
  }

  function fullTime(value) {
    if (!value) return '—';
    return String(value).slice(0, 16);
  }

  function debounce(fn, delay = 300) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function money(value) {
    return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /* ---------------- Toast 轻提示 ---------------- */
  function toast(message, type = 'success') {
    const host = document.getElementById('toastHost');
    if (!host) return;

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icon = type === 'error' ? '⚠' : type === 'warn' ? '!' : '✓';
    el.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
    host.appendChild(el);

    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 240);
    }, 2600);
  }

  /* ---------------- 弹窗 ---------------- */
  function openModal({ title, subtitle = '', body = '', footer = '', wide = false, onClose }) {
    const host = document.getElementById('modalHost');
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = `
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h3>${escapeHtml(title)}</h3>
            ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
          </div>
          <button class="modal-close" type="button" aria-label="关闭">×</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>`;

    host.appendChild(mask);
    document.body.style.overflow = 'hidden';

    function close() {
      mask.remove();
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (onClose) onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }

    mask.querySelector('.modal-close').addEventListener('click', close);
    mask.addEventListener('mousedown', (e) => {
      if (e.target === mask) close();
    });
    document.addEventListener('keydown', onKey);

    return { el: mask, root: mask.querySelector('.modal'), close };
  }

  /** 确认对话框，返回 Promise<boolean> */
  function confirmDialog({ title = '确认操作', message = '', confirmText = '确认', cancelText = '取消', danger = false }) {
    return new Promise((resolve) => {
      let result = false; // 先记结果再关闭，避免关闭回调把结果覆盖成 false

      const modal = openModal({
        title,
        body: `<div class="confirm-body">${message}</div>`,
        footer: `
          <button class="btn ghost" data-act="cancel" type="button">${escapeHtml(cancelText)}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-act="ok" type="button">${escapeHtml(confirmText)}</button>
        `,
        onClose: () => resolve(result)
      });

      modal.root.querySelectorAll('[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          result = btn.dataset.act === 'ok';
          modal.close();
        });
      });
      modal.root.querySelector('[data-act="ok"]').focus();
    });
  }

  /* ---------------- 分页组件 ---------------- */
  /** 生成分页 HTML，页码超过 5 个时用省略号折叠 */
  function pagerHtml({ page, totalPages, total, pageSize }) {
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(total, page * pageSize);
    const nums = [];
    const push = (n) => nums.push(`<button data-page="${n}" class="${n === page ? 'active' : ''}" type="button">${n}</button>`);

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) push(i);
    } else if (page <= 4) {
      for (let i = 1; i <= 5; i += 1) push(i);
      nums.push('<span style="color:var(--muted)">…</span>');
      push(totalPages);
    } else if (page >= totalPages - 3) {
      push(1);
      nums.push('<span style="color:var(--muted)">…</span>');
      for (let i = totalPages - 4; i <= totalPages; i += 1) push(i);
    } else {
      push(1);
      nums.push('<span style="color:var(--muted)">…</span>');
      for (let i = page - 1; i <= page + 1; i += 1) push(i);
      nums.push('<span style="color:var(--muted)">…</span>');
      push(totalPages);
    }

    return `
      <div class="pager">
        <span class="info">共 ${total} 条 · 当前 ${from}-${to} 条</span>
        <div class="pages">
          <button data-page="${page - 1}" type="button" ${page <= 1 ? 'disabled' : ''}>上一页</button>
          ${nums.join('')}
          <button data-page="${page + 1}" type="button" ${page >= totalPages ? 'disabled' : ''}>下一页</button>
        </div>
      </div>`;
  }

  /** 给分页容器绑定点击事件 */
  function bindPager(container, onPage) {
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-page]');
      if (!btn || btn.disabled) return;
      const page = Number(btn.dataset.page);
      if (Number.isInteger(page) && page > 0) onPage(page);
    });
  }

  global.API = API;
  global.UI = {
    escapeHtml,
    shortTime,
    fullTime,
    debounce,
    money,
    toast,
    openModal,
    confirmDialog,
    pagerHtml,
    bindPager
  };
})(window);