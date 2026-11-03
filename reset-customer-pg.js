'use strict';
// Usage (server computer only): node reset-customer-pg.js EMAIL
const crypto = require('node:crypto');
const pg = require('./lib/db');

const email = String(process.argv[2] || '').trim().toLowerCase();

(async () => {
  if (!email) {
    console.log('Usage: node reset-customer-pg.js EMAIL');
    process.exit(1);
  }
  const customer = await pg.one('SELECT id FROM customers WHERE email=$1', [email]);
  if (!customer) {
    console.log('No customer found with that email.');
    await pg.pool.end();
    return;
  }
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(code, salt, 64).toString('hex');
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await pg.run(
    'INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=excluded.value',
    ['cust_reset:' + email, JSON.stringify({ salt, hash, expires })]
  );
  await pg.pool.end();
  console.log(`Reset code for ${email}: ${code} (valid for 15 minutes)`);
})().catch(error => { console.error(error.message); process.exit(1); });