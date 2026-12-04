/**
 * 接口自动化测试脚本
 * ------------------------------------------------------------
 * 运行：npm test
 * 说明：使用独立的测试数据库（data/test.db），不会影响演示数据。
 *       覆盖商品/用户的完整 CRUD、参数校验、盘点日志、统计与导出。
 */
const path = require('path');
const fs = require('fs');

/* 必须在 require app 之前指定测试库，避免污染 inventory.db */
const TEST_DB = path.join(__dirname, '..', 'data', 'test.db');
process.env.DB_FILE = TEST_DB;
for (const suffix of ['', '-wal', '-shm']) {
  const file = TEST_DB + suffix;
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

const app = require('../server/app');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` -> ${detail}` : ''}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

async function main() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, url, body) {
    const options = { method, headers: {} };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const res = await fetch(base + url, options);
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    return { status: res.status, json, text, headers: res.headers };
  }

  console.log('=== 超市智能库存盘点系统 · 接口测试 ===');

  /* ---------- 基础 ---------- */
  section('[1] 健康检查与列表查询');
  const health = await call('GET', '/api/health');
  check('GET /api/health 返回 200', health.status === 200 && health.json.success);
  check('初始化 12 条商品', health.json.data.products === 12, `实际 ${health.json.data.products}`);

  const list = await call('GET', '/api/products?page=1&pageSize=5&sort=name&order=asc');
  check('商品分页返回 5 条', list.json.data.list.length === 5);
  check('商品总数 12', list.json.data.total === 12);
  check('分页计算正确（3 页）', list.json.data.totalPages === 3);

  const search = await call('GET', '/api/products?keyword=可乐');
  check('关键字搜索命中商品', search.json.data.total >= 1);

  const low = await call('GET', '/api/products?low=1');
  check('低库存筛选可用', low.json.data.list.every((p) => p.quantity <= p.threshold));

  const cats = await call('GET', '/api/products/categories');
  check('分类统计返回数据', Array.isArray(cats.json.data) && cats.json.data.length >= 3);

  /* ---------- 商品 CRUD ---------- */
  section('[2] 商品增删改查');
  const created = await call('POST', '/api/products', {
    name: '测试商品-接口', category: '测试分类', quantity: 30, threshold: 10, price: 9.9, unit: '件'
  });
  check('新增商品返回 201', created.status === 201);
  const productId = created.json.data.id;

  const dup = await call('POST', '/api/products', {
    name: '测试商品-接口', category: '测试分类', quantity: 1, price: 1
  });
  check('同名同分类返回 409', dup.status === 409);

  const noName = await call('POST', '/api/products', { category: '测试', quantity: 1 });
  check('缺少名称返回 400', noName.status === 400);

  const negQty = await call('POST', '/api/products', { name: '负库存', category: '测试', quantity: -5 });
  check('负库存返回 400', negQty.status === 400);

  const floatQty = await call('POST', '/api/products', { name: '小数库存', category: '测试', quantity: 1.5 });
  check('小数库存返回 400', floatQty.status === 400);

  const detail = await call('GET', `/api/products/${productId}`);
  check('按 ID 查询商品成功', detail.json.data.name === '测试商品-接口');

  const updated = await call('PUT', `/api/products/${productId}`, { price: 12.5, remark: '接口测试修改' });
  check('修改商品信息成功', updated.json.data.price === 12.5 && updated.json.data.remark === '接口测试修改');

  const stocktake = await call('POST', `/api/products/${productId}/stocktake`, {
    quantity: 18, operator: '邱春博', note: '接口测试盘点'
  });
  check('盘点更新成功', stocktake.json.data.quantity === 18);
  check('盘点提示包含新旧数量', /30 → 18/.test(stocktake.json.message), stocktake.json.message);

  /* ---------- 日志 ---------- */
  section('[3] 盘点记录');
  const logs = await call('GET', `/api/logs?keyword=测试商品-接口`);
  check('盘点记录已写入', logs.json.data.total >= 2, `实际 ${logs.json.data.total}`);
  check('记录包含盘点动作', logs.json.data.list.some((l) => l.action === '盘点更新'));
  check('记录保留操作人', logs.json.data.list.some((l) => l.operator === '邱春博'));

  const summary = await call('GET', '/api/logs/summary');
  check('记录汇总接口可用', summary.json.data.total > 0);

  /* ---------- 用户 CRUD ---------- */
  section('[4] 用户增删改查');
  const userList = await call('GET', '/api/users');
  check('用户列表默认 5 人', userList.json.data.total === 5);

  const newUser = await call('POST', '/api/users', {
    employee_no: 'ts001', name: '接口测试员', role: '理货员', phone: '13800001111', status: '实习'
  });
  check('新增用户返回 201', newUser.status === 201);
  check('工号自动转大写', newUser.json.data.employee_no === 'TS001');
  const userId = newUser.json.data.id;

  const dupUser = await call('POST', '/api/users', {
    employee_no: 'TS001', name: '重复工号', role: '理货员'
  });
  check('重复工号返回 409', dupUser.status === 409);

  const badPhone = await call('POST', '/api/users', {
    employee_no: 'TS002', name: '错误手机号', phone: 'abc'
  });
  check('手机号格式错误返回 400', badPhone.status === 400);

  const badRole = await call('POST', '/api/users', {
    employee_no: 'TS003', name: '非法角色', role: '黑客'
  });
  check('非法角色自动回退为默认值', badRole.status === 201 && badRole.json.data.role === '理货员');

  const updUser = await call('PUT', `/api/users/${userId}`, { role: '库存管理员', status: '在职' });
  check('修改用户成功', updUser.json.data.role === '库存管理员' && updUser.json.data.status === '在职');

  const delUser = await call('DELETE', `/api/users/${userId}`);
  check('删除用户成功', delUser.status === 200);
  const goneUser = await call('GET', `/api/users/${userId}`);
  check('删除后查询返回 404', goneUser.status === 404);

  const storeManager = (await call('GET', '/api/users?keyword=王建国')).json.data.list[0];
  const delManager = await call('DELETE', `/api/users/${storeManager.id}`);
  check('禁止删除最后一名店长', delManager.status === 400);

  /* ---------- 统计与导出 ---------- */
  section('[5] 统计与导出');
  const stats = await call('GET', '/api/stats');
  check('统计接口返回商品总数', stats.json.data.overview.totalProducts > 0);
  check('健康度在 0-100 之间', stats.json.data.healthScore >= 0 && stats.json.data.healthScore <= 100);
  check('分类统计已返回', stats.json.data.categoryStats.length > 0);

  /* CSV 需要按字节校验 BOM：res.text() 解码时会自动去掉 BOM */
  const csvRes = await fetch(`${base}/api/export/products.csv`);
  const csvBuf = Buffer.from(await csvRes.arrayBuffer());
  const csvText = csvBuf.toString('utf8');
  check('导出 CSV 状态 200', csvRes.status === 200);
  check('CSV 带 UTF-8 BOM 头', csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf);
  check('CSV 含表头', csvText.includes('商品名称'));
  check('CSV 内容包含商品数据', csvText.includes('康师傅红烧牛肉面'));

  /* ---------- 异常处理 ---------- */
  section('[6] 异常与安全');
  const notFound = await call('GET', '/api/not-exist');
  check('未知接口返回 404 JSON', notFound.status === 404 && notFound.json.success === false);

  const badId = await call('GET', '/api/products/abc');
  check('非法 ID 返回 400', badId.status === 400);

  const missing = await call('GET', '/api/products/999999');
  check('不存在的商品返回 404', missing.status === 404);

  const injection = await call('GET', "/api/products?keyword=' OR 1=1 --");
  check('SQL 注入尝试被安全处理', injection.status === 200 && injection.json.data.total === 0);

  const longName = await call('POST', '/api/products', {
    name: '超'.repeat(60), category: '测试'
  });
  check('超长名称返回 400', longName.status === 400);

  /* ---------- 清理 ---------- */
  const delProduct = await call('DELETE', `/api/products/${productId}`);
  check('删除商品成功', delProduct.status === 200);
  const goneProduct = await call('GET', `/api/products/${productId}`);
  check('删除后商品查询返回 404', goneProduct.status === 404);

  server.close();

  console.log('\n=== 测试结果 ===');
  console.log(`通过 ${passed} 项，失败 ${failed} 项，共 ${passed + failed} 项`);
  if (failed) {
    console.log('失败用例：', failures.join('、'));
  }

  /* 关闭数据库并清理测试库文件 */
  const { db } = require('../server/db');
  db.close();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = TEST_DB + suffix;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('测试执行失败：', err);
  process.exit(1);
});