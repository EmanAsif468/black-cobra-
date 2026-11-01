'use strict';
// Usage: node set-member.js EMAIL        (membership ON)
//        node set-member.js EMAIL off    (membership OFF)
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.resolve(process.env.LUXORA_DATA_DIR || path.join(__dirname, 'data'));
const db = new DatabaseSync(path.join(DATA_DIR, 'luxora.sqlite'));
db.exec('PRAGMA busy_timeout = 5000;');

const email = String(process.argv[2] || '').trim().toLowerCase();
const on = process.argv[3] !== 'off';
if (!email) {
  console.log('Usage: node set-member.js EMAIL   (or EMAIL off)');
  process.exit(1);
}
const result = db.prepare('UPDATE customers SET is_member=? WHERE email=?').run(on ? 1 : 0, email);
db.close();
console.log(Number(result.changes) === 1
  ? `Membership ${on ? 'ON' : 'OFF'} for ${email}`
  : 'No customer found with that email.');