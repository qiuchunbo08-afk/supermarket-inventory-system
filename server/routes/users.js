/**
 * 用户（门店员工）模块接口
 * ------------------------------------------------------------
 * GET    /api/users        分页查询，支持关键字与状态筛选
 * GET    /api/users/:id    查询单个用户
 * POST   /api/users        添加用户
 * PUT    /api/users/:id    修改用户信息
 * DELETE /api/users/:id    删除用户
 */
const express = require('express');
const { db } = require('../db');
const { ApiError, clean, requireText, optionalPhone, requireId, pickEnum } = require('../utils/validate');

const router = express.Router();

const ROLES = ['店长', '收银员', '理货员', '库存管理员', '实习'];
const STATUSES = ['在职', '实习', '离职'];

function readUserBody(body, { partial = false } = {}) {
  const data = {};

  if (!partial || body.employee_no !== undefined) {
    const no = requireText(body.employee_no, '员工工号', { max: 20 });
    if (!/^[A-Za-z0-9-]{2,20}$/.test(no)) {
      throw new ApiError(400, '工号只能由字母、数字或短横线组成（2-20 位）');
    }
    data.employee_no = no.toUpperCase();
  }
  if (!partial || body.name !== undefined) {
    data.name = requireText(body.name, '姓名', { max: 20 });
  }
  if (body.role !== undefined) data.role = pickEnum(body.role, ROLES, '理货员');
  if (body.phone !== undefined) data.phone = optionalPhone(body.phone);
  if (body.status !== undefined) data.status = pickEnum(body.status, STATUSES, '在职');
  return data;
}

function findUser(id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!row) throw new ApiError(404, '用户不存在或已被删除');
  return row;
}

/* ---------------- 列表 ---------------- */
router.get('/', (req, res) => {
  const keyword = clean(req.query.keyword);
  const status = clean(req.query.status);

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 8));

  const conditions = [];
  const params = {};
  if (keyword) {
    conditions.push('(name LIKE @kw OR employee_no LIKE @kw OR IFNULL(phone, \'\') LIKE @kw)');
    params.kw = `%${keyword}%`;
  }
  if (status && STATUSES.includes(status)) {
    conditions.push('status = @status');
    params.status = status;
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS count FROM users ${where}`).get(params).count;
  const list = db.prepare(`
    SELECT * FROM users ${where}
    ORDER BY id ASC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });

  res.json({
    success: true,
    data: { list, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
  });
});

/* ---------------- 新增 ---------------- */
router.post('/', (req, res) => {
  const data = readUserBody(req.body);
  const exists = db.prepare('SELECT id FROM users WHERE employee_no = ?').get(data.employee_no);
  if (exists) throw new ApiError(409, `工号 ${data.employee_no} 已存在`);

  const info = db.prepare(`
    INSERT INTO users (employee_no, name, role, phone, status)
    VALUES (@employee_no, @name, @role, @phone, @status)
  `).run({
    employee_no: data.employee_no,
    name: data.name,
    role: data.role || '理货员',
    phone: data.phone || null,
    status: data.status || '在职'
  });

  res.status(201).json({ success: true, message: '用户添加成功', data: findUser(info.lastInsertRowid) });
});

/* ---------------- 查询单个 ---------------- */
router.get('/:id', (req, res) => {
  res.json({ success: true, data: findUser(requireId(req.params.id)) });
});

/* ---------------- 修改 ---------------- */
router.put('/:id', (req, res) => {
  const id = requireId(req.params.id);
  const before = findUser(id);
  const data = readUserBody(req.body, { partial: true });

  const employeeNo = data.employee_no ?? before.employee_no;
  const duplicate = db.prepare('SELECT id FROM users WHERE employee_no = ? AND id <> ?').get(employeeNo, id);
  if (duplicate) throw new ApiError(409, `工号 ${employeeNo} 已被其他用户占用`);

  db.prepare(`
    UPDATE users SET employee_no = @employee_no, name = @name, role = @role,
      phone = @phone, status = @status, updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `).run({
    id,
    employee_no: employeeNo,
    name: data.name ?? before.name,
    role: data.role ?? before.role,
    phone: data.phone !== undefined ? data.phone : before.phone,
    status: data.status ?? before.status
  });

  res.json({ success: true, message: '用户信息已更新', data: findUser(id) });
});

/* ---------------- 删除 ---------------- */
router.delete('/:id', (req, res) => {
  const id = requireId(req.params.id);
  const user = findUser(id);

  if (user.role === '店长' && db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = '店长'").get().c <= 1) {
    throw new ApiError(400, '至少需要保留一名店长账号');
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ success: true, message: `已删除用户「${user.name}」` });
});

module.exports = router;