/* ============================================================
   app.js —— 应用入口：路由、主题、侧边栏、公共交互
   ============================================================ */
(function (global) {
  'use strict';

  const routes = {
    dashboard: { title: '仪表盘', desc: '库存总览、健康度与低库存预警', render: (view, params) => Dashboard.render(view, params) },
    products: { title: '商品管理', desc: '商品信息的增删改查与盘点更新', render: (view, params) => Products.render(view, params) },
    users: { title: '用户管理', desc: '门店员工信息的增删改查', render: (view, params) => Users.render(view, params) },
    logs: { title: '盘点记录', desc: '每一次库存变动都可追溯', render: (view, params) => Logs.render(view, params) },
    about: { title: '关于项目', desc: '技术栈、系统架构与接口说明', render: (view) => About.render(view) }
  };

  const view = document.getElementById('view');
  const pageTitle = document.getElementById('pageTitle');
  const pageDesc = document.getElementById('pageDesc');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');

  /* ---------------- 路由 ---------------- */
  function parseHash() {
    const raw = global.location.hash.replace(/^#\/?/, '');
    const [path, queryString] = raw.split('?');
    const params = {};
    new URLSearchParams(queryString || '').forEach((value, key) => { params[key] = value; });
    return { name: path || 'dashboard', params };
  }

  async function router() {
    const { name, params } = parseHash();
    const route = routes[name] || routes.dashboard;

    /* 切换页面时关掉残留的弹窗，避免遮罩挡住新页面 */
    document.querySelectorAll('#modalHost .modal-mask').forEach((el) => el.remove());
    document.body.style.overflow = '';

    pageTitle.textContent = route.title;
    pageDesc.textContent = route.desc;
    document.title = `${route.title} · 欣欣超市库存盘点系统`;

    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.route === (routes[name] ? name : 'dashboard'));
    });

    closeSidebar();

    try {
      await route.render(view, params);
    } catch (err) {
      view.innerHTML = `
        <div class="card"><div class="empty">
          <span class="emoji">!</span>
          <p>页面加载失败：${UI.escapeHtml(err.message)}</p>
        </div></div>`;
    }
    global.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.getElementById('themeText').textContent = theme === 'dark' ? '浅色模式' : '深色模式';
    document.getElementById('themeIcon').textContent = theme === 'dark' ? '☀' : '◐';
    localStorage.setItem('inventory_theme', theme);
  }

  function initTheme() {
    const saved = localStorage.getItem('inventory_theme');
    const preferDark = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (preferDark ? 'dark' : 'light'));

    document.getElementById('themeToggle').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------------- 侧边栏（移动端） ---------------- */
  function openSidebar() {
    sidebar.classList.add('open');
    overlay.classList.add('show');
  }
  function closeSidebar() {
    sidebar.classList.remove('open');
    overlay.classList.remove('show');
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    initTheme();

    document.getElementById('menuBtn').addEventListener('click', () => {
      sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
    });
    overlay.addEventListener('click', closeSidebar);

    document.getElementById('refreshBtn').addEventListener('click', () => {
      router();
      UI.toast('数据已刷新');
    });

    const now = new Date();
    const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
    document.getElementById('todayText').textContent =
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} 周${week}`;

    global.addEventListener('hashchange', router);

    if (!global.location.hash) global.location.replace('#/dashboard');
    router();
  }

  document.addEventListener('DOMContentLoaded', boot);
})(window);