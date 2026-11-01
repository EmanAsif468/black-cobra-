'use strict';
// Run from the terminal only: node reset-admin.js
// Creates a one-time 6-digit code (valid 15 minutes) for resetting the admin password on admin.html.
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.resolve(process.env.LUXORA_DATA_DIR || path.join(__dirname, 'data'));
const db = new DatabaseSync(path.join(DATA_DIR, 'luxora.sqlite'));
db.exec('PRAGMA busy_timeout = 5000;');

const code = String(crypto.randomInt(100000, 1000000));
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(code, salt, 64).toString('hex');
const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();

db.prepare("INSERT INTO settings(key,value) VALUES('admin_reset_code',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
  .run(JSON.stringify({ salt, hash, expires }));
db.close();
console.log(`Admin reset code: ${code} (valid for 15 minutes)`);