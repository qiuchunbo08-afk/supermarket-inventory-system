/**
 * 数据库重置脚本
 * ------------------------------------------------------------
 * 用法：npm run reset-db
 * 作用：删除现有数据库文件，重新建表并写入演示数据（商品 / 员工 / 盘点记录）。
 */
const fs = require('fs');
const path = require('path');

const dbFile = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'inventory.db');

if (process.argv.includes('--reset')) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = dbFile + suffix;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  console.log('已删除旧数据库文件：', dbFile);
}

const { db } = require('./db');

const products = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
const users = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
const logs = db.prepare('SELECT COUNT(*) AS c FROM stock_logs').get().c;

console.log('数据库已就绪：');
console.log(`  商品 ${products} 条 / 用户 ${users} 条 / 盘点记录 ${logs} 条`);
console.log('  文件位置：', dbFile);
db.close();