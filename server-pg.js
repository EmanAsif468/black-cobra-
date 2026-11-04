'use strict';

// LUXORA server (Postgres / Neon version). Used for the Vercel migration path.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const pg = require('./lib/db');

const ROOT = __dirname;
const PUBLIC_ROOT = path.resolve(ROOT);
const UPLOAD_DIR = path.resolve(process.env.LUXORA_UPLOAD_DIR || path.join(ROOT, 'assets', 'uploads'));
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (_) {}

const CATEGORIES = new Set(['jackets', 'pants', 'shirts', 'trousers', 'artificial-glasses', 'lens-glasses', 'watches', 'more']);
const ORDER_STATUSES = new Set(['Received', 'Processing', 'Shipped', 'Delivered', 'Cancelled']);
const PAYMENT_STATUSES = new Set(['Awaiting payment', 'Paid', 'Failed', 'Refunded', 'Pay on delivery']);
const PAYMENT_METHODS = new Map([['cod', 'Cash on delivery'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash'], ['aik', 'Aik Digital (Islamic bank transfer)']]);
const GENDERS = new Set(['men', 'women']);
const SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE_ADMIN = 'luxora_admin';
const COOKIE_CUSTOMER = 'luxora_customer';
const rateLimits = new Map();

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
function cookieSuffix() {
  return (process.env.NODE_ENV === 'production' || process.env.LUXORA_SECURE_COOKIES === '1') ? '; Secure' : '';
}
async function setSession(res, kind, customerId = null) {
  const token = randomToken();
  await pg.run(
    'INSERT INTO sessions(token_hash,kind,customer_id,expires_at,created_at) VALUES($1,$2,$3,$4,$5)',
    [tokenHash(token), kind, customerId, new Date(Date.now() + SESSION_MS).toISOString(), now()]
  );
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  res.setHeader('Set-Cookie', `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(SESSION_MS / 1000)}${cookieSuffix()}`);
}
async function clearSession(req, res, kind) {
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  const token = cookies(req)[name];
  if (token) await pg.run('DELETE FROM sessions WHERE token_hash=$1 AND kind=$2', [tokenHash(token), kind]);
  res.setHeader('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${cookieSuffix()}`);
}
function cookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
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
    req.on('data', chunk => {
      if (failed) return;
      size += chunk.length;
      if (size > maxBytes) { failed = true; reject(Object.assign(new Error('Request is too large.'), { status: 413 })); req.resume(); return; }
      chunks.push(chunk);
    });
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
    throw Object.assign(new Error('This request did not come from this website. Refresh and try again.'), { status: 403 });
  }
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    throw Object.assign(new Error('Cross-site requests are not allowed.'), { status: 403 });
  }
}
function limit(req, key, max = 8, windowMs = 10 * 60 * 1000) {
  const ip = String(req.socket.remoteAddress || 'unknown');
  const k = `${key}:${ip}`;
  const time = Date.now();
  const current = rateLimits.get(k);
  if (!current || current.until < time) { rateLimits.set(k, { count: 1, until: time + windowMs }); return; }
  current.count += 1;
  if (current.count > max) throw Object.assign(new Error('Too many attempts. Please wait a few minutes and try again.'), { status: 429 });
}
async function sessionFor(req, kind) {
  const name = kind === 'admin' ? COOKIE_ADMIN : COOKIE_CUSTOMER;
  const token = cookies(req)[name];
  if (!token) return null;
  return await pg.one(
    'SELECT s.*, c.name, c.email, c.is_member FROM sessions s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=$1 AND s.kind=$2 AND s.expires_at>$3',
    [tokenHash(token), kind, now()]
  );
}
async function requireAdmin(req) {
  if (!(await sessionFor(req, 'admin'))) throw Object.assign(new Error('Please sign in to the admin panel.'), { status: 401 });
}
async function requireCustomer(req) {
  const session = await sessionFor(req, 'customer');
  if (!session) throw Object.assign(new Error('Please sign in or create an account before checkout.'), { status: 401 });
  return session;
}

function productJson(row) {
  return {
    id: row.id, name: row.name, category: row.category, price: row.price, label: row.label,
    image: row.image, tone: row.tone, description: row.description, stock: row.stock,
    gender: row.gender, sizes: JSON.parse(row.sizes || '{}'), sizeGuide: JSON.parse(row.size_guide || '{}'),
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}
async function orderJson(row) {
  const items = await pg.query(
    'SELECT product_id AS "productId", name, category, image, price, quantity, size FROM order_items WHERE order_id=$1 ORDER BY id',
    [row.id]
  );
  return {
    id: row.id, customerName: row.customer_name, email: row.email, phone: row.phone, address: row.address,
    city: row.city, postalCode: row.postal_code, notes: row.notes, subtotal: row.subtotal, deliveryFee: row.delivery_fee,
    memberDiscount: row.member_discount || 0, total: row.total, status: row.status,
    paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    transactionId: row.transaction_id, paidAt: row.paid_at, paidBy: row.paid_by,
    createdAt: row.created_at, updatedAt: row.updated_at, items,
  };
}
async function listOrders(customerId = null) {
  const rows = customerId
    ? await pg.query('SELECT * FROM orders WHERE customer_id=$1 ORDER BY created_at DESC', [customerId])
    : await pg.query('SELECT * FROM orders ORDER BY created_at DESC');
  return Promise.all(rows.map(orderJson));
}
function slugify(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55);
}
function parsePowerStock(text) {
  const result = {};
  String(text || '').split(/\r?\n/).forEach(line => {
    const match = /^\s*([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)\s*=\s*(\d+)\s*$/.exec(line);
    if (match) result[`${Number(match[1]).toFixed(2)} / ${Number(match[2]).toFixed(2)}`] = Number(match[3]);
  });
  return result;
}
function validateProduct(body, previous = null) {
  const name = String(body.name || '').trim();
  const category = String(body.category || '');
  const price = Number(body.price);
  const label = String(body.label || '').trim();
  const image = String(body.image || '').trim();
  const tone = String(body.tone || '').trim();
  const description = String(body.description || '').trim();
  const gender = String(body.gender || previous?.gender || 'women');
  if (name.length < 2 || name.length > 100) throw Object.assign(new Error('Product name must be 2 to 100 characters.'), { status: 400 });
  if (!CATEGORIES.has(category)) throw Object.assign(new Error('Choose a valid category.'), { status: 400 });
  if (!GENDERS.has(gender)) throw Object.assign(new Error('Choose Men or Women.'), { status: 400 });
  if (!Number.isSafeInteger(price) || price < 1 || price > 100_000_000) throw Object.assign(new Error('Enter a valid price in PKR.'), { status: 400 });
  const sizes = {};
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
  if (!(/^https:\/\//i.test(image) || /^photo-[A-Za-z0-9-]+$/.test(image) || /^\/assets\/uploads\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(image))) throw Object.assign(new Error('Use an HTTPS image link, Unsplash photo ID, or uploaded image.'), { status: 400 });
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
      if (category === 'lens-glasses') {
    for (const size of Object.keys(sizes)) delete sizes[size];
    sizeGuide.power = parsePowerStock(body.powerStock);
    stock = Object.values(sizeGuide.power).reduce((sum, qty) => sum + qty, 0);
  }
  return { name, category, price, stock, label, image, tone, description, gender, sizes: JSON.stringify(sizes), sizeGuide: JSON.stringify(sizeGuide) };
}

async function api(req, res, pathname) {
  const method = req.method || 'GET';
  if (method === 'OPTIONS') return res.writeHead(204, { Allow: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' }).end();
  if (method !== 'GET' && method !== 'HEAD') requireOrigin(req);

  // ---- Public catalogue ----
  if (pathname === '/api/products' && method === 'GET') {
    const rows = await pg.query('SELECT * FROM products ORDER BY created_at DESC, name');
    return send(res, 200, rows.map(productJson));
  }

  // ---- Admin setup, login, session ----
  if (pathname === '/api/admin/setup-status' && method === 'GET') {
    const row = await pg.one('SELECT key FROM settings WHERE key=$1', ['admin_password']);
    return send(res, 200, { configured: Boolean(row) });
  }
  if (pathname === '/api/admin/setup' && method === 'POST') {
    limit(req, 'admin-setup', 5);
    const body = await readBody(req);
    const password = String(body.password || '');
    if (password.length < 12 || password.length > 200) return fail(res, 400, 'Choose an admin password with at least 12 characters.');
    const inserted = await pg.run(
      'INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO NOTHING',
      ['admin_password', JSON.stringify(hashPassword(password))]
    );
    if (inserted.rowCount !== 1) return fail(res, 409, 'Admin setup is already complete. Sign in instead.');
    await setSession(res, 'admin');
    return send(res, 201, { ok: true });
  }
  if (pathname === '/api/admin/login' && method === 'POST') {
    limit(req, 'admin-login', 8);
    const body = await readBody(req);
    const saved = await pg.one('SELECT value FROM settings WHERE key=$1', ['admin_password']);
    let valid = false;
    if (saved) {
      const credentials = JSON.parse(saved.value);
      valid = passwordsMatch(String(body.password || ''), credentials.salt, credentials.hash);
    }
    if (!valid) return fail(res, 401, 'The password is not correct.');
    await setSession(res, 'admin');
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/session' && method === 'GET') {
    if (!(await sessionFor(req, 'admin'))) return fail(res, 401, 'Please sign in to the admin panel.');
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/logout' && method === 'POST') {
    await clearSession(req, res, 'admin');
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/reset-password' && method === 'POST') {
    limit(req, 'admin-reset', 5);
    const body = await readBody(req);
    const code = String(body.code || '').trim();
    const newPassword = String(body.password || '');
    if (newPassword.length < 12 || newPassword.length > 200) return fail(res, 400, 'Choose a new password with at least 12 characters.');
    const row = await pg.one('SELECT value FROM settings WHERE key=$1', ['admin_reset_code']);
    const reset = row ? JSON.parse(row.value) : null;
    if (!reset || new Date(reset.expires) < new Date() || !passwordsMatch(code, reset.salt, reset.hash)) {
      return fail(res, 401, 'The code is wrong or has expired. Run node reset-admin.js to get a new code.');
    }
    await pg.run(
      'INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=excluded.value',
      ['admin_password', JSON.stringify(hashPassword(newPassword))]
    );
    await pg.run('DELETE FROM settings WHERE key=$1', ['admin_reset_code']);
    await pg.run("DELETE FROM sessions WHERE kind='admin'");
    await setSession(res, 'admin');
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/admin/change-password' && method === 'POST') {
    await requireAdmin(req);
    limit(req, 'admin-change', 5);
    const body = await readBody(req);
    const current = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    const saved = await pg.one('SELECT value FROM settings WHERE key=$1', ['admin_password']);
    const credentials = saved ? JSON.parse(saved.value) : null;
    if (!credentials || !passwordsMatch(current, credentials.salt, credentials.hash)) return fail(res, 401, 'The current password is not correct.');
    if (newPassword.length < 12 || newPassword.length > 200) return fail(res, 400, 'Choose a new password with at least 12 characters.');
    await pg.run('UPDATE settings SET value=$1 WHERE key=$2', [JSON.stringify(hashPassword(newPassword)), 'admin_password']);
    await pg.run("DELETE FROM sessions WHERE kind='admin'");
    await setSession(res, 'admin');
    return send(res, 200, { ok: true });
  }

  // ---- Admin: images ----
  if (pathname === '/api/admin/images' && method === 'POST') {
    await requireAdmin(req);
    const body = await readBody(req, 7 * 1024 * 1024);
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ''));
    if (!match) return fail(res, 400, 'Choose a JPG, PNG, or WebP image.');
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) return fail(res, 400, 'Choose an image no larger than 5 MB.');
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const valid = ext === 'jpg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9
      : ext === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!valid) return fail(res, 400, 'The image content does not match its file type.');
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) return fail(res, 500, 'Photo upload is not configured yet.');
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'luxora';
    const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest('hex');
    const form = new FormData();
    form.append('file', `data:image/${match[1]};base64,${match[2]}`);
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('signature', signature);
    const uploaded = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form });
    const data = await uploaded.json();
    if (!uploaded.ok || !data.secure_url) return fail(res, 502, 'Photo upload failed. Check the Cloudinary settings.');
    return send(res, 201, { image: data.secure_url });
  }

  // ---- Admin: products ----
  if (pathname === '/api/admin/products' && method === 'GET') {
    await requireAdmin(req);
    const rows = await pg.query('SELECT * FROM products ORDER BY created_at DESC, name');
    return send(res, 200, rows.map(productJson));
  }
  if (pathname === '/api/admin/products' && method === 'POST') {
    await requireAdmin(req);
    const item = validateProduct(await readBody(req));
    const id = `${slugify(item.name) || 'product'}-${crypto.randomBytes(3).toString('hex')}`;
    const time = now();
    await pg.run(
      'INSERT INTO products(id,name,category,price,label,image,tone,description,stock,gender,sizes,size_guide,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
      [id, item.name, item.category, item.price, item.label, item.image, item.tone, item.description, item.stock, item.gender, item.sizes, item.sizeGuide, time, time]
    );
    return send(res, 201, productJson(await pg.one('SELECT * FROM products WHERE id=$1', [id])));
  }
  const productMatch = /^\/api\/admin\/products\/([^/]+)$/.exec(pathname);
  if (productMatch && ['PUT', 'DELETE'].includes(method)) {
    await requireAdmin(req);
    const id = decodeURIComponent(productMatch[1]);
    const old = await pg.one('SELECT * FROM products WHERE id=$1', [id]);
    if (!old) return fail(res, 404, 'That product was not found.');
    if (method === 'DELETE') {
      await pg.run('DELETE FROM products WHERE id=$1', [id]);
      return send(res, 200, { ok: true });
    }
    const item = validateProduct(await readBody(req), old);
    await pg.run(
      'UPDATE products SET name=$1,category=$2,price=$3,label=$4,image=$5,tone=$6,description=$7,stock=$8,gender=$9,sizes=$10,size_guide=$11,updated_at=$12 WHERE id=$13',
      [item.name, item.category, item.price, item.label, item.image, item.tone, item.description, item.stock, item.gender, item.sizes, item.sizeGuide, now(), id]
    );
    return send(res, 200, productJson(await pg.one('SELECT * FROM products WHERE id=$1', [id])));
  }

  // ---- Admin: customers ----
  if (pathname === '/api/admin/customers' && method === 'GET') {
    await requireAdmin(req);
    const rows = await pg.query('SELECT id, name, email, is_member, created_at FROM customers ORDER BY created_at DESC');
    return send(res, 200, rows.map(row => ({ id: row.id, name: row.name, email: row.email, isMember: Number(row.is_member) === 1, createdAt: row.created_at })));
  }
  const membershipMatch = /^\/api\/admin\/customers\/([^/]+)\/membership$/.exec(pathname);
  if (membershipMatch && method === 'PATCH') {
    await requireAdmin(req);
    const id = decodeURIComponent(membershipMatch[1]);
    const body = await readBody(req);
    const isMember = body.isMember === true;
    const result = await pg.run('UPDATE customers SET is_member=$1 WHERE id=$2', [isMember ? 1 : 0, id]);
    if (result.rowCount !== 1) return fail(res, 404, 'That customer was not found.');
    return send(res, 200, { ok: true, isMember });
  }

  // ---- Admin: messages ----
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
    await pg.run(
      'INSERT INTO messages(name,email,phone,subject,message,is_read,created_at) VALUES($1,$2,$3,$4,$5,0,$6)',
      [name, email, phone, subject, message, now()]
    );
    return send(res, 201, { ok: true });
  }
  if (pathname === '/api/admin/messages' && method === 'GET') {
    await requireAdmin(req);
    const rows = await pg.query('SELECT * FROM messages ORDER BY created_at DESC');
    return send(res, 200, rows.map(row => ({
      id: row.id, name: row.name, email: row.email, phone: row.phone,
      subject: row.subject, message: row.message, isRead: row.is_read === 1, createdAt: row.created_at,
    })));
  }
  const messageReadMatch = /^\/api\/admin\/messages\/(\d+)$/.exec(pathname);
  if (messageReadMatch && method === 'PATCH') {
    await requireAdmin(req);
    await pg.run('UPDATE messages SET is_read=1 WHERE id=$1', [Number(messageReadMatch[1])]);
    return send(res, 200, { ok: true });
  }
  if (messageReadMatch && method === 'DELETE') {
    await requireAdmin(req);
    await pg.run('DELETE FROM messages WHERE id=$1', [Number(messageReadMatch[1])]);
    return send(res, 200, { ok: true });
  }

  // ---- Admin: orders ----
  if (pathname === '/api/admin/orders' && method === 'GET') {
    await requireAdmin(req);
    return send(res, 200, await listOrders());
  }
  const paymentMatch = /^\/api\/admin\/orders\/([^/]+)\/payment$/.exec(pathname);
  if (paymentMatch && method === 'PATCH') {
    await requireAdmin(req);
    const id = decodeURIComponent(paymentMatch[1]);
    const order = await pg.one('SELECT id FROM orders WHERE id=$1', [id]);
    if (!order) return fail(res, 404, 'That order was not found.');
    const body = await readBody(req);
    const status = String(body.paymentStatus || '');
    if (!PAYMENT_STATUSES.has(status)) return fail(res, 400, 'Choose a valid payment status.');
    const paidAt = status === 'Paid' ? now() : '';
    const paidBy = status === 'Paid' ? 'Admin' : '';
    await pg.run('UPDATE orders SET payment_status=$1,paid_at=$2,paid_by=$3,updated_at=$4 WHERE id=$5', [status, paidAt, paidBy, now(), id]);
    return send(res, 200, { ok: true });
  }
  const orderMatch = /^\/api\/admin\/orders\/([^/]+)$/.exec(pathname);
  if (orderMatch && ['PATCH', 'DELETE'].includes(method)) {
    await requireAdmin(req);
    const id = decodeURIComponent(orderMatch[1]);
    const order = await pg.one('SELECT * FROM orders WHERE id=$1', [id]);
    if (!order) return fail(res, 404, 'That order was not found.');
    if (method === 'DELETE') {
      await restoreOrderStock(id);
      await pg.run('DELETE FROM orders WHERE id=$1', [id]);
      return send(res, 200, { ok: true });
    }
    const body = await readBody(req);
    const status = String(body.status || '');
    if (!ORDER_STATUSES.has(status)) return fail(res, 400, 'Choose a valid order status.');
    try {
      if (status === 'Cancelled') await restoreOrderStock(id);
      else if (order.status === 'Cancelled') await reReserveOrderStock(id);
      await pg.run('UPDATE orders SET status=$1,updated_at=$2 WHERE id=$3', [status, now(), id]);
    } catch (error) {
      if (error.status) return fail(res, error.status, error.message);
      throw error;
    }
    return send(res, 200, { ok: true });
  }

  // ---- Customer: account ----
  if (pathname === '/api/customer/signup' && method === 'POST') {
    limit(req, 'customer-signup', 6);
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (name.length < 2 || name.length > 100) return fail(res, 400, 'Enter your name (2 to 100 characters).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail(res, 400, 'Enter a valid email address.');
    if (password.length < 10 || password.length > 200) return fail(res, 400, 'Choose a password with at least 10 characters.');
    const credentials = hashPassword(password);
    const id = crypto.randomUUID();
    const inserted = await pg.run(
      'INSERT INTO customers(id,name,email,password_salt,password_hash,is_member,created_at) VALUES($1,$2,$3,$4,$5,0,$6) ON CONFLICT (email) DO NOTHING',
      [id, name, email, credentials.salt, credentials.hash, now()]
    );
    if (inserted.rowCount !== 1) return fail(res, 409, 'An account with that email already exists. Sign in instead.');
    await setSession(res, 'customer', id);
    return send(res, 201, { ok: true, user: { name, email, isMember: false } });
  }
  if (pathname === '/api/customer/login' && method === 'POST') {
    limit(req, 'customer-login', 10);
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const customer = await pg.one('SELECT * FROM customers WHERE email=$1', [email]);
    const valid = customer && passwordsMatch(String(body.password || ''), customer.password_salt, customer.password_hash);
    if (!valid) return fail(res, 401, 'Email or password is not correct.');
    await setSession(res, 'customer', customer.id);
    return send(res, 200, { ok: true, user: { name: customer.name, email: customer.email, isMember: Number(customer.is_member) === 1 } });
  }
  if (pathname === '/api/customer/session' && method === 'GET') {
    const session = await sessionFor(req, 'customer');
    if (!session) return fail(res, 401, 'Please sign in first.');
    return send(res, 200, { ok: true, user: { name: session.name, email: session.email, isMember: Number(session.is_member) === 1 } });
  }
    if (pathname === '/api/customer/reset' && method === 'POST') {
    limit(req, 'customer-reset', 5);
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    const newPassword = String(body.password || '');
    if (newPassword.length < 10 || newPassword.length > 200) return fail(res, 400, 'Choose a new password with at least 10 characters.');
    const row = await pg.one('SELECT value FROM settings WHERE key=$1', ['cust_reset:' + email]);
    const reset = row ? JSON.parse(row.value) : null;
    if (!reset || new Date(reset.expires) < new Date() || !passwordsMatch(code, reset.salt, reset.hash)) {
      return fail(res, 401, 'The code is wrong or has expired. WhatsApp us to get a new code.');
    }
    const credentials = hashPassword(newPassword);
    await pg.run('UPDATE customers SET password_salt=$1, password_hash=$2 WHERE email=$3', [credentials.salt, credentials.hash, email]);
    await pg.run('DELETE FROM settings WHERE key=$1', ['cust_reset:' + email]);
    await pg.run('DELETE FROM sessions WHERE customer_id IN (SELECT id FROM customers WHERE email=$1)', [email]);
    return send(res, 200, { ok: true });
  }
    if (pathname === '/api/admin/membership-requests' && method === 'GET') {
    await requireAdmin(req);
    const rows = await pg.query(
      `SELECT r.id, r.status, r.transaction_id AS "transactionId", r.created_at AS "createdAt", r.decided_at AS "decidedAt",
              c.id AS "customerId", c.name, c.email, c.is_member AS "isMember"
       FROM membership_requests r JOIN customers c ON c.id = r.customer_id
       ORDER BY r.id DESC`
    );
    return send(res, 200, rows.map(row => ({ ...row, isMember: Number(row.isMember) === 1 })));
  }
  const membershipDecisionMatch = /^\/api\/admin\/membership-requests\/(\d+)$/.exec(pathname);
  if (membershipDecisionMatch && method === 'PATCH') {
    await requireAdmin(req);
    const body = await readBody(req);
    const decision = String(body.status || '');
    if (!['Approved', 'Rejected'].includes(decision)) return fail(res, 400, 'Choose Approved or Rejected.');
    const request = await pg.one('SELECT * FROM membership_requests WHERE id=$1', [Number(membershipDecisionMatch[1])]);
    if (!request) return fail(res, 404, 'That request was not found.');
    await pg.run('UPDATE membership_requests SET status=$1, decided_at=$2 WHERE id=$3', [decision, now(), request.id]);
    await pg.run('UPDATE customers SET is_member=$1 WHERE id=$2', [decision === 'Approved' ? 1 : 0, request.customer_id]);
    return send(res, 200, { ok: true });
  }
     if (pathname === '/api/customer/membership' && method === 'POST') {
    const session = await requireCustomer(req);
    const body = await readBody(req);
    const transactionId = String(body.transactionId || '').trim().slice(0, 60);
    if (!transactionId) return fail(res, 400, 'Please enter your Easypaisa or JazzCash transaction ID.');
    if (session.is_member === 1) return fail(res, 409, 'You are already a member.');
    const pending = await pg.one("SELECT id FROM membership_requests WHERE customer_id=$1 AND status='Pending'", [session.customer_id]);
    if (pending) return fail(res, 409, 'Your membership request is already pending review.');
    await pg.run(
      'INSERT INTO membership_requests(customer_id,transaction_id,status,created_at) VALUES($1,$2,$3,$4)',
      [session.customer_id, transactionId, 'Pending', now()]
    );
    return send(res, 201, { ok: true, status: 'Pending' });
  }
  if (pathname === '/api/customer/membership' && method === 'GET') {
    const session = await requireCustomer(req);
    const row = await pg.one(
      'SELECT status, transaction_id AS "transactionId", created_at AS "createdAt" FROM membership_requests WHERE customer_id=$1 ORDER BY id DESC LIMIT 1',
      [session.customer_id]
    );
    return send(res, 200, { isMember: session.is_member === 1, request: row || null });
  }
  if (pathname === '/api/customer/logout' && method === 'POST') {
    await clearSession(req, res, 'customer');
    return send(res, 200, { ok: true });
  }

  // ---- Customer: orders ----
  if (pathname === '/api/customer/orders' && method === 'GET') {
    const session = await requireCustomer(req);
    return send(res, 200, await listOrders(session.customer_id));
  }
  if (pathname === '/api/customer/orders' && method === 'POST') {
    const session = await requireCustomer(req);
    const body = await readBody(req);
    const phone = String(body.phone || '').trim();
    const address = String(body.address || '').trim();
    const city = String(body.city || '').trim();
    const postalCode = String(body.postalCode || '').trim();
    const notes = String(body.notes || '').trim();
    const requested = body.items;
    const paymentKey = String(body.paymentMethod || 'cod');
    const transactionId = String(body.transactionId || '').trim().slice(0, 60);
    if (!PAYMENT_METHODS.has(paymentKey)) return fail(res, 400, 'Choose a valid payment method.');
    if (paymentKey !== 'cod' && !transactionId) return fail(res, 400, 'Payment ke baad Transaction ID likhein.');
    if (!phone || phone.length > 30 || !address || address.length > 300 || !city || city.length > 100 || postalCode.length > 20 || notes.length > 300) return fail(res, 400, 'Complete the phone, delivery address, and city fields.');
    if (!Array.isArray(requested) || requested.length < 1 || requested.length > 40) return fail(res, 400, 'Your bag is empty or contains too many different items.');

    const unique = new Map();
    for (const entry of requested) {
      const id = String(entry.id || '');
      const quantity = Number(entry.quantity);
     const size = String(entry.size || '').trim().slice(0, 30).toUpperCase();
      if (!id || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 || unique.has(id)) return fail(res, 400, 'Please review the quantities in your bag.');
            if (size && !SIZES.includes(size) && !String(size).includes(' / ')) return fail(res, 400, 'Choose a valid size.');
      unique.set(id, { quantity, size });
    }

    const orderId = `LX-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const timestamp = now();
    const client = await pg.pool.connect();
    try {
      await client.query('BEGIN');
      let subtotal = 0;
      const items = [];
      for (const [productId, { quantity, size }] of unique) {
        const { rows } = await client.query('SELECT * FROM products WHERE id=$1 FOR UPDATE', [productId]);
        const product = rows[0];
        if (!product) throw Object.assign(new Error('A product in your bag is no longer available. Refresh your bag and try again.'), { status: 409 });
        if (product.stock < quantity) throw Object.assign(new Error(`${product.name} has only ${product.stock} left in stock.`), { status: 409 });
        subtotal += product.price * quantity;
        items.push({ product, quantity, size });
      }
      const memberDiscount = Number(session.is_member) === 1 ? Math.round(subtotal * 0.05) : 0;
      const discountedSubtotal = subtotal - memberDiscount;
      const deliveryFee = discountedSubtotal >= 18000 ? 0 : 300;
      const total = discountedSubtotal + deliveryFee;
      await client.query(
        `INSERT INTO orders(id,customer_id,customer_name,email,phone,address,city,postal_code,notes,subtotal,delivery_fee,member_discount,total,status,payment_method,payment_status,transaction_id,stock_restored,created_at,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Received',$14,$15,$16,0,$17,$18)`,
        [orderId, session.customer_id, session.name, session.email, phone, address, city, postalCode, notes,
          discountedSubtotal, deliveryFee, memberDiscount, total, PAYMENT_METHODS.get(paymentKey),
          paymentKey === 'cod' ? 'Pay on delivery' : 'Awaiting payment', transactionId, timestamp, timestamp]
      );
      for (const { product, quantity, size } of items) {
        const result = await client.query('UPDATE products SET stock=stock-$1, updated_at=$2 WHERE id=$3 AND stock>=$1', [quantity, timestamp, product.id]);
        if (result.rowCount !== 1) throw Object.assign(new Error(`${product.name} just sold out. Refresh your bag and try again.`), { status: 409 });
        await client.query(
          'INSERT INTO order_items(order_id,product_id,name,category,image,price,quantity,size) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [orderId, product.id, product.name, product.category, product.image, product.price, quantity, size]
        );
      }
      await client.query('COMMIT');
      return send(res, 201, { id: orderId, total });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return fail(res, 404, 'This page could not be found.');
}

async function restoreOrderStock(orderId) {
  const order = await pg.one('SELECT stock_restored FROM orders WHERE id=$1', [orderId]);
  if (!order || order.stock_restored) return;
  const items = await pg.query('SELECT product_id, quantity FROM order_items WHERE order_id=$1', [orderId]);
  for (const item of items) {
    if (item.product_id) await pg.run('UPDATE products SET stock=stock+$1, updated_at=$2 WHERE id=$3', [item.quantity, now(), item.product_id]);
  }
  await pg.run('UPDATE orders SET stock_restored=1, updated_at=$1 WHERE id=$2', [now(), orderId]);
}
async function reReserveOrderStock(orderId) {
  const order = await pg.one('SELECT stock_restored FROM orders WHERE id=$1', [orderId]);
  if (!order || !order.stock_restored) return;
  const items = await pg.query('SELECT product_id, quantity, name FROM order_items WHERE order_id=$1', [orderId]);
  for (const item of items) {
    if (!item.product_id) throw Object.assign(new Error(`${item.name} is no longer in the catalogue, so this cancelled order cannot be reopened.`), { status: 409 });
    const result = await pg.run('UPDATE products SET stock=stock-$1, updated_at=$2 WHERE id=$3 AND stock>=$1', [item.quantity, now(), item.product_id]);
    if (result.rowCount !== 1) throw Object.assign(new Error(`Not enough stock to reopen ${item.name}.`), { status: 409 });
  }
  await pg.run('UPDATE orders SET stock_restored=0, updated_at=$1 WHERE id=$2', [now(), orderId]);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (_) { res.writeHead(400).end('Bad request'); return; }
  if (decoded.includes('\0') || decoded.split('/').some(part => part.startsWith('.')) || /^\/(?:server(?:-pg)?\.js|package\.json|README\.md|data|lib|reset-admin\.js|set-member\.js)(?:\/|$)/i.test(decoded)) { res.writeHead(404).end('Not found'); return; }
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
  let stat;
  try { stat = fs.statSync(file); } catch (_) { res.writeHead(404).end('Not found'); return; }
  if (!stat.isFile()) { res.writeHead(404).end('Not found'); return; }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

async function handle(req, res) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://images.unsplash.com https:; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url.pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed'); return; }
    return serveStatic(req, res, url.pathname);
  } catch (error) {
    if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong on the store server.' });
    else res.destroy();
    if (!error.status) console.error(error);
  }
}

module.exports = handle;

if (require.main === module) {
  const port = Number(process.env.PORT || 4175);
  const host = process.env.HOST || '0.0.0.0';
  http.createServer(handle).listen(port, host, () => console.log(`LUXORA is ready at http://localhost:${port}`));
}