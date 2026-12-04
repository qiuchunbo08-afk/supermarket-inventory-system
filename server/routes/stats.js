/**
 * 统计看板接口
 * ------------------------------------------------------------
 * GET /api/stats  一次性返回仪表盘需要的全部聚合数据
 * 健康度算法：低库存占比越低、平均库存越高，得分越高（0-100）
 */
const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const overview = db.prepare(`
    SELECT
      COUNT(*)                        AS totalProducts,
      IFNULL(SUM(quantity), 0)        AS totalQuantity,
      IFNULL(SUM(quantity * price),0) AS totalValue,
      IFNULL(SUM(CASE WHEN quantity <= threshold THEN 1 ELSE 0 END), 0) AS lowStockCount,
      COUNT(DISTINCT category)        AS categoryCount
    FROM products
  `).get();

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;

  const categoryStats = db.prepare(`
    SELECT category, COUNT(*) AS count, IFNULL(SUM(quantity), 0) AS quantity
    FROM products GROUP BY category ORDER BY quantity DESC
  `).all();

  const topProducts = db.prepare(`
    SELECT id, name, category, quantity, unit FROM products
    ORDER BY quantity DESC LIMIT 8
  `).all();

  const lowStockList = db.prepare(`
    SELECT id, name, category, quantity, threshold, unit FROM products
    WHERE quantity <= threshold ORDER BY (quantity - threshold) ASC LIMIT 6
  `).all();

  const recentLogs = db.prepare(`
    SELECT * FROM stock_logs ORDER BY id DESC LIMIT 8
  `).all();

  /* 健康度评分 */
  let healthScore = 0;
  if (overview.totalProducts > 0) {
    const lowRatio = overview.lowStockCount / overview.totalProducts;
    const avgQty = overview.totalQuantity / overview.totalProducts;
    const base = Math.max(0, 100 - lowRatio * 120);
    const bonus = Math.min(40, avgQty / 3);
    healthScore = Math.min(100, Math.round(base + bonus));
  }

  let healthLabel = '数据不足';
  if (healthScore >= 80) healthLabel = '库存非常健康';
  else if (healthScore >= 60) healthLabel = '状态良好';
  else if (healthScore >= 40) healthLabel = '需要关注';
  else if (overview.totalProducts > 0) healthLabel = '急需补货';

  res.json({
    success: true,
    data: {
      overview: { ...overview, userCount },
      healthScore,
      healthLabel,
      categoryStats,
      topProducts,
      lowStockList,
      recentLogs
    }
  });
});

module.exports = router;