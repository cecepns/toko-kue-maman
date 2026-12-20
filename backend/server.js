require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'toko_kue_maman_secret';
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || 'uploads-toko-kue-maman');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// ============================================================
// Middleware
// ============================================================
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));

// ============================================================
// Database Pool
// ============================================================
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'toko_kue_maman',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

// ============================================================
// Multer Upload Configuration (Secure Image Upload)
// ============================================================
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error('Format file harus JPG, JPEG, PNG, atau WEBP'));
    }
    cb(null, true);
  },
});

// ============================================================
// Helpers
// ============================================================
const sanitizeStr = (val) => (typeof val === 'string' ? val.trim() : '');
const toNumber = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

function getPaginationParams(query, allowedSortFields = ['id'], defaultSort = 'id') {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || 10;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  const search = sanitizeStr(query.search || '');
  const sortBy = allowedSortFields.includes(query.sortBy) ? query.sortBy : defaultSort;
  const sortOrder = String(query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  return { page, limit, offset, search, sortBy, sortOrder };
}

function paginatedResponse(res, data, total, page, limit) {
  return res.json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

function generateCode(prefix) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}${d}-${rand}`;
}

// Auth Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Token autentikasi tidak ditemukan' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (_err) {
    return res.status(401).json({ success: false, message: 'Sesi berakhir atau token tidak valid' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Akses ditolak: khusus admin/owner' });
  }
  next();
}

// ============================================================
// Health Check
// ============================================================
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'API Toko Kue Maman berjalan normal', db: 'connected' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Database tidak terhubung', error: err.message });
  }
});

// ============================================================
// Auth Routes
// ============================================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const username = sanitizeStr(req.body.username);
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, username, password, role, shift_default, phone, is_active FROM users WHERE username = ? LIMIT 1',
      [username]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Akun karyawan dinonaktifkan' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    const payload = {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      shift_default: user.shift_default,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });

    res.json({
      success: true,
      message: 'Login berhasil',
      data: { token, user: payload },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal login', error: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const name = sanitizeStr(req.body.name);
    const username = sanitizeStr(req.body.username);
    const password = String(req.body.password || '');
    const phone = sanitizeStr(req.body.phone);
    const shiftDefault = req.body.shift_default === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';

    if (!name || !username || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Nama, username, dan password minimal 6 karakter wajib diisi',
      });
    }

    const [exists] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
    if (exists.length) {
      return res.status(409).json({ success: false, message: 'Username sudah digunakan' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, username, password, role, shift_default, phone) VALUES (?, ?, ?, ?, ?, ?)',
      [name, username, hashed, 'kasir', shiftDefault, phone || null]
    );

    res.status(201).json({
      success: true,
      message: 'Registrasi berhasil',
      data: { id: result.insertId, name, username, role: 'kasir', shift_default: shiftDefault },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal registrasi', error: err.message });
  }
});

app.get('/api/auth/profile', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, username, role, shift_default, phone, is_active, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat profil', error: err.message });
  }
});

// ============================================================
// Users / Karyawan Shift Routes
// ============================================================
app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'name', 'username', 'role', 'shift_default', 'created_at'],
      'id'
    );
    const role = sanitizeStr(req.query.role || '');
    const isActive = req.query.is_active;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(name LIKE ? OR username LIKE ? OR phone LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (role) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (isActive !== undefined && isActive !== '') {
      conditions.push('is_active = ?');
      params.push(Number(isActive));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users ${whereClause}`, params);
    const [rows] = await pool.query(
      `SELECT id, name, username, role, shift_default, phone, is_active, created_at
       FROM users ${whereClause}
       ORDER BY ${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data karyawan', error: err.message });
  }
});

app.post('/api/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const name = sanitizeStr(req.body.name);
    const username = sanitizeStr(req.body.username);
    const password = String(req.body.password || '');
    const role = req.body.role === 'admin' ? 'admin' : 'kasir';
    const shiftDefault = req.body.shift_default === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const phone = sanitizeStr(req.body.phone);
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);

    if (!name || !username || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Nama, username, dan password (min 6 karakter) wajib diisi' });
    }

    const [exists] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
    if (exists.length) {
      return res.status(409).json({ success: false, message: 'Username sudah dipakai' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, username, password, role, shift_default, phone, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, username, hashed, role, shiftDefault, phone || null, isActive]
    );

    res.status(201).json({ success: true, message: 'Karyawan berhasil ditambahkan', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah karyawan', error: err.message });
  }
});

app.put('/api/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = sanitizeStr(req.body.name);
    const username = sanitizeStr(req.body.username);
    const role = req.body.role === 'admin' ? 'admin' : 'kasir';
    const shiftDefault = req.body.shift_default === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const phone = sanitizeStr(req.body.phone);
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);
    const password = String(req.body.password || '');

    if (!name || !username) {
      return res.status(400).json({ success: false, message: 'Nama dan username wajib diisi' });
    }

    const [exists] = await pool.query('SELECT id FROM users WHERE username = ? AND id != ?', [username, id]);
    if (exists.length) {
      return res.status(409).json({ success: false, message: 'Username sudah digunakan karyawan lain' });
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });
      }
      const hashed = await bcrypt.hash(password, 10);
      await pool.query(
        'UPDATE users SET name=?, username=?, password=?, role=?, shift_default=?, phone=?, is_active=? WHERE id=?',
        [name, username, hashed, role, shiftDefault, phone || null, isActive, id]
      );
    } else {
      await pool.query(
        'UPDATE users SET name=?, username=?, role=?, shift_default=?, phone=?, is_active=? WHERE id=?',
        [name, username, role, shiftDefault, phone || null, isActive, id]
      );
    }

    res.json({ success: true, message: 'Data karyawan berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui karyawan', error: err.message });
  }
});

app.delete('/api/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'Tidak dapat menghapus akun sendiri' });
    }
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true, message: 'Karyawan berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus karyawan (mungkin memiliki riwayat transaksi)', error: err.message });
  }
});

// ============================================================
// Shifts Routes
// ============================================================
app.get('/api/shifts', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'opened_at', 'closed_at', 'shift_name', 'status'],
      'id'
    );
    const status = sanitizeStr(req.query.status || '');
    const shiftName = sanitizeStr(req.query.shift_name || '');
    const startDate = sanitizeStr(req.query.start_date || '');
    const endDate = sanitizeStr(req.query.end_date || '');

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(u.name LIKE ? OR s.shift_name LIKE ? OR s.notes LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (status) {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (shiftName) {
      conditions.push('s.shift_name = ?');
      params.push(shiftName);
    }
    if (startDate) {
      conditions.push('DATE(s.opened_at) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('DATE(s.opened_at) <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM shifts s JOIN users u ON s.user_id = u.id ${whereClause}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS cashier_name,
              COALESCE((SELECT SUM(t.total_amount) FROM transactions t WHERE t.shift_id = s.id AND t.status = 'completed'), 0) AS total_sales,
              COALESCE((SELECT COUNT(*) FROM transactions t WHERE t.shift_id = s.id AND t.status = 'completed'), 0) AS total_tx
       FROM shifts s
       JOIN users u ON s.user_id = u.id
       ${whereClause}
       ORDER BY s.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data shift', error: err.message });
  }
});

app.get('/api/shifts/active', authenticateToken, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS cashier_name
       FROM shifts s
       JOIN users u ON s.user_id = u.id
       WHERE s.status = 'open'
       ORDER BY s.opened_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat shift aktif', error: err.message });
  }
});

app.post('/api/shifts/open', authenticateToken, async (req, res) => {
  try {
    const userId = Number(req.body.user_id || req.user.id);
    const shiftName = req.body.shift_name === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const openingCash = toNumber(req.body.opening_cash, 0);
    const notes = sanitizeStr(req.body.notes);

    const [result] = await pool.query(
      'INSERT INTO shifts (user_id, shift_name, opened_at, opening_cash, notes, status) VALUES (?, ?, NOW(), ?, ?, ?)',
      [userId, shiftName, openingCash, notes || null, 'open']
    );

    res.status(201).json({ success: true, message: 'Shift berhasil dibuka', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal membuka shift', error: err.message });
  }
});

app.post('/api/shifts/:id/close', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const closingCash = toNumber(req.body.closing_cash, 0);
    const notes = sanitizeStr(req.body.notes);

    await pool.query(
      'UPDATE shifts SET status = ?, closed_at = NOW(), closing_cash = ?, notes = COALESCE(?, notes) WHERE id = ?',
      ['closed', closingCash, notes || null, id]
    );

    res.json({ success: true, message: 'Shift berhasil ditutup' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menutup shift', error: err.message });
  }
});

// ============================================================
// Consignors (Penitip) Routes
// ============================================================
app.get('/api/consignors', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'name', 'phone', 'created_at'],
      'id'
    );
    const isActive = req.query.is_active;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(c.name LIKE ? OR c.phone LIKE ? OR c.address LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (isActive !== undefined && isActive !== '') {
      conditions.push('c.is_active = ?');
      params.push(Number(isActive));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM consignors c ${whereClause}`, params);
    const [rows] = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM products p WHERE p.consignor_id = c.id) AS total_products,
              COALESCE((SELECT SUM(cs.total_payout) FROM consignments cs WHERE cs.consignor_id = c.id AND cs.payment_status = 'unpaid'), 0) AS unpaid_payout
       FROM consignors c
       ${whereClause}
       ORDER BY c.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data penitip', error: err.message });
  }
});

app.post('/api/consignors', authenticateToken, async (req, res) => {
  try {
    const name = sanitizeStr(req.body.name);
    const phone = sanitizeStr(req.body.phone);
    const address = sanitizeStr(req.body.address);
    const notes = sanitizeStr(req.body.notes);
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);

    if (!name) {
      return res.status(400).json({ success: false, message: 'Nama penitip wajib diisi' });
    }

    const [result] = await pool.query(
      'INSERT INTO consignors (name, phone, address, notes, is_active) VALUES (?, ?, ?, ?, ?)',
      [name, phone || null, address || null, notes || null, isActive]
    );

    res.status(201).json({ success: true, message: 'Penitip berhasil ditambahkan', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah penitip', error: err.message });
  }
});

app.put('/api/consignors/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = sanitizeStr(req.body.name);
    const phone = sanitizeStr(req.body.phone);
    const address = sanitizeStr(req.body.address);
    const notes = sanitizeStr(req.body.notes);
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);

    if (!name) {
      return res.status(400).json({ success: false, message: 'Nama penitip wajib diisi' });
    }

    await pool.query(
      'UPDATE consignors SET name=?, phone=?, address=?, notes=?, is_active=? WHERE id=?',
      [name, phone || null, address || null, notes || null, isActive, id]
    );

    res.json({ success: true, message: 'Data penitip berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui penitip', error: err.message });
  }
});

app.delete('/api/consignors/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM consignments WHERE consignor_id = ?', [id]);
    if (count > 0) {
      return res.status(400).json({
        success: false,
        message: 'Penitip memiliki riwayat penitipan. Nonaktifkan saja statusnya jika tidak digunakan lagi.',
      });
    }
    await pool.query('DELETE FROM consignors WHERE id = ?', [id]);
    res.json({ success: true, message: 'Penitip berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus penitip', error: err.message });
  }
});

// ============================================================
// Products Routes
// ============================================================
app.get('/api/products', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'code', 'name', 'category', 'product_type', 'sell_price', 'stock', 'created_at'],
      'id'
    );
    const category = sanitizeStr(req.query.category || '');
    const productType = sanitizeStr(req.query.product_type || '');
    const consignorId = req.query.consignor_id ? Number(req.query.consignor_id) : null;
    const isActive = req.query.is_active;
    const inStock = req.query.in_stock;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(p.name LIKE ? OR p.code LIKE ? OR c.name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category) {
      conditions.push('p.category = ?');
      params.push(category);
    }
    if (productType) {
      conditions.push('p.product_type = ?');
      params.push(productType);
    }
    if (consignorId) {
      conditions.push('p.consignor_id = ?');
      params.push(consignorId);
    }
    if (isActive !== undefined && isActive !== '') {
      conditions.push('p.is_active = ?');
      params.push(Number(isActive));
    }
    if (inStock === '1' || inStock === 'true') {
      conditions.push('p.stock > 0');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM products p LEFT JOIN consignors c ON p.consignor_id = c.id ${whereClause}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS consignor_name
       FROM products p
       LEFT JOIN consignors c ON p.consignor_id = c.id
       ${whereClause}
       ORDER BY p.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data produk', error: err.message });
  }
});

app.post('/api/products', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    const code = sanitizeStr(req.body.code) || generateCode('PRD');
    const name = sanitizeStr(req.body.name);
    const category = sanitizeStr(req.body.category) || 'Kue Basah';
    const productType = req.body.product_type === 'buatan_sendiri' ? 'buatan_sendiri' : 'titipan';
    const consignorId = productType === 'titipan' && req.body.consignor_id ? Number(req.body.consignor_id) : null;
    const costPrice = toNumber(req.body.cost_price, 0);
    const sellPrice = toNumber(req.body.sell_price, 0);
    const stock = Math.max(0, parseInt(req.body.stock, 10) || 0);
    const unit = sanitizeStr(req.body.unit) || 'pcs';
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    if (!name || sellPrice <= 0) {
      return res.status(400).json({ success: false, message: 'Nama produk dan harga jual wajib diisi' });
    }
    if (productType === 'titipan' && !consignorId) {
      return res.status(400).json({ success: false, message: 'Penitip wajib dipilih untuk produk titipan' });
    }

    const [exists] = await pool.query('SELECT id FROM products WHERE code = ?', [code]);
    if (exists.length) {
      return res.status(409).json({ success: false, message: 'Kode produk sudah digunakan' });
    }

    const [result] = await pool.query(
      `INSERT INTO products (code, name, category, product_type, consignor_id, cost_price, sell_price, stock, unit, image_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, name, category, productType, consignorId, costPrice, sellPrice, stock, unit, imageUrl, isActive]
    );

    res.status(201).json({ success: true, message: 'Produk berhasil ditambahkan', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah produk', error: err.message });
  }
});

app.put('/api/products/:id', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const code = sanitizeStr(req.body.code);
    const name = sanitizeStr(req.body.name);
    const category = sanitizeStr(req.body.category) || 'Kue Basah';
    const productType = req.body.product_type === 'buatan_sendiri' ? 'buatan_sendiri' : 'titipan';
    const consignorId = productType === 'titipan' && req.body.consignor_id ? Number(req.body.consignor_id) : null;
    const costPrice = toNumber(req.body.cost_price, 0);
    const sellPrice = toNumber(req.body.sell_price, 0);
    const stock = Math.max(0, parseInt(req.body.stock, 10) || 0);
    const unit = sanitizeStr(req.body.unit) || 'pcs';
    const isActive = req.body.is_active === undefined ? 1 : Number(req.body.is_active);

    if (!name || sellPrice <= 0) {
      return res.status(400).json({ success: false, message: 'Nama produk dan harga jual wajib diisi' });
    }

    const [existingRows] = await pool.query('SELECT image_url FROM products WHERE id = ?', [id]);
    if (!existingRows.length) {
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    }

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : existingRows[0].image_url;

    await pool.query(
      `UPDATE products
       SET code = COALESCE(NULLIF(?, ''), code), name=?, category=?, product_type=?, consignor_id=?, cost_price=?, sell_price=?, stock=?, unit=?, image_url=?, is_active=?
       WHERE id=?`,
      [code, name, category, productType, consignorId, costPrice, sellPrice, stock, unit, imageUrl, isActive, id]
    );

    res.json({ success: true, message: 'Produk berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui produk', error: err.message });
  }
});

app.delete('/api/products/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM products WHERE id = ?', [id]);
    res.json({ success: true, message: 'Produk berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Produk tidak dapat dihapus karena sudah ada di transaksi/penitipan', error: err.message });
  }
});

// ============================================================
// Consignments (Penitipan Kue - Multi-item per Penitip)
// ============================================================
app.get('/api/consignments', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'consignment_code', 'consignment_date', 'status', 'payment_status', 'total_payout'],
      'id'
    );
    const consignorId = req.query.consignor_id ? Number(req.query.consignor_id) : null;
    const status = sanitizeStr(req.query.status || '');
    const paymentStatus = sanitizeStr(req.query.payment_status || '');
    const startDate = sanitizeStr(req.query.start_date || '');
    const endDate = sanitizeStr(req.query.end_date || '');

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(cs.consignment_code LIKE ? OR c.name LIKE ? OR cs.notes LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (consignorId) {
      conditions.push('cs.consignor_id = ?');
      params.push(consignorId);
    }
    if (status) {
      conditions.push('cs.status = ?');
      params.push(status);
    }
    if (paymentStatus) {
      conditions.push('cs.payment_status = ?');
      params.push(paymentStatus);
    }
    if (startDate) {
      conditions.push('cs.consignment_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('cs.consignment_date <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM consignments cs JOIN consignors c ON cs.consignor_id = c.id ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT cs.*, c.name AS consignor_name, c.phone AS consignor_phone, u.name AS created_by_name,
              (SELECT COUNT(*) FROM consignment_items ci WHERE ci.consignment_id = cs.id) AS item_count
       FROM consignments cs
       JOIN consignors c ON cs.consignor_id = c.id
       LEFT JOIN users u ON cs.created_by = u.id
       ${whereClause}
       ORDER BY cs.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data penitipan', error: err.message });
  }
});

app.get('/api/consignments/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [headers] = await pool.query(
      `SELECT cs.*, c.name AS consignor_name, c.phone AS consignor_phone, c.address AS consignor_address
       FROM consignments cs
       JOIN consignors c ON cs.consignor_id = c.id
       WHERE cs.id = ?`,
      [id]
    );
    if (!headers.length) {
      return res.status(404).json({ success: false, message: 'Data penitipan tidak ditemukan' });
    }
    const [items] = await pool.query(
      `SELECT ci.*, p.name AS product_name, p.code AS product_code, p.category, p.unit
       FROM consignment_items ci
       JOIN products p ON ci.product_id = p.id
       WHERE ci.consignment_id = ?`,
      [id]
    );
    res.json({ success: true, data: { ...headers[0], items } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat detail penitipan', error: err.message });
  }
});

app.post('/api/consignments', authenticateToken, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const consignorId = Number(req.body.consignor_id);
    const consignmentDate = sanitizeStr(req.body.consignment_date) || new Date().toISOString().slice(0, 10);
    const shiftName = req.body.shift_name === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const notes = sanitizeStr(req.body.notes);
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!consignorId || !items.length) {
      return res.status(400).json({ success: false, message: 'Penitip dan minimal 1 item kue wajib diisi' });
    }

    await conn.beginTransaction();

    const code = generateCode('TTP');
    let totalTitipQty = 0;

    const [headerRes] = await conn.query(
      `INSERT INTO consignments (consignment_code, consignor_id, consignment_date, shift_name, status, payment_status, notes, created_by)
       VALUES (?, ?, ?, ?, 'active', 'unpaid', ?, ?)`,
      [code, consignorId, consignmentDate, shiftName, notes || null, req.user.id]
    );
    const consignmentId = headerRes.insertId;

    for (const item of items) {
      const productId = Number(item.product_id);
      const qtyIn = Math.max(1, parseInt(item.qty_in, 10) || 0);
      const [prodRows] = await conn.query('SELECT id, cost_price, sell_price FROM products WHERE id = ?', [productId]);
      if (!prodRows.length) {
        throw new Error(`Produk ID ${productId} tidak ditemukan`);
      }

      const costPrice = item.cost_price !== undefined ? toNumber(item.cost_price) : toNumber(prodRows[0].cost_price);
      const sellPrice = item.sell_price !== undefined ? toNumber(item.sell_price) : toNumber(prodRows[0].sell_price);

      await conn.query(
        `INSERT INTO consignment_items (consignment_id, product_id, qty_in, qty_sold, qty_returned, cost_price, sell_price)
         VALUES (?, ?, ?, 0, 0, ?, ?)`,
        [consignmentId, productId, qtyIn, costPrice, sellPrice]
      );

      // Update stok produk & harga terbaru jika diubah
      await conn.query(
        'UPDATE products SET stock = stock + ?, cost_price = ?, sell_price = ? WHERE id = ?',
        [qtyIn, costPrice, sellPrice, productId]
      );

      totalTitipQty += qtyIn;
    }

    await conn.query('UPDATE consignments SET total_titip_qty = ? WHERE id = ?', [totalTitipQty, consignmentId]);
    await conn.commit();

    res.status(201).json({
      success: true,
      message: 'Setoran penitipan kue berhasil dicatat',
      data: { id: consignmentId, consignment_code: code },
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal mencatat penitipan', error: err.message });
  } finally {
    conn.release();
  }
});

// Tutup / Settlement Penitipan (catat sisa/retur kue)
app.post('/api/consignments/:id/settle', authenticateToken, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const itemsInput = Array.isArray(req.body.items) ? req.body.items : [];
    const notes = sanitizeStr(req.body.notes);

    await conn.beginTransaction();

    const [headers] = await conn.query('SELECT * FROM consignments WHERE id = ? FOR UPDATE', [id]);
    if (!headers.length) {
      throw new Error('Data penitipan tidak ditemukan');
    }

    const [dbItems] = await conn.query('SELECT * FROM consignment_items WHERE consignment_id = ?', [id]);
    const inputMap = new Map(itemsInput.map((i) => [Number(i.id), i]));

    let totalSold = 0;
    let totalReturned = 0;
    let totalPayout = 0;
    let totalProfit = 0;

    for (const dbItem of dbItems) {
      const inp = inputMap.get(dbItem.id);
      const qtyReturned = inp ? Math.max(0, Math.min(dbItem.qty_in, parseInt(inp.qty_returned, 10) || 0)) : dbItem.qty_returned;
      const qtySold = Math.max(0, dbItem.qty_in - qtyReturned);

      const subtotalPayout = qtySold * toNumber(dbItem.cost_price);
      const subtotalProfit = qtySold * (toNumber(dbItem.sell_price) - toNumber(dbItem.cost_price));

      // Adjust product stock: remove remaining unsold stock that is returned to consignor
      // Previously, stock was +qty_in, and POS deducted dbItem.qty_sold.
      // Remaining in stock from this batch = dbItem.qty_in - dbItem.qty_sold.
      // After settlement, net stock change should leave 0 from this batch:
      const prevRemaining = Math.max(0, dbItem.qty_in - dbItem.qty_sold);
      const newSoldDelta = qtySold - dbItem.qty_sold;
      const stockToDeduct = Math.max(0, prevRemaining); // All remaining items (returned or adjusted) leave store shelf
      if (stockToDeduct > 0 && headers[0].status === 'active') {
        await conn.query('UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?', [
          qtyReturned,
          dbItem.product_id,
        ]);
      } else if (newSoldDelta !== 0 && headers[0].status === 'settled') {
        // Re-settling: adjust by returned difference
        const returnedDiff = qtyReturned - dbItem.qty_returned;
        if (returnedDiff !== 0) {
          await conn.query('UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?', [
            returnedDiff,
            dbItem.product_id,
          ]);
        }
      }

      await conn.query(
        `UPDATE consignment_items
         SET qty_sold = ?, qty_returned = ?, subtotal_payout = ?, subtotal_profit = ?
         WHERE id = ?`,
        [qtySold, qtyReturned, subtotalPayout, subtotalProfit, dbItem.id]
      );

      totalSold += qtySold;
      totalReturned += qtyReturned;
      totalPayout += subtotalPayout;
      totalProfit += subtotalProfit;
    }

    await conn.query(
      `UPDATE consignments
       SET status = 'settled', total_sold_qty = ?, total_returned_qty = ?, total_payout = ?, total_store_profit = ?, notes = COALESCE(NULLIF(?, ''), notes)
       WHERE id = ?`,
      [totalSold, totalReturned, totalPayout, totalProfit, notes, id]
    );

    await conn.commit();
    res.json({ success: true, message: 'Rekap / settlement penitipan berhasil disimpan' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menyimpan rekap penitipan', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/consignments/:id/pay', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query(
      "UPDATE consignments SET payment_status = 'paid', paid_at = NOW() WHERE id = ?",
      [id]
    );
    res.json({ success: true, message: 'Pembayaran ke penitip ditandai LUNAS' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal update status pembayaran', error: err.message });
  }
});

app.delete('/api/consignments/:id', authenticateToken, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    await conn.beginTransaction();

    const [items] = await conn.query('SELECT * FROM consignment_items WHERE consignment_id = ?', [id]);
    const hasSold = items.some((i) => i.qty_sold > 0);
    if (hasSold) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat menghapus penitipan yang sudah ada penjualan',
      });
    }

    for (const item of items) {
      await conn.query('UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?', [
        item.qty_in,
        item.product_id,
      ]);
    }

    await conn.query('DELETE FROM consignments WHERE id = ?', [id]);
    await conn.commit();
    res.json({ success: true, message: 'Data penitipan berhasil dihapus' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menghapus penitipan', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================
// Transactions (Kasir POS) Routes
// ============================================================
app.get('/api/transactions', authenticateToken, async (req, res) => {
  try {
    const { page, limit, offset, search, sortBy, sortOrder } = getPaginationParams(
      req.query,
      ['id', 'invoice_number', 'transaction_date', 'total_amount', 'payment_method', 'shift_name'],
      'id'
    );
    const paymentMethod = sanitizeStr(req.query.payment_method || '');
    const shiftName = sanitizeStr(req.query.shift_name || '');
    const status = sanitizeStr(req.query.status || '');
    const startDate = sanitizeStr(req.query.start_date || '');
    const endDate = sanitizeStr(req.query.end_date || '');

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(t.invoice_number LIKE ? OR t.cashier_name LIKE ? OR t.notes LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (paymentMethod) {
      conditions.push('t.payment_method = ?');
      params.push(paymentMethod);
    }
    if (shiftName) {
      conditions.push('t.shift_name = ?');
      params.push(shiftName);
    }
    if (status) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (startDate) {
      conditions.push('DATE(t.transaction_date) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('DATE(t.transaction_date) <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM transactions t ${whereClause}`, params);
    const [rows] = await pool.query(
      `SELECT t.*,
              (SELECT COUNT(*) FROM transaction_items ti WHERE ti.transaction_id = t.id) AS item_count
       FROM transactions t
       ${whereClause}
       ORDER BY t.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    paginatedResponse(res, rows, total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat riwayat transaksi', error: err.message });
  }
});

app.get('/api/transactions/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [headers] = await pool.query('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!headers.length) {
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    const [items] = await pool.query('SELECT * FROM transaction_items WHERE transaction_id = ?', [id]);
    res.json({ success: true, data: { ...headers[0], items } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat detail transaksi', error: err.message });
  }
});

async function reverseTransactionItems(conn, transactionId) {
  const [oldItems] = await conn.query(
    'SELECT * FROM transaction_items WHERE transaction_id = ?',
    [transactionId]
  );

  for (const item of oldItems) {
    await conn.query('UPDATE products SET stock = stock + ? WHERE id = ?', [
      item.qty,
      item.product_id,
    ]);

    if (item.consignment_item_id) {
      const [ciRows] = await conn.query(
        'SELECT id, consignment_id, qty_sold, cost_price, sell_price FROM consignment_items WHERE id = ?',
        [item.consignment_item_id]
      );
      if (ciRows.length) {
        const ci = ciRows[0];
        const newSold = Math.max(0, ci.qty_sold - item.qty);
        const newPayout = newSold * toNumber(ci.cost_price);
        const newProfit = newSold * (toNumber(ci.sell_price) - toNumber(ci.cost_price));

        await conn.query(
          'UPDATE consignment_items SET qty_sold = ?, subtotal_payout = ?, subtotal_profit = ? WHERE id = ?',
          [newSold, newPayout, newProfit, ci.id]
        );

        await conn.query(
          `UPDATE consignments cs
           SET total_sold_qty = (SELECT COALESCE(SUM(qty_sold), 0) FROM consignment_items WHERE consignment_id = cs.id),
               total_payout = (SELECT COALESCE(SUM(subtotal_payout), 0) FROM consignment_items WHERE consignment_id = cs.id),
               total_store_profit = (SELECT COALESCE(SUM(subtotal_profit), 0) FROM consignment_items WHERE consignment_id = cs.id)
           WHERE cs.id = ?`,
          [ci.consignment_id]
        );
      }
    }
  }
}

async function allocateTransactionItems(conn, items) {
  let subtotal = 0;
  const resolvedItems = [];

  for (const item of items) {
    const productId = Number(item.product_id);
    const qty = Math.max(1, parseInt(item.qty, 10) || 1);

    const [prodRows] = await conn.query(
      `SELECT p.*, c.name AS consignor_name
       FROM products p
       LEFT JOIN consignors c ON p.consignor_id = c.id
       WHERE p.id = ? FOR UPDATE`,
      [productId]
    );
    if (!prodRows.length) {
      throw new Error(`Produk ID ${productId} tidak ditemukan`);
    }

    const prod = prodRows[0];
    if (prod.stock < qty) {
      throw new Error(`Stok "${prod.name}" tidak mencukupi (tersedia: ${prod.stock})`);
    }

    const lineSubtotal = qty * toNumber(prod.sell_price);
    const lineProfit = qty * (toNumber(prod.sell_price) - toNumber(prod.cost_price));
    subtotal += lineSubtotal;

    await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, productId]);

    let linkedConsignmentItemId = null;
    if (prod.product_type === 'titipan') {
      const [activeBatches] = await conn.query(
        `SELECT ci.id, ci.consignment_id, ci.qty_in, ci.qty_sold, ci.qty_returned, ci.cost_price, ci.sell_price
         FROM consignment_items ci
         JOIN consignments cs ON ci.consignment_id = cs.id
         WHERE ci.product_id = ? AND cs.status = 'active' AND (ci.qty_in - ci.qty_sold - ci.qty_returned) > 0
         ORDER BY cs.consignment_date ASC, ci.id ASC`,
        [productId]
      );

      let remainingToAllocate = qty;
      for (const batch of activeBatches) {
        if (remainingToAllocate <= 0) break;
        const avail = batch.qty_in - batch.qty_sold - batch.qty_returned;
        const take = Math.min(avail, remainingToAllocate);
        const newSold = batch.qty_sold + take;
        const newPayout = newSold * toNumber(batch.cost_price);
        const newProfit = newSold * (toNumber(batch.sell_price) - toNumber(batch.cost_price));

        await conn.query(
          'UPDATE consignment_items SET qty_sold = ?, subtotal_payout = ?, subtotal_profit = ? WHERE id = ?',
          [newSold, newPayout, newProfit, batch.id]
        );

        await conn.query(
          `UPDATE consignments cs
           SET total_sold_qty = (SELECT COALESCE(SUM(qty_sold), 0) FROM consignment_items WHERE consignment_id = cs.id),
               total_payout = (SELECT COALESCE(SUM(subtotal_payout), 0) FROM consignment_items WHERE consignment_id = cs.id),
               total_store_profit = (SELECT COALESCE(SUM(subtotal_profit), 0) FROM consignment_items WHERE consignment_id = cs.id)
           WHERE cs.id = ?`,
          [batch.consignment_id]
        );

        if (!linkedConsignmentItemId) linkedConsignmentItemId = batch.id;
        remainingToAllocate -= take;
      }
    }

    resolvedItems.push({
      product_id: prod.id,
      product_name: prod.name,
      product_type: prod.product_type,
      consignor_id: prod.consignor_id,
      consignor_name: prod.consignor_name,
      consignment_item_id: linkedConsignmentItemId,
      qty,
      cost_price: toNumber(prod.cost_price),
      sell_price: toNumber(prod.sell_price),
      subtotal: lineSubtotal,
      profit: lineProfit,
    });
  }

  return { subtotal, resolvedItems };
}

app.put('/api/transactions/:id', authenticateToken, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(req.body.payment_method)
      ? req.body.payment_method
      : 'Tunai';
    const discount = Math.max(0, toNumber(req.body.discount, 0));
    const paidAmount = Math.max(0, toNumber(req.body.paid_amount, 0));
    const shiftName = req.body.shift_name === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const transactionDate = sanitizeStr(req.body.transaction_date);
    const notes = sanitizeStr(req.body.notes);

    if (!items.length) {
      return res.status(400).json({ success: false, message: 'Transaksi harus memiliki minimal 1 item' });
    }

    await conn.beginTransaction();

    const [existing] = await conn.query('SELECT * FROM transactions WHERE id = ? FOR UPDATE', [id]);
    if (!existing.length) {
      throw new Error('Transaksi tidak ditemukan');
    }

    await reverseTransactionItems(conn, id);
    await conn.query('DELETE FROM transaction_items WHERE transaction_id = ?', [id]);

    const { subtotal, resolvedItems } = await allocateTransactionItems(conn, items);
    const totalAmount = Math.max(0, subtotal - discount);
    const effectivePaid = paymentMethod === 'Tunai' ? paidAmount : totalAmount;
    if (paymentMethod === 'Tunai' && effectivePaid < totalAmount) {
      throw new Error('Nominal bayar tunai kurang dari total tagihan');
    }
    const changeAmount = Math.max(0, effectivePaid - totalAmount);

    await conn.query(
      `UPDATE transactions
       SET transaction_date = COALESCE(NULLIF(?, ''), transaction_date),
           shift_name = ?,
           payment_method = ?,
           subtotal = ?,
           discount = ?,
           total_amount = ?,
           paid_amount = ?,
           change_amount = ?,
           notes = ?
       WHERE id = ?`,
      [
        transactionDate,
        shiftName,
        paymentMethod,
        subtotal,
        discount,
        totalAmount,
        effectivePaid,
        changeAmount,
        notes || null,
        id,
      ]
    );

    for (const ri of resolvedItems) {
      await conn.query(
        `INSERT INTO transaction_items
         (transaction_id, product_id, product_name, product_type, consignor_id, consignor_name, consignment_item_id, qty, cost_price, sell_price, subtotal, profit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          ri.product_id,
          ri.product_name,
          ri.product_type,
          ri.consignor_id,
          ri.consignor_name,
          ri.consignment_item_id,
          ri.qty,
          ri.cost_price,
          ri.sell_price,
          ri.subtotal,
          ri.profit,
        ]
      );
    }

    await conn.commit();
    res.json({ success: true, message: 'Transaksi berhasil diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui transaksi' });
  } finally {
    conn.release();
  }
});

app.delete('/api/transactions/:id', authenticateToken, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    await conn.beginTransaction();

    const [existing] = await conn.query('SELECT id, status FROM transactions WHERE id = ? FOR UPDATE', [id]);
    if (!existing.length) {
      throw new Error('Transaksi tidak ditemukan');
    }

    if (existing[0].status === 'completed') {
      await reverseTransactionItems(conn, id);
    }

    await conn.query('DELETE FROM transactions WHERE id = ?', [id]);
    await conn.commit();
    res.json({ success: true, message: 'Transaksi berhasil dihapus dan stok dikembalikan' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message || 'Gagal menghapus transaksi' });
  } finally {
    conn.release();
  }
});

app.post('/api/transactions', authenticateToken, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(req.body.payment_method)
      ? req.body.payment_method
      : 'Tunai';
    const discount = Math.max(0, toNumber(req.body.discount, 0));
    const paidAmount = Math.max(0, toNumber(req.body.paid_amount, 0));
    const shiftId = req.body.shift_id ? Number(req.body.shift_id) : null;
    const shiftName = req.body.shift_name === 'Shift 2 (Sore)' ? 'Shift 2 (Sore)' : 'Shift 1 (Pagi)';
    const notes = sanitizeStr(req.body.notes);

    if (!items.length) {
      return res.status(400).json({ success: false, message: 'Keranjang belanja tidak boleh kosong' });
    }

    await conn.beginTransaction();

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const productId = Number(item.product_id);
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);

      const [prodRows] = await conn.query(
        `SELECT p.*, c.name AS consignor_name
         FROM products p
         LEFT JOIN consignors c ON p.consignor_id = c.id
         WHERE p.id = ? FOR UPDATE`,
        [productId]
      );
      if (!prodRows.length) {
        throw new Error(`Produk ID ${productId} tidak ditemukan`);
      }

      const prod = prodRows[0];
      if (prod.stock < qty) {
        throw new Error(`Stok "${prod.name}" tidak mencukupi (tersedia: ${prod.stock})`);
      }

      const lineSubtotal = qty * toNumber(prod.sell_price);
      const lineProfit = qty * (toNumber(prod.sell_price) - toNumber(prod.cost_price));
      subtotal += lineSubtotal;

      // Deduct product stock
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, productId]);

      // If titipan, allocate FIFO to active consignment_items
      let linkedConsignmentItemId = null;
      if (prod.product_type === 'titipan') {
        const [activeBatches] = await conn.query(
          `SELECT ci.id, ci.consignment_id, ci.qty_in, ci.qty_sold, ci.qty_returned, ci.cost_price, ci.sell_price
           FROM consignment_items ci
           JOIN consignments cs ON ci.consignment_id = cs.id
           WHERE ci.product_id = ? AND cs.status = 'active' AND (ci.qty_in - ci.qty_sold - ci.qty_returned) > 0
           ORDER BY cs.consignment_date ASC, ci.id ASC`,
          [productId]
        );

        let remainingToAllocate = qty;
        for (const batch of activeBatches) {
          if (remainingToAllocate <= 0) break;
          const avail = batch.qty_in - batch.qty_sold - batch.qty_returned;
          const take = Math.min(avail, remainingToAllocate);
          const newSold = batch.qty_sold + take;
          const newPayout = newSold * toNumber(batch.cost_price);
          const newProfit = newSold * (toNumber(batch.sell_price) - toNumber(batch.cost_price));

          await conn.query(
            'UPDATE consignment_items SET qty_sold = ?, subtotal_payout = ?, subtotal_profit = ? WHERE id = ?',
            [newSold, newPayout, newProfit, batch.id]
          );

          // Update consignment header totals
          await conn.query(
            `UPDATE consignments cs
             SET total_sold_qty = (SELECT COALESCE(SUM(qty_sold), 0) FROM consignment_items WHERE consignment_id = cs.id),
                 total_payout = (SELECT COALESCE(SUM(subtotal_payout), 0) FROM consignment_items WHERE consignment_id = cs.id),
                 total_store_profit = (SELECT COALESCE(SUM(subtotal_profit), 0) FROM consignment_items WHERE consignment_id = cs.id)
             WHERE cs.id = ?`,
            [batch.consignment_id]
          );

          if (!linkedConsignmentItemId) linkedConsignmentItemId = batch.id;
          remainingToAllocate -= take;
        }
      }

      resolvedItems.push({
        product_id: prod.id,
        product_name: prod.name,
        product_type: prod.product_type,
        consignor_id: prod.consignor_id,
        consignor_name: prod.consignor_name,
        consignment_item_id: linkedConsignmentItemId,
        qty,
        cost_price: toNumber(prod.cost_price),
        sell_price: toNumber(prod.sell_price),
        subtotal: lineSubtotal,
        profit: lineProfit,
      });
    }

    const totalAmount = Math.max(0, subtotal - discount);
    const effectivePaid = paymentMethod === 'Tunai' ? paidAmount : totalAmount;
    if (paymentMethod === 'Tunai' && effectivePaid < totalAmount) {
      throw new Error('Nominal bayar tunai kurang dari total tagihan');
    }
    const changeAmount = Math.max(0, effectivePaid - totalAmount);
    const invoiceNumber = generateCode('INV');

    const [txRes] = await conn.query(
      `INSERT INTO transactions
       (invoice_number, transaction_date, shift_id, shift_name, cashier_id, cashier_name, payment_method, subtotal, discount, total_amount, paid_amount, change_amount, notes, status)
       VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
      [
        invoiceNumber,
        shiftId,
        shiftName,
        req.user.id,
        req.user.name,
        paymentMethod,
        subtotal,
        discount,
        totalAmount,
        effectivePaid,
        changeAmount,
        notes || null,
      ]
    );
    const transactionId = txRes.insertId;

    for (const ri of resolvedItems) {
      await conn.query(
        `INSERT INTO transaction_items
         (transaction_id, product_id, product_name, product_type, consignor_id, consignor_name, consignment_item_id, qty, cost_price, sell_price, subtotal, profit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          transactionId,
          ri.product_id,
          ri.product_name,
          ri.product_type,
          ri.consignor_id,
          ri.consignor_name,
          ri.consignment_item_id,
          ri.qty,
          ri.cost_price,
          ri.sell_price,
          ri.subtotal,
          ri.profit,
        ]
      );
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'Transaksi berhasil disimpan',
      data: {
        id: transactionId,
        invoice_number: invoiceNumber,
        transaction_date: new Date().toISOString(),
        shift_name: shiftName,
        cashier_name: req.user.name,
        payment_method: paymentMethod,
        subtotal,
        discount,
        total_amount: totalAmount,
        paid_amount: effectivePaid,
        change_amount: changeAmount,
        items: resolvedItems,
      },
    });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message || 'Gagal menyimpan transaksi' });
  } finally {
    conn.release();
  }
});

// ============================================================
// Reports Routes (Harian, Bulanan, Range Tanggal, Export Lengkap)
// ============================================================
app.get('/api/reports/summary', authenticateToken, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const firstOfMonth = `${today.slice(0, 7)}-01`;
    const startDate = sanitizeStr(req.query.start_date) || firstOfMonth;
    const endDate = sanitizeStr(req.query.end_date) || today;
    const periodType = req.query.period_type === 'monthly' ? 'monthly' : 'daily';
    const shiftName = sanitizeStr(req.query.shift_name || '');
    const paymentMethod = sanitizeStr(req.query.payment_method || '');

    const conditions = ["t.status = 'completed'", 'DATE(t.transaction_date) >= ?', 'DATE(t.transaction_date) <= ?'];
    const params = [startDate, endDate];

    if (shiftName) {
      conditions.push('t.shift_name = ?');
      params.push(shiftName);
    }
    if (paymentMethod) {
      conditions.push('t.payment_method = ?');
      params.push(paymentMethod);
    }
    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [[txAgg]] = await pool.query(
      `SELECT COUNT(DISTINCT t.id) AS total_transactions,
              COALESCE(SUM(t.total_amount), 0) AS total_revenue,
              COALESCE(SUM(t.discount), 0) AS total_discount
       FROM transactions t
       ${whereClause}`,
      params
    );

    const [[itemAgg]] = await pool.query(
      `SELECT COALESCE(SUM(ti.profit), 0) AS total_profit,
              COALESCE(SUM(ti.qty * ti.cost_price), 0) AS total_cost,
              COALESCE(SUM(CASE WHEN ti.product_type = 'buatan_sendiri' THEN ti.subtotal ELSE 0 END), 0) AS own_product_revenue,
              COALESCE(SUM(CASE WHEN ti.product_type = 'titipan' THEN ti.subtotal ELSE 0 END), 0) AS consignment_revenue
       FROM transaction_items ti
       JOIN transactions t ON ti.transaction_id = t.id
       ${whereClause}`,
      params
    );

    const overview = {
      ...txAgg,
      ...itemAgg,
    };

    const groupExpr = periodType === 'monthly' ? "DATE_FORMAT(t.transaction_date, '%Y-%m')" : 'DATE(t.transaction_date)';
    const [periodBreakdown] = await pool.query(
      `SELECT ${groupExpr} AS period,
              COUNT(DISTINCT t.id) AS tx_count,
              COALESCE(SUM(t.total_amount), 0) AS revenue,
              COALESCE(SUM(ti_agg.profit), 0) AS profit,
              COALESCE(SUM(ti_agg.cost), 0) AS cost,
              COALESCE(SUM(ti_agg.qty_total), 0) AS items_sold
       FROM transactions t
       LEFT JOIN (
         SELECT transaction_id, SUM(profit) AS profit, SUM(qty * cost_price) AS cost, SUM(qty) AS qty_total
         FROM transaction_items
         GROUP BY transaction_id
       ) ti_agg ON ti_agg.transaction_id = t.id
       ${whereClause}
       GROUP BY ${groupExpr}
       ORDER BY period DESC`,
      params
    );

    const [paymentBreakdown] = await pool.query(
      `SELECT t.payment_method, COUNT(*) AS tx_count, COALESCE(SUM(t.total_amount), 0) AS total
       FROM transactions t
       ${whereClause}
       GROUP BY t.payment_method`,
      params
    );

    const [shiftBreakdown] = await pool.query(
      `SELECT t.shift_name, COUNT(*) AS tx_count, COALESCE(SUM(t.total_amount), 0) AS total
       FROM transactions t
       ${whereClause}
       GROUP BY t.shift_name`,
      params
    );

    const [consignorRecap] = await pool.query(
      `SELECT c.id, c.name AS consignor_name,
              COUNT(DISTINCT cs.id) AS batch_count,
              COALESCE(SUM(cs.total_titip_qty), 0) AS total_titip,
              COALESCE(SUM(cs.total_sold_qty), 0) AS total_sold,
              COALESCE(SUM(cs.total_returned_qty), 0) AS total_returned,
              COALESCE(SUM(cs.total_payout), 0) AS total_payout,
              COALESCE(SUM(cs.total_store_profit), 0) AS total_store_profit,
              COALESCE(SUM(CASE WHEN cs.payment_status = 'unpaid' THEN cs.total_payout ELSE 0 END), 0) AS unpaid_payout
       FROM consignments cs
       JOIN consignors c ON cs.consignor_id = c.id
       WHERE cs.consignment_date >= ? AND cs.consignment_date <= ?
       GROUP BY c.id, c.name
       ORDER BY total_payout DESC`,
      [startDate, endDate]
    );

    res.json({
      success: true,
      data: {
        filters: { start_date: startDate, end_date: endDate, period_type: periodType },
        overview,
        period_breakdown: periodBreakdown,
        payment_breakdown: paymentBreakdown,
        shift_breakdown: shiftBreakdown,
        consignor_recap: consignorRecap,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat laporan', error: err.message });
  }
});

app.get('/api/reports/export', authenticateToken, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const firstOfMonth = `${today.slice(0, 7)}-01`;
    const startDate = sanitizeStr(req.query.start_date) || firstOfMonth;
    const endDate = sanitizeStr(req.query.end_date) || today;
    const shiftName = sanitizeStr(req.query.shift_name || '');
    const paymentMethod = sanitizeStr(req.query.payment_method || '');

    const conditions = ["t.status = 'completed'", 'DATE(t.transaction_date) >= ?', 'DATE(t.transaction_date) <= ?'];
    const params = [startDate, endDate];
    if (shiftName) {
      conditions.push('t.shift_name = ?');
      params.push(shiftName);
    }
    if (paymentMethod) {
      conditions.push('t.payment_method = ?');
      params.push(paymentMethod);
    }
    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [transactions] = await pool.query(
      `SELECT t.invoice_number, t.transaction_date, t.shift_name, t.cashier_name, t.payment_method,
              t.subtotal, t.discount, t.total_amount, t.paid_amount, t.change_amount,
              ti.product_name, ti.product_type, COALESCE(ti.consignor_name, '-') AS consignor_name,
              ti.qty, ti.cost_price, ti.sell_price, ti.subtotal AS item_subtotal, ti.profit AS item_profit
       FROM transactions t
       JOIN transaction_items ti ON ti.transaction_id = t.id
       ${whereClause}
       ORDER BY t.transaction_date DESC, t.id DESC`,
      params
    );

    const [consignments] = await pool.query(
      `SELECT cs.consignment_code, cs.consignment_date, cs.shift_name, c.name AS consignor_name,
              cs.status, cs.payment_status, p.name AS product_name, p.category,
              ci.qty_in, ci.qty_sold, ci.qty_returned, ci.cost_price, ci.sell_price,
              ci.subtotal_payout, ci.subtotal_profit
       FROM consignments cs
       JOIN consignors c ON cs.consignor_id = c.id
       JOIN consignment_items ci ON ci.consignment_id = cs.id
       JOIN products p ON ci.product_id = p.id
       WHERE cs.consignment_date >= ? AND cs.consignment_date <= ?
       ORDER BY cs.consignment_date DESC, cs.id DESC`,
      [startDate, endDate]
    );

    res.json({
      success: true,
      data: {
        start_date: startDate,
        end_date: endDate,
        transactions,
        consignments,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal export data laporan', error: err.message });
  }
});

// ============================================================
// Dashboard Route
// ============================================================
app.get('/api/dashboard', authenticateToken, async (_req, res) => {
  try {
    const [[todaySales]] = await pool.query(
      `SELECT COUNT(*) AS tx_count, COALESCE(SUM(total_amount), 0) AS revenue
       FROM transactions WHERE status = 'completed' AND DATE(transaction_date) = CURDATE()`
    );
    const [[todayProfit]] = await pool.query(
      `SELECT COALESCE(SUM(ti.profit), 0) AS profit
       FROM transaction_items ti
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE t.status = 'completed' AND DATE(t.transaction_date) = CURDATE()`
    );
    const [[consignmentStats]] = await pool.query(
      `SELECT COUNT(CASE WHEN status = 'active' THEN 1 END) AS active_batches,
              COALESCE(SUM(CASE WHEN payment_status = 'unpaid' THEN total_payout ELSE 0 END), 0) AS unpaid_payout
       FROM consignments`
    );
    const [lowStock] = await pool.query(
      `SELECT p.id, p.code, p.name, p.category, p.product_type, p.stock, p.unit, c.name AS consignor_name
       FROM products p
       LEFT JOIN consignors c ON p.consignor_id = c.id
       WHERE p.is_active = 1 AND p.stock <= 5
       ORDER BY p.stock ASC LIMIT 8`
    );
    const [recentTx] = await pool.query(
      `SELECT id, invoice_number, transaction_date, shift_name, cashier_name, payment_method, total_amount
       FROM transactions WHERE status = 'completed'
       ORDER BY id DESC LIMIT 8`
    );
    const [salesTrend] = await pool.query(
      `SELECT DATE(transaction_date) AS date, COUNT(*) AS tx_count, COALESCE(SUM(total_amount), 0) AS revenue
       FROM transactions
       WHERE status = 'completed' AND DATE(transaction_date) >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(transaction_date)
       ORDER BY date ASC`
    );

    res.json({
      success: true,
      data: {
        today_revenue: todaySales.revenue,
        today_tx: todaySales.tx_count,
        today_profit: todayProfit.profit,
        active_consignments: consignmentStats.active_batches,
        unpaid_payout: consignmentStats.unpaid_payout,
        low_stock: lowStock,
        recent_transactions: recentTx,
        sales_trend: salesTrend,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat dashboard', error: err.message });
  }
});

// ============================================================
// Store Settings Routes
// ============================================================
app.get('/api/settings', authenticateToken, async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM store_settings LIMIT 1');
    res.json({ success: true, data: rows[0] || {} });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat pengaturan toko', error: err.message });
  }
});

app.put('/api/settings', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const storeName = sanitizeStr(req.body.store_name) || 'Toko Kue Maman';
    const storeAddress = sanitizeStr(req.body.store_address);
    const storePhone = sanitizeStr(req.body.store_phone);
    const receiptFooter = sanitizeStr(req.body.receipt_footer);
    const paperWidth = req.body.printer_paper_width === '80mm' ? '80mm' : '58mm';

    await pool.query(
      `UPDATE store_settings SET store_name=?, store_address=?, store_phone=?, receipt_footer=?, printer_paper_width=? WHERE id=1`,
      [storeName, storeAddress, storePhone, receiptFooter, paperWidth]
    );
    res.json({ success: true, message: 'Pengaturan toko berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menyimpan pengaturan', error: err.message });
  }
});

// Global Error Handler (including Multer)
app.use((err, _req, res, _next) => {
  res.status(400).json({ success: false, message: err.message || 'Terjadi kesalahan server' });
});

app.listen(PORT, () => {
  console.log(`Server Toko Kue Maman berjalan di http://localhost:${PORT}`);
});
