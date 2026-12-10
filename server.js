const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'super_secret_ecommerce_key_2026';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize SQLite Database
const db = new sqlite3.Database('./ecommerce.db', (err) => {
  if (err) console.error('Database connection error:', err.message);
  else console.log('Connected to SQLite database.');
});

// Create Tables & Seed Initial Products
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    image TEXT NOT NULL,
    stock INTEGER NOT NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    items TEXT NOT NULL,
    total_amount REAL NOT NULL,
    shipping_address TEXT NOT NULL,
    status TEXT DEFAULT 'Confirmed',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  // Seed products if table is empty
  db.get('SELECT COUNT(*) AS count FROM products', (err, row) => {
    if (row && row.count === 0) {
      const stmt = db.prepare(
        'INSERT INTO products (name, price, description, category, image, stock) VALUES (?, ?, ?, ?, ?, ?)'
      );
      const sampleProducts = [
        [
          'Wireless Noise-Canceling Headphones',
          149.99,
          'Over-ear Bluetooth headphones with active noise cancellation, 30-hour battery life, and deep bass response.',
          'Electronics',
          'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80',
          25
        ],
        [
          'Mechanical Gaming Keyboard',
          89.50,
          'Compact 75% mechanical keyboard with tactile brown switches, customizable RGB backlighting, and detachable USB-C cable.',
          'Accessories',
          'https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?w=600&q=80',
          40
        ],
        [
          'Minimalist Leather Backpack',
          110.00,
          'Water-resistant full-grain vegan leather backpack with padded 16-inch laptop compartment and hidden anti-theft pocket.',
          'Bags',
          'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&q=80',
          15
        ],
        [
          'Smart Fitness Watch',
          199.00,
          'AMOLED display smartwatch featuring heart-rate monitoring, GPS tracking, sleep analytics, and 10-day battery endurance.',
          'Wearables',
          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80',
          30
        ],
        [
          'Ceramic Pour-Over Coffee Maker',
          42.00,
          'Handcrafted ribbed ceramic dripper with thermal carafe for barista-grade manual coffee brewing at home.',
          'Home',
          'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=600&q=80',
          50
        ],
        [
          'Ergonomic Desk Lamp',
          55.00,
          'Stepless dimming LED desk lamp with adjustable color temperature, touch controls, and built-in wireless phone charger.',
          'Home',
          'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600&q=80',
          35
        ]
      ];
      sampleProducts.forEach((p) => stmt.run(p));
      stmt.finalize();
      console.log('Seeded initial products.');
    }
  });
});

// Middleware to verify JWT Token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied. Please log in.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = user;
    next();
  });
}

// --- API ROUTES ---

// 1. User Registration
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'All fields are required.' });
  }
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    db.run(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword],
      function (err) {
        if (err) {
          return res.status(400).json({ error: 'Email already registered.' });
        }
        const token = jwt.sign({ id: this.lastID, name, email }, JWT_SECRET, { expiresIn: '24h' });
        res.status(201).json({ token, user: { id: this.lastID, name, email } });
      }
    );
  } catch (err) {
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// 2. User Login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, {
      expiresIn: '24h'
    });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  });
});

// 3. Get All Products (with optional category filter)
app.get('/api/products', (req, res) => {
  const { category } = req.query;
  let query = 'SELECT * FROM products';
  const params = [];

  if (category && category !== 'All') {
    query += ' WHERE category = ?';
    params.push(category);
  }

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch products.' });
    res.json(rows);
  });
});

// 4. Get Single Product Details
app.get('/api/products/:id', (req, res) => {
  db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: 'Database error.' });
    if (!row) return res.status(404).json({ error: 'Product not found.' });
    res.json(row);
  });
});

// 5. Place Order (Protected Route)
app.post('/api/orders', authenticateToken, (req, res) => {
  const { items, totalAmount, shippingAddress } = req.body;
  if (!items || items.length === 0 || !shippingAddress) {
    return res.status(400).json({ error: 'Cart items and shipping address are required.' });
  }

  db.run(
    'INSERT INTO orders (user_id, items, total_amount, shipping_address) VALUES (?, ?, ?, ?)',
    [req.user.id, JSON.stringify(items), totalAmount, shippingAddress],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to process order.' });

      // Update product stock
      items.forEach((item) => {
        db.run('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?', [item.quantity, item.id]);
      });

      res.status(201).json({
        message: 'Order placed successfully!',
        orderId: this.lastID
      });
    }
  );
});

// 6. Get User Orders (Protected Route)
app.get('/api/orders', authenticateToken, (req, res) => {
  db.all(
    'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC',
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Failed to retrieve orders.' });
      const formatted = rows.map((order) => ({
        ...order,
        items: JSON.parse(order.items)
      }));
      res.json(formatted);
    }
  );
});

app.listen(PORT, () => {
  console.log(`E-Commerce server running at http://localhost:${PORT}`);
});