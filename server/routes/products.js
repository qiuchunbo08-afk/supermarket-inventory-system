/**
 * 商品模块 RESTful 接口
 * ------------------------------------------------------------
 * GET    /api/products            分页查询（支持关键字 / 分类 / 只看低库存 / 排序）
 * GET    /api/products/categories 分类列表与各分类商品数
 * GET    /api/products/:id        查询单个商品
 * POST   /api/products            新增商品
 * PUT    /api/products/:id        修改商品
 * DELETE /api/products/:id        删除商品
 * POST   /api/products/:id/stocktake  盘点更新（写库存 + 记日志）
 */
const express = require('express');
const { db } = require('../db');
const {
  ApiError, clean, requireText, requireInt, requirePrice, requireId, pickEnum
} = require('../utils/validate');

const router = express.Router();

const SORTABLE = ['updated_at', 'name', 'quantity', 'price', 'category'];

/* 所有写日志的地方共用同一条语句 */
const insertLog = db.prepare(`
  INSERT INTO stock_logs (product_id, product_name, old_quantity, new_quantity, change_qty, action, operator, note)
  VALUES (@product_id, @product_name, @old_quantity, @new_quantity, @change_qty, @action, @operator, @note)
`);

function writeLog({ productId, productName, oldQty, newQty, action, operator, note }) {
  insertLog.run({
    product_id: productId,
    product_name: productName,
    old_quantity: oldQty,
    new_quantity: newQty,
    change_qty: newQty - oldQty,
    action,
    operator: clean(operator) || '店长',
    note: clean(note) || null
  });
}

/** 统一读取并校验商品表单字段 */
function readProductBody(body, { partial = false } = {}) {
  const data = {};

  if (!partial || body.name !== undefined) {
    data.name = requireText(body.name, '商品名称', { max: 50 });
  }
  if (!partial || body.category !== undefined) {
    data.category = clean(body.category) ? requireText(body.category, '分类', { max: 20 }) : '未分类';
  }
  if (!partial || body.quantity !== undefined) {
    data.quantity = requireInt(body.quantity ?? 0, '库存数量');
  }
  if (!partial || body.threshold !== undefined) {
    data.threshold = requireInt(body.threshold ?? 10, '安全库存');
  }
  if (!partial || body.price !== undefined) {
    data.price = requirePrice(body.price ?? 0, '单价');
  }
  if (!partial || body.unit !== undefined) {
    data.unit = clean(body.unit) ? requireText(body.unit, '单位', { max: 10 }) : '件';
  }
  if (body.barcode !== undefined) {
    data.barcode = clean(body.barcode) || null;
  }
  if (body.remark !== undefined) {
    data.remark = clean(body.remark) || null;
  }
  return data;
}

function findProduct(id) {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!row) throw new ApiError(404, '商品不存在或已被删除');
  return row;
}

/* ---------------- 查询列表 ---------------- */
router.get('/', (req, res) => {
  const keyword = clean(req.query.keyword);
  const category = clean(req.query.category);
  const lowOnly = req.query.low === '1' || req.query.low === 'true';
  const sort = pickEnum(req.query.sort, SORTABLE, 'updated_at');
  const order = req.query.order === 'asc' ? 'ASC' : 'DESC';

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 8));

  const conditions = [];
  const params = {};

  if (keyword) {
    conditions.push("(name LIKE @kw OR category LIKE @kw OR IFNULL(barcode, '') LIKE @kw)");
    params.kw = `%${keyword}%`;
  }
  if (category) {
    conditions.push('category = @category');
    params.category = category;
  }
  if (lowOnly) {
    conditions.push('quantity <= threshold');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS count FROM products ${where}`).get(params).count;
  const list = db.prepare(`
    SELECT * FROM products ${where}
    ORDER BY ${sort} ${order}, id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });

  res.json({
    success: true,
    data: {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    }
  });
});

/* ---------------- 分类统计 ---------------- */
router.get('/categories', (req, res) => {
  const rows = db.prepare(`
    SELECT category, COUNT(*) AS count, IFNULL(SUM(quantity), 0) AS quantity
    FROM products
    GROUP BY category
    ORDER BY count DESC, category ASC
  `).all();
  res.json({ success: true, data: rows });
});

/* ---------------- 查询单个 ---------------- */
router.get('/:id', (req, res) => {
  res.json({ success: true, data: findProduct(requireId(req.params.id)) });
});

/* ---------------- 新增 ---------------- */
router.post('/', (req, res) => {
  const data = readProductBody(req.body);
  const exists = db.prepare('SELECT id FROM products WHERE name = ? AND category = ?')
    .get(data.name, data.category);
  if (exists) throw new ApiError(409, '同一分类下已存在同名商品');

  const info = db.prepare(`
    INSERT INTO products (name, category, barcode, unit, quantity, threshold, price, remark)
    VALUES (@name, @category, @barcode, @unit, @quantity, @threshold, @price, @remark)
  `).run({
    name: data.name,
    category: data.category,
    barcode: data.barcode || null,
    unit: data.unit,
    quantity: data.quantity,
    threshold: data.threshold,
    price: data.price,
    remark: data.remark || null
  });

  const created = findProduct(info.lastInsertRowid);
  writeLog({
    productId: created.id,
    productName: created.name,
    oldQty: 0,
    newQty: created.quantity,
    action: '新增商品',
    operator: req.body.operator,
    note: '新建商品并录入期初库存'
  });

  res.status(201).json({ success: true, message: '添加成功', data: created });
});

/* ---------------- 修改 ---------------- */
router.put('/:id', (req, res) => {
  const id = requireId(req.params.id);
  const before = findProduct(id);
  const data = readProductBody(req.body, { partial: true });

  const name = data.name ?? before.name;
  const category = data.category ?? before.category;

  const duplicate = db.prepare('SELECT id FROM products WHERE name = ? AND category = ? AND id <> ?')
    .get(name, category, id);
  if (duplicate) throw new ApiError(409, '同一分类下已存在同名商品');

  db.prepare(`
    UPDATE products SET
      name = @name, category = @category, barcode = @barcode, unit = @unit,
      quantity = @quantity, threshold = @threshold, price = @price, remark = @remark,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `).run({
    id,
    name,
    category,
    barcode: data.barcode !== undefined ? data.barcode : before.barcode,
    unit: data.unit ?? before.unit,
    quantity: data.quantity ?? before.quantity,
    threshold: data.threshold ?? before.threshold,
    price: data.price ?? before.price,
    remark: data.remark !== undefined ? data.remark : before.remark
  });

  const after = findProduct(id);
  if (after.quantity !== before.quantity) {
    writeLog({
      productId: id,
      productName: after.name,
      oldQty: before.quantity,
      newQty: after.quantity,
      action: '编辑修改',
      operator: req.body.operator,
      note: '编辑商品信息时同步调整库存'
    });
  }

  res.json({ success: true, message: '修改成功', data: after });
});

/* ---------------- 删除 ---------------- */
router.delete('/:id', (req, res) => {
  const id = requireId(req.params.id);
  const product = findProduct(id);

  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  writeLog({
    productId: null,
    productName: product.name,
    oldQty: product.quantity,
    newQty: 0,
    action: '删除商品',
    operator: req.query.operator || req.body?.operator,
    note: '商品已下架，历史记录保留'
  });

  res.json({ success: true, message: `已删除「${product.name}」` });
});

/* ---------------- 盘点更新 ---------------- */
router.post('/:id/stocktake', (req, res) => {
  const id = requireId(req.params.id);
  const product = findProduct(id);
  const quantity = requireInt(req.body.quantity, '盘点数量');

  db.prepare(`
    UPDATE products SET quantity = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `).run(quantity, id);

  writeLog({
    productId: id,
    productName: product.name,
    oldQty: product.quantity,
    newQty: quantity,
    action: '盘点更新',
    operator: req.body.operator,
    note: req.body.note
  });

  res.json({
    success: true,
    message: `「${product.name}」盘点完成：${product.quantity} → ${quantity}`,
    data: findProduct(id)
  });
});

module.exports = router;