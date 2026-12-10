let products = [];
let cart = JSON.parse(localStorage.getItem('cart')) || [];
let currentUser = JSON.parse(localStorage.getItem('user')) || null;
let authToken = localStorage.getItem('token') || null;
let authMode = 'login';

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  updateAuthUI();
  updateCartCount();
  fetchProducts();
});

// Toast Notification Helper
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}

// Navigation Controller
function navigate(viewName) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`${viewName}View`).classList.add('active');

  if (viewName === 'cart') renderCart();
  if (viewName === 'orders') fetchOrders();
}

// --- PRODUCTS & DETAILS ---

async function fetchProducts(category = 'All') {
  const url = category === 'All' ? '/api/products' : `/api/products?category=${category}`;
  const res = await fetch(url);
  products = await res.json();
  renderProducts(products);
}

function filterProducts(category, btn) {
  document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  fetchProducts(category);
}

function renderProducts(list) {
  const grid = document.getElementById('productGrid');
  grid.innerHTML = list
    .map(
      (p) => `
      <div class="product-card">
        <img src="${p.image}" alt="${p.name}" class="product-img" onclick="viewProductDetails(${p.id})" />
        <div class="product-info">
          <span class="product-category">${p.category}</span>
          <h3 class="product-title" onclick="viewProductDetails(${p.id})">${p.name}</h3>
          <div class="product-price">$${p.price.toFixed(2)}</div>
          <div class="card-actions">
            <button class="primary-btn" style="flex:1" onclick="addToCart(${p.id})">Add to Cart</button>
            <button class="secondary-btn" onclick="viewProductDetails(${p.id})">Details</button>
          </div>
        </div>
      </div>
    `
    )
    .join('');
}

async function viewProductDetails(productId) {
  const res = await fetch(`/api/products/${productId}`);
  const p = await res.json();

  const container = document.getElementById('productDetailsContainer');
  container.innerHTML = `
    <img src="${p.image}" alt="${p.name}" />
    <div>
      <span class="product-category">${p.category}</span>
      <h1 style="margin: 8px 0;">${p.name}</h1>
      <p style="font-size: 1.5rem; font-weight: 700; color: var(--primary); margin-bottom: 16px;">
        $${p.price.toFixed(2)}
      </p>
      <p style="color: var(--muted); margin-bottom: 20px;">${p.description}</p>
      <p style="margin-bottom: 20px;"><strong>Availability:</strong> ${p.stock} in stock</p>
      <button class="primary-btn" onclick="addToCart(${p.id})">Add to Shopping Cart</button>
    </div>
  `;
  navigate('details');
}

// --- SHOPPING CART ---

function addToCart(productId) {
  const product = products.find((p) => p.id === productId);
  if (!product) return;

  const existing = cart.find((item) => item.id === productId);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  saveCart();
  showToast(`Added "${product.name}" to cart`);
}

function updateQuantity(productId, delta) {
  const item = cart.find((i) => i.id === productId);
  if (!item) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    cart = cart.filter((i) => i.id !== productId);
  }
  saveCart();
  renderCart();
}

function saveCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartCount();
}

function updateCartCount() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById('cartCount').textContent = count;
}

function renderCart() {
  const container = document.getElementById('cartItemsContainer');
  if (cart.length === 0) {
    container.innerHTML = '<p>Your shopping cart is empty.</p>';
    document.getElementById('cartSubtotal').textContent = '$0.00';
    document.getElementById('cartTotal').textContent = '$0.00';
    return;
  }

  let total = 0;
  container.innerHTML = cart
    .map((item) => {
      const itemTotal = item.price * item.quantity;
      total += itemTotal;
      return `
        <div class="cart-item">
          <div class="cart-item-info">
            <img src="${item.image}" alt="${item.name}" />
            <div>
              <h4>${item.name}</h4>
              <p>$${item.price.toFixed(2)} each</p>
            </div>
          </div>
          <div class="qty-controls">
            <button class="qty-btn" onclick="updateQuantity(${item.id}, -1)">-</button>
            <span>${item.quantity}</span>
            <button class="qty-btn" onclick="updateQuantity(${item.id}, 1)">+</button>
          </div>
        </div>
      `;
    })
    .join('');

  document.getElementById('cartSubtotal').textContent = `$${total.toFixed(2)}`;
  document.getElementById('cartTotal').textContent = `$${total.toFixed(2)}`;
}

// --- ORDER PROCESSING ---

async function placeOrder(event) {
  event.preventDefault();

  if (!authToken) {
    showToast('Please log in to complete your order.');
    navigate('auth');
    return;
  }

  if (cart.length === 0) {
    showToast('Your cart is empty.');
    return;
  }

  const shippingAddress = document.getElementById('shippingAddress').value;
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`
    },
    body: JSON.stringify({ items: cart, totalAmount, shippingAddress })
  });

  const data = await res.json();
  if (res.ok) {
    cart = [];
    saveCart();
    document.getElementById('checkoutForm').reset();
    showToast(`Order #${data.orderId} confirmed!`);
    navigate('orders');
  } else {
    showToast(data.error || 'Order failed.');
  }
}

async function fetchOrders() {
  if (!authToken) return;
  const res = await fetch('/api/orders', {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  const orders = await res.json();

  const container = document.getElementById('ordersContainer');
  if (orders.length === 0) {
    container.innerHTML = '<p>You have not placed any orders yet.</p>';
    return;
  }

  container.innerHTML = orders
    .map(
      (order) => `
      <div class="order-card">
        <div class="order-header">
          <strong>Order #${order.id}</strong>
          <span>Status: <strong style="color: var(--success);">${order.status}</strong></span>
        </div>
        <p style="font-size: 0.9rem; color: var(--muted); margin-bottom: 8px;">
          Placed on: ${new Date(order.created_at).toLocaleDateString()} | Ship to: ${order.shipping_address}
        </p>
        <ul style="padding-left: 20px; margin-bottom: 10px;">
          ${order.items.map((i) => `<li>${i.name} (x${i.quantity}) - $${(i.price * i.quantity).toFixed(2)}</li>`).join('')}
        </ul>
        <strong>Total Paid: $${order.total_amount.toFixed(2)}</strong>
      </div>
    `
    )
    .join('');
}

// --- AUTHENTICATION ---

function toggleAuthMode(mode) {
  authMode = mode;
  document.getElementById('loginTab').classList.toggle('active', mode === 'login');
  document.getElementById('registerTab').classList.toggle('active', mode === 'register');
  document.getElementById('nameGroup').style.display = mode === 'register' ? 'block' : 'none';
  document.getElementById('authSubmitBtn').textContent = mode === 'login' ? 'Login' : 'Create Account';
}

async function handleAuth(event) {
  event.preventDefault();
  const email = document.getElementById('authEmail').value;
  const password = document.getElementById('authPassword').value;
  const name = document.getElementById('authName').value;

  const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
  const payload = authMode === 'login' ? { email, password } : { name, email, password };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (res.ok) {
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('token', authToken);
    localStorage.setItem('user', JSON.stringify(currentUser));
    updateAuthUI();
    showToast(`Welcome, ${currentUser.name}!`);
    navigate('catalog');
  } else {
    showToast(data.error || 'Authentication failed.');
  }
}

function logout() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  updateAuthUI();
  showToast('Logged out successfully.');
  navigate('catalog');
}

function updateAuthUI() {
  const isLoggedIn = Boolean(authToken);
  document.getElementById('authNavBtn').style.display = isLoggedIn ? 'none' : 'inline-block';
  document.getElementById('logoutNavBtn').style.display = isLoggedIn ? 'inline-block' : 'none';
  document.getElementById('ordersNavBtn').style.display = isLoggedIn ? 'inline-block' : 'none';
}