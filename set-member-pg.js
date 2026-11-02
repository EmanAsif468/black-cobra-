'use strict';
// Usage: node set-member-pg.js EMAIL        (membership ON in Neon)
//        node set-member-pg.js EMAIL off    (membership OFF in Neon)
const pg = require('./lib/db');

const email = String(process.argv[2] || '').trim().toLowerCase();
const on = process.argv[3] !== 'off';

(async () => {
  if (!email) {
    console.log('Usage: node set-member-pg.js EMAIL   (or EMAIL off)');
    process.exit(1);
  }
  const result = await pg.run('UPDATE customers SET is_member=$1 WHERE email=$2', [on ? 1 : 0, email]);
  await pg.pool.end();
  console.log(result.rowCount === 1
    ? `Membership ${on ? 'ON' : 'OFF'} for ${email}`
    : 'No customer found with that email in Neon. Sign up on localhost:4175 first.');
})().catch(error => { console.error(error.message); process.exit(1); });