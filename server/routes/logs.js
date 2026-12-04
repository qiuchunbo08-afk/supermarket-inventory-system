/**
 * 盘点记录接口
 * ------------------------------------------------------------
 * GET /api/logs   分页查询盘点历史（支持商品名 / 操作人关键字、动作类型筛选）
 * GET /api/logs/summary  记录总数与今日变动统计
 */
const express = require('express');
const { db } = require('../db');
const { clean, pickEnum } = require('../utils/validate');

const router = express.Router();

const ACTIONS = ['全部', '新增商品', '初始入库', '盘点更新', '编辑修改', '删除商品'];

router.get('/', (req, res) => {
  const keyword = clean(req.query.keyword);
  const action = clean(req.query.action);

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 10));

  const conditions = [];
  const params = {};
  if (keyword) {
    conditions.push("(product_name LIKE @kw OR operator LIKE @kw OR IFNULL(note, '') LIKE @kw)");
    params.kw = `%${keyword}%`;
  }
  if (action && ACTIONS.includes(action) && action !== '全部') {
    conditions.push('action = @action');
    params.action = action;
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS count FROM stock_logs ${where}`).get(params).count;
  const list = db.prepare(`
    SELECT * FROM stock_logs ${where}
    ORDER BY id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });

  res.json({
    success: true,
    data: { list, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
  });
});

router.get('/summary', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS c FROM stock_logs').get().c;
  const today = db.prepare(`
    SELECT COUNT(*) AS c FROM stock_logs WHERE date(created_at) = date('now', 'localtime')
  `).get().c;
  const increase = db.prepare(`
    SELECT IFNULL(SUM(change_qty), 0) AS s FROM stock_logs WHERE change_qty > 0
  `).get().s;
  const decrease = db.prepare(`
    SELECT IFNULL(SUM(-change_qty), 0) AS s FROM stock_logs WHERE change_qty < 0
  `).get().s;

  res.json({ success: true, data: { total, today, increase, decrease } });
});

module.exports = router;