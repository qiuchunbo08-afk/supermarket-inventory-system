/**
 * 应用入口
 * ------------------------------------------------------------
 * 后端职责：接收 HTTP 请求 → 校验参数 → 读写数据库 → 返回 JSON。
 * 前端通过 RESTful API 与后端通信，前后端完全分离。
 */
const path = require('path');
const express = require('express');

const productRoutes = require('./routes/products');
const userRoutes = require('./routes/users');
const logRoutes = require('./routes/logs');
const statsRoutes = require('./routes/stats');
const exportRoutes = require('./routes/export');
const { DB_FILE, db } = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

/* 简单的访问日志，方便演示时观察接口调用 */
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/api')) {
      console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
    }
  });
  next();
});

/* 静态资源：前端页面 */
app.use(express.static(path.join(__dirname, '..', 'public')));

/* 业务接口 */
app.get('/api/health', (req, res) => {
  const products = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  res.json({
    success: true,
    data: { status: 'ok', database: DB_FILE, products, time: new Date().toLocaleString('zh-CN') }
  });
});
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/export', exportRoutes);

/* 未匹配的接口统一返回 404 JSON，避免返回 HTML 让前端解析失败 */
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `接口不存在：${req.method} ${req.originalUrl}` });
});

/* 全局错误处理：把各种异常统一成 { success, message } 结构 */
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ success: false, message: '请求体不是合法的 JSON' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[服务器错误]', err);
  res.status(status).json({ success: false, message: err.message || '服务器内部错误' });
});

/* 只有直接运行本文件时才监听端口，方便测试脚本复用 app */
if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log('');
    console.log('  ┌────────────────────────────────────────────┐');
    console.log('  │   超市智能库存盘点系统 已启动               │');
    console.log(`  │   访问地址: http://localhost:${PORT}            │`);
    console.log('  │   按 Ctrl + C 停止服务                      │');
    console.log('  └────────────────────────────────────────────┘');
    console.log('');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`端口 ${PORT} 已被占用，可执行：set PORT=3001 && npm start`);
      process.exit(1);
    }
    throw err;
  });
}

module.exports = app;