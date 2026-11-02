'use strict';

// LUXORA single-server shop: SQLite persistence, customer accounts, admin,
// inventory, and cash-on-delivery order records. Online card payments are not
// handled by this application.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const pg = require('./lib/db');



const ROOT = __dirname;
const PUBLIC_ROOT = path.resolve(ROOT);
const DATA_DIR = path.resolve(process.env.LUXORA_DATA_DIR || path.join(ROOT, 'data'));
const UPLOAD_DIR = path.resolve(process.env.LUXORA_UPLOAD_DIR || path.join(ROOT, 'assets', 'uploads'));
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'luxora.sqlite'));
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

const CATEGORIES = new Set(['jackets', 'pants', 'shirts', 'trousers', 'artificial-glasses', 'lens-glasses', 'watches', 'more']);
const ORDER_STATUSES = new Set(['Received', 'Processing', 'Shipped', 'Delivered', 'Cancelled']);
const PAYMENT_METHODS = new Map([['cod', 'Cash on delivery'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash']]);
const GENDERS = new Set(['men', 'women']);
const SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE_ADMIN = 'luxora_admin';
const COOKIE_CUSTOMER = 'luxora_customer';
const rateLimits = new Map();

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL,
    label TEXT NOT NULL, image TEXT NOT NULL, tone TEXT NOT NULL, description TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
    address TEXT NOT NULL, city TEXT NOT NULL, postal_code TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL, delivery_fee INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Received',
    payment_method TEXT NOT NULL DEFAULT 'Cash on delivery', payment_status TEXT NOT NULL DEFAULT 'Pay on delivery',
    stock_restored INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    name TEXT NOT NULL, category TEXT NOT NULL, image TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('admin','customer')),
    customer_id TEXT REFERENCES customers(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
`);
const orderColumns = db.prepare('PRAGMA table_info(orders)').all().map(column => column.name);
if (!orderColumns.includes('delivery_fee')) db.exec('ALTER TABLE orders ADD COLUMN delivery_fee INTEGER NOT NULL DEFAULT 0');
const paymentColumns = ['transaction_id', 'paid_at', 'paid_by'];
for (const column of paymentColumns) {
  if (!orderColumns.includes(column)) db.exec(`ALTER TABLE orders ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
}
db.exec(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
)`);
const productColumns = db.prepare('PRAGMA table_info(products)').all().map(column => column.name);
if (!productColumns.includes('gender')) db.exec("ALTER TABLE products ADD COLUMN gender TEXT NOT NULL DEFAULT 'women'");
if (!productColumns.includes('sizes')) db.exec("ALTER TABLE products ADD COLUMN sizes TEXT NOT NULL DEFAULT '{}'");
if (!productColumns.includes('size_guide')) db.exec("ALTER TABLE products ADD COLUMN size_guide TEXT NOT NULL DEFAULT '{}'");
if (!orderColumns.includes('member_discount')) db.exec('ALTER TABLE orders ADD COLUMN member_discount INTEGER NOT NULL DEFAULT 0');
const customerColumns = db.prepare('PRAGMA table_info(customers)').all().map(column => column.name);
const itemColumns = db.prepare('PRAGMA table_info(order_items)').all().map(column => column.name);
if (!itemColumns.includes('size')) db.exec("ALTER TABLE order_items ADD COLUMN size TEXT NOT NULL DEFAULT ''");
if (!customerColumns.includes('is_member')) db.exec('ALTER TABLE customers ADD COLUMN is_member INTEGER NOT NULL DEFAULT 0');
function now() { return new Date().toISOString(); }
function randomToken() { return crypto.randomBytes(32).toString('base64url'); }
function tokenHash(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
}
function passwordsMatch(password, salt, expected) {
  const actual = Buffer.from(hashPassword(password, salt).hash, 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
}
function safeEqualText(a, b) {
  const left = Buffer.from(String(a)); const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function setSession(res, kind, customerId = null) {
  const token = randomToken(); const issued = now();
  db.prepare('INSERT INTO sessions(token_hash, kind, customer_id, expires_at, created_at) VALUES(?,?,?,?,?)')
    .run(tokenHash(token), kind, customerId, new Date(Date.now() + SESSION_MS).toISOString(), issued);
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  const secure = process.env.NODE_ENV === 'production' || process.env.LUXORA_SECURE_COOKIES === '1';
  res.setHeader('Set-Cookie', `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(SESSION_MS / 1000)}${secure ? '; Secure' : ''}`);
}
function clearSession(res, kind) {
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  res.setHeader('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${process.env.NODE_ENV === 'production' || process.env.LUXORA_SECURE_COOKIES === '1' ? '; Secure' : ''}`);
}
function cookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('='); if (index < 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
}
function sessionFor(req, kind) {
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  const token = cookies(req)[name]; if (!token) return null;
  const row = db.prepare(`SELECT s.*, c.name, c.email, c.is_member FROM sessions s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=? AND s.kind=? AND s.expires_at>?`)
    .get(tokenHash(token), kind, now());
  return row || null;
}
function send(res, status, payload, headers = {}) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
function fail(res, status, error) { send(res, status, { error }); }
function readBody(req, maxBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0; let failed = false; const chunks = [];
    req.on('data', chunk => { if (failed) return; size += chunk.length; if (size > maxBytes) { failed = true; reject(Object.assign(new Error('Request is too large.'), { status: 413 })); req.resume(); return; } chunks.push(chunk); });
    req.on('end', () => {
      if (failed) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (_) { reject(Object.assign(new Error('Please send valid form data.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function requireOrigin(req) {
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
    const error = new Error('This request did not come from this website. Refresh and try again.'); error.status = 403; throw error;
  }
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    const error = new Error('Cross-site requests are not allowed.'); error.status = 403; throw error;
  }
}
function limit(req, key, max = 8, windowMs = 10 * 60 * 1000) {
  const ip = String(req.socket.remoteAddress || 'unknown'); const k = `${key}:${ip}`; const time = Date.now();
  const current = rateLimits.get(k);
  if (!current || current.until < time) { rateLimits.set(k, { count: 1, until: time + windowMs }); return; }
  current.count += 1;
  if (current.count > max) { const error = new Error('Too many attempts. Please wait a few minutes and try again.'); error.status = 429; throw error; }
}
setInterval(() => {
  const cutoff = now(); db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(cutoff);
  for (const [key, value] of rateLimits) if (value.until < Date.now()) rateLimits.delete(key);
}, 60 * 60 * 1000).unref();

function seedProductsOnce() {
  if (db.prepare('SELECT value FROM settings WHERE key=?').get('catalogue_seeded')) return;
  const seedFile = path.join(ROOT, 'data', 'products.json');
  const seed = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
  const insert = db.prepare(`INSERT OR IGNORE INTO products(id,name,category,price,label,image,tone,description,stock,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  const time = now();
  for (const item of seed) insert.run(item.id, item.name, item.category, item.price, item.label, item.image, item.tone, item.description, 20, time, time);
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('catalogue_seeded', '1');
}
seedProductsOnce();

function productJson(row) {
  return { id: row.id, name: row.name, category: row.category, price: row.price, label: row.label,
    image: row.image, tone: row.tone, description: row.description, stock: row.stock,
        gender: row.gender, sizes: JSON.parse(row.sizes || '{}'), sizeGuide: JSON.parse(row.size_guide || '{}'),
    createdAt: row.created_at, updatedAt: row.updated_at };
}
function listProducts() { return db.prepare('SELECT * FROM products ORDER BY created_at DESC, name COLLATE NOCASE').all().map(productJson); }
function orderJson(row) {
  const items = db.prepare('SELECT product_id AS productId,name,category,image,price,quantity,size FROM order_items WHERE order_id=? ORDER BY id').all(row.id);
  return { id: row.id, customerName: row.customer_name, email: row.email, phone: row.phone, address: row.address,
    city: row.city, postalCode: row.postal_code, notes: row.notes, subtotal: row.subtotal, deliveryFee: row.delivery_fee, total: row.total,
    status: row.status, paymentMethod: row.payment_method, paymentStatus: row.payment_status,
        transactionId: row.transaction_id, paidAt: row.paid_at, paidBy: row.paid_by,
            memberDiscount: row.member_discount || 0,
    createdAt: row.created_at, updatedAt: row.updated_at, items };
}
function listOrders(customerId = null) {
  const rows = customerId
    ? db.prepare('SELECT * FROM orders WHERE customer_id=? ORDER BY created_at DESC').all(customerId)
    : db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  return rows.map(orderJson);
}
function slugify(value) { return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55); }
function validateProduct(body, previous = null) {
  
  const name = String(body.name || '').trim(); const category = String(body.category || '');
  const price = Number(body.price);
  const label = String(body.label || '').trim(); const image = String(body.image || '').trim();
  const tone = String(body.tone || '').trim(); const description = String(body.description || '').trim();
  const gender = String(body.gender || previous?.gender || 'women');
  if (name.length < 2 || name.length > 100) throw Object.assign(new Error('Product name must be 2 to 100 characters.'), { status: 400 });
  if (!CATEGORIES.has(category)) throw Object.assign(new Error('Choose a valid category.'), { status: 400 });
  if (!GENDERS.has(gender)) throw Object.assign(new Error('Choose Men or Women.'), { status: 400 });
  if (!Number.isSafeInteger(price) || price < 1 || price > 100_000_000) throw Object.assign(new Error('Enter a valid price in PKR.'), { status: 400 });
  let sizes = {};
  let stock;
  if (body.sizes && typeof body.sizes === 'object') {
    for (const size of SIZES) {
      const qty = Number(body.sizes[size] ?? 0);
      if (!Number.isSafeInteger(qty) || qty < 0 || qty > 1_000_000) throw Object.assign(new Error(`Stock for size ${size} must be a whole number.`), { status: 400 });
      sizes[size] = qty;
    }
    stock = Object.values(sizes).reduce((sum, qty) => sum + qty, 0);
  } else {
    stock = Number(body.stock ?? previous?.stock ?? 0);
    if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1_000_000) throw Object.assign(new Error('Stock must be a whole number from 0 to 1,000,000.'), { status: 400 });
  }
  if (!label || label.length > 50 || !tone || tone.length > 60 || !description || description.length > 700) throw Object.assign(new Error('Complete the product label, color, and description.'), { status: 400 });
  if (!( /^https:\/\//i.test(image) || /^photo-[A-Za-z0-9-]+$/.test(image) || /^\/assets\/uploads\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(image))) throw Object.assign(new Error('Use an HTTPS image link, Unsplash photo ID, or uploaded image.'), { status: 400 });
  const sizeGuide = {};
  if (body.sizeGuide && typeof body.sizeGuide === 'object') {
    for (const size of SIZES) {
      const row = body.sizeGuide[size];
      if (!row) continue;
      const chest = String(row.chest || '').trim().slice(0, 20);
      const length = String(row.length || '').trim().slice(0, 20);
      if (chest || length) sizeGuide[size] = { chest, length };
    }
  }
    return { name, category, price, stock, label, image, tone, description, gender, sizes: JSON.stringify(sizes), sizeGuide: JSON.stringify(sizeGuide) };
}
function restoreOrderStock(orderId) {
  const order = db.prepare('SELECT stock_restored FROM orders WHERE id=?').get(orderId);
  if (!order || order.stock_restored) return;
  const items = db.prepare('SELECT product_id,quantity FROM order_items WHERE order_id=?').all(orderId);
  const update = db.prepare('UPDATE products SET stock=stock+?,updated_at=? WHERE id=?');
  for (const item of items) if (item.product_id) update.run(item.quantity, now(), item.product_id);
  db.prepare('UPDATE orders SET stock_restored=1,updated_at=? WHERE id=?').run(now(), orderId);
}
function reReserveOrderStock(orderId) {
  const order = db.prepare('SELECT stock_restored FROM orders WHERE id=?').get(orderId);
  if (!order || !order.stock_restored) return;
  const items = db.prepare('SELECT product_id,quantity,name FROM order_items WHERE order_id=?').all(orderId);
  for (const item of items) {
    if (!item.product_id) throw Object.assign(new Error(`${item.name} is no longer in the catalogue, so this cancelled order cannot be reopened.`), { status: 409 });
    const result = db.prepare('UPDATE products SET stock=stock-?,updated_at=? WHERE id=? AND stock>=?').run(item.quantity, now(), item.product_id, item.quantity);
    if (Number(result.changes) !== 1) throw Object.assign(new Error(`Not enough stock to reopen ${item.name}.`), { status: 409 });
  }
  db.prepare('UPDATE orders SET stock_restored=0,updated_at=? WHERE id=?').run(now(), orderId);
}
function withTransaction(action) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = action(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
function requireAdmin(req) {
  if (!sessionFor(req, 'admin')) throw Object.assign(new Error('Please sign in to the admin panel.'), { status: 401 });
}
function requireCustomer(req) {
  const session = sessionFor(req, 'customer');
  if (!session) throw Object.assign(new Error('Please sign in or create an account before checkout.'), { status: 401 });
  return session;
}

async function api(req, res, pathname, searchParams) {
  const method = req.method || 'GET';
  if (method === 'OPTIONS') return res.writeHead(204, { 'Allow': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' }).end();
  if (method !== 'GET' && method !== 'HEAD') requireOrigin(req);

    if (pathname === '/api/products' && method === 'GET') {
    const rows = await pg.query('SELECT * FROM products ORDER BY created_at DESC, name');
    return send(res, 200, rows.map(row => ({
      id: row.id, name: row.name, category: row.category, price: row.price, label: row.label,
      image: row.image, tone: row.tone, description: row.description, stock: row.stock,
      gender: row.gender, sizes: JSON.parse(row.sizes || '{}'), sizeGuide: JSON.parse(row.size_guide || '{}'),
      createdAt: row.created_at, updatedAt: row.updated_at,
    })));
  }
  if (pathname === '/api/admin/setup-status' && method === 'GET') {
    return send(res, 200, { configured: Boolean(db.prepare('SELECT 1 FROM settings WHERE key=?').get('admin_password')) });
  }
  if (pathname === '/api/admin/setup' && method === 'POST') {
    limit(req, 'admin-setup', 5); const body = await readBody(req);
    if (String(body.password || '').length < 12 || String(body.password || '').length > 200) return fail(res, 400, 'Choose an admin password with at least 12 characters.');
    const result = hashPassword(String(body.password));
    const setup = withTransaction(() => {
      if (db.prepare('SELECT 1 FROM settings WHERE key=?').get('admin_password')) return false;
      db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('admin_password', JSON.stringify(result)); return true;
    });
    if (!setup) return fail(res, 409, 'Admin setup is already complete. Sign in instead.');
    setSession(res, 'admin'); return send(res, 201, { ok: true });
  }
  if (pathname === '/api/admin/login' && method === 'POST') {
    limit(req, 'admin-login', 8); const body = await readBody(req); const saved = db.prepare('SELECT value FROM settings WHERE key=?').get('admin_password');
    let valid = false;
    if (saved) { const credentials = JSON.parse(saved.value); valid = passwordsMatch(String(body.password || ''), credentials.salt, credentials.hash); }
    if (!valid) return fail(res, 401, 'The password is not correct.');
    setSession(res, 'admin'); return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/session' && method === 'GET') {
    if (!sessionFor(req, 'admin')) return fail(res, 401, 'Please sign in to the admin panel.');
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/logout' && method === 'POST') {
    const token = cookies(req)[COOKIE_ADMIN]; if (token) db.prepare('DELETE FROM sessions WHERE token_hash=? AND kind=?').run(tokenHash(token), 'admin');
    clearSession(res, 'admin'); return send(res, 200, { ok: true });
  }
    if (pathname === '/api/admin/customers' && method === 'GET') {
    requireAdmin(req);
    const rows = db.prepare('SELECT id, name, email, is_member, created_at FROM customers ORDER BY created_at DESC').all();
    return send(res, 200, rows.map(row => ({ id: row.id, name: row.name, email: row.email, isMember: Number(row.is_member) === 1, createdAt: row.created_at })));
  }

  const membershipMatch = /^\/api\/admin\/customers\/([^/]+)\/membership$/.exec(pathname);
  if (membershipMatch && method === 'PATCH') {
    requireAdmin(req);
    const id = decodeURIComponent(membershipMatch[1]);
    const body = await readBody(req);
    const isMember = body.isMember === true;
    const result = db.prepare('UPDATE customers SET is_member=? WHERE id=?').run(isMember ? 1 : 0, id);
    if (Number(result.changes) !== 1) return fail(res, 404, 'That customer was not found.');
    return send(res, 200, { ok: true, isMember });
  }
    if (pathname === '/api/contact' && method === 'POST') {
    limit(req, 'contact', 5);
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 100);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 200);
    const phone = String(body.phone || '').trim().slice(0, 30);
    const subject = String(body.subject || '').trim().slice(0, 150);
    const message = String(body.message || '').trim();
    if (name.length < 2) return fail(res, 400, 'Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'Please enter a valid email address.');
    if (message.length < 5 || message.length > 2000) return fail(res, 400, 'Message must be 5 to 2000 characters.');
    db.prepare('INSERT INTO messages(name,email,phone,subject,message,is_read,created_at) VALUES(?,?,?,?,?,0,?)')
      .run(name, email, phone, subject, message, now());
    return send(res, 201, { ok: true });
  }
  if (pathname === '/api/admin/messages' && method === 'GET') {
    requireAdmin(req);
    const rows = db.prepare('SELECT * FROM messages ORDER BY created_at DESC').all();
    return send(res, 200, rows.map(row => ({ id: row.id, name: row.name, email: row.email, phone: row.phone,
      subject: row.subject, message: row.message, isRead: row.is_read === 1, createdAt: row.created_at })));
  }
  const messageMatch = /^\/api\/admin\/messages\/(\d+)$/.exec(pathname);
  if (messageMatch && method === 'PATCH') {
    requireAdmin(req);
    db.prepare('UPDATE messages SET is_read=1 WHERE id=?').run(Number(messageMatch[1]));
    return send(res, 200, { ok: true });
  }
    const messageDeleteMatch = /^\/api\/admin\/messages\/(\d+)$/.exec(pathname);
  if (messageDeleteMatch && method === 'DELETE') {
    requireAdmin(req);
    db.prepare('DELETE FROM messages WHERE id=?').run(Number(messageDeleteMatch[1]));
    return send(res, 200, { ok: true });
  }
    const paymentMatch = /^\/api\/admin\/orders\/([^/]+)\/payment$/.exec(pathname);
  if (paymentMatch && method === 'PATCH') {
    requireAdmin(req);
    const id = decodeURIComponent(paymentMatch[1]);
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if (!order) return fail(res, 404, 'That order was not found.');
    const body = await readBody(req);
    const status = String(body.paymentStatus || '');
    if (!['Awaiting payment', 'Paid', 'Failed', 'Refunded', 'Pay on delivery'].includes(status)) return fail(res, 400, 'Choose a valid payment status.');
    const adminName = 'Admin';
    const paidAt = status === 'Paid' ? now() : '';
    const paidBy = status === 'Paid' ? adminName : '';
    db.prepare('UPDATE orders SET payment_status=?,paid_at=?,paid_by=?,updated_at=? WHERE id=?').run(status, paidAt, paidBy, now(), id);
    return send(res, 200, { ok: true });
  }
    if (pathname === '/api/admin/reset-password' && method === 'POST') {
    limit(req, 'admin-reset', 5);
    const body = await readBody(req);
    const code = String(body.code || '').trim();
    const newPassword = String(body.password || '');
    if (newPassword.length < 12 || newPassword.length > 200) return fail(res, 400, 'Choose a new password with at least 12 characters.');
    const row = db.prepare('SELECT value FROM settings WHERE key=?').get('admin_reset_code');
    const reset = row ? JSON.parse(row.value) : null;
    if (!reset || new Date(reset.expires) < new Date() || !passwordsMatch(code, reset.salt, reset.hash)) {
      return fail(res, 401, 'The code is wrong or has expired. Run node reset-admin.js to get a new code.');
    }
    const credentials = hashPassword(newPassword);
    withTransaction(() => {
      db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('admin_password', JSON.stringify(credentials));
      db.prepare('DELETE FROM settings WHERE key=?').run('admin_reset_code');
      db.prepare("DELETE FROM sessions WHERE kind='admin'").run();
    });
    setSession(res, 'admin');
    return send(res, 200, { ok: true });
  }
    if (pathname === '/api/admin/change-password' && method === 'POST') {
    requireAdmin(req);
    limit(req, 'admin-change', 5);
    const body = await readBody(req);
    const current = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    const saved = db.prepare('SELECT value FROM settings WHERE key=?').get('admin_password');
    const credentials = saved ? JSON.parse(saved.value) : null;
    if (!credentials || !passwordsMatch(current, credentials.salt, credentials.hash)) {
      return fail(res, 401, 'The current password is not correct.');
    }
    if (newPassword.length < 12 || newPassword.length > 200) return fail(res, 400, 'Choose a new password with at least 12 characters.');
    const updated = hashPassword(newPassword);
    withTransaction(() => {
      db.prepare('UPDATE settings SET value=? WHERE key=?').run(JSON.stringify(updated), 'admin_password');
      db.prepare("DELETE FROM sessions WHERE kind='admin'").run();
    });
    setSession(res, 'admin');
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/images' && method === 'POST') {
      
    requireAdmin(req); const body = await readBody(req, 7 * 1024 * 1024); const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ''));
    if (!match) return fail(res, 400, 'Choose a JPG, PNG, or WebP image.');
    const bytes = Buffer.from(match[2], 'base64'); if (!bytes.length || bytes.length > 5 * 1024 * 1024) return fail(res, 400, 'Choose an image no larger than 5 MB.');
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const valid = ext === 'jpg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9
      : ext === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!valid) return fail(res, 400, 'The image content does not match its file type.');
    const filename = `${crypto.randomBytes(16).toString('hex')}.${ext}`; fs.writeFileSync(path.join(UPLOAD_DIR, filename), bytes, { flag: 'wx' });
    return send(res, 201, { image: `/assets/uploads/${filename}` });
  }
  if (pathname === '/api/admin/products' && method === 'GET') { requireAdmin(req); return send(res, 200, listProducts()); }
  if (pathname === '/api/admin/products' && method === 'POST') {
    requireAdmin(req); const body = await readBody(req); const item = validateProduct(body); const id = `${slugify(item.name) || 'product'}-${crypto.randomBytes(3).toString('hex')}`; const time = now();
    db.prepare('INSERT INTO products(id,name,category,price,label,image,tone,description,stock,gender,sizes,size_guide,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,item.name,item.category,item.price,item.label,item.image,item.tone,item.description,item.stock,item.gender,item.sizes,item.sizeGuide,time,time);
    return send(res, 201, productJson(db.prepare('SELECT * FROM products WHERE id=?').get(id)));
  }
  const productMatch = /^\/api\/admin\/products\/([^/]+)$/.exec(pathname);
  if (productMatch && ['PUT', 'DELETE'].includes(method)) {
    requireAdmin(req); const id = decodeURIComponent(productMatch[1]); const old = db.prepare('SELECT * FROM products WHERE id=?').get(id);
    if (!old) return fail(res, 404, 'That product was not found.');
    if (method === 'DELETE') { db.prepare('DELETE FROM products WHERE id=?').run(id); return send(res, 200, { ok: true }); }
    const item = validateProduct(await readBody(req), old); const time = now();
    db.prepare('UPDATE products SET name=?,category=?,price=?,label=?,image=?,tone=?,description=?,stock=?,gender=?,sizes=?,size_guide=?,updated_at=? WHERE id=?').run(item.name,item.category,item.price,item.label,item.image,item.tone,item.description,item.stock,item.gender,item.sizes,item.sizeGuide,time,id);
    return send(res, 200, productJson(db.prepare('SELECT * FROM products WHERE id=?').get(id)));
  }
  if (pathname === '/api/admin/orders' && method === 'GET') { requireAdmin(req); return send(res, 200, listOrders()); }
  const orderMatch = /^\/api\/admin\/orders\/([^/]+)$/.exec(pathname);
  if (orderMatch && ['PATCH', 'DELETE'].includes(method)) {
    requireAdmin(req); const id = decodeURIComponent(orderMatch[1]); const order = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if (!order) return fail(res, 404, 'That order was not found.');
    if (method === 'DELETE') {
      withTransaction(() => { restoreOrderStock(id); db.prepare('DELETE FROM orders WHERE id=?').run(id); });
      return send(res, 200, { ok: true });
    }
    const body = await readBody(req); const status = String(body.status || '');
    if (!ORDER_STATUSES.has(status)) return fail(res, 400, 'Choose a valid order status.');
    try {
      withTransaction(() => {
        if (status === 'Cancelled') restoreOrderStock(id);
        else if (order.status === 'Cancelled' && status !== 'Cancelled') reReserveOrderStock(id);
        db.prepare('UPDATE orders SET status=?,updated_at=? WHERE id=?').run(status, now(), id);
      });
    } catch (error) { if (error.status) return fail(res, error.status, error.message); throw error; }
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/customer/signup' && method === 'POST') {
    limit(req, 'customer-signup', 6); const body = await readBody(req);
    const name = String(body.name || '').trim(); const email = String(body.email || '').trim().toLowerCase(); const password = String(body.password || '');
    if (name.length < 2 || name.length > 100) return fail(res, 400, 'Enter your name (2 to 100 characters).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail(res, 400, 'Enter a valid email address.');
    if (password.length < 10 || password.length > 200) return fail(res, 400, 'Choose a password with at least 10 characters.');
    const credentials = hashPassword(password); const id = crypto.randomUUID();
    try { db.prepare('INSERT INTO customers(id,name,email,password_salt,password_hash,created_at) VALUES(?,?,?,?,?,?)').run(id,name,email,credentials.salt,credentials.hash,now()); }
    catch (error) { if (String(error.message).includes('UNIQUE')) return fail(res, 409, 'An account with that email already exists. Sign in instead.'); throw error; }
    setSession(res, 'customer', id); return send(res, 201, { ok: true, user: { name, email, isMember: false } });
  }
  if (pathname === '/api/customer/login' && method === 'POST') {
    limit(req, 'customer-login', 10); const body = await readBody(req); const email = String(body.email || '').trim().toLowerCase(); const customer = db.prepare('SELECT * FROM customers WHERE email=?').get(email);
    const valid = customer && passwordsMatch(String(body.password || ''), customer.password_salt, customer.password_hash);
    if (!valid) return fail(res, 401, 'Email or password is not correct.');
    setSession(res, 'customer', customer.id); return send(res, 200, { ok: true, user: { name: customer.name, email: customer.email, isMember: Number(customer.is_member) === 1 } });
  }
  if (pathname === '/api/customer/session' && method === 'GET') {
    const session = sessionFor(req, 'customer'); if (!session) return fail(res, 401, 'Please sign in first.');
    return send(res, 200, { ok: true, user: { name: session.name, email: session.email, isMember: Number(session.is_member) === 1 } });
  }
  if (pathname === '/api/customer/logout' && method === 'POST') {
    const token = cookies(req)[COOKIE_CUSTOMER]; if (token) db.prepare('DELETE FROM sessions WHERE token_hash=? AND kind=?').run(tokenHash(token), 'customer');
    clearSession(res, 'customer'); return send(res, 200, { ok: true });
  }
  if (pathname === '/api/customer/orders' && method === 'GET') {
    const session = requireCustomer(req); return send(res, 200, listOrders(session.customer_id));
  }
  if (pathname === '/api/customer/orders' && method === 'POST') {
    const session = requireCustomer(req); const body = await readBody(req);
    const phone = String(body.phone || '').trim(); const address = String(body.address || '').trim(); const city = String(body.city || '').trim();
    const postalCode = String(body.postalCode || '').trim(); const notes = String(body.notes || '').trim(); const requested = body.items;
        const paymentKey = String(body.paymentMethod || 'cod');
            const transactionId = String(body.transactionId || '').trim().slice(0, 60);
    if (paymentKey !== 'cod' && !transactionId) return fail(res, 400, 'Payment ke baad Transaction ID likhein.');
    if (!PAYMENT_METHODS.has(paymentKey)) return fail(res, 400, 'Choose a valid payment method.');
    if (!phone || phone.length > 30 || !address || address.length > 300 || !city || city.length > 100 || postalCode.length > 20 || notes.length > 300) return fail(res, 400, 'Complete the phone, delivery address, and city fields.');
    if (!Array.isArray(requested) || requested.length < 1 || requested.length > 40) return fail(res, 400, 'Your bag is empty or contains too many different items.');
    const unique = new Map();
    for (const entry of requested) {
      const id = String(entry.id || ''); const quantity = Number(entry.quantity);
      const size = String(entry.size || '').toUpperCase().slice(0, 3);
      if (!id || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 || unique.has(id)) return fail(res, 400, 'Please review the quantities in your bag.');
      if (size && !SIZES.includes(size)) return fail(res, 400, 'Choose a valid size.');
      unique.set(id, { quantity, size });
    }
    const id = `LX-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const placed = withTransaction(() => {
      let subtotal = 0; const items = [];
            for (const [productId, { quantity, size }] of unique) {
        const product = db.prepare('SELECT * FROM products WHERE id=?').get(productId);
        if (!product) throw Object.assign(new Error('A product in your bag is no longer available. Refresh your bag and try again.'), { status: 409 });
        if (product.stock < quantity) throw Object.assign(new Error(`${product.name} has only ${product.stock} left in stock.`), { status: 409 });
        subtotal += product.price * quantity; items.push({ product, quantity, size });
      }
      const customer = db.prepare('SELECT name,email FROM customers WHERE id=?').get(session.customer_id);
      const timestamp = now();
            const isMemberOrder = Number(session.is_member) === 1;
      const memberDiscount = isMemberOrder ? Math.round(subtotal * 0.15) : 0;
      const discountedSubtotal = subtotal - memberDiscount;
      const deliveryFee = discountedSubtotal >= 18000 ? 0 : 300;
      db.prepare(`INSERT INTO orders(id,customer_id,customer_name,email,phone,address,city,postal_code,notes,subtotal,delivery_fee,total,status,payment_method,payment_status,transaction_id,stock_restored,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'Received',?,?,?,0,?,?)`)
                .run(id,session.customer_id,customer.name,customer.email,phone,address,city,postalCode,notes,discountedSubtotal,deliveryFee,discountedSubtotal+deliveryFee,PAYMENT_METHODS.get(paymentKey),paymentKey==='cod'?'Pay on delivery':'Awaiting payment',transactionId,timestamp,timestamp);
      const decrement = db.prepare('UPDATE products SET stock=stock-?,updated_at=? WHERE id=? AND stock>=?');
      const addItem = db.prepare('INSERT INTO order_items(order_id,product_id,name,category,image,price,quantity,size) VALUES(?,?,?,?,?,?,?,?)');
            for (const { product, quantity, size } of items) {
        const result = decrement.run(quantity,timestamp,product.id,quantity);
        if (Number(result.changes) !== 1) throw Object.assign(new Error(`${product.name} just sold out. Refresh your bag and try again.`), { status: 409 });
        addItem.run(id,product.id,product.name,product.category,product.image,product.price,quantity,size);
      }
      return { id, total: discountedSubtotal + deliveryFee };
    });
    return send(res, 201, placed);
  }

  return fail(res, 404, 'This page could not be found.');
}

const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2' };
function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (_) { res.writeHead(400).end('Bad request'); return; }
  if (decoded.includes('\0') || decoded.split('/').some(part => part.startsWith('.')) || /^\/(?:server\.js|package\.json|README\.md|data)(?:\/|$)/i.test(decoded)) { res.writeHead(404).end('Not found'); return; }
  if (decoded === '/') decoded = '/index.html';
  let file;
  if (decoded.startsWith('/assets/uploads/')) {
    const filename = decoded.slice('/assets/uploads/'.length);
    if (!/^[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(filename)) { res.writeHead(404).end('Not found'); return; }
    file = path.resolve(UPLOAD_DIR, filename);
    if (!file.startsWith(UPLOAD_DIR + path.sep)) { res.writeHead(404).end('Not found'); return; }
  } else {
    file = path.resolve(PUBLIC_ROOT, `.${decoded}`);
    if (!file.startsWith(PUBLIC_ROOT + path.sep)) { res.writeHead(404).end('Not found'); return; }
  }
  let stat; try { stat = fs.statSync(file); } catch (_) { res.writeHead(404).end('Not found'); return; }
  if (!stat.isFile()) { res.writeHead(404).end('Not found'); return; }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': stat.size, 'X-Content-Type-Options':'nosniff', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://images.unsplash.com https:; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url.pathname, url.searchParams);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed'); return; }
    return serveStatic(req, res, url.pathname);
  } catch (error) {
    if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong on the store server.' });
    else res.destroy();
    if (!error.status) console.error(error);
  }
});

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log(`LUXORA is ready at http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => { db.close(); process.exit(0); }));
