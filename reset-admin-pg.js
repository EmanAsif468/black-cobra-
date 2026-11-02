'use strict';
// Usage (terminal only): node reset-admin-pg.js
// Creates a one-time 6-digit code in Neon for resetting the admin password on admin.html.
const crypto = require('node:crypto');
const pg = require('./lib/db');

(async () => {
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(code, salt, 64).toString('hex');
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await pg.run(
    `INSERT INTO settings(key,value) VALUES('admin_reset_code',$1)
     ON CONFLICT (key) DO UPDATE SET value=excluded.value`,
    [JSON.stringify({ salt, hash, expires })]
  );
  await pg.pool.end();
  console.log(`Admin reset code: ${code} (valid for 15 minutes)`);
})().catch(error => { console.error(error.message); process.exit(1); });