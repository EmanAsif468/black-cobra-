'use strict';
// One-time copy: SQLite products -> Neon Postgres. Safe to run again (skips existing ids).
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const pg = require('./lib/db');

const DATA_DIR = path.resolve(process.env.LUXORA_DATA_DIR || path.join(__dirname, 'data'));
const sqlite = new DatabaseSync(path.join(DATA_DIR, 'luxora.sqlite'), { readOnly: true });

(async () => {
  const rows = sqlite.prepare('SELECT * FROM products').all();
  let inserted = 0;
  for (const row of rows) {
    const result = await pg.run(
      `INSERT INTO products (id,name,category,price,label,image,tone,description,stock,gender,sizes,size_guide,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO NOTHING`,
      [row.id, row.name, row.category, row.price, row.label, row.image, row.tone, row.description,
       row.stock, row.gender, row.sizes, row.size_guide, row.created_at, row.updated_at]
    );
    inserted += result.rowCount;
  }
  sqlite.close();
  await pg.pool.end();
  console.log(`Products in SQLite: ${rows.length}, newly inserted in Neon: ${inserted}`);
})().catch(error => { console.error(error.message); process.exit(1); });