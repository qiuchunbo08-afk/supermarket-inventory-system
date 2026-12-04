/**
 * 数据导出接口
 * ------------------------------------------------------------
 * GET /api/export/products.csv  导出商品清单
 * GET /api/export/logs.csv      导出盘点记录
 * 中文内容加 BOM(\uFEFF)，Excel 双击打开不乱码。
 */
const express = require('express');
const { db } = require('../db');

const router = express.Router();

/** CSV 字段转义：包含逗号、引号、换行时用双引号包裹 */
function cell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function sendCsv(res, filename, header, rows) {
  const lines = [header.join(','), ...rows.map((row) => row.map(cell).join(','))];
  const csv = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}

router.get('/products.csv', (req, res) => {
  const rows = db.prepare(`
    SELECT id, name, category, barcode, unit, quantity, threshold, price, updated_at
    FROM products ORDER BY category, id
  `).all();

  sendCsv(
    res,
    'products.csv',
    ['编号', '商品名称', '分类', '条码', '单位', '库存数量', '安全库存', '单价(元)', '最后更新'],
    rows.map((r) => [r.id, r.name, r.category, r.barcode || '', r.unit, r.quantity, r.threshold, r.price, r.updated_at])
  );
});

router.get('/logs.csv', (req, res) => {
  const rows = db.prepare('SELECT * FROM stock_logs ORDER BY id DESC').all();
  sendCsv(
    res,
    'stock-logs.csv',
    ['编号', '商品名称', '原数量', '新数量', '变动', '类型', '操作人', '备注', '时间'],
    rows.map((r) => [r.id, r.product_name, r.old_quantity, r.new_quantity, r.change_qty, r.action, r.operator, r.note || '', r.created_at])
  );
});

module.exports = router;