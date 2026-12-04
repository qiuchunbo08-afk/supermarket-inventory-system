/**
 * 数据库连接与初始化
 * ------------------------------------------------------------
 * 使用 better-sqlite3（SQLite 数据库），数据文件保存在 data/inventory.db。
 * 选择 SQLite 的原因：门店/学校演示场景不需要单独安装数据库服务，
 * 一个文件即一个数据库，同时仍然是标准的 SQL 关系型数据库。
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'inventory.db');

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/** 建表：不存在时才创建，保证重复启动不会清空数据 */
function initSchema() {
  db.exec(`
    /* 商品表：系统的核心业务数据 */
    CREATE TABLE IF NOT EXISTS products (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      category    TEXT    NOT NULL DEFAULT '未分类',
      barcode     TEXT,
      unit        TEXT    NOT NULL DEFAULT '件',
      quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      threshold   INTEGER NOT NULL DEFAULT 10 CHECK (threshold >= 0),
      price       REAL    NOT NULL DEFAULT 0 CHECK (price >= 0),
      remark      TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_name_category
      ON products(name, category);

    /* 用户表：门店员工信息，支持增删改查 */
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_no TEXT    NOT NULL UNIQUE,
      name        TEXT    NOT NULL,
      role        TEXT    NOT NULL DEFAULT '理货员',
      phone       TEXT,
      status      TEXT    NOT NULL DEFAULT '在职',
      created_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    /* 盘点记录表：每次库存变动都留痕，商品删除后记录仍然保留 */
    CREATE TABLE IF NOT EXISTS stock_logs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id   INTEGER,
      product_name TEXT    NOT NULL,
      old_quantity INTEGER NOT NULL DEFAULT 0,
      new_quantity INTEGER NOT NULL DEFAULT 0,
      change_qty   INTEGER NOT NULL DEFAULT 0,
      action       TEXT    NOT NULL DEFAULT '盘点更新',
      operator     TEXT    NOT NULL DEFAULT '店长',
      note         TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_logs_created ON stock_logs(created_at DESC);
  `);
}

/** 首次运行时写入演示数据，方便直接看到效果 */
function seedIfEmpty() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (count > 0) return;

  const insertProduct = db.prepare(`
    INSERT INTO products (name, category, barcode, unit, quantity, threshold, price, remark)
    VALUES (@name, @category, @barcode, @unit, @quantity, @threshold, @price, @remark)
  `);
  const insertLog = db.prepare(`
    INSERT INTO stock_logs (product_id, product_name, old_quantity, new_quantity, change_qty, action, operator, note)
    VALUES (@product_id, @product_name, @old_quantity, @new_quantity, @change_qty, @action, @operator, @note)
  `);

  const products = [
    { name: '康师傅红烧牛肉面', category: '食品', barcode: '6900873042715', unit: '袋', quantity: 45, threshold: 15, price: 4.5, remark: '销量稳定，常备货' },
    { name: '农夫山泉矿泉水', category: '饮品', barcode: '6921168509256', unit: '瓶', quantity: 120, threshold: 40, price: 2.0, remark: '整箱进货' },
    { name: '心相印抽纸', category: '日化', barcode: '6922868289288', unit: '包', quantity: 8, threshold: 20, price: 6.9, remark: '低于安全库存，需补货' },
    { name: '伊利纯牛奶', category: '食品', barcode: '6907992501204', unit: '盒', quantity: 23, threshold: 15, price: 3.5, remark: '临期需重点关注' },
    { name: '立白洗洁精', category: '日化', barcode: '6920174700105', unit: '瓶', quantity: 5, threshold: 10, price: 12.8, remark: '急需补货' },
    { name: '百事可乐', category: '饮品', barcode: '6924882414763', unit: '瓶', quantity: 67, threshold: 30, price: 3.5, remark: '' },
    { name: '双汇火腿肠', category: '食品', barcode: '6902890022229', unit: '根', quantity: 34, threshold: 20, price: 2.0, remark: '' },
    { name: '清风卷纸', category: '日化', barcode: '6922868287048', unit: '提', quantity: 12, threshold: 10, price: 24.9, remark: '周末促销' },
    { name: '康师傅冰红茶', category: '饮品', barcode: '6920152400337', unit: '瓶', quantity: 56, threshold: 30, price: 3.0, remark: '' },
    { name: '统一老坛酸菜面', category: '食品', barcode: '6925303773012', unit: '袋', quantity: 29, threshold: 15, price: 4.0, remark: '' },
    { name: '金龙鱼调和油', category: '粮油', barcode: '6902088700215', unit: '桶', quantity: 18, threshold: 8, price: 69.9, remark: '大件商品，注意堆放' },
    { name: '海天生抽酱油', category: '调味', barcode: '6902265114369', unit: '瓶', quantity: 26, threshold: 10, price: 9.9, remark: '' }
  ];

  const insertMany = db.transaction((rows) => {
    for (const row of rows) {
      const info = insertProduct.run(row);
      insertLog.run({
        product_id: info.lastInsertRowid,
        product_name: row.name,
        old_quantity: 0,
        new_quantity: row.quantity,
        change_qty: row.quantity,
        action: '初始入库',
        operator: '店长',
        note: '系统初始化导入的期初库存'
      });
    }
  });
  insertMany(products);

  const insertUser = db.prepare(`
    INSERT INTO users (employee_no, name, role, phone, status) VALUES (?, ?, ?, ?, ?)
  `);
  const users = [
    ['XX001', '王建国', '店长', '13803771234', '在职'],
    ['XX002', '李秀兰', '收银员', '13903775678', '在职'],
    ['XX003', '张海涛', '理货员', '15003779876', '在职'],
    ['XX004', '刘敏', '理货员', '15103773322', '在职'],
    ['XX005', '陈志远', '库存管理员', '13603776655', '实习']
  ];
  const insertUsers = db.transaction((rows) => {
    for (const u of rows) insertUser.run(...u);
  });
  insertUsers(users);
}

initSchema();
seedIfEmpty();

module.exports = { db, DB_FILE, initSchema, seedIfEmpty };