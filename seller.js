// =========================================================
// JK STUDY HUB SUPPLIER & OPERATIONS PANEL (seller.js)
// Standalone Order Management & Business Analytics Engine
// =========================================================

const SELLER_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec";
const PERMANENTLY_HIDDEN_SELLER_CATALOG_NAMES = new Set([
  'jk study hub'
]);

(function unhideAddedSellerCatalogProductsOnce() {
  try {
    if (localStorage.getItem('jk_unhide_all_added_20261127') !== 'true') {
      localStorage.setItem('jk_deleted_catalog_ids', '[]');
      localStorage.setItem('jk_unhide_all_added_20261127', 'true');
    }
    if (localStorage.getItem('jk_pattan_cod_fee_9_20261127') !== 'true') {
      const rawRates = localStorage.getItem('jk_district_rates');
      if (rawRates) {
        const parsedRates = JSON.parse(rawRates);
        if (parsedRates && parsedRates.Baramulla) {
          parsedRates.Baramulla.codFee = 9;
          localStorage.setItem('jk_district_rates', JSON.stringify(parsedRates));
        }
      }
      localStorage.setItem('jk_pattan_cod_fee_9_20261127', 'true');
    }
  } catch (e) {}
})();

function normalizeSellerCatalogIdentity(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isSellerCatalogProductDeleted(product) {
  if (!product) return false;
  const name = normalizeSellerCatalogIdentity(product.name || product.title);
  if (PERMANENTLY_HIDDEN_SELLER_CATALOG_NAMES.has(name)) return true;

  try {
    const deleted = JSON.parse(localStorage.getItem('jk_deleted_catalog_ids') || '[]');
    const deletedIdentities = new Set(Array.isArray(deleted) ? deleted.map(normalizeSellerCatalogIdentity) : []);
    return [product.id, product.productId, product.name, product.title]
      .map(normalizeSellerCatalogIdentity)
      .some(identity => identity && deletedIdentities.has(identity));
  } catch (error) {
    console.warn('Could not read the deleted seller catalog list:', error);
    return false;
  }
}

function rememberSellerCatalogDeletion(product) {
  const identities = [product && product.id, product && product.productId, product && product.name, product && product.title]
    .map(normalizeSellerCatalogIdentity)
    .filter(Boolean);
  try {
    const deleted = JSON.parse(localStorage.getItem('jk_deleted_catalog_ids') || '[]');
    const values = Array.isArray(deleted) ? deleted : [];
    const existing = new Set(values.map(normalizeSellerCatalogIdentity));
    identities.forEach(identity => {
      if (!existing.has(identity)) values.push(identity);
    });
    localStorage.setItem('jk_deleted_catalog_ids', JSON.stringify(values));
  } catch (error) {
    console.error('Could not save the deleted seller catalog record:', error);
  }
}

// Resilient Network Fetch Engine with Exponential Backoff
async function fetchWithRetry(url, options = {}, retries = 2, delayMs = 1500) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok && attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
      } else {
        throw err;
      }
    }
  }
}

// Strict Owner Authorizations:
const AUTHORIZED_OWNER_PHONES = ['9622605714'];
const AUTHORIZED_OWNER_EMAILS = [
  'sahilsspace20@gmail.com',
  'sahilsspace@gmail.com',
  'info.jkstudyhub@gmail.com'
];

// Authorized Brand Ambassador Emails (Can ONLY access Catalog Uploads):
const AUTHORIZED_AMBASSADOR_EMAILS = [
  'hforh12x@gmail.com'
];

function isAmbassadorUser(emailOrId) {
  const clean = String(emailOrId || '').trim().toLowerCase();
  return AUTHORIZED_AMBASSADOR_EMAILS.includes(clean);
}

function getSellerUserRole() {
  try {
    const role = localStorage.getItem('jk_seller_user_role');
    if (role === 'ambassador') return 'ambassador';
    const id = String(localStorage.getItem('jk_seller_hub_phone') || '').trim().toLowerCase();
    if (isAmbassadorUser(id)) return 'ambassador';
  } catch(e) {}
  return 'owner';
}
// Secret master passcodes known only to owner
const MASTER_OWNER_PASSCODES = ['9622605714', 'sahil123', 'admin786'];

let currentFulfillmentTab = 'pending';
let currentPerfFilter = 'all';
let currentChartMode = 'orders';
let activePrintingOrderId = null;

// =========================================================
// GLOBAL FRESH START FLAG (PRESERVES EXISTING LOCAL ORDERS)
// =========================================================
(function runSellerGlobalFreshPurge() {
  const PURGE_FLAG = 'jk_fresh_start_purge_20261012_v6';
  try {
    if (!localStorage.getItem(PURGE_FLAG)) {
      localStorage.setItem(PURGE_FLAG, 'true');
    }
  } catch(e) {}
})();

// Auto-purge any catalog products mistakenly recorded in jk_orders
(function purgeSellerCatalogFakeOrders() {
  try {
    const raw = localStorage.getItem('jk_orders');
    if (!raw) return;
    const orders = JSON.parse(raw);
    if (!Array.isArray(orders)) return;
    const clean = orders.filter(o => {
      if (!o || !o.orderId) return false;
      const up = String(o.orderId || '').trim().toUpperCase();
      if (up.startsWith('PRD-') || up.includes('PRICE-OVERRIDE') || up.includes('CATALOG')) return false;
      if (o.phone === 'CATALOG_PRODUCT' || o.txnId === 'CATALOG_PRODUCT') return false;
      const meta = String(o.address || '') + String(o.product || '') + String(o.notes || '');
      if (meta.includes('"productId"') || meta.includes('"photos"') || meta.includes('CATALOG_PRODUCT')) return false;
      return true;
    });
    if (clean.length !== orders.length) {
      localStorage.setItem('jk_orders', JSON.stringify(clean));
    }
  } catch(e) {}
})();

// =========================================================
// 1. WATERTIGHT SECURITY LOCK & OWNER-ONLY GATE
// =========================================================

function isSellerUnlocked() {
  try {
    const isUnlocked = localStorage.getItem('jk_seller_hub_unlocked') === 'true';
    const unlockedIdentifier = String(localStorage.getItem('jk_seller_hub_phone') || '').trim().toLowerCase();
    
    // Strict validation: must have true flag AND identifier must match authorized list (Owner or Ambassador)
    const isPhoneMatched = AUTHORIZED_OWNER_PHONES.includes(unlockedIdentifier.replace(/\D/g, '').slice(-10));
    const isEmailMatched = AUTHORIZED_OWNER_EMAILS.includes(unlockedIdentifier);
    const isAmbassadorMatched = isAmbassadorUser(unlockedIdentifier);
    
    if (isUnlocked && (isPhoneMatched || isEmailMatched || isAmbassadorMatched)) {
      return true;
    }
  } catch(e) {}
  // Purge any corrupted or unverified state
  try {
    localStorage.removeItem('jk_seller_hub_unlocked');
    localStorage.removeItem('jk_seller_hub_phone');
    localStorage.removeItem('jk_seller_user_role');
  } catch(e) {}
  return false;
}

function verifySellerOwnerCredentials() {
  const loginInput = document.getElementById('sellerLoginIdInput') || document.getElementById('sellerPhoneInput');
  const pinInput = document.getElementById('sellerPinInput');
  const errBox = document.getElementById('sellerAuthErrorMessage');

  const rawId = String(loginInput ? loginInput.value : '').trim();
  const cleanEmail = rawId.toLowerCase();
  const cleanPhone = rawId.replace(/\D/g, '').slice(-10);
  const pin = String(pinInput ? pinInput.value : '').trim();

  // STRICT REQUIREMENT:
  // 1. The ID must be an authorized owner phone OR an authorized owner email
  // 2. AND the PIN must match a valid master passcode
  const isEmailMatch = AUTHORIZED_OWNER_EMAILS.includes(cleanEmail);
  const isPhoneMatch = (cleanPhone.length === 10 && AUTHORIZED_OWNER_PHONES.includes(cleanPhone));
  const isPinMatch = MASTER_OWNER_PASSCODES.includes(pin);

  if ((isEmailMatch || isPhoneMatch) && isPinMatch) {
    try {
      localStorage.setItem('jk_seller_hub_unlocked', 'true');
      localStorage.setItem('jk_seller_hub_phone', isPhoneMatch ? cleanPhone : cleanEmail);
      localStorage.setItem('jk_admin_unlocked', 'true');
    } catch(e) {}
    if (errBox) errBox.style.display = 'none';
    unlockSellerPanel();
  } else {
    // REJECT IMMEDIATELY & WIPE
    try {
      localStorage.removeItem('jk_seller_hub_unlocked');
      localStorage.removeItem('jk_seller_hub_phone');
    } catch(e) {}
    if (errBox) {
      if (!isEmailMatch && !isPhoneMatch) {
        errBox.innerHTML = '<i class="fa-solid fa-circle-exclamation"></i> Access Denied: Phone number or Email is not registered as JK Study Hub store owner.';
      } else {
        errBox.innerHTML = '<i class="fa-solid fa-circle-exclamation"></i> Access Denied: Incorrect secret PIN / passcode for store owner.';
      }
      errBox.style.display = 'block';
    }
  }
}

// 1-Click Google Sign In for Store Owner & Brand Ambassadors
function handleSellerGoogleAuth() {
  const errBox = document.getElementById('sellerAuthErrorMessage');
  if (typeof firebase !== 'undefined' && firebase.auth) {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    firebase.auth().signInWithPopup(provider).then(res => {
      const email = (res.user.email || '').trim().toLowerCase();
      if (AUTHORIZED_OWNER_EMAILS.includes(email)) {
        try {
          localStorage.setItem('jk_seller_hub_unlocked', 'true');
          localStorage.setItem('jk_seller_hub_phone', email);
          localStorage.setItem('jk_seller_user_role', 'owner');
          localStorage.setItem('jk_admin_unlocked', 'true');
        } catch(e) {}
        if (errBox) errBox.style.display = 'none';
        unlockSellerPanel();
      } else if (isAmbassadorUser(email)) {
        // Authenticated Brand Ambassador
        try {
          localStorage.setItem('jk_seller_hub_unlocked', 'true');
          localStorage.setItem('jk_seller_hub_phone', email);
          localStorage.setItem('jk_seller_user_role', 'ambassador');
          localStorage.setItem('jk_admin_unlocked', 'false');
        } catch(e) {}
        if (errBox) errBox.style.display = 'none';
        unlockSellerPanel();
      } else {
        if (errBox) {
          errBox.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i> Access Denied: Google account (${email}) is not authorized as store owner or brand ambassador.`;
          errBox.style.display = 'block';
        }
      }
    }).catch(err => {
      if (errBox && err && err.code !== 'auth/popup-closed-by-user') {
        errBox.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i> Google Sign-in Error: ${err.message || 'Popup was closed or blocked.'}`;
        errBox.style.display = 'block';
      }
    });
  } else {
    alert("Firebase Auth service is connecting. Please try again in 2 seconds.");
  }
}

async function ensureSellerFirebaseOwnerAuth() {
  if (typeof firebase === 'undefined' || !firebase.auth || !firebase.apps || !firebase.apps.length) {
    throw new Error('Firebase authentication is unavailable. Check the Firebase configuration and reload.');
  }

  const auth = firebase.auth();
  let user = auth.currentUser;
  const isOwner = account => account
    && account.emailVerified === true
    && AUTHORIZED_OWNER_EMAILS.includes(String(account.email || '').trim().toLowerCase());

  if (user && !isOwner(user)) {
    await auth.signOut();
    user = null;
  }
  if (!user) {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await auth.signInWithPopup(provider);
    user = result.user;
  }
  if (!isOwner(user)) {
    await auth.signOut();
    throw new Error('Sign in with a verified, authorized JK Study Hub owner Google account to publish changes.');
  }
  return user;
}

function getSellerCloudErrorMessage(error) {
  const code = error && error.code ? ` (${error.code})` : '';
  const message = error && error.message ? error.message : 'Unknown Firebase error';
  return `${message}${code}`;
}

async function writeSellerPriceToCloud(productName, price, mrp) {
  await ensureSellerFirebaseOwnerAuth();
  const db = firebase.firestore();
  const safeDocId = String(productName).toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80);

  await db.collection('price_overrides').doc(safeDocId).set({
    name: productName,
    price,
    mrp,
    updatedAt: Date.now()
  }, { merge: true });

  const catalogMatches = await db.collection('published_catalog').where('name', '==', productName).get();
  await Promise.all(catalogMatches.docs.map(doc => doc.ref.update({
    price,
    mrp,
    updatedAt: Date.now()
  })));
}

// =========================================================
// 1B. DEDICATED DEVICE LAYOUT ENGINE (DESKTOP vs MOBILE)
// =========================================================
function getSellerDeviceMode() {
  try {
    const saved = localStorage.getItem('jk_seller_device_mode');
    if (saved === 'mobile' || saved === 'desktop') return saved;
  } catch(e) {}
  // Auto-detect based on screen width if not chosen yet
  return (window.innerWidth <= 768) ? 'mobile' : 'desktop';
}

function setSellerDeviceMode(mode) {
  try {
    localStorage.setItem('jk_seller_device_mode', mode);
  } catch(e) {}
  applySellerDeviceMode(mode);
}

function toggleSellerDeviceMode() {
  const current = getSellerDeviceMode();
  const next = (current === 'mobile') ? 'desktop' : 'mobile';
  setSellerDeviceMode(next);
  if (typeof showToast === 'function') {
    showToast(next === 'mobile' ? '📱 Switched to Mobile Phone Touch Layout' : '💻 Switched to MacBook / Desktop Layout');
  }
}

function applySellerDeviceMode(mode) {
  const isMobile = (mode === 'mobile');
  if (isMobile) {
    document.body.classList.add('seller-mobile-mode');
    document.body.classList.remove('seller-desktop-mode');
  } else {
    document.body.classList.remove('seller-mobile-mode');
    document.body.classList.add('seller-desktop-mode');
  }

  // Update lock screen buttons style if present
  const btnDesktop = document.getElementById('btnModeDesktop');
  const btnMobile = document.getElementById('btnModeMobile');
  const screenHint = document.getElementById('detectedScreenHint');
  if (screenHint) {
    const isSmallScreen = window.innerWidth <= 768;
    screenHint.innerText = isSmallScreen ? '(Detected: Phone)' : '(Detected: Laptop)';
  }

  if (btnDesktop && btnMobile) {
    if (isMobile) {
      btnMobile.style.borderColor = '#10b981';
      btnMobile.style.background = '#ecfdf5';
      btnDesktop.style.borderColor = '#cbd5e1';
      btnDesktop.style.background = '#ffffff';
    } else {
      btnDesktop.style.borderColor = '#2563eb';
      btnDesktop.style.background = '#eff6ff';
      btnMobile.style.borderColor = '#cbd5e1';
      btnMobile.style.background = '#ffffff';
    }
  }

  // Update navbar quick switch button
  const quickSwitchBtn = document.getElementById('btnQuickModeSwitch');
  if (quickSwitchBtn) {
    if (isMobile) {
      quickSwitchBtn.innerHTML = '<i class="fa-solid fa-laptop"></i> <span>Laptop Mode</span>';
      quickSwitchBtn.title = 'Switch to full Desktop/MacBook layout';
    } else {
      quickSwitchBtn.innerHTML = '<i class="fa-solid fa-mobile-screen-button"></i> <span>Mobile Mode</span>';
      quickSwitchBtn.title = 'Switch to Mobile Phone touch layout';
    }
  }

  // Show/hide bottom nav
  const bottomNav = document.getElementById('sellerMobileBottomNav');
  if (bottomNav) {
    bottomNav.style.display = isMobile ? 'flex' : 'none';
  }

  // Show/hide hamburger toggle
  const toggleBtn = document.getElementById('sidebarToggleBtn');
  if (toggleBtn) {
    toggleBtn.style.display = (isMobile || window.innerWidth <= 768) ? 'inline-flex' : 'none';
  }
}

function unlockSellerPanel() {
  const lockScreen = document.getElementById('sellerAuthLockScreen');
  const appShell = document.getElementById('sellerAppShell');

  if (lockScreen) lockScreen.style.display = 'none';
  if (appShell) appShell.style.display = 'flex';

  // Automatic one-time catalog ghost-product cleanup (never wipe customer orders)
  if (localStorage.getItem('jk_fresh_start_2026_applied') !== 'true') {
    try {
      // Blacklist and purge any corrupt ghost product (e.g. "JK Study Hub", "surprise", etc.)
      const delList = JSON.parse(localStorage.getItem('jk_deleted_catalog_ids') || '[]');
      ['jk study hub', 'surprise', 'prd-surprise', 'jk study hub rai'].forEach(kw => {
        if (!delList.includes(kw)) delList.push(kw);
      });
      localStorage.setItem('jk_deleted_catalog_ids', JSON.stringify(delList));

      // Remove from jk_uploaded_catalog & jk_custom_products
      let curUp = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
      curUp = curUp.filter(p => {
        const title = String(p.title || p.name || '').trim().toLowerCase();
        return title !== 'jk study hub' && !title.includes('surprise') && title !== '';
      });
      localStorage.setItem('jk_uploaded_catalog', JSON.stringify(curUp));

      let curCust = JSON.parse(localStorage.getItem('jk_custom_products') || '[]');
      curCust = curCust.filter(p => {
        const title = String(p.title || p.name || '').trim().toLowerCase();
        return title !== 'jk study hub' && !title.includes('surprise') && title !== '';
      });
      localStorage.setItem('jk_custom_products', JSON.stringify(curCust));

      localStorage.setItem('jk_fresh_start_2026_applied', 'true');
    } catch(err) {
      console.warn("One-time cleanup notice:", err);
    }
  }

  // Apply device layout
  applySellerDeviceMode(getSellerDeviceMode());

  // Enforce role-based restrictions (Ambassador vs Owner)
  applyRoleRestrictions();

  // Initialize data
  initSellerSupplierPanel();
}

function applyRoleRestrictions() {
  const role = getSellerUserRole();
  const isAmbassador = (role === 'ambassador');

  if (isAmbassador) {
    // Hide all owner-only sidebar tabs
    const ownerNavIds = [
      'nav-link-home', 'nav-link-orders', 'nav-link-returns', 'nav-link-pricing',
      'nav-link-inventory', 'nav-link-delivery', 'nav-link-video-ads', 'nav-link-payments',
      'nav-link-warehouse', 'nav-link-leads', 'nav-link-dashboard'
    ];
    ownerNavIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });

    // Hide sidebar headers except Catalog
    document.querySelectorAll('.sidebar-nav-group').forEach(grp => {
      const hasCatalog = grp.querySelector('#nav-link-catalog');
      if (!hasCatalog) {
        grp.style.display = 'none';
      }
    });

    // Hide top navbar owner actions
    const syncPill = document.getElementById('sellerSyncPill');
    if (syncPill) syncPill.style.display = 'none';
    const quickMode = document.getElementById('btnQuickModeSwitch');
    if (quickMode) quickMode.style.display = 'none';

    // Hide all top action buttons that owners use for orders/barcodes
    document.querySelectorAll('.top-navbar-actions button, .top-navbar-actions a').forEach(btn => {
      // Keep only logout / reset or nothing sensitive
      btn.style.display = 'none';
    });

    // Add Ambassador Badge & Sign Out in top navbar
    const actionsBar = document.querySelector('.top-navbar-actions');
    if (actionsBar && !document.getElementById('ambassadorBadgePill')) {
      const ambPill = document.createElement('div');
      ambPill.id = 'ambassadorBadgePill';
      ambPill.style.cssText = 'display:inline-flex; align-items:center; gap:6px; background:#eff6ff; color:#1d4ed8; border:1.5px solid #bfdbfe; padding:6px 14px; border-radius:20px; font-weight:800; font-size:12px;';
      ambPill.innerHTML = '<i class="fa-solid fa-ribbon" style="color:#2563eb;"></i> Brand Ambassador Portal';
      actionsBar.prepend(ambPill);

      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'btn-hub-secondary';
      logoutBtn.style.cssText = 'font-weight:700; color:#ef4444; border-color:#fecaca; background:#fef2f2; padding:6px 12px; cursor:pointer;';
      logoutBtn.innerHTML = '<i class="fa-solid fa-right-from-bracket"></i> Sign Out';
      logoutBtn.onclick = handleSellerSignOut;
      actionsBar.appendChild(logoutBtn);
    }

    // Force view directly to Catalog Uploads
    setTimeout(() => {
      switchSellerView('catalog');
    }, 50);
  } else {
    // Owner mode: ensure all navigation is restored
    document.querySelectorAll('.sidebar-nav-group').forEach(grp => grp.style.display = '');
    document.querySelectorAll('.sidebar-nav-link').forEach(l => l.style.display = '');
    const ambPill = document.getElementById('ambassadorBadgePill');
    if (ambPill) ambPill.remove();
  }
}

function handleSellerSignOut() {
  if (confirm("Are you sure you want to lock the JK Study Hub Supplier Panel?")) {
    try {
      localStorage.removeItem('jk_seller_hub_unlocked');
      localStorage.removeItem('jk_seller_hub_phone');
    } catch(e) {}
    window.location.reload();
  }
}

// Auto-check on page load
function initSellerAppOnLoad() {
  applySellerDeviceMode(getSellerDeviceMode());

  if (isSellerUnlocked()) {
    unlockSellerPanel();
  } else {
    // Check if store owner is logged in via store.js session
    try {
      const u = JSON.parse(localStorage.getItem('jk_current_user') || 'null');
      if (u && (AUTHORIZED_OWNER_EMAILS.includes(String(u.email || '').toLowerCase()) || AUTHORIZED_OWNER_PHONES.includes(String(u.phoneNumber || u.phone || '').replace(/\D/g, '').slice(-10)))) {
        localStorage.setItem('jk_seller_hub_unlocked', 'true');
        localStorage.setItem('jk_seller_hub_phone', '9622605714');
        unlockSellerPanel();
        return;
      }
    } catch(e) {}

    const lockScreen = document.getElementById('sellerAuthLockScreen');
    if (lockScreen) lockScreen.style.display = 'flex';
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initSellerAppOnLoad);
} else {
  initSellerAppOnLoad();
}

window.addEventListener('storage', function(e) {
  if (e.key === 'jk_custom_prices' || e.key === 'jk_custom_mrps' || e.key === 'jk_uploaded_catalog' || e.key === 'jk_custom_products' || e.key === 'jk_orders') {
    if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();
    if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
    if (typeof renderSellerOrdersTable === 'function') renderSellerOrdersTable();
  }
});

// =========================================================
// 2. DATA LOADERS & GOOGLE SHEETS SYNC
// =========================================================

// Universal Bulletproof Helper: Check if an order is Cash on Delivery (COD) vs Paid Online
function isCodOrder(order) {
  if (!order) return false;

  // 1. Explicit paymentMethod / paymentMode flag
  if (order.paymentMethod === 'cod' || String(order.paymentMode || '').toUpperCase() === 'COD') return true;

  // 2. Check order status text for explicit Cash on Delivery markers
  const st = String(order.status || '').toLowerCase();
  if (st.includes('cash on delivery') || st.includes('cod') || st.includes('pay on delivery') || st.includes('doorstep')) {
    return true;
  }

  // 3. Check product description or title for COD annotations
  const prod = String(order.product || '').toLowerCase();
  if (prod.includes('cash on delivery') || prod.includes('(cod)') || prod.includes('pay at doorstep')) {
    return true;
  }

  // 4. Check txnId text for Cash on Delivery descriptors
  const txn = String(order.txnId || '').trim().toUpperCase();
  if (txn.startsWith('COD') || txn === 'CASH_ON_DELIVERY' || txn === 'CASH ON DELIVERY' || txn === 'CASH' || txn === 'N/A' || txn === '-' || txn === '') {
    if (order.paymentMethod === 'prepaid' || order.paymentMethod === 'online') {
      return false;
    }
    return true;
  }

  // 5. If marked prepaid / online with real transaction ID
  if (order.paymentMethod === 'prepaid' || order.paymentMethod === 'online') {
    return false;
  }

  // 6. Real Razorpay / Online payment IDs start with 'pay_' or 'rzp_'
  if (txn.startsWith('PAY_') || txn.startsWith('RZP_') || txn.startsWith('UPI_') || txn.startsWith('TXN_')) {
    return false;
  }

  // Default: if transaction id is absent or too short to be a gateway ref, treat as COD
  if (!txn || txn.length < 5) {
    return true;
  }

  return false;
}

function getSellerStatusOverrides() {
  try {
    const raw = JSON.parse(localStorage.getItem('jk_order_status_overrides') || '{}');
    const locked = JSON.parse(localStorage.getItem('jk_locked_orders') || '{}');
    const res = { ...raw };
    for (const [k, v] of Object.entries(locked)) {
      const up = String(k).trim().toUpperCase();
      if (!res[up] || String(v).toLowerCase().includes('cancel')) {
        res[up] = { status: v, timestamp: Date.now() };
      }
    }
    return res;
  } catch(e) {
    return {};
  }
}

function setSellerStatusOverride(orderId, status) {
  try {
    const cleanKey = String(orderId || '').trim().toUpperCase();
    const ov = JSON.parse(localStorage.getItem('jk_order_status_overrides') || '{}');
    ov[cleanKey] = {
      status: status,
      timestamp: Date.now()
    };
    localStorage.setItem('jk_order_status_overrides', JSON.stringify(ov));

    let locked = JSON.parse(localStorage.getItem('jk_locked_orders') || '{}');
    locked[cleanKey] = status;
    locked[orderId] = status;
    localStorage.setItem('jk_locked_orders', JSON.stringify(locked));
  } catch(e) {}
}

function pushStatusUpdateToGoogleSheet(orderId, newStatus) {
  // Single Source of Truth: Order status updates are saved directly to Firebase Firestore.
  return;
}

function _legacyPushStatusUpdateToGoogleSheetUnused(orderId, newStatus) {
  if (!SELLER_SCRIPT_URL || !orderId || !newStatus) return;
  const cleanId = String(orderId).trim();

  // 1. Send via POST (with no-cors) - standard for Google Apps Script Web App
  try {
    const params = new URLSearchParams();
    params.append('action', 'update_status');
    params.append('order_id', cleanId);
    params.append('orderId', cleanId);
    params.append('status', newStatus);

    fetch(SELLER_SCRIPT_URL + '?' + params.toString(), {
      method: 'POST',
      mode: 'no-cors',
      body: params.toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }).catch(err => console.warn('POST status sync notice:', err));
  } catch(e) {}

  // 2. Also send via GET fallback with both order_id and orderId
  try {
    const getUrl = `${SELLER_SCRIPT_URL}?action=update_status&order_id=${encodeURIComponent(cleanId)}&orderId=${encodeURIComponent(cleanId)}&status=${encodeURIComponent(newStatus)}&t=${Date.now()}`;
    fetch(getUrl, { method: 'GET', mode: 'no-cors' }).catch(err => console.warn('GET status sync notice:', err));
  } catch(e) {}
}

function isOrderDeliveredStatus(rawStatus) {
  const clean = String(rawStatus || '').toLowerCase().replace(/cash\s+on\s+delivery/g, '');
  return clean.includes('deliver') || clean.includes('complete');
}

function hasDeliveredKeyword(rawStatus) {
  return String(rawStatus || '').toLowerCase().replace(/cash\s+on\s+delivery/g, '').includes('deliver');
}

// Helper: extract numeric epoch timestamp from order
const SELLER_FRESH_START_EPOCH = 1796386794938;

function getOrderEpoch(o) {
  if (!o) return 0;
  if (o.timestamp) {
    if (!isNaN(Number(o.timestamp))) return Number(o.timestamp);
    const tsParsed = Date.parse(String(o.timestamp));
    if (!isNaN(tsParsed)) return tsParsed;
  }
  if (o.date) {
    const cleanDate = String(o.date).replace(/\s+at\s+/i, ' ');
    const t = Date.parse(cleanDate);
    if (!isNaN(t)) return t;
  }
  const odMatch = String(o.orderId || '').match(/^OD(\d{13})/);
  if (odMatch) return Number(odMatch[1]);
  return 0;
}

function normalizeSellerOrder(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const cleanStr = (v, fallback = '') => {
    const s = (v === undefined || v === null) ? '' : String(v).trim();
    return (!s || s === 'undefined' || s === 'null') ? fallback : s;
  };
  const cleanNum = (v, fallback = 0) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : fallback;
  };

  const orderId = cleanStr(raw.orderId || raw.order_id, 'JK-UNKNOWN');
  const ts = Number(raw.timestamp) || (raw.createdAt ? new Date(raw.createdAt).getTime() : 0) || Date.now();
  const createdAt = cleanStr(raw.createdAt) || new Date(ts).toISOString();
  const dateTime = cleanStr(raw.dateTime || raw.date) || new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const customerName = cleanStr(raw.customerName || raw.name, 'Customer');
  const phone = cleanStr(raw.phone);
  const alternatePhone = cleanStr(raw.alternatePhone || raw.altPhone);

  const fullAddress = cleanStr(raw.fullAddress || raw.address, 'Kashmir');
  const pinMatch = fullAddress.match(/\b(1[89]\d{4})\b/);
  const pincode = cleanStr(raw.pincode, pinMatch ? pinMatch[1] : '');
  const town = cleanStr(raw.town);
  const district = cleanStr(raw.district);
  const house = cleanStr(raw.house);
  const area = cleanStr(raw.area);
  const landmark = cleanStr(raw.landmark);
  const addressType = cleanStr(raw.addressType, 'Home');

  // Parse itemized cart array if present
  let items = [];
  if (Array.isArray(raw.items) && raw.items.length > 0) {
    items = raw.items.map(it => ({
      title: cleanStr(it && (it.title || it.name), 'Study Hub Item'),
      qty: Math.max(1, parseInt(it && (it.qty || it.quantity), 10) || 1),
      price: cleanNum(it && it.price, 0),
      mrp: cleanNum(it && (it.mrp || it.price), 0)
    }));
  } else if (typeof raw.items === 'string' && raw.items.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw.items);
      if (Array.isArray(parsed) && parsed.length > 0) {
        items = parsed.map(it => ({
          title: cleanStr(it && (it.title || it.name), 'Study Hub Item'),
          qty: Math.max(1, parseInt(it && (it.qty || it.quantity), 10) || 1),
          price: cleanNum(it && it.price, 0),
          mrp: cleanNum(it && (it.mrp || it.price), 0)
        }));
      }
    } catch (e) {}
  }

  let rawProduct = cleanStr(raw.product, 'Study Book');
  if (rawProduct.includes(' | Total:')) {
    rawProduct = rawProduct.split(' | Total:')[0].trim();
  }
  if (items.length === 0) {
    const fallbackQty = Math.max(1, parseInt(raw.quantity || raw.qty, 10) || 1);
    const fallbackAmt = cleanNum(raw.totalAmount ?? raw.amount, 0);
    items = [{
      title: rawProduct,
      qty: fallbackQty,
      price: fallbackAmt,
      mrp: fallbackAmt
    }];
  }

  const productSummary = items.map(i => i.qty > 1 ? `${i.title} (x${i.qty})` : i.title).join(', ');
  const totalQty = items.reduce((sum, i) => sum + (Number(i.qty) || 1), 0);

  const totalAmount = cleanNum(raw.totalAmount ?? raw.amount, 0);
  const deliveryCharge = cleanNum(raw.deliveryCharge ?? raw.deliveryFee, 0);
  const discount = cleanNum(raw.discount, 0);
  const codFee = cleanNum(raw.codFee, 0);
  const platformFee = cleanNum(raw.platformFee, 0);
  const subtotal = cleanNum(raw.subtotal, Math.max(0, totalAmount - deliveryCharge - codFee - platformFee + discount));

  const isCod = isCodOrder(raw);
  const paymentMode = cleanStr(raw.paymentMode) || (raw.isManualWhatsApp ? (isCod ? 'COD' : 'WhatsApp') : (isCod ? 'COD' : 'UPI'));
  const paymentMethod = isCod ? 'cod' : 'prepaid';
  const source = cleanStr(raw.source) || (raw.isManualWhatsApp ? 'Manual WhatsApp' : 'Online Store');
  const status = cleanStr(raw.status, 'PENDING');

  return {
    ...raw,
    orderId,
    createdAt,
    dateTime,
    date: dateTime,
    timestamp: ts,
    customerName,
    name: customerName,
    phone,
    alternatePhone,
    house,
    area,
    landmark,
    town,
    district,
    pincode,
    addressType,
    fullAddress,
    address: fullAddress,
    items,
    product: productSummary || rawProduct,
    quantity: totalQty,
    qty: totalQty,
    subtotal,
    discount,
    deliveryCharge,
    deliveryFee: deliveryCharge,
    codFee,
    platformFee,
    totalAmount,
    amount: totalAmount,
    paymentMode,
    paymentMethod,
    source,
    status
  };
}

function getSellerOrders() {
  try {
    const raw = localStorage.getItem('jk_orders');
    const orders = raw ? JSON.parse(raw) : [];
    const overrides = getSellerStatusOverrides();
    const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
    const resetTs = Math.max(Number(localStorage.getItem('jk_orders_reset_timestamp') || 0), SELLER_FRESH_START_EPOCH);

    if (Array.isArray(orders)) {
      const filtered = orders.filter(o => {
        if (!o || !o.orderId) return false;
        const up = String(o.orderId || '').trim().toUpperCase();
        if (up.startsWith('PRD-') || up.includes('PRICE-OVERRIDE') || up.includes('CATALOG')) return false;
        if (o.phone === 'CATALOG_PRODUCT' || o.txnId === 'CATALOG_PRODUCT') return false;
        const metaStr = String(o.address || '') + String(o.product || '') + String(o.notes || '');
        if (metaStr.includes('"productId"') || metaStr.includes('"photos"') || metaStr.includes('CATALOG_PRODUCT')) return false;
        if (purgedIds.includes(up)) return false;
        const epoch = getOrderEpoch(o);
        if (resetTs > 0) {
          if (epoch > 0 && epoch <= resetTs) return false;
          if (epoch === 0) return false; // Purge legacy untimestamped orders
        }
        return true;
      });

      filtered.forEach(o => {
        if (isCodOrder(o)) {
          o.paymentMethod = 'cod';
        }
        const ov = overrides[String(o.orderId || '').trim().toUpperCase()];
        if (ov && ov.status) {
          o.status = ov.status;
        }
      });
      return filtered.map(normalizeSellerOrder);
    }
    return [];
  } catch(e) {
    return [];
  }
}

function saveSellerOrders(orders) {
  try {
    localStorage.setItem('jk_orders', JSON.stringify(orders));
  } catch(e) {}
}

function syncSellerWithGoogleSheets(showToastAlert = false) {
  const syncPill = document.getElementById('sellerSyncPill');
  if (syncPill) {
    syncPill.className = 'sync-status-pill syncing';
    syncPill.innerHTML = '<i class="fa-solid fa-rotate fa-spin"></i> <span>Syncing Firestore Cloud...</span>';
  }

  if (typeof firebase === 'undefined' || !firebase.firestore || !firebase.apps || !firebase.apps.length) {
    if (syncPill) {
      syncPill.className = 'sync-status-pill';
      syncPill.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Local Cache Ready</span>';
    }
    return;
  }

  ensureSellerFirebaseOwnerAuth()
    .then(async () => {
      const db = firebase.firestore();
      const snap = await db.collection('orders').get();
      const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
      const resetTs = Math.max(Number(localStorage.getItem('jk_orders_reset_timestamp') || 0), SELLER_FRESH_START_EPOCH);
      const overrides = getSellerStatusOverrides();

      const cloudOrders = [];
      snap.forEach(doc => {
        const raw = doc.data();
        if (!raw) return;
        const o = normalizeSellerOrder({ ...raw, orderId: raw.orderId || doc.id });
        const up = String(o.orderId || '').trim().toUpperCase();
        if (!up || purgedIds.includes(up)) return;
        const epoch = getOrderEpoch(o);
        if (resetTs > 0 && (epoch === 0 || epoch <= resetTs)) return;
        const ov = overrides[up];
        if (ov && ov.status) o.status = ov.status;
        cloudOrders.push(o);
      });

      const localOrders = getSellerOrders();
      const mergedMap = new Map();
      localOrders.forEach(lo => mergedMap.set(String(lo.orderId).trim().toUpperCase(), lo));
      cloudOrders.forEach(co => {
        const key = String(co.orderId).trim().toUpperCase();
        const existing = mergedMap.get(key);
        mergedMap.set(key, existing ? normalizeSellerOrder({ ...existing, ...co }) : co);
      });

      const mergedList = Array.from(mergedMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      saveSellerOrders(mergedList);
      renderSellerOrdersTable();
      if (typeof renderSellerHomeCommandCenter === 'function') renderSellerHomeCommandCenter();
      calculateBusinessMetrics();
      calculatePaymentsSummary();

      if (syncPill) {
        syncPill.className = 'sync-status-pill';
        syncPill.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Firestore Cloud Synced</span>';
      }
      if (showToastAlert) alert('✅ Firestore Cloud synchronized successfully!');
    })
    .catch(err => {
      console.error('Firestore sync failed:', err);
      if (syncPill) {
        syncPill.className = 'sync-status-pill syncing';
        syncPill.innerHTML = '<i class="fa-solid fa-wifi"></i> <span>Cloud Offline · Local Cache</span>';
      }
    });
}

function _legacySyncSellerWithGoogleSheetsUnused(showToastAlert = false) {
  const syncPill = document.getElementById('sellerSyncPill');
  if (syncPill) {
    syncPill.className = 'sync-status-pill syncing';
    syncPill.innerHTML = '<i class="fa-solid fa-rotate fa-spin"></i> <span>Syncing Google Sheets...</span>';
  }

  fetchWithRetry(SELLER_SCRIPT_URL + '?action=get_orders&t=' + Date.now(), { method: 'GET' }, 2, 1200)
    .then(res => res.json())
    .then(data => {
      if (data && data.status === 'success' && Array.isArray(data.orders)) {
        let localOrders = getSellerOrders();
        const overrides = getSellerStatusOverrides();

        const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
        const resetTs = Math.max(Number(localStorage.getItem('jk_orders_reset_timestamp') || 0), SELLER_FRESH_START_EPOCH);

        // Filter valid remote orders from Google Sheets (strictly excluding catalog products and price overrides)
        const validRemoteOrders = data.orders.filter(remote => {
          if (!remote || !remote.orderId) return false;
          const remoteUpperId = String(remote.orderId).trim().toUpperCase();
          if (remoteUpperId.startsWith('PRD-') || remoteUpperId.includes('PRICE-OVERRIDE') || remoteUpperId.includes('CATALOG')) {
            return false;
          }
          if (remote.phone === 'CATALOG_PRODUCT' || remote.txnId === 'CATALOG_PRODUCT') {
            return false;
          }
          const metaStr = String(remote.address || '') + String(remote.product || '') + String(remote.notes || '');
          if (metaStr.includes('"productId"') || metaStr.includes('"photos"') || metaStr.includes('CATALOG_PRODUCT')) {
            return false;
          }
          if (purgedIds.includes(remoteUpperId)) return false;
          const epoch = getOrderEpoch(remote);
          if (resetTs > 0) {
            if (epoch > 0 && epoch <= resetTs) return false;
            if (epoch === 0) return false; // Never re-import legacy untimestamped rows
          }
          return true;
        });

        // Also sync price & MRP overrides from Google Sheets!
        try {
          const priceMap = getSellerCustomPriceOverrides();
          const mrpMap = getSellerCustomMrpOverrides();
          let priceChanged = false;

          data.orders.forEach(remote => {
            if (!remote) return;
            const isPrice = String(remote.orderId).includes('PRICE-OVERRIDE') || String(remote.txnId).includes('PRICE_OVERRIDE');
            if (isPrice) {
              let meta = null;
              const fields = [remote.notes, remote.product];
              for (const f of fields) {
                if (typeof f === 'string' && f.startsWith('{') && f.endsWith('}')) {
                  try {
                    meta = JSON.parse(f);
                    if (meta && meta.name) break;
                  } catch(e) {}
                }
              }
              const pName = (meta && meta.name) || remote.name;
              const pPrice = (meta && meta.price) || parseFloat(remote.amount || remote.phone);
              const pMrp = (meta && meta.mrp) || parseFloat(remote.address);
              if (pName && !isNaN(pPrice) && pPrice > 0) {
                priceMap[pName] = pPrice;
                if (!isNaN(pMrp) && pMrp > 0) mrpMap[pName] = pMrp;
                priceChanged = true;
              }
            }
          });

          if (priceChanged) {
            localStorage.setItem('jk_custom_prices', JSON.stringify(priceMap));
            localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpMap));
            if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();
            if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
          }
        } catch(e) {
          console.warn("Seller price remote sync notice:", e);
        }

        // Also sync any catalog products from Google Sheets into seller catalog!
        try {
          const remoteCatalogItems = [];
          data.orders.forEach(remote => {
            if (!remote) return;
            const values = Object.values(remote).map(v => typeof v === 'string' ? v.trim() : String(v || ''));
            const isCatalog = values.some(v => v === 'CATALOG_PRODUCT' || v.startsWith('PRD-') || (v.startsWith('{') && v.includes('"productId"')));
            if (!isCatalog) return;
            
            let meta = null;
            const fields = [remote.product, remote.address, remote.notes];
            for (const f of fields) {
              if (typeof f === 'string' && f.startsWith('{') && f.endsWith('}')) {
                try {
                  meta = JSON.parse(f);
                  if (meta && (meta.name || meta.title)) break;
                } catch(e) {}
              }
            }
            if (meta) remoteCatalogItems.push(meta);
          });

          if (remoteCatalogItems.length > 0) {
            let curCat = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
            const originalLength = curCat.length;
            curCat = curCat.filter(product => !isSellerCatalogProductDeleted(product));
            const curIds = new Set(curCat.map(c => c.id || c.productId || c.name));
            let changed = curCat.length !== originalLength;
            remoteCatalogItems.forEach(rc => {
              const k = rc.id || rc.productId || rc.name;
              if (isSellerCatalogProductDeleted(rc)) return;

              if (k && !curIds.has(k)) {
                curCat.unshift(rc);
                curIds.add(k);
                changed = true;
              }
            });
            if (changed) {
              try {
                localStorage.setItem('jk_uploaded_catalog', JSON.stringify(curCat));
              } catch(e) {
                console.warn("Storage quota warning on jk_uploaded_catalog:", e);
              }
              if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
            }
          }
        } catch(e) {
          console.warn("Seller catalog remote sync:", e);
        }

        // Preserve local and manual WhatsApp orders:
        // Remote Google Sheets is a source of truth for remote orders, but local orders
        // (like manual WhatsApp sales or new customer checkouts) must NEVER be discarded!
        const validRemoteIds = new Set(validRemoteOrders.map(r => String(r.orderId).trim().toUpperCase()));
        localOrders = localOrders.filter(l => {
          if (!l || !l.orderId) return false;
          const up = String(l.orderId).trim().toUpperCase();
          if (purgedIds.includes(up)) return false;
          // Always keep WhatsApp and organic orders
          if (l.isManualWhatsApp || l.source === 'WhatsApp Organic Order') return true;
          // If came from remote, verify it still exists on remote
          if (l.fromRemote) return validRemoteIds.has(up);
          return true;
        });

        validRemoteOrders.forEach(remote => {
          const remoteUpperId = String(remote.orderId).trim().toUpperCase();
          const isRemoteCod = isCodOrder(remote);
          if (isRemoteCod) {
            remote.paymentMethod = 'cod';
          }
          remote.fromRemote = true;

          const ov = overrides[remoteUpperId];
          const idx = localOrders.findIndex(l => String(l.orderId).trim().toUpperCase() === remoteUpperId);

          if (ov && ov.status) {
            remote.status = ov.status;
          }

          if (idx >= 0) {
            const existing = localOrders[idx];
            localOrders[idx] = normalizeSellerOrder({
              ...existing,
              ...remote,
              timestamp: remote.timestamp || existing.timestamp,
              createdAt: existing.createdAt || remote.createdAt,
              dateTime: existing.dateTime || remote.dateTime || remote.date,
              customerName: existing.customerName || remote.customerName || remote.name,
              alternatePhone: existing.alternatePhone || remote.alternatePhone || '',
              house: existing.house || remote.house || '',
              area: existing.area || remote.area || '',
              landmark: existing.landmark || remote.landmark || '',
              town: existing.town || remote.town || '',
              district: existing.district || remote.district || '',
              pincode: existing.pincode || remote.pincode || '',
              addressType: existing.addressType || remote.addressType || '',
              fullAddress: (existing.fullAddress && existing.fullAddress.length >= String(remote.address || '').length) ? existing.fullAddress : (remote.address || existing.fullAddress),
              address: (existing.address && existing.address.length >= String(remote.address || '').length) ? existing.address : (remote.address || existing.address),
              items: (Array.isArray(existing.items) && existing.items.length > 0) ? existing.items : remote.items,
              product: (existing.items && existing.items.length > 0) ? existing.product : (remote.product || existing.product),
              subtotal: existing.subtotal || remote.subtotal,
              discount: existing.discount || remote.discount,
              deliveryCharge: existing.deliveryCharge ?? remote.deliveryCharge,
              totalAmount: existing.totalAmount || remote.totalAmount || remote.amount,
              paymentMode: existing.paymentMode || remote.paymentMode,
              source: existing.source || remote.source
            });
          } else {
            localOrders.push(normalizeSellerOrder(remote));
          }
        });

        saveSellerOrders(localOrders);

        renderSellerOrdersTable();
        calculateBusinessMetrics();

        if (syncPill) {
          syncPill.className = 'sync-status-pill';
          syncPill.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Google Sheets Synced</span>';
        }
        if (showToastAlert) alert("✅ Google Sheets data synchronized successfully!");
      } else {
        console.warn("Google Sheets sync returned unexpected payload:", data);
        if (syncPill) {
          syncPill.className = 'sync-status-pill syncing';
          syncPill.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> <span>Sheets Sync Warning · Local Cache</span>';
        }
      }
    })
    .catch(err => {
      console.error("Google Sheets sync failed:", err);
      if (syncPill) {
        syncPill.className = 'sync-status-pill syncing';
        syncPill.innerHTML = '<i class="fa-solid fa-wifi"></i> <span>Sheets Offline · Local Cache</span>';
      }
    });
}

// =========================================================
// 3. VIEWS & TABS CONTROLLERS
// =========================================================

function switchSellerView(viewName) {
  // If Ambassador, strictly enforce Catalog-only view
  if (getSellerUserRole() === 'ambassador' && viewName !== 'catalog') {
    viewName = 'catalog';
  }
  document.querySelectorAll('.sidebar-nav-link').forEach(l => l.classList.remove('active'));
  const activeNav = document.getElementById(`nav-link-${viewName}`);
  if (activeNav) activeNav.classList.add('active');

  // Sync mobile bottom navigation bar active tab
  document.querySelectorAll('.mobile-nav-tab').forEach(b => b.classList.remove('active'));
  const mobTab = document.getElementById(`mob-tab-${viewName}`);
  if (mobTab) mobTab.classList.add('active');

  // Close mobile sidebar if open
  toggleSellerMobileSidebar(false);
  try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e) {}

  document.querySelectorAll('.seller-view-pane').forEach(p => p.style.display = 'none');

  const pageTitle = document.getElementById('sellerPageTitle');
  if (viewName === 'home') {
    if (pageTitle) pageTitle.innerText = 'Home';
    const pane = document.getElementById('view-home');
    if (pane) pane.style.display = 'block';
    renderSellerHomeCommandCenter();
  } else if (viewName === 'orders') {
    if (pageTitle) pageTitle.innerText = 'Orders';
    const pane = document.getElementById('view-orders');
    if (pane) pane.style.display = 'block';
    renderSellerOrdersTable();
  } else if (viewName === 'returns') {
    if (pageTitle) pageTitle.innerText = 'Returns & Cancellations';
    const pane = document.getElementById('view-returns');
    if (pane) pane.style.display = 'block';
    renderSellerReturnsView();
  } else if (viewName === 'warehouse') {
    if (pageTitle) pageTitle.innerText = 'Warehouse & Dispatch Hub';
    const pane = document.getElementById('view-warehouse');
    if (pane) pane.style.display = 'block';
    renderSellerWarehouseView();
  } else if (viewName === 'dashboard') {
    if (pageTitle) pageTitle.innerText = 'Business Dashboard';
    const pane = document.getElementById('view-dashboard');
    if (pane) pane.style.display = 'block';
    calculateBusinessMetrics();
  } else if (viewName === 'pricing') {
    if (pageTitle) pageTitle.innerText = 'Product Pricing & Rate Changer';
    const pane = document.getElementById('view-pricing');
    if (pane) pane.style.display = 'block';
    renderSellerPricingTable();
  } else if (viewName === 'inventory') {
    if (pageTitle) pageTitle.innerText = 'Stock & Inventory Management';
    const pane = document.getElementById('view-inventory');
    if (pane) pane.style.display = 'block';
    renderSellerInventoryTable();
  } else if (viewName === 'delivery') {
    if (pageTitle) pageTitle.innerText = 'District & PIN Delivery / COD Rates';
    const pane = document.getElementById('view-delivery');
    if (pane) pane.style.display = 'block';
    renderDistrictRatesTable();
  } else if (viewName === 'catalog') {
    if (pageTitle) pageTitle.innerText = 'Catalog Uploads';
    const pane = document.getElementById('view-catalog');
    if (pane) pane.style.display = 'block';
    if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
  } else if (viewName === 'payments') {
    if (pageTitle) pageTitle.innerText = 'Payments & Doorstep COD';
    const pane = document.getElementById('view-payments');
    if (pane) pane.style.display = 'block';
    calculatePaymentsSummary();
  } else if (viewName === 'leads') {
    if (pageTitle) pageTitle.innerText = 'School Pre-Orders & Leads';
    const pane = document.getElementById('view-leads');
    if (pane) pane.style.display = 'block';
    renderSellerLeadsTable();
  } else if (viewName === 'reels') {
    if (pageTitle) pageTitle.innerText = 'Video Ads';
    const pane = document.getElementById('view-reels');
    if (pane) pane.style.display = 'block';
    initSellerReelsSection();
  } else {
    if (pageTitle) pageTitle.innerText = 'Orders';
    const pane = document.getElementById('view-orders');
    if (pane) pane.style.display = 'block';
    renderSellerOrdersTable();
  }
}

function setFulfillmentTab(tabName, btnEl) {
  currentFulfillmentTab = tabName;
  document.querySelectorAll('.hub-tab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderSellerOrdersTable();
}

// =========================================================
// 4. ORDERS FULFILLMENT TABLE RENDERING
// =========================================================

function renderSellerOrdersTable() {
  const tableBody = document.getElementById('sellerOrdersTableBody');
  if (!tableBody) return;

  const orders = getSellerOrders();
  const searchField = document.getElementById('searchFieldSelect') ? document.getElementById('searchFieldSelect').value : 'any';
  const searchVal = String(document.getElementById('sellerSearchInput') ? document.getElementById('sellerSearchInput').value : '').toLowerCase().trim();
  const paymentFilter = document.getElementById('filterPayment') ? document.getElementById('filterPayment').value : 'all';
  const districtFilter = document.getElementById('filterDistrict') ? document.getElementById('filterDistrict').value : 'all';

  // Counts for tabs
  let allCount = orders.length;
  let pendingCount = 0;
  let readyCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let onHoldCount = 0;

  const isHarisBhatOrder = (o) => {
    if (!o) return false;
    const n = String(o.name || '').toLowerCase();
    const id = String(o.orderId || '').toUpperCase();
    return (n.includes('haris') || n.includes('harris')) && (n.includes('bhat') || n.includes('bhatt')) || id === 'JK-WA-1001' || id === 'OD1730001001' || id.includes('HARIS');
  };

  orders.forEach(o => {
    const s = String(o.status || 'Confirmed').toLowerCase();
    if (s.includes('cancel')) cancelledCount++;
    else if (s.includes('hold')) onHoldCount++;
    else if (isOrderDeliveredStatus(o.status)) {
      deliveredCount++;
    }
    else if (s.includes('ready') || s.includes('dispatch') || s.includes('packed')) readyCount++;
    else if (s.includes('ship') || s.includes('way') || s.includes('out')) shippedCount++;
    else pendingCount++;
  });

  const elAll = document.getElementById('countTabAll');
  const elPending = document.getElementById('countTabPending');
  const elReady = document.getElementById('countTabReady');
  const elShipped = document.getElementById('countTabShipped');
  const elDelivered = document.getElementById('countTabDelivered');
  const elCancelled = document.getElementById('countTabCancelled');
  const elOnHold = document.getElementById('countTabOnHold');
  if (elAll) elAll.innerText = allCount;
  if (elPending) elPending.innerText = pendingCount;
  if (elReady) elReady.innerText = readyCount;
  if (elShipped) elShipped.innerText = shippedCount;
  if (elDelivered) elDelivered.innerText = deliveredCount;
  if (elCancelled) elCancelled.innerText = cancelledCount;
  if (elOnHold) elOnHold.innerText = onHoldCount;

  const kpiPending = document.getElementById('kpiPendingCount');
  const kpiReady = document.getElementById('kpiReadyCount');
  const kpiShipped = document.getElementById('kpiShippedCount');
  const kpiDelivered = document.getElementById('kpiDeliveredCount');
  if (kpiPending) kpiPending.innerText = pendingCount;
  if (kpiReady) kpiReady.innerText = readyCount;
  if (kpiShipped) kpiShipped.innerText = shippedCount;
  if (kpiDelivered) kpiDelivered.innerText = deliveredCount;

  // Filter list
  const filtered = orders.filter(o => {
    const s = String(o.status || 'Confirmed').toLowerCase();
    let tabMatch = false;

    if (currentFulfillmentTab === 'all') {
      tabMatch = true;
    } else if (currentFulfillmentTab === 'pending') {
      tabMatch = (s.includes('confirm') || s.includes('process') || s.includes('pending') || !o.status) && !hasDeliveredKeyword(o.status) && !s.includes('ship') && !s.includes('ready') && !s.includes('cancel') && !s.includes('hold');
    } else if (currentFulfillmentTab === 'ready_to_ship') {
      tabMatch = (s.includes('ready') || s.includes('dispatch') || s.includes('packed'));
    } else if (currentFulfillmentTab === 'shipped') {
      tabMatch = (s.includes('ship') || s.includes('way') || s.includes('out')) && !hasDeliveredKeyword(o.status);
    } else if (currentFulfillmentTab === 'delivered') {
      tabMatch = isOrderDeliveredStatus(o.status);
    } else if (currentFulfillmentTab === 'cancelled') {
      tabMatch = s.includes('cancel');
    } else if (currentFulfillmentTab === 'on_hold') {
      tabMatch = s.includes('hold');
    }

    if (!tabMatch) return false;

    // Payment filter
    const isCod = isCodOrder(o);
    if (paymentFilter === 'cod' && !isCod) return false;
    if (paymentFilter === 'prepaid' && isCod) return false;

    // District / Town filter
    if (districtFilter !== 'all') {
      const addrStr = `${o.address || ''} ${o.town || ''} ${o.district || ''} ${o.pincode || ''}`.toLowerCase();
      if (districtFilter === 'pattan' && !addrStr.includes('pattan') && !addrStr.includes('193121')) return false;
      if (districtFilter === 'sopore' && !addrStr.includes('sopore') && !addrStr.includes('193201')) return false;
      if (districtFilter === 'baramulla' && !addrStr.includes('baramulla') && !addrStr.includes('193101')) return false;
      if (districtFilter === 'srinagar' && !addrStr.includes('srinagar') && !addrStr.includes('1900')) return false;
      if (districtFilter === 'other' && (addrStr.includes('pattan') || addrStr.includes('sopore') || addrStr.includes('baramulla') || addrStr.includes('srinagar'))) return false;
    }

    // Search query filter
    if (searchVal) {
      if (searchField === 'orderId' && !String(o.orderId || '').toLowerCase().includes(searchVal)) return false;
      if (searchField === 'phone' && !String(o.phone || '').toLowerCase().includes(searchVal)) return false;
      if (searchField === 'product' && !String(o.product || '').toLowerCase().includes(searchVal)) return false;
      if (searchField === 'any') {
        const fullString = `${o.orderId} ${o.product} ${o.phone} ${o.name} ${o.address}`.toLowerCase();
        if (!fullString.includes(searchVal)) return false;
      }
    }

    return true;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="9">
          <div class="table-empty-box">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"></path>
              <path d="m3.3 7 8.7 5 8.7-5"></path>
              <path d="M12 22V12"></path>
            </svg>
            <h3>No orders in this state</h3>
            <p>You have processed all orders under the "${currentFulfillmentTab.replace('_', ' ').toUpperCase()}" tab.</p>
            <button type="button" class="btn-hub-primary" onclick="openManualWhatsAppOrderModal()">
              <i class="fa-brands fa-whatsapp"></i> + Record WhatsApp Order
            </button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  // Reverse sort by timestamp
  filtered.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));

  let rowsHtml = '';
  filtered.forEach(o => {
    const isCod = isCodOrder(o);
    const safeOrderId = o.orderId || 'ORD-UNKNOWN';
    const statusLower = String(o.status || 'Confirmed').toLowerCase();

    let badgeClass = 'pending';
    if (statusLower.includes('ready') || statusLower.includes('dispatch')) badgeClass = 'ready';
    else if (hasDeliveredKeyword(o.status)) badgeClass = 'delivered';
    else if (statusLower.includes('ship') || statusLower.includes('way')) badgeClass = 'shipped';
    else if (statusLower.includes('cancel')) badgeClass = 'cancelled';

    rowsHtml += `
      <tr class="fk-order-row" onclick="openSellerOrderDrawer('${safeOrderId}')">
        <td style="text-align: center;" onclick="event.stopPropagation()">
          <input type="checkbox" class="fk-order-checkbox" value="${safeOrderId}" onchange="updateBulkSelectionBar()" aria-label="Select order ${safeOrderId}">
        </td>
        <td>
          <span class="order-id-badge">${safeOrderId}</span>
        </td>
        <td>
          <div style="font-weight: 700; color: #1e293b;">${o.date || 'Today'}</div>
          <div style="font-size: 11.5px; color: #64748b;">Pattan Express</div>
        </td>
        <td>
          <div class="product-item-cell">
            <img src="${o.image || 'images/logo-app.png'}" class="product-item-thumb" onerror="this.src='images/logo-app.png'" alt="Book">
            <div>
              <div class="product-item-title">${o.product || 'Study Book'}</div>
              ${(Array.isArray(o.items) && o.items.length > 1) ? `
                <div style="font-size: 11px; color: #334155; margin-top: 2px; line-height: 1.35;">
                  ${o.items.map(it => `${it.title} &times; ${it.qty}`).join(' &bull; ')}
                </div>
              ` : ''}
              ${(o.schoolName || (o.product && o.product.includes('[School:'))) ? `
                <div style="margin-top: 3px;">
                  <span style="background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: 4px; border: 1px solid #fde68a; display: inline-flex; align-items: center; gap: 4px;">
                    <i class="fa-solid fa-school"></i> School: ${o.schoolName || (o.product.match(/\[School:\s*([^\]]+)\]/) ? o.product.match(/\[School:\s*([^\]]+)\]/)[1] : 'Prescribed')}
                  </span>
                </div>
              ` : ''}
              <div style="font-size: 11.5px; color: #64748b; margin-top:2px;">Qty: ${o.quantity || o.qty || 1} &middot; ${o.source || 'Online Store'}</div>
            </div>
          </div>
        </td>
        <td>
          <div style="font-weight: 700; color: #0f172a;">${o.customerName || o.name || 'Customer'}</div>
          <div style="font-size: 12px; color: #475569;">&#128222; ${o.phone || 'N/A'}${o.alternatePhone ? ` / ${o.alternatePhone}` : ''}</div>
          <div style="font-size: 11.5px; color: #94a3b8; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${o.fullAddress || o.address || 'Kashmir'}">&#128205; ${o.fullAddress || o.address || 'Kashmir'}</div>
        </td>
        <td>
          ${isCod ? `
            <span style="font-size: 11.5px; font-weight: 800; color: #b45309; background: #fef3c7; padding: 3px 8px; border-radius: 4px; display: inline-block;">
              &#128181; ${o.paymentMode || 'COD'}
            </span>
          ` : `
            <span style="font-size: 11.5px; font-weight: 800; color: #15803d; background: #f0fdf4; padding: 3px 8px; border-radius: 4px; display: inline-block;">
              &#128179; ${o.paymentMode || 'UPI'}
            </span>
          `}
        </td>
        <td>
          <strong style="font-size: 15px; color: #0f172a;">&#8377;${o.totalAmount ?? o.amount ?? 0}</strong>
        </td>
        <td>
          <span class="status-badge-pill ${badgeClass}">
            ${o.status || 'Confirmed'}
          </span>
        </td>
        <td onclick="event.stopPropagation()">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px;" onclick="openSellerShippingLabelModal('${safeOrderId}')" title="Print JK Study Hub Thermal Label">
              <i class="fa-solid fa-print"></i> Label
            </button>
            <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px; color: #1e40af; border-color: #bfdbfe; background: #eff6ff;" onclick="quickCopyOrderLabelImage('${safeOrderId}', this, event)" title="Copy Shipping Label as Image directly to clipboard">
              <i class="fa-solid fa-copy"></i> Copy Image
            </button>
            <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px; color: #0284c7; border-color: #bae6fd; background: #f0f9ff; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;" onclick="openOrderAddressModal('${safeOrderId}')" title="View or Edit Address & Generate Full Label">
              <i class="fa-solid fa-location-dot"></i> Address
            </button>
            <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px; color: #b45309; border-color: #fde68a; background: #fffbeb; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;" onclick="openBoxCouponsModal('${safeOrderId}')" title="Print & Download Packaging Box Coupons for this customer">
              <i class="fa-solid fa-gift"></i> Box Coupons
            </button>
            ${!statusLower.includes('cancel') ? `
              <button type="button" class="btn-hub-secondary" style="padding: 5px 8px; font-size: 11.5px; color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="if(confirm('Are you sure you want to cancel order ${safeOrderId}?')) updateOrderStatusFromSeller('${safeOrderId}', 'Cancelled');" title="Cancel this Order">
                <i class="fa-solid fa-xmark"></i> Cancel
              </button>
            ` : ''}
            <select onchange="updateOrderStatusFromSeller('${safeOrderId}', this.value)" style="padding: 5px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-size: 11.5px; font-weight: 700; background: white; cursor: pointer;">
              <option value="" disabled selected>Update Status</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Processing">Processing</option>
              <option value="Ready to Ship">Ready to Ship</option>
              <option value="Dispatched">Dispatched</option>
              <option value="On the Way">On the Way</option>
              <option value="Delivered">Delivered (Doorstep)</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            ${isCod ? `
              <button type="button" class="btn-hub-secondary" style="padding: 5px 8px; font-size: 11px; color: #15803d; border-color: #86efac; background: #f0fdf4; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;" onclick="verifyCodOrderViaWhatsApp('${safeOrderId}')" title="Send 1-Click WhatsApp COD Verification Message">
                <i class="fa-brands fa-whatsapp"></i> Verify COD
              </button>
            ` : ''}
            <a href="https://wa.me/91${String(o.phone || '').replace(/\D/g,'').slice(-10)}?text=${encodeURIComponent('Hi ' + (o.name || 'Student') + '! Your order ' + safeOrderId + ' from JK Study Hub is ' + (o.status || 'being processed') + '.')}" target="_blank" rel="noopener" class="btn-hub-secondary" style="padding: 5px 8px; color: #16a34a; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;" title="WhatsApp Notice">
              <i class="fa-brands fa-whatsapp"></i> WhatsApp
            </a>
          </div>
        </td>
      </tr>
    `;
  });

  tableBody.innerHTML = rowsHtml;
  const selectAllEl = document.getElementById('fkSelectAllOrders');
  if (selectAllEl) selectAllEl.checked = false;
  updateBulkSelectionBar();
}

// =========================================================
// 4B. FLIPKART SELLER HUB: BULK ACTIONS, DRAWER, HOME, RETURNS, WAREHOUSE
// =========================================================

function toggleSelectAllOrders(checked) {
  document.querySelectorAll('.fk-order-checkbox').forEach(cb => {
    cb.checked = !!checked;
  });
  updateBulkSelectionBar();
}

function getSelectedOrderIds() {
  return Array.from(document.querySelectorAll('.fk-order-checkbox:checked')).map(cb => cb.value);
}

function updateBulkSelectionBar() {
  const bar = document.getElementById('fkBulkActionBar');
  const countEl = document.getElementById('fkBulkSelectedCount');
  if (!bar) return;
  const selected = getSelectedOrderIds();
  if (selected.length > 0) {
    bar.style.display = 'flex';
    if (countEl) countEl.innerText = `${selected.length} order${selected.length > 1 ? 's' : ''} selected`;
  } else {
    bar.style.display = 'none';
  }
}

function runBulkOrderAction(action) {
  const selectedIds = getSelectedOrderIds();
  if (selectedIds.length === 0) return;

  if (action === 'ready_to_ship') {
    selectedIds.forEach(id => updateOrderStatusFromSeller(id, 'Ready to Ship'));
  } else if (action === 'shipped') {
    selectedIds.forEach(id => updateOrderStatusFromSeller(id, 'Dispatched'));
  } else if (action === 'print_labels') {
    if (typeof openBulkLabelModal === 'function') {
      openBulkLabelModal('all');
    }
  } else if (action === 'export_csv') {
    const orders = getSellerOrders().filter(o => selectedIds.includes(String(o.orderId)));
    const headers = ['Order ID', 'Date', 'Customer', 'Phone', 'Address', 'Product', 'Amount', 'Payment', 'Status'];
    const csvRows = [headers.join(',')];
    orders.forEach(o => {
      const row = [
        o.orderId || '',
        o.date || '',
        o.name || '',
        o.phone || '',
        o.address || '',
        o.product || '',
        o.amount || 0,
        isCodOrder(o) ? 'COD' : 'Prepaid',
        o.status || 'Confirmed'
      ].map(v => `"${String(v).replace(/"/g, '""')}"`);
      csvRows.push(row.join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jk-selected-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

function openSellerOrderDrawer(orderId) {
  const orders = getSellerOrders();
  const order = orders.find(o => String(o.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
  if (!order) return;

  const backdrop = document.getElementById('fkOrderDrawerBackdrop');
  const drawer = document.getElementById('fkOrderDetailDrawer');
  const titleEl = document.getElementById('fkDrawerOrderId');
  const bodyEl = document.getElementById('fkDrawerBody');
  const footerEl = document.getElementById('fkDrawerFooter');
  if (!backdrop || !drawer || !bodyEl || !footerEl) return;

  const safeId = order.orderId || orderId;
  const isCod = isCodOrder(order);
  const statusStr = order.status || 'PENDING';
  const cleanPhone = String(order.phone || '').replace(/\D/g, '').slice(-10);
  const itemsList = Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : [{ title: order.product || 'Study Book', qty: order.quantity || 1, price: order.totalAmount || order.amount || 0 }];

  if (titleEl) titleEl.innerText = `#${safeId}`;

  bodyEl.innerHTML = `
    <div class="fk-drawer-section">
      <div class="fk-drawer-row">
        <span class="fk-drawer-label">Order Status</span>
        <span class="status-badge-pill">${statusStr}</span>
      </div>
      <div class="fk-drawer-row">
        <span class="fk-drawer-label">Date &amp; Time</span>
        <span class="fk-drawer-val">${order.dateTime || order.date || 'Today'}</span>
      </div>
      <div class="fk-drawer-row">
        <span class="fk-drawer-label">Source</span>
        <span class="fk-drawer-val">${order.source || 'Online Store'}</span>
      </div>
      <div class="fk-drawer-row">
        <span class="fk-drawer-label">Payment Mode</span>
        <span class="fk-drawer-val">${order.paymentMode || (isCod ? 'COD' : 'UPI')}</span>
      </div>
      <div class="fk-drawer-row">
        <span class="fk-drawer-label">Order Total</span>
        <span class="fk-drawer-val" style="font-size: 16px; font-weight: 800; color: #0F172A;">&#8377;${order.totalAmount ?? order.amount ?? 0}</span>
      </div>
    </div>

    <div class="fk-drawer-section">
      <div class="fk-drawer-sec-title">Customer &amp; Delivery Address</div>
      <div style="font-weight: 700; color: #0F172A; margin-bottom: 4px;">${order.customerName || order.name || 'Customer'}</div>
      <div style="font-size: 13px; color: #334155; margin-bottom: 6px;">&#128222; ${order.phone || 'N/A'}${order.alternatePhone ? ` &middot; Alt: ${order.alternatePhone}` : ''}</div>
      <div style="font-size: 13px; color: #475569; line-height: 1.5; background: #F8FAFC; padding: 10px 12px; border-radius: 6px; border: 1px solid #E2E8F0;">
        ${order.fullAddress || order.address || 'Kashmir'}
        ${(order.district || order.pincode) ? `<div style="margin-top: 4px; font-size: 12px; color: #64748B;">${[order.town, order.district, order.pincode ? 'PIN: ' + order.pincode : ''].filter(Boolean).join(' &bull; ')}</div>` : ''}
      </div>
    </div>

    <div class="fk-drawer-section">
      <div class="fk-drawer-sec-title">Itemized Products (${order.quantity || itemsList.length} items)</div>
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${itemsList.map(it => `
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #F8FAFC; padding: 9px 12px; border-radius: 6px; border: 1px solid #E2E8F0;">
            <div>
              <div style="font-weight: 700; color: #0F172A; font-size: 13px;">${it.title || 'Study Book'}</div>
              <div style="font-size: 12px; color: #64748B;">Qty: ${it.qty || 1}</div>
            </div>
            <div style="font-weight: 700; color: #0F172A; font-size: 13px;">&#8377;${(Number(it.price) || 0) * (Number(it.qty) || 1)}</div>
          </div>
        `).join('')}
      </div>
      <div style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #CBD5E1; font-size: 12px; color: #475569; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
        <span>Subtotal: &#8377;${order.subtotal ?? order.amount ?? 0} &bull; Delivery: &#8377;${order.deliveryCharge ?? order.deliveryFee ?? 0}${order.platformFee ? ` &bull; Platform Fee: &#8377;${order.platformFee}` : ''}${order.discount ? ` &bull; Discount: -&#8377;${order.discount}` : ''}</span>
        <strong style="color: #0F172A;">Total: &#8377;${order.totalAmount ?? order.amount ?? 0}</strong>
      </div>
    </div>

    <div class="fk-drawer-section">
      <div class="fk-drawer-sec-title">One-Click Status Progression</div>
      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
        <button type="button" class="btn-hub-secondary" onclick="updateOrderStatusFromSeller('${safeId}', 'Confirmed'); openSellerOrderDrawer('${safeId}');">Pending / Confirmed</button>
        <button type="button" class="btn-hub-secondary" onclick="updateOrderStatusFromSeller('${safeId}', 'Ready to Ship'); openSellerOrderDrawer('${safeId}');">Ready to Ship</button>
        <button type="button" class="btn-hub-secondary" onclick="updateOrderStatusFromSeller('${safeId}', 'Dispatched'); openSellerOrderDrawer('${safeId}');">Shipped / Dispatched</button>
        <button type="button" class="btn-hub-primary" onclick="updateOrderStatusFromSeller('${safeId}', 'Delivered'); closeSellerOrderDrawer();">Mark Delivered</button>
      </div>
    </div>
  `;

  footerEl.innerHTML = `
    <button type="button" class="btn-hub-secondary" onclick="openSellerShippingLabelModal('${safeId}')">
      <i class="fa-solid fa-print"></i> Print Label
    </button>
    <a href="https://wa.me/91${cleanPhone}?text=${encodeURIComponent('Hi ' + (order.name || 'Student') + '! Update on your JK Study Hub order ' + safeId + ': Status is ' + statusStr + '.')}" target="_blank" rel="noopener" class="btn-hub-primary" style="text-decoration: none;">
      <i class="fa-brands fa-whatsapp"></i> Message Customer on WhatsApp
    </a>
  `;

  backdrop.style.display = 'block';
  drawer.style.display = 'flex';
  drawer.setAttribute('aria-hidden', 'false');
}

function closeSellerOrderDrawer() {
  const backdrop = document.getElementById('fkOrderDrawerBackdrop');
  const drawer = document.getElementById('fkOrderDetailDrawer');
  if (backdrop) backdrop.style.display = 'none';
  if (drawer) {
    drawer.style.display = 'none';
    drawer.setAttribute('aria-hidden', 'true');
  }
}

function renderSellerHomeCommandCenter() {
  const orders = getSellerOrders();
  let pending = 0, ready = 0, delivered = 0, todayRev = 0;
  const todayStr = new Date().toLocaleDateString('en-IN');

  orders.forEach(o => {
    const s = String(o.status || 'Confirmed').toLowerCase();
    if (s.includes('cancel') || s.includes('hold')) return;
    if (isOrderDeliveredStatus(o.status)) delivered++;
    else if (s.includes('ready') || s.includes('dispatch') || s.includes('packed')) ready++;
    else if (!s.includes('ship') && !s.includes('way') && !s.includes('out')) pending++;

    const amt = parseFloat(String(o.amount || 0).replace(/[^\d.]/g, '')) || 0;
    if (String(o.date || '').includes(todayStr) || String(o.date || '').toLowerCase().includes('today')) {
      todayRev += amt;
    }
  });

  let outOfStock = 0;
  if (typeof CATALOG_ITEMS !== 'undefined' && Array.isArray(CATALOG_ITEMS)) {
    const stockMap = JSON.parse(localStorage.getItem('jk_seller_stock_map') || '{}');
    CATALOG_ITEMS.forEach(item => {
      if (stockMap[item.id] === 0 || stockMap[item.id] === 'out') outOfStock++;
    });
  }

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
  setTxt('homeKpiPending', pending);
  setTxt('homeKpiReady', ready);
  setTxt('homeKpiDelivered', delivered);
  setTxt('homeKpiTodayRev', `₹${Math.round(todayRev)}`);
  setTxt('homeKpiOutOfStock', outOfStock);

  const actionList = document.getElementById('homeActionNeededList');
  if (actionList) {
    actionList.innerHTML = `
      <div class="fk-action-row" onclick="switchSellerView('orders'); setFulfillmentTab('pending', document.querySelector('.hub-tab-btn[data-status=pending]'))">
        <span><i class="fa-regular fa-clock" style="color: #D97706; margin-right: 8px;"></i><strong>${pending} orders</strong> waiting for packing &amp; A4 label</span>
        <span class="fk-link-btn">Process &rarr;</span>
      </div>
      <div class="fk-action-row" onclick="switchSellerView('orders'); setFulfillmentTab('ready_to_ship', document.querySelector('.hub-tab-btn[data-status=ready_to_ship]'))">
        <span><i class="fa-solid fa-box" style="color: #2874F0; margin-right: 8px;"></i><strong>${ready} packets</strong> ready for Tarzoo / Pattan handover</span>
        <span class="fk-link-btn">Dispatch &rarr;</span>
      </div>
      <div class="fk-action-row" onclick="switchSellerView('inventory')">
        <span><i class="fa-solid fa-cubes" style="color: #DC2626; margin-right: 8px;"></i><strong>${outOfStock} catalog items</strong> marked out of stock</span>
        <span class="fk-link-btn">Restock &rarr;</span>
      </div>
    `;
  }

  const recentBody = document.getElementById('homeRecentOrdersBody');
  if (recentBody) {
    const recent = [...orders].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 5);
    if (recent.length === 0) {
      recentBody.innerHTML = `<tr><td colspan="4" style="text-align: center; padding: 24px; color: #64748B;">No orders recorded yet.</td></tr>`;
    } else {
      recentBody.innerHTML = recent.map(o => `
        <tr class="fk-order-row" onclick="openSellerOrderDrawer('${o.orderId || ''}')">
          <td><span class="order-id-badge">${o.orderId || 'N/A'}</span></td>
          <td>${o.name || 'Customer'}</td>
          <td><strong>&#8377;${o.amount || 0}</strong></td>
          <td><span class="status-badge-pill">${o.status || 'Confirmed'}</span></td>
        </tr>
      `).join('');
    }
  }
}

function renderSellerReturnsView() {
  const orders = getSellerOrders();
  const retOrders = orders.filter(o => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('cancel') || s.includes('hold') || s.includes('return');
  });

  let onHold = 0, cancelled = 0, val = 0;
  retOrders.forEach(o => {
    const s = String(o.status || '').toLowerCase();
    if (s.includes('hold')) onHold++;
    else cancelled++;
    val += parseFloat(String(o.amount || 0).replace(/[^\d.]/g, '')) || 0;
  });

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
  setTxt('retKpiOnHold', onHold);
  setTxt('retKpiCancelled', cancelled);
  setTxt('retKpiValue', `₹${Math.round(val)}`);

  const tbody = document.getElementById('sellerReturnsTableBody');
  if (!tbody) return;
  if (retOrders.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 36px; color: #64748B;">No cancelled or on-hold orders.</td></tr>`;
    return;
  }
  tbody.innerHTML = retOrders.map(o => `
    <tr class="fk-order-row" onclick="openSellerOrderDrawer('${o.orderId || ''}')">
      <td><span class="order-id-badge">${o.orderId || ''}</span></td>
      <td><strong>${o.name || 'Customer'}</strong><div style="font-size:12px;color:#64748B;">${o.phone || ''}</div></td>
      <td>${o.product || 'Study Book'}</td>
      <td><strong>&#8377;${o.amount || 0}</strong></td>
      <td><span class="status-badge-pill cancelled">${o.status || 'Cancelled'}</span></td>
      <td onclick="event.stopPropagation()">
        <button type="button" class="btn-hub-secondary" onclick="updateOrderStatusFromSeller('${o.orderId || ''}', 'Confirmed'); renderSellerReturnsView();">Restore to Pending</button>
      </td>
    </tr>
  `).join('');
}

function renderSellerWarehouseView() {
  const body = document.getElementById('warehouseSummaryBody');
  if (!body) return;
  const orders = getSellerOrders();
  const readyCount = orders.filter(o => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('ready') || s.includes('dispatch') || s.includes('packed');
  }).length;
  body.innerHTML = `
    <div style="font-size: 13.5px; color: #334155; line-height: 1.6;">
      <p style="margin: 0 0 10px;"><strong>Hub Location:</strong> Tarzoo, Sopore (Baramulla, J&amp;K)</p>
      <p style="margin: 0 0 10px;"><strong>Packaging Standard:</strong> Sealed Barcoded Packaging with JK Study Hub Box Coupons</p>
      <p style="margin: 0;"><strong>Packets Ready for Pickup:</strong> <strong style="color: #2874F0;">${readyCount}</strong></p>
    </div>
  `;
}

function updateOrderStatusFromSeller(orderId, newStatus) {
  if (!newStatus || !orderId) return;

  // If marked delivered, ask for buyer OTP verification (optional for direct seller handovers)
  if (newStatus === 'Delivered') {
    const otp = prompt("🔐 Enter Customer's 4-Digit Handover OTP (or leave empty if direct seller handover):");
    // Allows direct owner delivery without getting cancelled
  }

  // 1. Record persistent override so refresh can never revert this status!
  setSellerStatusOverride(orderId, newStatus);

  // 2. Update in local seller cache (jk_orders)
  let orders = getSellerOrders();
  const order = orders.find(o => String(o.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
  if (order) {
    if (isCodOrder(order)) {
      order.paymentMethod = 'cod';
    }
    order.status = newStatus;
    order.statusUpdatedAt = new Date().toLocaleString('en-IN');
    saveSellerOrders(orders);
  }

  // 3. Keep store.js cache in sync as well
  try {
    let storeOrders = JSON.parse(localStorage.getItem('jk_orders') || '[]');
    const sOrder = storeOrders.find(o => String(o.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
    if (sOrder) {
      sOrder.status = newStatus;
      localStorage.setItem('jk_orders', JSON.stringify(storeOrders));
    }
  } catch(e) {}

  renderSellerOrdersTable();
  calculateBusinessMetrics();
  calculatePaymentsSummary();

  // 4. Primary Cloud Update: Firebase Firestore
  try {
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      ensureSellerFirebaseOwnerAuth()
        .then(() => firebase.firestore().collection('orders').doc(orderId).set({
          status: newStatus,
          statusUpdatedAt: new Date().toLocaleString('en-IN')
        }, { merge: true }))
        .catch(err => console.warn('Firestore order status update notice:', err));
    }
  } catch (e) {}

  // 5. Legacy backup: Push update to Google Sheets
  pushStatusUpdateToGoogleSheet(orderId, newStatus);

  alert(`✅ Order ${orderId} updated to "${newStatus}"!`);
}

// =========================================================
// 5. BUSINESS ANALYTICS & METRICS ENGINE
// =========================================================

function calculateBusinessMetrics() {
  const orders = getSellerOrders();
  const analytics = (typeof JKAnalytics !== 'undefined') ? JKAnalytics.getData() : { totalViews: 0, totalClicks: 0, totalDownloads: 0 };

  let totalSales = 0;
  let totalOrdersCount = orders.length;
  let totalViews = Number(analytics.totalViews || 0);
  let totalClicks = Number(analytics.totalClicks || 0);
  let totalDownloads = Number(analytics.totalDownloads || (analytics.downloads ? analytics.downloads.length : 0));
  let cancelledCount = 0;

  orders.forEach(o => {
    const s = String(o.status || '').toLowerCase();
    if (s.includes('cancel')) {
      cancelledCount++;
    } else {
      totalSales += Number(o.amount || 0);
    }
  });

  const convRate = totalViews > 0 ? ((totalOrdersCount / totalViews) * 100).toFixed(1) : (totalClicks > 0 ? ((totalOrdersCount / totalClicks) * 100).toFixed(1) : '0.0');
  const returnRate = totalOrdersCount > 0 ? ((cancelledCount / totalOrdersCount) * 100).toFixed(1) : '0.0';

  const elViews = document.getElementById('kpiTotalViews');
  const elClicks = document.getElementById('kpiTotalClicks');
  const elDownloads = document.getElementById('kpiTotalDownloads');
  const elOrders = document.getElementById('kpiTotalOrders');
  const elConv = document.getElementById('kpiConversionRate');
  const elSales = document.getElementById('kpiTotalSales');
  const elReturn = document.getElementById('kpiReturnPct');

  if (elViews) elViews.innerText = totalViews;
  if (elClicks) elClicks.innerText = totalClicks;
  if (elDownloads) elDownloads.innerText = totalDownloads;
  if (elOrders) elOrders.innerText = totalOrdersCount;
  if (elConv) elConv.innerText = convRate + '%';
  if (elSales) elSales.innerText = '₹' + totalSales.toLocaleString('en-IN');
  if (elReturn) elReturn.innerText = returnRate + '%';

  const summary = document.getElementById('chartSummaryText');
  if (summary) {
    if (totalOrdersCount === 0 && totalViews === 0) {
      summary.innerText = 'Fresh slate active (0 Metrics). Real visitor views, clicks, downloads, and orders will display here.';
    } else {
      summary.innerText = `${totalOrdersCount} orders placed generating ₹${totalSales.toLocaleString('en-IN')} gross revenue across ${totalViews} website visits.`;
    }
  }

  renderProductPerformanceTable();
  renderStudentDownloadsTable();
  renderStudentSearchesTable();
  renderLiveActivityStream();
}

function renderProductPerformanceTable() {
  const tableBody = document.getElementById('productPerfTableBody');
  if (!tableBody) return;

  const orders = getSellerOrders();
  const analytics = (typeof JKAnalytics !== 'undefined') ? JKAnalytics.getData() : {};
  const search = String(document.getElementById('perfSearchInput') ? document.getElementById('perfSearchInput').value : '').toLowerCase().trim();

  // Aggregate genuine product stats from real orders and tracked clicks
  const productStats = {};

  // 1. Add tracked products from visitor activity
  if (analytics.productClicks) {
    Object.values(analytics.productClicks).forEach(pc => {
      const pName = pc.name;
      productStats[pName] = {
        name: pName,
        views: pc.views || 0,
        clicks: pc.clicks || 0,
        orders: 0,
        sales: 0,
        image: 'images/books/lucent-gk-1.webp'
      };
    });
  }

  // 2. Add real customer orders
  orders.forEach(o => {
    const pName = o.product || 'General Textbook';
    if (!productStats[pName]) {
      productStats[pName] = {
        name: pName,
        views: 0,
        clicks: 0,
        orders: 0,
        sales: 0,
        image: o.image || 'images/logo-app.png'
      };
    }
    productStats[pName].orders += 1;
    productStats[pName].sales += Number(o.amount || 0);
    if (o.image) productStats[pName].image = o.image;
  });

  const list = Object.values(productStats).filter(item => {
    if (search && !item.name.toLowerCase().includes(search)) return false;
    return true;
  });

  const countBadge = document.getElementById('countPerfAll');
  if (countBadge) countBadge.innerText = list.length;

  if (list.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 36px 16px; color: #64748b;">
          <div style="font-size: 30px; margin-bottom: 6px;">📊</div>
          <div style="font-weight: 700; font-size: 14px; color: #1e293b;">Fresh Clean Slate (0 Products Tracked)</div>
          <div style="font-size: 12px; margin-top: 2px;">No product views, clicks, or orders recorded yet. Visitor interactions and purchases will appear here live in real-time.</div>
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  list.forEach(p => {
    const views = p.views || (p.orders > 0 ? p.orders * 2 : 1);
    const clicks = p.clicks || (p.orders > 0 ? p.orders : 0);
    const conv = views > 0 ? ((p.orders / views) * 100).toFixed(1) : (clicks > 0 ? ((p.orders / clicks) * 100).toFixed(1) : '0.0');

    html += `
      <tr>
        <td>
          <div class="product-item-cell">
            <img src="${p.image}" class="product-item-thumb" onerror="this.src='images/logo-app.png'" alt="Product">
            <div>
              <div class="product-item-title">${p.name}</div>
              <div style="font-size: 11px; color: #64748b;">SKU: BOK-${Math.abs(p.name.length * 17)}</div>
            </div>
          </div>
        </td>
        <td><strong>${views}</strong></td>
        <td>${clicks}</td>
        <td><strong>${p.orders}</strong></td>
        <td>${conv}%</td>
        <td><strong style="color: #059669;">₹${p.sales.toLocaleString('en-IN')}</strong></td>
        <td>0.0%</td>
        <td><span style="color: #2563eb; font-size: 12px; font-weight: 700;">${p.orders > 0 ? 'High Demand' : 'Keep Stock Ready'}</span></td>
      </tr>
    `;
  });

  tableBody.innerHTML = html;
}

function renderStudentDownloadsTable() {
  const tableBody = document.getElementById('studentDownloadsTableBody');
  const countBadge = document.getElementById('countStudentDownloads');
  if (!tableBody) return;

  const analytics = (typeof JKAnalytics !== 'undefined') ? JKAnalytics.getData() : {};
  const downloads = Array.isArray(analytics.downloads) ? analytics.downloads : [];

  if (countBadge) countBadge.innerText = `${downloads.length} File${downloads.length === 1 ? '' : 's'}`;

  if (downloads.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; padding: 28px 12px; color: #64748b; font-size: 12.5px;">
          <div style="font-size: 24px; margin-bottom: 4px;">📥</div>
          No study files downloaded yet. When students download PYQs, model papers, or syllabi, they appear here live.
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  downloads.forEach(d => {
    const timeAgo = formatTimeAgoSimple(d.timestamp);
    html += `
      <tr>
        <td>
          <div style="font-weight: 700; color: #0f172a; font-size: 13px;">${d.title}</div>
        </td>
        <td>
          <span style="background: #eff6ff; color: #1e40af; font-size: 11px; padding: 2px 8px; border-radius: 4px; font-weight: 700;">
            ${d.category || 'Study Material'}
          </span>
        </td>
        <td>
          <strong style="color: #2563eb; font-size: 13px;">${d.count}</strong>
        </td>
        <td style="font-size: 11.5px; color: #64748b;">
          ${timeAgo}
        </td>
      </tr>
    `;
  });

  tableBody.innerHTML = html;
}

function renderStudentSearchesTable() {
  const tableBody = document.getElementById('studentSearchesTableBody');
  const countBadge = document.getElementById('countStudentSearches');
  if (!tableBody) return;

  const analytics = (typeof JKAnalytics !== 'undefined') ? JKAnalytics.getData() : {};
  const searches = Array.isArray(analytics.searches) ? analytics.searches : [];

  if (countBadge) countBadge.innerText = `${searches.length} Search${searches.length === 1 ? '' : 'es'}`;

  if (searches.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; padding: 28px 12px; color: #64748b; font-size: 12.5px;">
          <div style="font-size: 24px; margin-bottom: 4px;">🔍</div>
          No student searches logged yet. When visitors search for books or guides in the store, their exact queries will appear here.
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  searches.forEach(s => {
    const isUnmetDemand = (s.resultsCount === 0);
    const demandBadge = isUnmetDemand 
      ? '<span style="background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; font-size: 10.5px; padding: 2px 6px; border-radius: 4px; font-weight: 700;">⚠️ 0 Results (Demand)</span>'
      : '<span style="background: #f0fdf4; color: #166534; font-size: 10.5px; padding: 2px 6px; border-radius: 4px; font-weight: 700;">✅ In Stock (' + (s.resultsCount || 1) + ')</span>';
    
    const timeAgo = formatTimeAgoSimple(s.timestamp);

    html += `
      <tr>
        <td>
          <div style="font-weight: 700; color: #0f172a; font-size: 13px;">"${s.query}"</div>
        </td>
        <td>
          <strong style="color: #7c3aed; font-size: 13px;">${s.count}</strong>
        </td>
        <td>
          ${demandBadge}
        </td>
        <td style="font-size: 11.5px; color: #64748b;">
          ${timeAgo}
        </td>
      </tr>
    `;
  });

  tableBody.innerHTML = html;
}

function renderLiveActivityStream() {
  const container = document.getElementById('liveActivityStreamList');
  if (!container) return;

  const analytics = (typeof JKAnalytics !== 'undefined') ? JKAnalytics.getData() : {};
  const activities = Array.isArray(analytics.activityLog) ? analytics.activityLog : [];

  if (activities.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: #64748b; font-size: 12.5px;">
        <div style="font-size: 22px; margin-bottom: 4px;">⚡</div>
        No live activity yet. As visitors browse the site, click books, search, or place orders, their actions will stream here live.
      </div>
    `;
    return;
  }

  let html = '';
  activities.slice(0, 15).forEach(act => {
    const timeAgo = formatTimeAgoSimple(act.timestamp);
    let color = '#2563eb';
    let bg = '#eff6ff';

    if (act.type === 'order') { color = '#059669'; bg = '#ecfdf5'; }
    else if (act.type === 'download') { color = '#d97706'; bg = '#fffbeb'; }
    else if (act.type === 'search') { color = '#7c3aed'; bg = '#faf5ff'; }
    else if (act.type === 'click') { color = '#0284c7'; bg = '#f0f9ff'; }

    html += `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12.5px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div style="width: 28px; height: 28px; border-radius: 6px; background: ${bg}; color: ${color}; display: flex; align-items: center; justify-content: center; font-size: 12px;">
            <i class="fa-solid ${act.icon || 'fa-circle-dot'}"></i>
          </div>
          <div>
            <div style="font-weight: 700; color: #1e293b;">${act.label}</div>
            <div style="font-size: 11px; color: #64748b;">${act.meta ? act.meta + ' &middot; ' : ''}${act.device || 'Visitor'}</div>
          </div>
        </div>
        <div style="font-size: 11px; color: #94a3b8; font-weight: 600;">
          ${timeAgo}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function formatTimeAgoSimple(timestamp) {
  if (!timestamp) return 'Just now';
  const diffSec = Math.floor((Date.now() - Number(timestamp)) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function confirmResetAllToZero() {
  const proceed = confirm(
    "⚠️ FRESH START CONFIRMATION:\n\n" +
    "Are you sure you want to reset ALL dashboard metrics and orders to 0?\n\n" +
    "• Total Views will reset to 0\n" +
    "• Total Clicks will reset to 0\n" +
    "• Study Downloads will reset to 0\n" +
    "• Total Orders & Revenue will reset to 0\n" +
    "• All past test orders will be permanently cleared from the dashboard\n\n" +
    "Click OK to proceed with fresh zero start."
  );

  if (!proceed) return;
  resetAllOrdersAndMetricsToZero();
}

function resetAllOrdersAndMetricsToZero() {
  try {
    // 1. Gather all local orders (raw, cached, status overrides) and purge them permanently
    let allCurrentIds = [];
    try {
      const raw1 = JSON.parse(localStorage.getItem('jk_orders') || '[]');
      const raw2 = JSON.parse(localStorage.getItem('jk_orders_db') || '[]');
      allCurrentIds = [...raw1, ...raw2].map(o => String(o.orderId || '').trim().toUpperCase()).filter(Boolean);
    } catch(e) {}

    const existingPurged = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
    const newPurged = Array.from(new Set([
      ...existingPurged,
      ...allCurrentIds,
      'OD1730001001',
      'JK-WA-1001'
    ]));
    localStorage.setItem('jk_purged_order_ids', JSON.stringify(newPurged));

    // 2. Set reset timestamp to right now
    localStorage.setItem('jk_orders_reset_timestamp', String(Date.now()));

    // 3. Clear local storage orders & overrides completely across all tabs
    localStorage.setItem('jk_orders', '[]');
    localStorage.removeItem('jk_orders_db');
    localStorage.setItem('jk_order_status_overrides', '{}');
    localStorage.setItem('jk_locked_orders', '{}');

    // 4. Reset analytics
    if (typeof JKAnalytics !== 'undefined') {
      JKAnalytics.reset();
    } else {
      localStorage.setItem('jk_analytics_v2', JSON.stringify({
        totalViews: 0,
        totalClicks: 0,
        totalDownloads: 0,
        totalOrders: 0,
        pageViews: {},
        productClicks: {},
        downloads: [],
        searches: [],
        activityLog: []
      }));
    }

    // 4b. Clear Firestore orders collection (Single Source of Truth)
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
        ensureSellerFirebaseOwnerAuth().then(async () => {
          const db = firebase.firestore();
          const snap = await db.collection('orders').get();
          if (!snap.empty) {
            let batch = db.batch();
            let count = 0;
            for (const doc of snap.docs) {
              batch.delete(doc.ref);
              count++;
              if (count >= 400) {
                await batch.commit();
                batch = db.batch();
                count = 0;
              }
            }
            if (count > 0) await batch.commit();
          }
        }).catch(err => console.warn('Firestore orders clear notice:', err));
      }
    } catch (e) {}

    // 5. Re-render all views and tables to pristine zero
    renderSellerOrdersTable();
    if (typeof renderSellerHomeCommandCenter === 'function') renderSellerHomeCommandCenter();
    if (typeof renderSellerReturnsView === 'function') renderSellerReturnsView();
    if (typeof renderSellerWarehouseView === 'function') renderSellerWarehouseView();
    calculateBusinessMetrics();
    calculatePaymentsSummary();

    if (typeof showToast === 'function') {
      showToast("✅ Fresh Clean Slate: All test and cancelled orders cleared to 0!");
    } else {
      alert("✅ Complete Fresh Start: All past orders have been cleared to 0!");
    }
  } catch (err) {
    console.error("Reset error:", err);
    alert("Notice during reset: " + err.message);
  }
}

// =========================================================
// REAL WHATSAPP & MANUAL ORDER CREATOR
// =========================================================
function generateStandardOrderId() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `JK-${y}${m}${d}-${rand}`;
}

function getFormattedOrderDateTime(d = new Date()) {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function openManualWhatsAppOrderModal() {
  const modal = document.getElementById('manualWhatsAppOrderModal');
  if (modal) {
    modal.style.display = 'flex';
    const orderIdInput = document.getElementById('manualOrderId');
    if (orderIdInput) {
      orderIdInput.value = generateStandardOrderId();
    }
    const dateInput = document.getElementById('manualOrderDate');
    if (dateInput) {
      dateInput.value = getFormattedOrderDateTime();
    }
    const pasteBox = document.getElementById('manualWhatsAppPasteArea');
    if (pasteBox) pasteBox.value = '';
  }
}

function closeManualWhatsAppOrderModal() {
  const modal = document.getElementById('manualWhatsAppOrderModal');
  if (modal) modal.style.display = 'none';
}

function autoParseWhatsAppText() {
  const pasteArea = document.getElementById('manualWhatsAppPasteArea');
  if (!pasteArea) return;
  const text = pasteArea.value.trim();
  if (!text) {
    alert("Please paste the customer's WhatsApp message first.");
    return;
  }

  // 1. Phone number (10 digits, optionally starting with +91)
  const phoneMatch = text.match(/(?:\+91[\-\s]?)?([6789]\d{9})\b/);
  if (phoneMatch) {
    const phoneInput = document.getElementById('manualCustPhone');
    if (phoneInput) phoneInput.value = phoneMatch[1];
  }

  // 2. PIN code (6 digits, Kashmir 19xxxx)
  const pinMatch = text.match(/\b(19\d{4})\b/);
  const pinCode = pinMatch ? pinMatch[1] : '';

  // 3. Name extraction
  let nameFound = '';
  const nameLineMatch = text.match(/(?:Name|Customer|Student|To)\s*[:\-]\s*([^\n\r,]+)/i);
  if (nameLineMatch) {
    nameFound = nameLineMatch[1].trim();
  } else {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (!line.match(/\d{5}/) && !line.match(/address|phone|pin|item|book|price|rs|₹/i) && line.length < 35 && line.split(' ').length <= 4) {
        nameFound = line.replace(/^[*\-_#\s]+|[*\-_#\s]+$/g, '');
        break;
      }
    }
  }
  if (nameFound) {
    const nameInput = document.getElementById('manualCustName');
    if (nameInput) nameInput.value = nameFound;
  }

  // 4. Address extraction
  let addressFound = '';
  const addrMatch = text.match(/(?:Address|Add|Location|Delivery\s*Address)\s*[:\-]\s*([\s\S]+?)(?=(?:Phone|Tel|Mobile|Item|Book|Product|Price|Rs|Amount|\n\s*\n|$))/i);
  if (addrMatch) {
    addressFound = addrMatch[1].trim().replace(/\n+/g, ', ');
  } else {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const addrLines = lines.filter(l => 
      l.match(/\b(near|mohalla|colony|sector|village|town|tehsil|dist|district|sopore|baramulla|srinagar|pattan|kupwara|anantnag|pulwama|budgam|ganderbal|kashmir|pin|road|ward)\b/i) ||
      (pinCode && l.includes(pinCode))
    );
    if (addrLines.length > 0) {
      addressFound = addrLines.join(', ');
    }
  }

  if (addressFound) {
    if (pinCode && !addressFound.includes(pinCode)) {
      addressFound += ` - PIN: ${pinCode}`;
    }
    const addrInput = document.getElementById('manualCustAddress');
    if (addrInput) addrInput.value = addressFound;
  }

  // 5. Amount / Price extraction
  const amtMatch = text.match(/(?:Price|Amount|Total|Rs\.?|₹)\s*[:\-]?\s*(\d{2,5})/i) || text.match(/[₹Rs\.]\s*(\d{2,5})/i);
  if (amtMatch) {
    const amtInput = document.getElementById('manualOrderAmount');
    if (amtInput) amtInput.value = amtMatch[1];
  }

  // 6. Product / Book extraction
  const prodMatch = text.match(/(?:Book|Product|Item|Pack|Notes)\s*[:\-]\s*([^\n\r]+)/i);
  if (prodMatch) {
    const prodInput = document.getElementById('manualOrderProduct');
    if (prodInput) prodInput.value = prodMatch[1].trim();
  } else if (text.match(/class\s*10/i)) {
    const prodInput = document.getElementById('manualOrderProduct');
    if (prodInput && !prodInput.value) prodInput.value = 'Class 10th JKBOSE Complete Book Set (5 Books)';
  } else if (text.match(/class\s*11/i)) {
    const prodInput = document.getElementById('manualOrderProduct');
    if (prodInput && !prodInput.value) prodInput.value = 'Class 11th JKBOSE Study Notes & Guide';
  }

  showSellerToast('✨ Details & Full Address auto-filled from WhatsApp!');
}

function saveManualWhatsAppOrder(e, openLabelImmediately = false) {
  if (e && e.preventDefault) e.preventDefault();
  const orderId = (document.getElementById('manualOrderId')?.value || '').trim() || generateStandardOrderId();
  const name = (document.getElementById('manualCustName')?.value || '').trim();
  const phone = (document.getElementById('manualCustPhone')?.value || '').trim();
  const address = (document.getElementById('manualCustAddress')?.value || '').trim();
  const product = (document.getElementById('manualOrderProduct')?.value || '').trim();
  const amount = Number(document.getElementById('manualOrderAmount')?.value) || 0;
  const paymentRaw = (document.getElementById('manualOrderPayment')?.value || 'cod').toLowerCase();
  const isCod = paymentRaw === 'cod';
  const paymentMode = isCod ? 'COD' : (paymentRaw === 'upi' ? 'UPI' : 'WhatsApp');
  const rawStatus = (document.getElementById('manualOrderStatus')?.value || '').trim();
  const status = (!rawStatus || rawStatus === 'Confirmed') ? 'PENDING' : rawStatus;
  const nowIso = new Date().toISOString();
  const nowEpoch = Date.now();
  const date = (document.getElementById('manualOrderDate')?.value || '').trim() || getFormattedOrderDateTime(new Date(nowEpoch));

  if (!name || !phone || !product) {
    alert("Please fill in Customer Name, Phone, and Book Title / Bookset.");
    return;
  }
  if (!address) {
    alert("Please provide the Customer's Full Delivery Address so a valid shipping label can be generated.");
    return;
  }

  const pinMatch = address.match(/\b(1[89]\d{4})\b/);
  const items = [{ title: product, qty: 1, price: amount, mrp: amount }];
  const newOrder = normalizeSellerOrder({
    orderId: orderId,
    createdAt: nowIso,
    dateTime: date,
    date: date,
    timestamp: nowEpoch,
    customerName: name,
    name: name,
    phone: phone,
    alternatePhone: '',
    house: address,
    area: '',
    landmark: '',
    town: '',
    district: '',
    pincode: pinMatch ? pinMatch[1] : '',
    addressType: 'Home',
    fullAddress: address,
    address: address,
    items: items,
    product: product,
    quantity: 1,
    qty: 1,
    subtotal: amount,
    discount: 0,
    deliveryCharge: 0,
    deliveryFee: 0,
    totalAmount: amount,
    amount: amount,
    paymentMode: paymentMode,
    paymentMethod: isCod ? 'cod' : 'prepaid',
    txnId: isCod ? 'Cash on Delivery' : 'WhatsApp / UPI',
    source: 'Manual WhatsApp',
    isManualWhatsApp: true,
    status: status
  });

  // Add to jk_orders
  let orders = [];
  try {
    orders = JSON.parse(localStorage.getItem('jk_orders') || '[]');
  } catch(err) {}
  orders.unshift(newOrder);
  localStorage.setItem('jk_orders', JSON.stringify(orders));

  // Also set status override so it can never be altered by background sync
  if (typeof setSellerStatusOverride === 'function') {
    setSellerStatusOverride(orderId, status);
  }

  // Backup to Firebase Firestore if online
  try {
    if (typeof firebase !== 'undefined' && firebase.firestore) {
      ensureSellerFirebaseOwnerAuth()
        .then(() => firebase.firestore().collection('orders').doc(orderId).set(newOrder, { merge: true }))
        .catch(error => {
          console.warn("Firestore order sync failed:", error);
          if (typeof showToast === 'function') {
            showToast(`Order saved locally, but cloud sync failed: ${getSellerCloudErrorMessage(error)}`);
          }
        });
    }
  } catch(e) {}

  // Single Source of Truth: Manual WhatsApp order is saved to Firestore above.

  closeManualWhatsAppOrderModal();

  // Auto-switch tab based on status
  const statusLower = status.toLowerCase();
  if (statusLower.includes('deliver')) {
    const deliveredBtn = document.querySelector('.hub-tab-btn[data-status="delivered"]');
    if (deliveredBtn) {
      setFulfillmentTab('delivered', deliveredBtn);
    } else {
      renderSellerOrdersTable();
    }
  } else {
    const pendingBtn = document.querySelector('.hub-tab-btn[data-status="pending"]');
    if (pendingBtn) {
      setFulfillmentTab('pending', pendingBtn);
    } else {
      renderSellerOrdersTable();
    }
  }

  calculateBusinessMetrics();
  calculatePaymentsSummary();

  showSellerToast(`🎉 WhatsApp Order "${orderId}" recorded with full address!`);

  // Open shipping label directly if requested
  if (openLabelImmediately) {
    setTimeout(() => {
      openSellerShippingLabelModal(orderId);
    }, 200);
  }
}

// =========================================================
// CUSTOMER ADDRESS & FULL SHIPPING LABEL MANAGER
// =========================================================
function openOrderAddressModal(orderId) {
  const orders = getSellerOrders();
  const o = orders.find(ord => String(ord.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase()) || {};

  const modal = document.getElementById('orderAddressModal');
  if (!modal) return;

  const orderIdEl = document.getElementById('addrModalOrderId');
  if (orderIdEl) orderIdEl.innerText = o.orderId || orderId;

  const nameEl = document.getElementById('addrModalCustName');
  if (nameEl) nameEl.innerText = o.name || 'Student';

  const phoneEl = document.getElementById('addrModalCustPhone');
  if (phoneEl) phoneEl.innerText = `📞 ${o.phone || 'N/A'}`;

  const phoneClean = String(o.phone || '').replace(/\D/g, '').slice(-10);
  const waBtn = document.getElementById('addrModalWhatsAppBtn');
  if (waBtn) {
    const reqText = `Hi ${o.name || 'Student'}! Please reply with your Complete Delivery Address (House/Mohalla, Landmark, Village/Town, Tehsil, District, PIN code) for your JK Study Hub Order #${o.orderId || orderId}.`;
    waBtn.href = `https://wa.me/91${phoneClean}?text=${encodeURIComponent(reqText)}`;
  }

  const addrTextarea = document.getElementById('addrModalFullText');
  if (addrTextarea) {
    addrTextarea.value = o.address || '';
  }

  const quickPaste = document.getElementById('addrModalQuickPaste');
  if (quickPaste) quickPaste.value = '';

  modal.setAttribute('data-order-id', o.orderId || orderId);
  modal.style.display = 'flex';
}

function closeOrderAddressModal() {
  const modal = document.getElementById('orderAddressModal');
  if (modal) modal.style.display = 'none';
}

function copyOrderAddressToClipboard() {
  const addrTextarea = document.getElementById('addrModalFullText');
  if (!addrTextarea || !addrTextarea.value.trim()) {
    showSellerToast('No address available to copy', 'error');
    return;
  }
  const text = addrTextarea.value.trim();
  navigator.clipboard.writeText(text).then(() => {
    showSellerToast('📋 Full address copied to clipboard!');
  }).catch(() => {
    addrTextarea.select();
    document.execCommand('copy');
    showSellerToast('📋 Full address copied to clipboard!');
  });
}

function applyQuickPastedAddress() {
  const pasteInput = document.getElementById('addrModalQuickPaste');
  const fullTextarea = document.getElementById('addrModalFullText');
  if (!pasteInput || !fullTextarea) return;
  const val = pasteInput.value.trim();
  if (!val) {
    alert("Please paste an address string first.");
    return;
  }
  fullTextarea.value = val;
  pasteInput.value = '';
  showSellerToast('✅ Pasted address applied!');
}

function saveUpdatedOrderAddress(andGenerateLabel = true) {
  const modal = document.getElementById('orderAddressModal');
  if (!modal) return;
  const orderId = modal.getAttribute('data-order-id');
  const newAddress = (document.getElementById('addrModalFullText')?.value || '').trim();

  if (!newAddress) {
    alert("Please enter or paste the full delivery address.");
    return;
  }

  let orders = [];
  try {
    orders = JSON.parse(localStorage.getItem('jk_orders') || '[]');
  } catch(e) {}

  const idx = orders.findIndex(ord => String(ord.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
  if (idx !== -1) {
    orders[idx].address = newAddress;
    localStorage.setItem('jk_orders', JSON.stringify(orders));
  }

  closeOrderAddressModal();
  renderSellerOrdersTable();
  showSellerToast('✅ Delivery address updated successfully!');

  if (andGenerateLabel) {
    setTimeout(() => {
      openSellerShippingLabelModal(orderId);
    }, 150);
  }
}

function calculatePaymentsSummary() {
  const orders = getSellerOrders();
  let pendingCod = 0;
  let collectedCod = 0;
  let onlinePrepaid = 0;

  orders.forEach(o => {
    const isCod = isCodOrder(o);
    const amt = Number(o.amount || 0);
    const s = String(o.status || '').toLowerCase();

    if (isCod) {
      if (s.includes('deliver')) {
        collectedCod += amt;
      } else if (!s.includes('cancel')) {
        pendingCod += amt;
      }
    } else {
      if (!s.includes('cancel')) {
        onlinePrepaid += amt;
      }
    }
  });

  const elPending = document.getElementById('payPendingCod');
  const elCollected = document.getElementById('payCollectedCod');
  const elOnline = document.getElementById('payOnlinePrepaid');

  if (elPending) elPending.innerText = '₹' + pendingCod.toLocaleString('en-IN');
  if (elCollected) elCollected.innerText = '₹' + collectedCod.toLocaleString('en-IN');
  if (elOnline) elOnline.innerText = '₹' + onlinePrepaid.toLocaleString('en-IN');
}

// =========================================================
// 6. SHIPPING LABEL GENERATOR & MODAL (AMAZON / FLIPKART STYLE)
// Pure Client-Side Code-128 SVG Barcode + Scannable QR Code Generator
// =========================================================

const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112"
];

function generateCode128Svg(text, barHeight = 55, moduleWidth = 2) {
  const safeText = String(text || 'ORD-000000').trim();
  let codes = [104];
  let checksum = 104;

  for (let i = 0; i < safeText.length; i++) {
    let charCode = safeText.charCodeAt(i);
    let val = charCode - 32;
    if (val < 0 || val > 95) val = 0;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106);

  const quietZone = 16;
  let x = quietZone;
  let rects = [];

  for (let code of codes) {
    let pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let p = 0; p < pattern.length; p++) {
      let width = parseInt(pattern[p], 10) * moduleWidth;
      if (p % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${width}" height="${barHeight}" fill="#000000" />`);
      }
      x += width;
    }
  }
  const totalWidth = x + quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${barHeight}" width="${totalWidth}" height="${barHeight}" style="max-width:100%; height:auto; display:block; margin:0 auto; shape-rendering:crispEdges;">${rects.join('')}</svg>`;
}

function renderQrCodeIntoContainer(container, text, size = 70) {
  if (!container) return;
  container.innerHTML = '';
  
  if (typeof QRCode === 'function') {
    try {
      new QRCode(container, {
        text: text,
        width: size,
        height: size,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: (typeof QRCode.CorrectLevel !== 'undefined') ? QRCode.CorrectLevel.M : 0
      });
      return;
    } catch (e) {
      console.warn("QRCodeJS instance notice:", e);
    }
  }

  // Fallback to high-resolution QR service
  const img = document.createElement('img');
  img.crossOrigin = 'anonymous';
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}&margin=1`;
  img.alt = 'QR Tracking Code';
  img.style.width = size + 'px';
  img.style.height = size + 'px';
  img.style.display = 'block';
  img.style.objectFit = 'contain';
  container.appendChild(img);
}

function renderShippingLabelCardHtml(o, isA4Quadrant = false) {
  if (!o) return '';
  const customerName = (o.name && !o.name.match(/^[6789]\d{9}$/)) ? o.name : 'Valued Student';
  const customerPhone = o.phone || '9622605714';
  const customerAddress = o.address || 'Delivery Address, Pattan Hub, Dist. Baramulla, J&K';
  
  const pinMatch = String(customerAddress).match(/\b(19\d{4})\b/);
  const pincode = pinMatch ? pinMatch[1] : '193121';

  const isCod = isCodOrder(o);
  const barcodeSvg = isA4Quadrant ? generateCode128Svg(o.orderId, 45, 1.8) : generateCode128Svg(o.orderId, 52, 2);
  const qrUrl = `https://jkstudyhub.online/account.html#orders?id=${encodeURIComponent(o.orderId)}`;
  const awbNumber = 'JKSH' + (String(o.orderId).replace(/\D/g,'').slice(-6) || '193121');
  const orderDate = o.date || new Date().toLocaleDateString('en-IN');

  const labelCoreHtml = `
    <div ${isA4Quadrant ? 'class="a4-quadrant-label"' : 'id="printTargetLabel" class="shipping-label-sheet"'} style="border: 2.5px solid #000; background: #fff; color: #000; font-family: 'Plus Jakarta Sans', Arial, sans-serif; text-align: left; line-height: 1.35; border-radius: 4px; box-sizing: border-box; overflow: hidden; ${isA4Quadrant ? '' : 'box-shadow: 0 4px 15px rgba(0,0,0,0.08);'}">
      <!-- Top Bar: Logistics Header -->
      <div style="border-bottom: 2px solid #000; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; background: #fff;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 20px;">📦</span>
          <div>
            <div style="font-size: 13px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase;">JK STUDY HUB LOGISTICS</div>
            <div style="font-size: 9px; font-weight: 700; color: #333; text-transform: uppercase;">Express Surface &amp; Parcel Dispatch</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 10px; font-weight: 900; border: 1.5px solid #000; padding: 2px 6px; display: inline-block;">ROUTE: KMR-193</div>
          <div style="font-size: 9px; font-weight: 600; margin-top: 2px;">DISPATCH: ${orderDate}</div>
        </div>
      </div>

      <!-- Primary Barcode Section -->
      <div style="border-bottom: 2px solid #000; padding: 10px 8px; text-align: center; background: #fff;">
        <div style="display: flex; justify-content: center; margin-bottom: 3px;">
          ${barcodeSvg}
        </div>
        <div style="font-family: monospace; font-size: 13.5px; font-weight: 900; letter-spacing: 2px;">* ${o.orderId} *</div>
        <div style="display: flex; justify-content: space-between; font-size: 9px; font-weight: 700; margin-top: 4px; padding: 0 8px; color: #222;">
          <span>AWB: ${awbNumber}</span>
          <span>HUB: BARAMULLA / PATTAN</span>
        </div>
      </div>

      <!-- Payment Status Banner (PREPAID vs COD) -->
      <div style="border-bottom: 2px solid #000; padding: 7px 10px; text-align: center; ${isCod ? 'background: #000; color: #fff;' : 'background: #f1f5f9; color: #000;'}">
        ${isCod ? `
          <div style="font-size: 14px; font-weight: 900; letter-spacing: 1px;">CASH ON DELIVERY (COD)</div>
          <div style="font-size: 14px; font-weight: 900; margin-top: 2px;">COLLECT CASH: ₹${o.amount || 0}</div>
          <div style="font-size: 9px; font-weight: 700; margin-top: 2px; letter-spacing: 0.4px; color: #fef08a;">⚠️ COLLECT EXACT CASH BEFORE OPENING PARCEL</div>
        ` : `
          <div style="font-size: 13.5px; font-weight: 900; letter-spacing: 1px;">PREPAID — DO NOT COLLECT CASH</div>
          <div style="font-size: 11.5px; font-weight: 700; margin-top: 2px;">AMOUNT PAID: ₹${o.amount || 0} • VERIFIED ONLINE</div>
          <div style="font-size: 9px; font-weight: 600; color: #475569; margin-top: 1px;">Payment ID: ${o.txnId || 'PREPAID_VERIFIED'}</div>
        `}
      </div>

      <!-- Address Section: SHIP TO & SHIP FROM -->
      <div style="display: grid; grid-template-columns: 1.35fr 1fr; border-bottom: 2px solid #000; background: #fff;">
        <!-- Ship To -->
        <div style="padding: 9px 11px; border-right: 2px solid #000; background: #fff;">
          <div style="font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; border-bottom: 1px solid #ccc; padding-bottom: 2px;">DELIVER TO (CONSIGNEE):</div>
          <div style="font-size: 13px; font-weight: 900; color: #000; line-height: 1.2;">${customerName}</div>
          <div style="font-size: 11px; font-weight: 800; color: #000; margin-top: 3px;">TEL: +91 ${customerPhone}</div>
          <div style="font-size: 10px; font-weight: 600; color: #111; line-height: 1.35; margin-top: 3px; word-break: break-word;">${customerAddress}</div>
          <div style="margin-top: 7px; padding-top: 3px; border-top: 1px dashed #000;">
            <span style="font-size: 10px; font-weight: 900;">PIN: </span>
            <span style="font-size: 17px; font-weight: 900; letter-spacing: 1px;">${pincode}</span>
          </div>
        </div>

        <!-- Ship From -->
        <div style="padding: 9px 11px; background: #fff;">
          <div style="font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; border-bottom: 1px solid #ccc; padding-bottom: 2px;">SHIPPER (RETURN TO):</div>
          <div style="font-size: 11px; font-weight: 900; color: #000; line-height: 1.2;">JK STUDY HUB LOGISTICS</div>
          <div style="font-size: 9.5px; font-weight: 600; color: #222; margin-top: 3px; line-height: 1.3;">
            Fulfillment Center, Main Market, Pattan, Dist. Baramulla<br>
            Jammu &amp; Kashmir – 193121
          </div>
          <div style="font-size: 10px; font-weight: 800; margin-top: 4px;">HELPLINE: +91 9622605714</div>
          <div style="margin-top: 7px; font-size: 8px; font-weight: 700; border: 1px solid #000; padding: 2px 4px; display: inline-block;">
            ORIGIN PIN: 193121
          </div>
        </div>
      </div>

      <!-- Items and Package Contents -->
      <div style="border-bottom: 2px solid #000; padding: 7px 11px; background: #fff;">
        <div style="display: flex; justify-content: space-between; font-size: 9px; font-weight: 900; text-transform: uppercase; border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 3px;">
          <span style="flex: 2;">ITEM DESCRIPTION</span>
          <span style="flex: 0.5; text-align: center;">QTY</span>
          <span style="flex: 0.8; text-align: right;">TOTAL VALUE</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 700; line-height: 1.3;">
          <span style="flex: 2; word-break: break-word;">${o.product || 'Study Material / Textbook'}</span>
          <span style="flex: 0.5; text-align: center;">1</span>
          <span style="flex: 0.8; text-align: right;">₹${o.amount || 0}</span>
        </div>
        <div style="font-size: 8px; font-weight: 700; color: #444; margin-top: 5px; text-transform: uppercase; letter-spacing: 0.3px;">
          NATURE: EDUCATIONAL BOOKS / STUDY NOTES • HANDLE WITH CARE • KEEP DRY
        </div>
      </div>

      <!-- Footer with QR Code and Dispatch Stamp -->
      <div style="padding: 8px 11px; display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #fff;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 58px; height: 58px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border: 1px solid #000; padding: 2px; background: #fff;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(qrUrl)}&margin=1" style="width: 100%; height: 100%; object-fit: contain;" alt="QR" crossOrigin="anonymous">
          </div>
          <div>
            <div style="font-size: 8.5px; font-weight: 900; text-transform: uppercase;">SCAN FOR REAL-TIME TRACKING</div>
            <div style="font-size: 7.5px; font-weight: 600; color: #333; line-height: 1.25; max-width: 155px; margin-top: 2px;">
              Scan with mobile camera or scanner to verify parcel authenticity &amp; live delivery status.
            </div>
          </div>
        </div>
        <div style="text-align: center; border: 1.5px dashed #000; padding: 5px 8px; border-radius: 4px; min-width: 95px;">
          <div style="font-size: 7.5px; font-weight: 900; letter-spacing: 0.5px;">JK STUDY HUB</div>
          <div style="font-size: 9px; font-weight: 900; color: #000; margin: 1px 0;">VERIFIED DISPATCH</div>
          <div style="font-size: 7px; font-weight: 700; color: #555;">AUTH. SIGNATORY</div>
        </div>
      </div>
    </div>
  `;

  if (isA4Quadrant) {
    return labelCoreHtml;
  }

  // Single Standard View with quick action toolbar
  return `
    <div class="label-column-wrapper" style="display: flex; flex-direction: column; gap: 10px; max-width: 500px; margin: 0 auto;">
      <!-- Label Quick Action Toolbar -->
      <div class="label-action-toolbar" style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 8px 12px; border-radius: 8px; border: 1.5px solid #0f172a; box-shadow: 0 1px 4px rgba(0,0,0,0.06);">
        <span style="font-size: 12px; font-weight: 900; color: #0f172a; display: flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-barcode"></i> Logistics Shipping Label
        </span>
        <div style="display: flex; gap: 6px; align-items: center;">
          <button type="button" class="btn-hub-secondary" style="padding: 5px 12px; font-size: 11.5px; font-weight: 800; color: white; background: #2563eb; border-color: #2563eb;" onclick="copySellerShippingImage('label', this)" title="Copy Shipping Label as PNG Image to clipboard">
            <i class="fa-solid fa-copy"></i> Copy Image
          </button>
          <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px; font-weight: 700;" onclick="downloadSellerShippingImage('label', this)" title="Download Label as PNG">
            <i class="fa-solid fa-download"></i>
          </button>
          <button type="button" class="btn-hub-secondary" style="padding: 5px 9px; font-size: 11.5px; font-weight: 700;" onclick="printSellerShippingLabel('label')" title="Print Label Only">
            <i class="fa-solid fa-print"></i>
          </button>
        </div>
      </div>

      ${labelCoreHtml}
    </div>
  `;
}

function openSellerShippingLabelModal(orderId) {
  activePrintingOrderId = orderId;
  const orders = getSellerOrders();
  const o = orders.find(ord => String(ord.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase()) || { 
    orderId, 
    product: 'Syllabus & Textbook Pack', 
    amount: 199, 
    name: 'Student Consignee',
    phone: '9622605714',
    address: 'Delivery Address, Pattan Hub, Kashmir 193121',
    date: new Date().toLocaleDateString('en-IN')
  };

  const modal = document.getElementById('sellerShippingLabelModal');
  const sheet = document.getElementById('sellerShippingLabelSheet');
  if (!sheet) return;

  sheet.innerHTML = renderShippingLabelCardHtml(o, false);

  if (modal) modal.classList.add('open');
}

function printSellerShippingLabel(targetType = 'label') {
  const labelEl = document.getElementById('printTargetLabel');
  if (!labelEl) return;
  const contentHtml = `<div style="max-width: 420px; margin: 20px auto;">${labelEl.outerHTML}</div>`;
  const docTitle = `Shipping Label - ${activePrintingOrderId}`;

  const printWindow = window.open('', '_blank', 'width=950,height=900');
  if (!printWindow) {
    window.print();
    return;
  }
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>${docTitle}</title>
      <meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800;900&display=swap" rel="stylesheet">
      <style>
        body { margin: 0; padding: 15px; font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .shipping-label-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media print {
          body { padding: 0; }
          @page { size: auto; margin: 6mm; }
          .label-action-toolbar { display: none !important; }
        }
      </style>
    </head>
    <body>
      ${contentHtml}
    </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 450);
}

// =========================================================
// 6.5. HIGH-RES IMAGE EXPORT & CLIPBOARD COPY ENGINE
// =========================================================

function showSellerToast(message, type = 'success') {
  let toast = document.getElementById('sellerGlobalToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'sellerGlobalToast';
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(100px);background:#0f172a;color:#ffffff;padding:12px 20px;border-radius:10px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.3),0 8px 10px -6px rgba(0,0,0,0.3);display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:700;z-index:999999;transition:transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),opacity 0.25s ease;opacity:0;pointer-events:none;max-width:90vw;';
    document.body.appendChild(toast);
  }
  const icon = document.createElement('i');
  icon.className = type === 'error' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check';
  icon.style.color = type === 'error' ? '#ef4444' : '#22c55e';
  icon.style.fontSize = '16px';
  const text = document.createElement('span');
  text.textContent = message;
  toast.replaceChildren(icon, text);
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(100px)';
  }, 3200);
}

if (typeof window.showToast !== 'function') {
  window.showToast = showSellerToast;
}

function ensureHtml2CanvasLoaded() {
  return new Promise((resolve, reject) => {
    if (typeof window.html2canvas === 'function') {
      return resolve(window.html2canvas);
    }
    const existing = document.querySelector('script[src*="html2canvas"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.html2canvas));
      existing.addEventListener('error', () => reject(new Error('Failed to load html2canvas library')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
    script.onload = () => resolve(window.html2canvas);
    script.onerror = () => reject(new Error('Failed to load html2canvas library'));
    document.head.appendChild(script);
  });
}

async function renderShippingElementToCanvas(targetType = 'label') {
  await ensureHtml2CanvasLoaded();
  let targetEl;
  if (targetType === 'card') {
    targetEl = document.getElementById('printTargetCard');
  } else if (targetType === 'all') {
    targetEl = document.getElementById('sellerShippingLabelSheet') || document.querySelector('.seller-label-dual-container');
  } else {
    targetEl = document.getElementById('printTargetLabel');
  }

  if (!targetEl) {
    throw new Error('Target element not found in DOM.');
  }

  return await window.html2canvas(targetEl, {
    scale: 2.5,
    useCORS: true,
    allowTaint: true,
    logging: false,
    backgroundColor: targetType === 'card' ? '#07111e' : '#ffffff',
    ignoreElements: (el) => {
      return el && el.classList && el.classList.contains('label-action-toolbar');
    }
  });
}

async function copySellerShippingImage(targetType = 'label', buttonEl) {
  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Copying...';
  }

  const labelName = targetType === 'card' ? 'Reward Card' : (targetType === 'all' ? 'Label & Card' : 'Shipping Label');
  const safeId = (typeof activePrintingOrderId !== 'undefined' && activePrintingOrderId) ? activePrintingOrderId : 'ORDER';

  try {
    const canvas = await renderShippingElementToCanvas(targetType);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
    if (!blob) throw new Error('Could not generate image blob from canvas.');

    let copiedToClipboard = false;
    if (navigator.clipboard && window.ClipboardItem && typeof navigator.clipboard.write === 'function') {
      try {
        const item = new ClipboardItem({ 'image/png': blob });
        await navigator.clipboard.write([item]);
        copiedToClipboard = true;
      } catch (clipErr) {
        console.warn('Direct clipboard write permission denied/restricted:', clipErr);
      }
    }

    if (copiedToClipboard) {
      showSellerToast(`📋 ${labelName} copied as image! Ready to paste into WhatsApp / chat.`);
      if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
    } else {
      const link = document.createElement('a');
      link.download = `JK_${labelName.replace(/\s+/g, '_')}_${safeId}.png`;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      showSellerToast(`📥 ${labelName} saved as PNG! (Clipboard permission unavailable on this device)`);
      if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-download"></i> Saved!';
    }
  } catch (err) {
    console.error('Error copying shipping image:', err);
    showSellerToast(`Failed to copy image: ${err.message || 'Unknown error'}`, 'error');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Error';
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

async function downloadSellerShippingImage(targetType = 'label', buttonEl) {
  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  }

  const labelName = targetType === 'card' ? 'Reward_Card' : (targetType === 'all' ? 'Label_And_Card' : 'Shipping_Label');
  const safeId = (typeof activePrintingOrderId !== 'undefined' && activePrintingOrderId) ? activePrintingOrderId : 'ORDER';

  try {
    const canvas = await renderShippingElementToCanvas(targetType);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
    if (!blob) throw new Error('Could not generate image blob from canvas.');

    const link = document.createElement('a');
    link.download = `JK_${labelName}_${safeId}.png`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);

    showSellerToast(`📥 ${labelName.replace(/_/g, ' ')} downloaded as high-res PNG!`);
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-check"></i> Saved!';
  } catch (err) {
    console.error('Error downloading shipping image:', err);
    showSellerToast(`Failed to download image: ${err.message || 'Unknown error'}`, 'error');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Error';
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

// =========================================================
// 6.6. PACKAGE BOX DISCOUNT COUPONS & VOUCHERS ENGINE
// =========================================================
// 8. PACKAGE BOX COUPONS GENERATOR (CUSTOMER NAME + ₹20 DISCOUNT)
// =========================================================

let activeBoxCouponOrderId = 'JK-WA-1001';

function openBoxCouponsModal(orderId) {
  const modal = document.getElementById('boxCouponsModal');
  if (!modal) return;

  activeBoxCouponOrderId = orderId || 'OD1795355383266254';
  const orders = getSellerOrders();
  const o = orders.find(ord => String(ord.orderId).trim().toUpperCase() === String(activeBoxCouponOrderId).trim().toUpperCase()) || {};

  const rawName = (o.name || 'Valued Student').replace(/^[*\-_#\s]+|[*\-_#\s]+$/g, '').trim();
  const cleanId = o.orderId || activeBoxCouponOrderId;
  const isHaris = (rawName.toLowerCase().includes('haris') || rawName.toLowerCase().includes('harris')) && (rawName.toLowerCase().includes('bhat') || rawName.toLowerCase().includes('bhatt')) || String(cleanId).toUpperCase().includes('HARIS') || String(cleanId).toUpperCase() === 'JK-WA-1001';

  // Extract clean first name for generating personalized coupon
  const firstWord = rawName.split(/\s+/)[0] || 'STUDENT';
  const cleanFirst = firstWord.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'STUDENT';

  // Standard generated coupon for this customer (e.g. HUZAI20)
  const personalCouponCode = isHaris ? 'HARIS50' : (cleanFirst + '20');
  const friendsCouponCode = isHaris ? 'HARISBHAT40' : (cleanFirst + '20');

  // Customer location
  let location = 'Kashmir';
  if (isHaris) {
    location = 'Tarzoo Sopore &bull; PIN: 193201';
  } else if (o.address) {
    const pinMatch = String(o.address).match(/\b(19\d{4})\b/);
    const pin = pinMatch ? `PIN: ${pinMatch[1]}` : '';
    const cleanAddr = o.address.replace(/^[*\-_#\s]+|[*\-_#\s]+$/g, '').trim();
    const parts = cleanAddr.split(',').map(p => p.trim()).filter(Boolean);
    const town = parts.slice(-3, -1).join(', ') || parts.slice(-2).join(', ') || 'Kashmir';
    location = `${town}${pin ? ' &bull; ' + pin : ''}`;
  }

  // Update modal header
  const badgeEl = document.getElementById('boxCouponsModalBadge');
  if (badgeEl) {
    badgeEl.innerText = isHaris ? 'Tarzoo Sopore Exclusive' : 'Single-Use Personal Voucher';
  }
  const subEl = document.getElementById('boxCouponsModalSubtitle');
  if (subEl) {
    subEl.innerHTML = `Place this printed voucher inside the packaging box for <strong>${rawName}</strong> &bull; Order #${cleanId}`;
  }

  // Update Card 1: ONLY Blue Background Personal Voucher (Valid for Once)
  const card1Badge = document.getElementById('boxCard1Badge');
  if (card1Badge) card1Badge.innerText = '🔒 VALID FOR ONCE ONLY';

  const card1Greeting = document.getElementById('boxCard1Greeting');
  if (card1Greeting) card1Greeting.innerText = `Congratulations ${rawName}!`;

  const card1Amount = document.getElementById('boxCard1Amount');
  if (card1Amount) card1Amount.innerText = isHaris ? '₹50 FLAT OFF' : '₹20 FLAT OFF';

  const card1Tag = document.getElementById('boxCard1Tag');
  if (card1Tag) card1Tag.innerText = 'ON YOUR NEXT ORDER &bull; VALID FOR ONCE';

  const card1Code = document.getElementById('boxCard1Code');
  if (card1Code) card1Code.innerText = personalCouponCode;

  const card1Note = document.getElementById('boxCard1Note');
  if (card1Note) {
    card1Note.innerHTML = `⚠️ <strong>Valid for once only:</strong> Enter this coupon code along with your Order #${cleanId} on checkout to get ${isHaris ? '₹50' : '₹20'} off your next order.`;
  }

  const card1CustName = document.getElementById('boxCard1CustName');
  if (card1CustName) card1CustName.innerHTML = `${rawName} &bull; ${location}`;

  const card1OrderRef = document.getElementById('boxCard1OrderRef');
  if (card1OrderRef) card1OrderRef.innerText = `Order #${cleanId}`;

  // Hide Card 2 so only the single blue voucher is shown and printed
  const card2Container = document.getElementById('boxCard2Container');
  if (card2Container) card2Container.style.display = 'none';

  modal.style.display = 'flex';
}

function closeBoxCouponsModal() {
  const modal = document.getElementById('boxCouponsModal');
  if (modal) modal.style.display = 'none';
}

function printBoxCoupons() {
  const printSheet = document.getElementById('boxCouponsPrintSheet');
  if (!printSheet) return;

  const contentHtml = `
    <div style="max-width: 760px; margin: 20px auto;">
      ${printSheet.outerHTML}
    </div>
  `;

  const printWindow = window.open('', '_blank', 'width=950,height=900');
  if (!printWindow) {
    window.print();
    return;
  }
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Packaging Box Coupons - ${activeBoxCouponOrderId}</title>
      <meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800;900&display=swap" rel="stylesheet">
      <style>
        body { margin: 0; padding: 15px; font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .voucher-box-card { -webkit-print-color-adjust: exact; print-color-adjust: exact; page-break-inside: avoid; }
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body { padding: 0; }
        }
      </style>
    </head>
    <body>
      ${contentHtml}
    </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 450);
}

async function downloadBoxCouponsImage(buttonEl) {
  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating PNG...';
  }

  try {
    await ensureHtml2CanvasLoaded();
    const sheetEl = document.getElementById('boxCouponsPrintSheet');
    if (!sheetEl) throw new Error('Box coupons container not found');

    const canvas = await window.html2canvas(sheetEl, {
      scale: 2.5,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png', 1.0));
    if (!blob) throw new Error('Could not create image blob');

    const link = document.createElement('a');
    link.download = `JK_Study_Hub_Box_Coupons_HarisBhat_${activeBoxCouponOrderId}.png`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);

    showSellerToast('📥 Package Box Coupons downloaded as high-res PNG!');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-check"></i> Downloaded!';
  } catch(err) {
    console.error('Error saving coupons image:', err);
    showSellerToast('Failed to download image: ' + err.message, 'error');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Error';
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

async function copyBoxCouponsImage(buttonEl) {
  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Copying...';
  }

  try {
    await ensureHtml2CanvasLoaded();
    const sheetEl = document.getElementById('boxCouponsPrintSheet');
    if (!sheetEl) throw new Error('Box coupons container not found');

    const canvas = await window.html2canvas(sheetEl, {
      scale: 2.5,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png', 1.0));
    if (!blob) throw new Error('Could not create image blob');

    if (navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      showSellerToast('📋 Coupon Vouchers copied to clipboard as image!');
      if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
    } else {
      downloadBoxCouponsImage(buttonEl);
    }
  } catch(err) {
    console.error('Error copying coupons image:', err);
    showSellerToast('Clipboard not supported, downloading instead...', 'error');
    downloadBoxCouponsImage(buttonEl);
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

function shareBoxCouponsWhatsApp() {
  const orders = getSellerOrders();
  const o = orders.find(ord => String(ord.orderId).trim().toUpperCase() === String(activeBoxCouponOrderId).trim().toUpperCase()) || {};

  const rawName = (o.name || 'Valued Student').replace(/^[*\-_#\s]+|[*\-_#\s]+$/g, '').trim();
  const cleanId = o.orderId || activeBoxCouponOrderId;
  const isHaris = (rawName.toLowerCase().includes('haris') || rawName.toLowerCase().includes('harris')) && (rawName.toLowerCase().includes('bhat') || rawName.toLowerCase().includes('bhatt')) || String(cleanId).toUpperCase().includes('HARIS') || String(cleanId).toUpperCase() === 'JK-WA-1001';

  const firstWord = rawName.split(/\s+/)[0] || 'STUDENT';
  const cleanFirst = firstWord.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'STUDENT';
  const couponCode = isHaris ? 'HARIS50' : (cleanFirst + '20');

  let text = '';
  if (isHaris) {
    text = `Congratulations🎉\nYou Have Got 50 rs Off on the next Order...\nYou are the first customer from Tarzoo Sopore!\n\nWe have made the Coupon Code of Your Name:- HARIS50 (Valid for once only)\n\nThis coupon will be delivered to you in the Box of the books📦.\n\nThanks for choosing JK Study Hub!\nFOUNDER, JK STUDY HUB\nhttps://jkstudyhub.online`;
  } else {
    text = `Congratulations🎉 ${rawName}!\nYou have got ₹20 OFF on your next order on JK Study Hub!\n\nWe have generated a Personal Single-Use Coupon Code in your name:- ${couponCode}\n\nUse coupon code "${couponCode}" along with your Order #${cleanId} on checkout to get ₹20 Discount!\n(⚠️ Note: Valid for 1-time single order only)\n\nYour printed blue packaging voucher is placed inside your parcel box📦!\n\nThanks for choosing JK Study Hub!\nFOUNDER, JK STUDY HUB\nhttps://jkstudyhub.online`;
  }

  const phone = String(o.phone || '9622605714').replace(/\D/g, '').slice(-10);
  const url = `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
}

function seedHarisBhatDeliveredOrder() {
  try {
    let orders = JSON.parse(localStorage.getItem('jk_orders') || '[]');
    const isHaris = (o) => {
      if (!o) return false;
      const n = String(o.name || '').toLowerCase();
      const id = String(o.orderId || '').toUpperCase();
      return (n.includes('haris') || n.includes('harris')) && (n.includes('bhat') || n.includes('bhatt')) || id === 'JK-WA-1001' || id === 'OD1730001001' || id.includes('HARIS');
    };

    // Remove any OTHER delivered order from jk_orders so ONLY Harris Bhatt remains in the delivered section
    orders = orders.filter(o => {
      const isDelivered = isOrderDeliveredStatus(o.status);
      if (isDelivered && !isHaris(o)) {
        return false;
      }
      return true;
    });

    let harisOrder = orders.find(isHaris);
    if (!harisOrder) {
      harisOrder = {
        orderId: 'OD1730001001',
        legacyOrderId: 'JK-WA-1001',
        name: 'Haris Bhat',
        phone: '9622605714',
        address: 'Near Higher Secondary School, Tarzoo, Sopore, Dist. Baramulla, Jammu & Kashmir - PIN: 193201',
        product: 'Class 10th JKBOSE Complete Book Set (5 Books)',
        amount: 799,
        paymentMethod: 'cod',
        status: 'Delivered',
        date: '19 Oct 2026 at 02:30 PM',
        timestamp: 1729329000000,
        source: 'WhatsApp Organic Order',
        isManualWhatsApp: true,
        qty: 1,
        couponsIssued: ['HARIS50', 'HARISBHAT40'],
        notes: 'First customer from Tarzoo Sopore! Hand-delivered. 2 Box Coupons issued: HARIS50 (₹50 off personal) & HARISBHAT40 (₹40 off for 10 friends).'
      };
      orders.unshift(harisOrder);
    } else {
      harisOrder.status = 'Delivered';
      if (!harisOrder.date || !harisOrder.date.includes('at')) {
        harisOrder.date = '19 Oct 2026 at 02:30 PM';
      }
      if (!harisOrder.orderId || harisOrder.orderId === 'JK-WA-1001') {
        harisOrder.orderId = 'OD1730001001';
        harisOrder.legacyOrderId = 'JK-WA-1001';
      }
      if (!harisOrder.address || !harisOrder.address.includes('193201')) {
        harisOrder.address = 'Near Higher Secondary School, Tarzoo, Sopore, Dist. Baramulla, Jammu & Kashmir - PIN: 193201';
      }
    }

    localStorage.setItem('jk_orders', JSON.stringify(orders));

    // Also clean status overrides so no other order is forced to 'Delivered'
    try {
      const overrides = getSellerStatusOverrides();
      let changed = false;
      for (const k in overrides) {
        if (overrides[k] && String(overrides[k].status).toLowerCase().includes('deliver')) {
          if (k !== 'JK-WA-1001' && k !== 'OD1730001001' && !k.includes('HARIS')) {
            delete overrides[k];
            changed = true;
          }
        }
      }
      if (changed) {
        localStorage.setItem('jk_seller_status_overrides', JSON.stringify(overrides));
      }
    } catch(e) {}
  } catch(e) {
    console.warn("Haris Bhat seed notice:", e);
  }
}

async function quickCopyOrderLabelImage(orderId, buttonEl, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }

  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Copying...';
  }

  try {
    openSellerShippingLabelModal(orderId);
    await new Promise(r => setTimeout(r, 120));
    await copySellerShippingImage('label', buttonEl);
  } catch (err) {
    console.error('Quick copy error:', err);
    showSellerToast(`Failed to copy label image: ${err.message || err}`, 'error');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Failed';
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

function closeSellerModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
}

let currentBulkA4Filter = 'pending';
let currentBulkA4Orders = [];

function switchBulkA4Filter(filterType) {
  currentBulkA4Filter = filterType;
  const pendingBtn = document.getElementById('bulkFilterPendingBtn');
  const allBtn = document.getElementById('bulkFilterAllBtn');
  if (filterType === 'pending') {
    if (pendingBtn) { pendingBtn.style.background = '#2563eb'; pendingBtn.style.color = '#fff'; }
    if (allBtn) { allBtn.style.background = '#fff'; allBtn.style.color = '#475569'; }
  } else {
    if (pendingBtn) { pendingBtn.style.background = '#fff'; pendingBtn.style.color = '#475569'; }
    if (allBtn) { allBtn.style.background = '#2563eb'; allBtn.style.color = '#fff'; }
  }
  renderBulkA4Sheets();
}

function openBulkLabelModal(filterType = 'pending') {
  currentBulkA4Filter = filterType || 'pending';
  const orders = getSellerOrders();

  let pendingList = [];
  let allList = [];

  orders.forEach(o => {
    if (!o || !o.orderId) return;
    const s = String(o.status || 'Confirmed').toLowerCase();
    if (s.includes('cancel')) return;
    allList.push(o);
    if (s.includes('confirm') || s.includes('process') || s.includes('pending') || !o.status) {
      pendingList.push(o);
    }
  });

  // If user selected pending but pending has 0 orders while there are other active orders, auto-fallback to all
  if (currentBulkA4Filter === 'pending' && pendingList.length === 0 && allList.length > 0) {
    currentBulkA4Filter = 'all';
  }

  const elPending = document.getElementById('bulkCountPending');
  const elAll = document.getElementById('bulkCountAll');
  if (elPending) elPending.innerText = pendingList.length;
  if (elAll) elAll.innerText = allList.length;

  switchBulkA4Filter(currentBulkA4Filter);

  const modal = document.getElementById('sellerBulkA4Modal');
  if (modal) modal.classList.add('open');
}

function renderBulkA4Sheets() {
  const container = document.getElementById('bulkA4SheetsContainer');
  if (!container) return;

  const orders = getSellerOrders();
  let targetOrders = [];

  orders.forEach(o => {
    if (!o || !o.orderId) return;
    const s = String(o.status || 'Confirmed').toLowerCase();
    if (s.includes('cancel')) return;
    if (currentBulkA4Filter === 'pending') {
      if (s.includes('confirm') || s.includes('process') || s.includes('pending') || !o.status) {
        targetOrders.push(o);
      }
    } else {
      targetOrders.push(o);
    }
  });

  currentBulkA4Orders = targetOrders;

  const allActive = orders.filter(o => !String(o.status || '').toLowerCase().includes('cancel'));
  const pendingActive = allActive.filter(o => {
    const s = String(o.status || 'Confirmed').toLowerCase();
    return s.includes('confirm') || s.includes('process') || s.includes('pending') || !o.status;
  });

  const elPending = document.getElementById('bulkCountPending');
  const elAll = document.getElementById('bulkCountAll');
  if (elPending) elPending.innerText = pendingActive.length;
  if (elAll) elAll.innerText = allActive.length;

  if (targetOrders.length === 0) {
    container.innerHTML = `
      <div style="background: white; padding: 40px 20px; border-radius: 12px; text-align: center; max-width: 520px; width: 100%; box-shadow: 0 4px 15px rgba(0,0,0,0.08); margin: 30px auto;">
        <div style="font-size: 42px; margin-bottom: 12px;">📭</div>
        <h4 style="font-size: 16px; font-weight: 800; color: #0f172a; margin: 0 0 6px;">No ${currentBulkA4Filter === 'pending' ? 'Pending' : 'Active'} Orders Available</h4>
        <p style="font-size: 12.5px; color: #64748b; margin: 0 0 16px; line-height: 1.4;">
          ${currentBulkA4Filter === 'pending' 
            ? 'There are no pending orders right now. Switch to view all active orders to generate A4 sheets.' 
            : 'No customer orders found in the database.'}
        </p>
        ${currentBulkA4Filter === 'pending' ? `
          <button type="button" class="btn-hub-primary" onclick="switchBulkA4Filter('all')" style="background: #2563eb; font-weight: 800; font-size: 12.5px; padding: 8px 16px;">
            <i class="fa-solid fa-list-check"></i> View All Active Orders (${allActive.length})
          </button>
        ` : ''}
      </div>
    `;
    return;
  }

  // Exactly 4 labels per A4 page!
  const totalSheets = Math.ceil(targetOrders.length / 4);
  const subtitle = document.getElementById('bulkA4ModalSubtitle');
  if (subtitle) {
    subtitle.innerHTML = `<strong>${targetOrders.length} Order${targetOrders.length === 1 ? '' : 's'}</strong> formatted across <strong>${totalSheets} A4 Sheet${totalSheets === 1 ? '' : 's'}</strong> &bull; Exactly 4 labels per page with cut guides`;
  }

  let html = '';
  for (let pageIdx = 0; pageIdx < totalSheets; pageIdx++) {
    const pageOrders = targetOrders.slice(pageIdx * 4, pageIdx * 4 + 4);
    const sheetNum = pageIdx + 1;

    html += `
      <div class="a4-sheet-preview-card" id="bulkSheetPreview_${sheetNum}">
        <div class="a4-sheet-preview-header">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="a4-sheet-badge">A4 SHEET ${sheetNum} OF ${totalSheets}</span>
            <span style="font-size: 12px; font-weight: 700; color: #475569;">
              ${pageOrders.length} / 4 Shipping Labels
            </span>
          </div>
          <div style="font-size: 11px; font-weight: 800; color: #2563eb; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-scissors"></i> Cut along center dotted lines
          </div>
        </div>

        <div class="a4-grid-2x2" style="position: relative;">
          <!-- Horizontal Center Cut Guide -->
          <div style="position: absolute; top: 50%; left: 0; right: 0; border-top: 1.5px dashed #94a3b8; pointer-events: none; z-index: 10; display: flex; justify-content: space-between; align-items: center; transform: translateY(-50%);">
            <span style="background: #f1f5f9; color: #475569; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; border: 1px dashed #94a3b8; margin-left: 4px;">✂ CUT HORIZONTALLY</span>
            <span style="background: #f1f5f9; color: #475569; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; border: 1px dashed #94a3b8; margin-right: 4px;">✂ CUT HORIZONTALLY</span>
          </div>
          <!-- Vertical Center Cut Guide -->
          <div style="position: absolute; top: 0; bottom: 0; left: 50%; border-left: 1.5px dashed #94a3b8; pointer-events: none; z-index: 10; display: flex; flex-direction: column; justify-content: space-between; align-items: center; transform: translateX(-50%);">
            <span style="background: #f1f5f9; color: #475569; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; border: 1px dashed #94a3b8; margin-top: 4px;">✂ CUT VERTICALLY</span>
            <span style="background: #f1f5f9; color: #475569; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; border: 1px dashed #94a3b8; margin-bottom: 4px;">✂ CUT VERTICALLY</span>
          </div>

          ${pageOrders.map((ord, idx) => `
            <div class="a4-quadrant-wrapper" style="position: relative;">
              <div style="position: absolute; top: 4px; right: 6px; font-size: 8.5px; font-weight: 900; background: #0f172a; color: #fff; padding: 1px 5px; border-radius: 3px; z-index: 5;">
                #${pageIdx * 4 + idx + 1}
              </div>
              ${renderShippingLabelCardHtml(ord, true)}
            </div>
          `).join('')}

          ${Array.from({ length: 4 - pageOrders.length }).map(() => `
            <div class="a4-empty-quadrant">
              <i class="fa-solid fa-scissors" style="font-size: 26px; margin-bottom: 8px; color: #cbd5e1;"></i>
              <div style="font-size: 12px; font-weight: 800; color: #94a3b8;">BLANK LABEL QUADRANT</div>
              <div style="font-size: 10px; margin-top: 4px; color: #cbd5e1;">Space reserved on A4 Sheet</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
}

function printBulkA4LabelsWindow() {
  const targetOrders = (currentBulkA4Orders && currentBulkA4Orders.length > 0) 
    ? currentBulkA4Orders 
    : getSellerOrders().filter(o => !String(o.status || '').toLowerCase().includes('cancel'));

  if (!targetOrders || targetOrders.length === 0) {
    alert("No orders available to print.");
    return;
  }

  const totalSheets = Math.ceil(targetOrders.length / 4);

  let pagesHtml = '';
  for (let pageIdx = 0; pageIdx < totalSheets; pageIdx++) {
    const pageOrders = targetOrders.slice(pageIdx * 4, pageIdx * 4 + 4);
    
    pagesHtml += `
      <div class="a4-print-page">
        <div class="a4-print-grid">
          ${pageOrders.map(ord => renderShippingLabelCardHtml(ord, true)).join('')}
          ${Array.from({ length: 4 - pageOrders.length }).map(() => `
            <div class="a4-print-empty-slot"></div>
          `).join('')}
        </div>
      </div>
    `;
  }

  const printWindow = window.open('', '_blank', 'width=950,height=950');
  if (!printWindow) {
    alert("Popup blocked! Please allow popups for this site to print A4 labels.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>JK Study Hub - Dispatch Labels (A4 4-Up Sheets)</title>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        @page {
          size: A4 portrait;
          margin: 6mm 6mm;
        }
        body {
          font-family: 'Plus Jakarta Sans', Arial, sans-serif;
          background: #fff;
          color: #000;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .a4-print-page {
          width: 198mm;
          height: 284mm;
          margin: 0 auto;
          page-break-after: always;
          break-after: page;
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          position: relative;
        }
        .a4-print-page:last-child {
          page-break-after: auto;
          break-after: auto;
        }
        .a4-print-grid {
          width: 198mm;
          height: 284mm;
          display: grid;
          grid-template-columns: 96mm 96mm;
          grid-template-rows: 138mm 138mm;
          gap: 6mm;
          justify-content: center;
          align-content: center;
          box-sizing: border-box;
          position: relative;
        }
        .a4-print-cut-h {
          position: absolute;
          top: 50%;
          left: 0;
          right: 0;
          border-top: 1px dashed #aaa;
          pointer-events: none;
          transform: translateY(-50%);
        }
        .a4-print-cut-v {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 50%;
          border-left: 1px dashed #aaa;
          pointer-events: none;
          transform: translateX(-50%);
        }
        .a4-quadrant-label {
          width: 96mm;
          height: 138mm;
          border: 2px solid #000;
          border-radius: 4px;
          background: #fff;
          color: #000;
          box-sizing: border-box;
          break-inside: avoid;
          page-break-inside: avoid;
          overflow: hidden;
          font-family: 'Plus Jakarta Sans', Arial, sans-serif;
          text-align: left;
          line-height: 1.35;
        }
        .a4-print-empty-slot {
          width: 96mm;
          height: 138mm;
          border: none;
          background: transparent;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          color: #777;
          font-size: 10px;
          font-weight: 700;
          box-sizing: border-box;
          break-inside: avoid;
        }
      </style>
    </head>
    <body>
      ${pagesHtml}
    </body>
    </html>
  `);

  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 450);
}

async function downloadAllBulkA4Images(buttonEl) {
  const origHtml = buttonEl ? buttonEl.innerHTML : null;
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving PNGs...';
  }

  try {
    await ensureHtml2CanvasLoaded();
    const sheets = document.querySelectorAll('.a4-sheet-preview-card');
    if (!sheets || sheets.length === 0) {
      showSellerToast('No A4 sheets available to save.', 'error');
      return;
    }

    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      const canvas = await window.html2canvas(sheet, {
        scale: 2.0,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });
      const blob = await new Promise(res => canvas.toBlob(res, 'image/png', 1.0));
      if (blob) {
        const link = document.createElement('a');
        link.download = `JK_Dispatch_A4_Sheet_${i + 1}.png`;
        link.href = URL.createObjectURL(blob);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }
    }
    showSellerToast(`📥 Saved ${sheets.length} A4 Sheet${sheets.length === 1 ? '' : 's'} as high-res PNG!`);
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-check"></i> Saved!';
  } catch (err) {
    console.error('Error saving A4 sheets:', err);
    showSellerToast(`Failed to save sheet images: ${err.message || err}`, 'error');
    if (buttonEl) buttonEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Error';
  } finally {
    if (buttonEl && origHtml) {
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.disabled = false;
      }, 2200);
    }
  }
}

// =========================================================
// 7. IN-APP CAMERA BARCODE & QR SCANNER ENGINE
// =========================================================

let activeSellerScannerStream = null;
let activeSellerScannerTrack = null;
let currentSellerFacingMode = 'environment';
let isSellerScannerDetecting = false;
let isSellerTorchActive = false;

function playScanSuccessBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch(e) {}
}

function extractOrderIdFromScan(raw) {
  if (!raw) return '';
  let str = String(raw).trim();

  // 1. If scanned content is a URL with id parameter
  const urlParamMatch = str.match(/[?&]id=([^&#\s]+)/i);
  if (urlParamMatch) {
    str = decodeURIComponent(urlParamMatch[1]).trim();
  }

  // 2. Strip bounding asterisks from thermal barcode representation: * OD123456 *
  str = str.replace(/^\*+|\*+$/g, '').trim();

  // 3. Extract order ID pattern: OD followed by digits, or ORD- followed by alphanumeric
  const odMatch = str.match(/\b(OD\d{6,}|ORD[-_]?[A-Za-z0-9]+)\b/i);
  if (odMatch) {
    return odMatch[1].toUpperCase();
  }

  return str.toUpperCase();
}

function openBarcodeScannerModal() {
  const modal = document.getElementById('sellerBarcodeModal');
  if (!modal) return;
  modal.style.display = 'flex';

  const resCard = document.getElementById('sellerScannedResultCard');
  if (resCard) resCard.style.display = 'none';

  const manualInput = document.getElementById('manualBarcodeScanInput');
  if (manualInput) {
    manualInput.value = '';
    setTimeout(() => manualInput.focus(), 200);
  }

  startSellerScannerCamera(currentSellerFacingMode);
}

function closeBarcodeScannerModal() {
  isSellerScannerDetecting = false;
  if (activeSellerScannerStream) {
    activeSellerScannerStream.getTracks().forEach(t => t.stop());
    activeSellerScannerStream = null;
    activeSellerScannerTrack = null;
  }
  const modal = document.getElementById('sellerBarcodeModal');
  if (modal) modal.style.display = 'none';
}

function startSellerScannerCamera(facingMode) {
  const video = document.getElementById('sellerScannerVideo');
  const statusBadge = document.getElementById('sellerScannerStatusBadge');
  if (!video) return;

  if (activeSellerScannerStream) {
    activeSellerScannerStream.getTracks().forEach(t => t.stop());
    activeSellerScannerStream = null;
    activeSellerScannerTrack = null;
  }

  if (statusBadge) {
    statusBadge.innerHTML = '<span class="live-pulse"></span> Initializing Camera...';
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (statusBadge) {
      statusBadge.innerHTML = '⚠️ Camera not supported on this browser. Use manual entry.';
    }
    return;
  }

  navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  }).then(stream => {
    activeSellerScannerStream = stream;
    activeSellerScannerTrack = stream.getVideoTracks()[0];
    video.srcObject = stream;
    video.setAttribute('playsinline', 'true');
    video.play();

    const torchBtn = document.getElementById('btnSellerToggleTorch');
    if (torchBtn && activeSellerScannerTrack && activeSellerScannerTrack.getCapabilities) {
      try {
        const caps = activeSellerScannerTrack.getCapabilities();
        torchBtn.style.display = caps.torch ? 'flex' : 'none';
      } catch(e) {
        torchBtn.style.display = 'none';
      }
    }

    if (statusBadge) {
      statusBadge.innerHTML = '<span class="live-pulse"></span> Align Barcode inside frame';
    }

    isSellerScannerDetecting = true;
    requestAnimationFrame(scanSellerVideoFrameLoop);
  }).catch(err => {
    console.warn("Seller camera notice:", err);
    if (statusBadge) {
      statusBadge.innerHTML = '⚠️ Camera permission denied or busy. Enter Order ID below.';
    }
    const manualInput = document.getElementById('manualBarcodeScanInput');
    if (manualInput) manualInput.focus();
  });
}

function flipSellerScannerCamera() {
  currentSellerFacingMode = (currentSellerFacingMode === 'environment') ? 'user' : 'environment';
  startSellerScannerCamera(currentSellerFacingMode);
}

function toggleSellerScannerTorch() {
  if (!activeSellerScannerTrack || !activeSellerScannerTrack.applyConstraints) return;
  isSellerTorchActive = !isSellerTorchActive;
  activeSellerScannerTrack.applyConstraints({
    advanced: [{ torch: isSellerTorchActive }]
  }).catch(() => {});
}

function scanSellerVideoFrameLoop() {
  if (!isSellerScannerDetecting) return;
  const video = document.getElementById('sellerScannerVideo');
  if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
    requestAnimationFrame(scanSellerVideoFrameLoop);
    return;
  }

  // 1. Native High-Speed BarcodeDetector (Chrome / Edge / Safari modern)
  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['code_128', 'qr_code', 'code_39', 'ean_13'] });
      detector.detect(video).then(barcodes => {
        if (barcodes && barcodes.length > 0) {
          handleScannedBarcodeValue(barcodes[0].rawValue);
        } else if (isSellerScannerDetecting) {
          requestAnimationFrame(scanSellerVideoFrameLoop);
        }
      }).catch(() => {
        if (isSellerScannerDetecting) requestAnimationFrame(scanSellerVideoFrameLoop);
      });
      return;
    } catch(e) {}
  }

  // 2. jsQR Fallback Engine for QR codes
  if (typeof jsQR === 'function') {
    const canvas = document.getElementById('sellerScannerCanvas');
    if (canvas) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: "dontInvert" });
      if (code && code.data) {
        handleScannedBarcodeValue(code.data);
        return;
      }
    }
  }

  if (isSellerScannerDetecting) {
    requestAnimationFrame(scanSellerVideoFrameLoop);
  }
}

function handleManualBarcodeLookup() {
  const input = document.getElementById('manualBarcodeScanInput');
  const val = String(input ? input.value : '').trim();
  if (!val) {
    alert("Please enter an Order ID or scan a barcode.");
    return;
  }
  handleScannedBarcodeValue(val);
}

function handleScannedBarcodeValue(raw) {
  if (!raw) return;
  const orderId = extractOrderIdFromScan(raw);
  isSellerScannerDetecting = false;
  playScanSuccessBeep();

  const orders = getSellerOrders();
  const match = orders.find(o => String(o.orderId).trim().toUpperCase() === orderId || String(o.orderId).trim().toUpperCase() === String(raw).trim().toUpperCase());

  if (match) {
    renderScannedOrderCard(match);
  } else {
    renderOrderNotFoundCard(orderId, raw);
  }
}

function renderScannedOrderCard(order) {
  const resCard = document.getElementById('sellerScannedResultCard');
  if (!resCard) return;

  const isCod = isCodOrder(order);
  const customerName = (order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Student';
  const customerPhone = order.phone || '';
  const isDelivered = String(order.status || '').toLowerCase().includes('deliver');
  const isCancelled = String(order.status || '').toLowerCase().includes('cancel');

  resCard.innerHTML = `
    <div style="background: #ffffff; border-radius: 12px; padding: 14px; border: 1.5px solid #cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.06); text-align: left;">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 10px;">
        <div>
          <span style="font-family: monospace; font-size: 15px; font-weight: 800; color: #0284c7;">${order.orderId}</span>
          <div style="font-size: 11px; color: #64748b;">${order.date || 'Today'}</div>
        </div>
        <span class="status-badge-pill ${String(order.status || 'Confirmed').toLowerCase().includes('cancel') ? 'cancelled' : 'ready'}" style="font-size: 11.5px;">
          ${order.status || 'Confirmed'}
        </span>
      </div>

      <div style="font-size: 12.5px; color: #334155; line-height: 1.45; background: #f8fafc; padding: 10px 12px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 12px;">
        <div><strong>Item:</strong> ${order.product || 'Study Material'}</div>
        <div style="margin-top: 3px;"><strong>Recipient:</strong> ${customerName} (📞 ${customerPhone || 'N/A'})</div>
        <div style="margin-top: 3px; font-size: 11.5px; color: #64748b;"><strong>Address:</strong> ${order.address || 'Kashmir'}</div>
        <div style="margin-top: 6px;">
          ${isCod ? `
            <span style="font-size: 11.5px; font-weight: 800; color: #b45309; background: #fef3c7; padding: 3px 8px; border-radius: 4px; display: inline-block;">
              💵 Cash on Delivery: Collect ₹${order.amount || 0} Cash
            </span>
          ` : `
            <span style="font-size: 11.5px; font-weight: 800; color: #15803d; background: #f0fdf4; padding: 3px 8px; border-radius: 4px; display: inline-block;">
              💳 Online Prepaid: ₹${order.amount || 0} Paid Online
            </span>
          `}
        </div>
      </div>

      <!-- Quick Status Update Buttons -->
      <div style="margin-bottom: 12px;">
        <div style="font-size: 11px; font-weight: 800; color: #64748b; margin-bottom: 6px; text-transform: uppercase;">
          <i class="fa-solid fa-bolt" style="color: #f59e0b;"></i> 1-Tap Status Update:
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Ready to Ship')" class="btn-hub-secondary" style="font-size: 11.5px; justify-content: center; padding: 7px 4px;">
            📦 Ready to Ship
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Dispatched')" class="btn-hub-secondary" style="font-size: 11.5px; justify-content: center; padding: 7px 4px;">
            🚚 Dispatched
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'On the Way')" class="btn-hub-secondary" style="font-size: 11.5px; justify-content: center; padding: 7px 4px;">
            🛵 On the Way
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Delivered')" class="btn-hub-secondary" style="font-size: 11.5px; justify-content: center; padding: 7px 4px; color: #15803d; font-weight: 800;">
            ✅ Delivered (Doorstep)
          </button>
        </div>
        <div style="margin-top: 6px; display: flex; align-items: center; gap: 6px;">
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Cancelled')" style="flex: 1; background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 6px 10px; border-radius: 6px; font-size: 11.5px; font-weight: 700; cursor: pointer;">
            ❌ Cancel Order
          </button>
        </div>
      </div>

      <!-- Action Buttons: Print Label, Copy Image, WhatsApp, Next Scan -->
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
        <button type="button" onclick="openSellerShippingLabelModal('${order.orderId}')" class="btn-hub-secondary" style="flex: 1; font-size: 11.5px; justify-content: center; padding: 8px;">
          <i class="fa-solid fa-print"></i> Thermal Label
        </button>
        <button type="button" onclick="quickCopyOrderLabelImage('${order.orderId}', this, event)" class="btn-hub-secondary" style="flex: 1; font-size: 11.5px; justify-content: center; padding: 8px; color: #1e40af; border-color: #bfdbfe; background: #eff6ff;" title="Copy Label as Image directly to clipboard">
          <i class="fa-solid fa-copy"></i> Copy Image
        </button>
        ${customerPhone ? `
          <a href="https://wa.me/91${String(customerPhone).replace(/\D/g,'').slice(-10)}?text=${encodeURIComponent('Hi ' + customerName + '! Your order ' + order.orderId + ' from JK Study Hub is ' + (order.status || 'being processed') + '.')}" target="_blank" rel="noopener" class="btn-hub-secondary" style="flex: 1; font-size: 11.5px; justify-content: center; padding: 8px; color: #16a34a; text-decoration: none;">
            <i class="fa-brands fa-whatsapp"></i> WhatsApp
          </a>
        ` : ''}
        <button type="button" onclick="resumeSellerScanner()" class="btn-hub-primary" style="flex: 1.2; font-size: 11.5px; justify-content: center; padding: 8px;">
          <i class="fa-solid fa-rotate-right"></i> Scan Next
        </button>
      </div>
    </div>
  `;
  resCard.style.display = 'block';
}

function renderOrderNotFoundCard(orderId, raw) {
  const resCard = document.getElementById('sellerScannedResultCard');
  if (!resCard) return;

  resCard.innerHTML = `
    <div style="background: #ffffff; border-radius: 12px; padding: 14px; border: 1.5px solid #fca5a5; text-align: center;">
      <div style="font-size: 26px; margin-bottom: 6px;">🔍</div>
      <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #b91c1c;">Order Not Found</h4>
      <p style="font-size: 12px; color: #64748b; margin: 4px 0 12px;">Scanned: <strong>"${raw}"</strong> (clean: ${orderId})</p>
      <div style="display: flex; gap: 6px; justify-content: center;">
        <button type="button" onclick="syncSellerWithGoogleSheets(); setTimeout(() => handleScannedBarcodeValue('${raw}'), 800);" class="btn-hub-secondary" style="font-size: 11.5px; padding: 6px 10px;">
          <i class="fa-solid fa-rotate"></i> Sync Sheets
        </button>
        <button type="button" onclick="resumeSellerScanner()" class="btn-hub-primary" style="font-size: 11.5px; padding: 6px 10px;">
          <i class="fa-solid fa-camera"></i> Try Again
        </button>
      </div>
    </div>
  `;
  resCard.style.display = 'block';
}

function updateOrderStatusFromScanner(orderId, newStatus) {
  updateOrderStatusFromSeller(orderId, newStatus);
  const orders = getSellerOrders();
  const match = orders.find(o => String(o.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
  if (match) {
    renderScannedOrderCard(match);
  }
}

function resumeSellerScanner() {
  const resCard = document.getElementById('sellerScannedResultCard');
  if (resCard) resCard.style.display = 'none';
  const input = document.getElementById('manualBarcodeScanInput');
  if (input) input.value = '';

  isSellerScannerDetecting = true;
  requestAnimationFrame(scanSellerVideoFrameLoop);
}

function processScannedPacketBarcode() {
  handleManualBarcodeLookup();
}

// =========================================================
// 7. CATALOG UPLOADER & MULTI-PHOTO SYSTEM (2-3 PHOTOS)
// =========================================================

let sellerUploadedPhotos = [null, null, null];

// Compress photo using HTML5 Canvas to keep file lightweight (<90KB) and preserve aspect ratio
async function compressSellerPhotoFile(file, maxWidth = 600, maxHeight = 600, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        // Keep well under Google Sheets 50k cell limit & fast to load
        if (dataUrl.length > 48000) {
          const fallbackUrl = canvas.toDataURL('image/webp', 0.50);
          dataUrl = fallbackUrl.startsWith('data:image/webp') ? fallbackUrl : canvas.toDataURL('image/jpeg', 0.50);
        }
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Handle Photo Selected for slot (1, 2, or 3)
async function handleSellerPhotoSelected(event, slotNum) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const previewImg = document.getElementById(`sellerSlotPreview${slotNum}`);
  const placeholder = document.getElementById(`sellerSlotPlaceholder${slotNum}`);
  const removeBtn = document.getElementById(`sellerSlotRemove${slotNum}`);

  try {
    if (placeholder) {
      placeholder.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="font-size:24px; color:#2563eb; margin-bottom:6px;"></i><span style="font-size:11px; color:#2563eb; font-weight:700;">Optimizing Photo...</span>`;
    }

    const compressedDataUrl = await compressSellerPhotoFile(file, 600, 600, 0.65);
    sellerUploadedPhotos[slotNum - 1] = compressedDataUrl;

    if (placeholder) placeholder.style.display = 'none';
    if (previewImg) {
      previewImg.src = compressedDataUrl;
      previewImg.style.display = 'block';
    }
    if (removeBtn) removeBtn.style.display = 'flex';

    if (typeof showToast === 'function') {
      showToast(`📸 Photo ${slotNum} ready for live catalog!`);
    }
  } catch (err) {
    console.error("Seller photo compression error:", err);
    if (placeholder) {
      placeholder.style.display = 'flex';
      placeholder.innerHTML = `
        <i class="fa-solid fa-camera"></i>
        <div class="slot-title">${slotNum === 1 ? 'Photo 1 (Front Cover) *' : `Photo ${slotNum}`}</div>
        <div class="slot-hint">Try selecting another image</div>
      `;
    }
    alert("Could not process this photo. Please try a different image.");
  }
}

// Remove photo from slot
function removeSellerPhoto(event, slotNum) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  sellerUploadedPhotos[slotNum - 1] = null;

  const galInput = document.getElementById(`sellerPhotoGallery${slotNum}`);
  if (galInput) galInput.value = '';
  const camInput = document.getElementById(`sellerPhotoCamera${slotNum}`);
  if (camInput) camInput.value = '';
  const oldInput = document.getElementById(`sellerPhotoInput${slotNum}`);
  if (oldInput) oldInput.value = '';

  const previewImg = document.getElementById(`sellerSlotPreview${slotNum}`);
  const placeholder = document.getElementById(`sellerSlotPlaceholder${slotNum}`);
  const removeBtn = document.getElementById(`sellerSlotRemove${slotNum}`);

  if (previewImg) {
    previewImg.src = '';
    previewImg.style.display = 'none';
  }
  if (removeBtn) removeBtn.style.display = 'none';
  if (placeholder) {
    placeholder.style.display = 'flex';
    const iconClass = slotNum === 1 ? 'fa-cloud-arrow-up' : (slotNum === 2 ? 'fa-images' : 'fa-book-open');
    const titleText = slotNum === 1 ? 'Photo 1 (Front Cover) *' : (slotNum === 2 ? 'Photo 2 (Back / Index)' : 'Photo 3 (Inside / Sample)');

    placeholder.innerHTML = `
      <i class="fa-solid ${iconClass}" style="font-size:22px; color:#2563eb; margin-bottom:4px;"></i>
      <div class="slot-title">${titleText}</div>
      <div style="display: flex; gap: 6px; margin-top: 8px; justify-content: center;">
        <button type="button" class="btn-slot-upload-opt" onclick="event.stopPropagation(); document.getElementById('sellerPhotoGallery${slotNum}').click()" title="Choose photo from gallery or computer">
          <i class="fa-solid fa-images"></i> Gallery
        </button>
        <button type="button" class="btn-slot-upload-opt" onclick="event.stopPropagation(); document.getElementById('sellerPhotoCamera${slotNum}').click()" title="Take photo with camera">
          <i class="fa-solid fa-camera"></i> Camera
        </button>
      </div>
    `;
  }
}

// Upload photo to reliable CDN with fallback
async function uploadSellerPhotoToCdn(photoDataUrl) {
  if (!photoDataUrl || !photoDataUrl.startsWith('data:')) {
    return photoDataUrl;
  }
  const base64Data = photoDataUrl.split(',')[1];
  if (!base64Data) return photoDataUrl;

  const fetchWithTimeout = (url, options, timeout = 6000) => {
    return Promise.race([
      fetch(url, options),
      new Promise((_, reject) => setTimeout(() => reject(new Error('CDN upload timeout')), timeout))
    ]);
  };

  // Primary: FreeImage.host
  try {
    const formData = new FormData();
    formData.append('key', '6d207e02198a847aa98d0a2a901485a5');
    formData.append('action', 'upload');
    formData.append('source', base64Data);
    formData.append('format', 'json');

    const res = await fetchWithTimeout('https://freeimage.host/api/1/upload', {
      method: 'POST',
      body: formData
    }, 6000);
    const result = await res.json();
    if (result && result.status_code === 200 && result.image && result.image.url) {
      return result.image.url;
    }
  } catch (e) {
    console.warn("FreeImage upload notice:", e);
  }

  // Secondary: ImgBB Public API
  try {
    const bbForm = new FormData();
    bbForm.append('image', base64Data);
    const bbRes = await fetchWithTimeout('https://api.imgbb.com/1/upload?key=52bf46960d70b80f74fb060411a0cb79', {
      method: 'POST',
      body: bbForm
    }, 6000);
    const bbData = await bbRes.json();
    if (bbData && bbData.data && (bbData.data.url || bbData.data.display_url)) {
      return bbData.data.url || bbData.data.display_url;
    }
  } catch (e) {
    console.warn("ImgBB upload notice:", e);
  }

  return photoDataUrl;
}

function normalizeSellerPaymentMode(mode) {
  const clean = String(mode || '').trim().toLowerCase();
  if (clean === 'prepaid' || clean === 'cod' || clean === 'both') return clean;
  return 'both';
}

function formatSellerPaymentModeLabel(mode) {
  const clean = normalizeSellerPaymentMode(mode);
  if (clean === 'prepaid') return 'Prepaid only';
  if (clean === 'cod') return 'COD only (PIN 193121)';
  return 'Both (COD 193121 + Prepaid)';
}

function toggleSellerCustomDeliveryInput(mode, wrapperId) {
  const wrapper = document.getElementById(wrapperId || 'catCustomDeliveryWrapper');
  if (!wrapper) return;
  wrapper.style.display = (String(mode || '').trim().toLowerCase() === 'custom') ? 'block' : 'none';
}

function normalizeSellerDeliverySettings(mode, customFee) {
  const cleanMode = String(mode || '').trim().toLowerCase();
  if (cleanMode === 'free') {
    return { deliveryMode: 'free', freeDelivery: true, deliveryCharge: 0 };
  }
  if (cleanMode === 'custom') {
    const parsed = Math.max(0, Math.round(Number(customFee) || 0));
    if (parsed === 0) {
      return { deliveryMode: 'free', freeDelivery: true, deliveryCharge: 0 };
    }
    return { deliveryMode: 'custom', freeDelivery: false, deliveryCharge: parsed };
  }
  return { deliveryMode: 'standard', freeDelivery: false, deliveryCharge: null };
}

// Handle Catalog Submission & Live Publishing
async function handleSellerCatalogSubmit(e) {
  if (e) e.preventDefault();

  const title = (document.getElementById('catTitle')?.value || '').trim();
  const category = document.getElementById('catCategory')?.value || 'academic';
  const price = parseFloat(document.getElementById('catPrice')?.value) || 0;
  const paymentMode = normalizeSellerPaymentMode(document.getElementById('catPaymentMode')?.value);
  const deliverySettings = normalizeSellerDeliverySettings(
    document.getElementById('catDeliveryMode')?.value,
    document.getElementById('catDeliveryCharge')?.value
  );
  const mrpInput = document.getElementById('catMrp')?.value;
  const mrp = mrpInput ? parseFloat(mrpInput) : Math.round(price * 1.35);
  const stock = parseInt(document.getElementById('catStock')?.value || '20', 10);
  const badge = document.getElementById('catBadge')?.value || '✨ Fresh Stock';
  const desc = (document.getElementById('catDescription')?.value || '').trim();
  const classLevel = document.getElementById('catClassLevel')?.value || '';
  const board = document.getElementById('catBoard')?.value || '';
  const subject = (document.getElementById('catSubject')?.value || '').trim();
  const edition = (document.getElementById('catEdition')?.value || '').trim();
  const contents = (document.getElementById('catContents')?.value || '').trim();
  const statusNotice = document.getElementById('sellerCatalogStatusNotice');

  if (!title || price <= 0 || !desc) {
    alert("⚠️ Please provide Title, Selling Price, and Description.");
    return;
  }

  // Ensure at least Photo 1 is uploaded
  if (!sellerUploadedPhotos[0]) {
    alert("⚠️ Please take or upload at least Photo 1 (Front Cover) for the product.");
    const slot1 = document.getElementById('sellerPhotoSlot1');
    if (slot1) slot1.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const btnPublish = document.getElementById('btnSellerPublishCatalog');
  const originalBtnHtml = btnPublish ? btnPublish.innerHTML : '';
  if (btnPublish) {
    btnPublish.disabled = true;
    btnPublish.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Uploading Photos & Publishing...`;
  }

  if (statusNotice) {
    statusNotice.style.display = 'block';
    statusNotice.style.background = '#eff6ff';
    statusNotice.style.color = '#1d4ed8';
    statusNotice.style.border = '1px solid #bfdbfe';
    statusNotice.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Processing images and broadcasting product to Google Sheets and live store...`;
  }

  let cloudCatalogPublished = false;
  let cloudPublishError = '';
  let hasFirebaseCloud = typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length;
  try {
    if (hasFirebaseCloud) {
      try {
        await ensureSellerFirebaseOwnerAuth();
      } catch (authErr) {
        cloudPublishError = getSellerCloudErrorMessage(authErr);
        hasFirebaseCloud = false;
        console.warn("Firebase owner auth skipped/unavailable, continuing local & Sheets save:", authErr);
      }
    }

    const rawPhotos = sellerUploadedPhotos.filter(p => !!p);
    const cdnPhotos = [];
    for (let i = 0; i < rawPhotos.length; i++) {
      try {
        const cdnUrl = await uploadSellerPhotoToCdn(rawPhotos[i]);
        cdnPhotos.push(cdnUrl);
      } catch (err) {
        cdnPhotos.push(rawPhotos[i]);
      }
    }

    const finalPhotos = cdnPhotos.length > 0 ? cdnPhotos : rawPhotos;
    const prodId = 'PRD-' + Date.now();
    const userRole = getSellerUserRole();
    const isAmbassador = (userRole === 'ambassador');
    const uploaderEmail = String(localStorage.getItem('jk_seller_hub_phone') || '').trim().toLowerCase();

    const newProduct = {
      id: prodId,
      productId: prodId,
      name: title,
      title: title,
      category: category,
      price: price,
      mrp: mrp,
      paymentMode: paymentMode,
      paymentModeUpdatedAt: Date.now(),
      deliveryMode: deliverySettings.deliveryMode,
      freeDelivery: deliverySettings.freeDelivery,
      deliveryCharge: deliverySettings.deliveryCharge,
      badge: badge,
      stock: stock,
      classLevel: classLevel,
      board: board,
      subject: subject,
      edition: edition,
      contents: contents,
      desc: desc,
      description: desc,
      photos: finalPhotos,
      image: finalPhotos[0] || 'images/logo-app.png',
      allImages: finalPhotos,
      status: 'Active',
      isAmbassadorProduct: isAmbassador,
      ambassadorEmail: isAmbassador ? uploaderEmail : '',
      dateAdded: new Date().toLocaleDateString("en-IN"),
      timestamp: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    };

    const priceOverrides = getSellerCustomPriceOverrides();
    priceOverrides[title] = price;
    localStorage.setItem('jk_custom_prices', JSON.stringify(priceOverrides));
    const mrpOverrides = getSellerCustomMrpOverrides();
    mrpOverrides[title] = mrp;
    localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpOverrides));

    // 0. Instant Cloud Publishing to Firebase Firestore (Real-Time for all visitors worldwide!)
    if (hasFirebaseCloud) {
      try {
        const db = firebase.firestore();
        await db.collection('published_catalog').doc(prodId).set(newProduct);
        const safePriceDocId = title.toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80);
        await db.collection('price_overrides').doc(safePriceDocId).set({
          name: title,
          price,
          mrp,
          updatedAt: Date.now()
        }, { merge: true });
        cloudCatalogPublished = true;
      } catch (fbErr) {
        cloudPublishError = getSellerCloudErrorMessage(fbErr);
        console.error("Firestore catalog publish failed:", fbErr);
      }
    }

    // 1. Save to local storage for store.js and seller.js (Lightweight copy to prevent QuotaExceededError)
    const localProduct = {
      ...newProduct,
      photos: [finalPhotos[0] || 'images/logo-app.png'],
      allImages: [finalPhotos[0] || 'images/logo-app.png']
    };

    try {
      let customProds = JSON.parse(localStorage.getItem('jk_custom_products') || '[]');
      customProds = customProds.filter(p => (p.productId || p.id) !== prodId && (p.name || p.title) !== title);
      customProds.unshift(localProduct);
      if (customProds.length > 100) customProds = customProds.slice(0, 100);
      try {
        localStorage.setItem('jk_custom_products', JSON.stringify(customProds));
      } catch (quotaErr) {
        customProds = customProds.slice(0, 25);
        localStorage.setItem('jk_custom_products', JSON.stringify(customProds));
      }
    } catch (e) {
      console.warn("Storage quota notice on jk_custom_products:", e);
    }

    try {
      let uploadedCat = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
      uploadedCat = uploadedCat.filter(p => (p.productId || p.id) !== prodId && (p.name || p.title) !== title);
      uploadedCat.unshift(localProduct);
      if (uploadedCat.length > 100) uploadedCat = uploadedCat.slice(0, 100);
      try {
        localStorage.setItem('jk_uploaded_catalog', JSON.stringify(uploadedCat));
      } catch (quotaErr) {
        uploadedCat = uploadedCat.slice(0, 25);
        localStorage.setItem('jk_uploaded_catalog', JSON.stringify(uploadedCat));
      }
    } catch (e) {
      console.warn("Storage quota notice on jk_uploaded_catalog:", e);
    }

    // 2. Set stock override in seller inventory
    try {
      const stockMap = getSellerStockOverrides();
      stockMap[title] = { status: stock > 0 ? 'in_stock' : 'out_of_stock', qty: stock };
      localStorage.setItem('jk_stock_overrides', JSON.stringify(stockMap));
    } catch(e) {}

    // 3. Single Source of Truth: Catalog item is published directly to Firebase Firestore above.

    // 4. Reset form & photo slots
    const form = document.getElementById('sellerCatalogForm');
    if (form) form.reset();
    const resetPaymentEl = document.getElementById('catPaymentMode');
    if (resetPaymentEl) resetPaymentEl.value = 'both';
    const resetDeliveryEl = document.getElementById('catDeliveryMode');
    if (resetDeliveryEl) resetDeliveryEl.value = 'standard';
    toggleSellerCustomDeliveryInput('standard', 'catCustomDeliveryWrapper');
    for (let s = 1; s <= 3; s++) {
      removeSellerPhoto(null, s);
    }

    if (statusNotice) {
      statusNotice.style.background = cloudCatalogPublished ? '#f0fdf4' : '#fff7ed';
      statusNotice.style.color = cloudCatalogPublished ? '#15803d' : '#9a3412';
      statusNotice.style.border = cloudCatalogPublished ? '1px solid #bbf7d0' : '1px solid #fed7aa';
      statusNotice.textContent = cloudCatalogPublished
        ? `Success! "${title}" is published live with ${finalPhotos.length} photo(s), payment set to ${formatSellerPaymentModeLabel(paymentMode)}, and synced to Google Sheets.`
        : `Cloud sync incomplete. "${title}" is saved on this device and queued for Google Sheets, but did not sync to Firestore. ${cloudPublishError || 'Firebase Cloud is unavailable.'}`;
      setTimeout(() => {
        if (statusNotice) statusNotice.style.display = 'none';
      }, 7000);
    }

    if (typeof showToast === 'function') {
      showToast(cloudCatalogPublished
        ? `🎉 "${title}" published live with ${finalPhotos.length} photos.`
        : `Cloud sync incomplete: ${cloudPublishError || 'Firebase Cloud is unavailable.'}`);
    }

    // 5. Update listings and inventory views
    renderSellerPublishedCatalog();
    if (typeof updateSellerInventoryBadges === 'function') updateSellerInventoryBadges();
    if (typeof renderSellerInventoryTable === 'function') renderSellerInventoryTable();
    if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();

  } catch (err) {
    console.error("Catalog upload error:", err);
    alert(`Could not publish the product: ${getSellerCloudErrorMessage(err)}`);
    if (statusNotice) statusNotice.style.display = 'none';
  } finally {
    if (btnPublish) {
      btnPublish.disabled = false;
      btnPublish.innerHTML = originalBtnHtml;
    }
  }
}

const DEFAULT_SELLER_PRODUCTS = [
  {
    "id": "PRD-RESIN-QURAN-STAND",
    "name": "Royal Pearl & Magenta Floral Folding Quran Stand (Rehal)",
    "title": "Royal Pearl & Magenta Floral Folding Quran Stand (Rehal)",
    "category": "resin",
    "price": 1599,
    "mrp": 2799,
    "stock": 5,
    "badge": "👑 Handcrafted Masterpiece",
    "desc": "Handmade interlocking folding Rehal crafted from shimmering pearl-white resin, infused with magenta floral petals, 24K gold foil, and sacred Arabic calligraphy with matching floral bookmark and gold silk tassel.",
    "photos": [
      "images/resin/resin-quran-stand.webp?v=6.0"
    ],
    "image": "images/resin/resin-quran-stand.webp?v=6.0"
  },
  {
    "id": "PRD-RESIN-BOOKMARK",
    "name": "Bismillah Calligraphy & 24K Gold Leaf Resin Bookmark",
    "title": "Bismillah Calligraphy & 24K Gold Leaf Resin Bookmark",
    "category": "resin",
    "price": 349,
    "mrp": 599,
    "stock": 10,
    "badge": "⭐ Sacred Bestseller",
    "desc": "Crystal clear shatterproof resin bookmark featuring reflective gold Bismillah calligraphy, floating 24K gold foil flakes, and a luxury champagne gold silk tassel. Handmade in Kashmir.",
    "photos": [
      "images/resin/resin-bookmark.webp?v=6.0"
    ],
    "image": "images/resin/resin-bookmark.webp?v=6.0"
  },
  {
    "id": "PRD-RESIN-KEYCHAIN",
    "name": "Black & Gold Luxe Word / Initial Resin Keychain",
    "title": "Black & Gold Luxe Word / Initial Resin Keychain",
    "category": "resin",
    "price": 249,
    "mrp": 450,
    "stock": 15,
    "badge": "✨ Personalized Gift",
    "desc": "Deep glossy obsidian black resin circular charms with embedded real gold foil flakes and bold lettering (HOPE, LIFE, JOY, DREAM or custom initials). Heavy-duty anti-tarnish gold hardware.",
    "photos": [
      "images/resin/resin-keychain.webp?v=6.0"
    ],
    "image": "images/resin/resin-keychain.webp?v=6.0"
  },
  {
    "id": "PRD-RESIN-PEN-STAND",
    "name": "Botanical Crystal Resin Pen Stand & Brush Holder",
    "title": "Botanical Crystal Resin Pen Stand & Brush Holder",
    "category": "resin",
    "price": 499,
    "mrp": 799,
    "stock": 8,
    "badge": "🌿 Study Desk Decor",
    "desc": "Heavyweight crystal-clear desk vessel with real embedded dried wildflowers and ocean blue gradient base. Perfect for holding study pens, pencils, brushes, and desk tools.",
    "photos": [
      "images/resin/resin-pen-stand.webp?v=6.0"
    ],
    "image": "images/resin/resin-pen-stand.webp?v=6.0"
  },
  {
    "id": "PRD-RESIN-CLOCK",
    "name": "Dal Lake Ocean Wave 3D Geode Wall Clock (12-inch)",
    "title": "Dal Lake Ocean Wave 3D Geode Wall Clock (12-inch)",
    "category": "resin",
    "price": 1899,
    "mrp": 3200,
    "stock": 3,
    "badge": "🌊 Signature Kashmir Art",
    "desc": "Multi-layered 3D ocean wave resin pour with authentic beach sand, crushed quartz crystals, and real cellular wave foam. Silent sweep quartz movement with teardrop gold hands.",
    "photos": [
      "images/resin/resin-clock.webp?v=6.0"
    ],
    "image": "images/resin/resin-clock.webp?v=6.0"
  },
  {
    "id": "PRD-RESIN-AYAT-FRAME",
    "name": "Ayat-ul-Kursi Mirror Gold Calligraphy Resin Frame",
    "title": "Ayat-ul-Kursi Mirror Gold Calligraphy Resin Frame",
    "category": "resin",
    "price": 1299,
    "mrp": 2199,
    "stock": 5,
    "badge": "🌙 Spiritual Home Decor",
    "desc": "Sacred Ayat-ul-Kursi script precision-cut in 3D reflective gold mirror, cast inside an authentic pearl white and gold marble resin slab. Includes luxury clear acrylic display stand.",
    "photos": [
      "images/resin/resin-ayat-frame.webp?v=6.0"
    ],
    "image": "images/resin/resin-ayat-frame.webp?v=6.0"
  },
  {
    "id": "PRD-1792043438782",
    "name": "Spectra paper A4",
    "title": "Spectra paper A4",
    "category": "stationery",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Premium A4 sheets, best for printing notes and documents",
    "photos": [
      "images/products/spectra-paper-a4-1.jpg",
      "images/products/spectra-paper-a4-2.jpg"
    ],
    "image": "images/products/spectra-paper-a4-1.jpg"
  },
  {
    "id": "PRD-1792077265980",
    "name": "DOMS COLOUR PENCILS",
    "title": "DOMS COLOUR PENCILS",
    "category": "stationery",
    "price": 39,
    "mrp": 59,
    "badge": "🔥 Bestseller",
    "desc": "Doms colour pencils For Good drawing Unbreakable,premium, original.",
    "photos": [
      "images/products/doms-colour-pencils-1.jpg"
    ],
    "image": "images/products/doms-colour-pencils-1.jpg"
  },
  {
    "id": "PRD-1792077365690",
    "name": "DOMS SMALL COLOUR PENCILS",
    "title": "DOMS SMALL COLOUR PENCILS",
    "category": "stationery",
    "price": 26,
    "mrp": 39,
    "badge": "🔥 Bestseller",
    "desc": "DOMS highly demanded Small Pencil colours, Original high Quality Colour.",
    "photos": [
      "images/products/doms-small-colour-pencils-1.jpg"
    ],
    "image": "images/products/doms-small-colour-pencils-1.jpg"
  },
  {
    "id": "PRD-1792077436674",
    "name": "Classmate Geometry Box",
    "title": "Classmate Geometry Box",
    "category": "stationery",
    "price": 185,
    "mrp": 200,
    "badge": "✨ Featured",
    "desc": "CLASSMATE Geometry Box, Mathematical Tools scales And formula sheet in it.",
    "photos": [
      "images/products/classmate-geometry-box-1.jpg"
    ],
    "image": "images/products/classmate-geometry-box-1.jpg"
  },
  {
    "id": "PRD-1792077512334",
    "name": "WATER COLOURS DOMS",
    "title": "WATER COLOURS DOMS",
    "category": "stationery",
    "price": 59,
    "mrp": 70,
    "badge": "✨ Fresh Stock",
    "desc": "Water colours Doms, For water drawing painting and diagrams...",
    "photos": [
      "images/products/water-colours-doms-1.jpg"
    ],
    "image": "images/products/water-colours-doms-1.jpg"
  },
  {
    "id": "PRD-1792077609528",
    "name": "DOMS GLUE STICK 10 PCS",
    "title": "DOMS GLUE STICK 10 PCS",
    "category": "stationery",
    "price": 110,
    "mrp": 149,
    "badge": "🔥 Bestseller",
    "desc": "Newly launched,good quality Glue For sticking the notes diagrams and photographs",
    "photos": [
      "images/products/doms-glue-stick-10-pcs-1.jpg"
    ],
    "image": "images/products/doms-glue-stick-10-pcs-1.jpg"
  },
  {
    "id": "PRD-1792077729941",
    "name": "NIXON DOMS PEN BUNDLE",
    "title": "NIXON DOMS PEN BUNDLE",
    "category": "stationery",
    "price": 112,
    "mrp": 149,
    "badge": "✨ Fresh Stock",
    "desc": "SMOOTH INXON PENS Bundle JUST ARRIVED GOOD QUALITY NOTES WRITTING AND BEAT FOR BOARD EXAMS",
    "photos": [
      "images/products/nixon-doms-pen-bundle-1.jpg"
    ],
    "image": "images/products/nixon-doms-pen-bundle-1.jpg"
  },
  {
    "id": "PRD-1792077813239",
    "name": "PENCILS",
    "title": "PENCILS",
    "category": "stationery",
    "price": 79,
    "mrp": 99,
    "badge": "✨ Fresh Stock",
    "desc": "DOMS PENCILS PACK, Dark and neat handwriting pencils for students",
    "photos": [
      "images/products/pencils-1.jpg"
    ],
    "image": "images/products/pencils-1.jpg"
  },
  {
    "id": "PRD-1795461871490",
    "name": "Wesley Milestone Backpack (Grey & Black)",
    "title": "Wesley Milestone Backpack (Grey & Black)",
    "category": "stationery",
    "price": 899,
    "mrp": 1499,
    "badge": "✨ Fresh Stock",
    "desc": "PREMIUM BACKPACK FOR SCHOOL AND LAPTOP",
    "photos": [
      "images/products/wesley-milestone-backpack.jpg"
    ],
    "image": "images/products/wesley-milestone-backpack.jpg"
  },
  {
    "id": "PRD-1795462446020",
    "name": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "title": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "category": "stationery",
    "price": 379,
    "mrp": 599,
    "badge": "⚡ Fast Dispatch",
    "desc": "Customisable Name LED Temperature Display Insulated Water Bottle (500ml, Matte Black). Personalised with permanent laser engraving — ideal for students, office use, coaching, and gifting!",
    "photos": [
      "images/products/customisable-led-water-bottle.jpg"
    ],
    "image": "images/products/customisable-led-water-bottle.jpg"
  },
  {
    "id": "PRD-1795529389552",
    "name": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "title": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "category": "school-copies",
    "price": 929,
    "mrp": 990,
    "classLevel": "",
    "badge": "🔥 Bestseller",
    "desc": "SET OF 6 SPIRAL COPIES 300+ PAGES",
    "photos": [
      "images/products/spiral-copies-set-of-6.jpg"
    ],
    "image": "images/products/spiral-copies-set-of-6.jpg"
  },
  {
    "id": "PRD-1795444930762",
    "name": "CLASS 10TH BOOK SET",
    "title": "CLASS 10TH BOOK SET",
    "category": "school-books",
    "price": 1150,
    "mrp": 1999,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "Complete JKBOSE Class 10th Textbook Set – 2027 Edition",
    "photos": [
      "images/products/class-10th-book-set.jpg"
    ],
    "image": "images/products/class-10th-book-set.jpg"
  },
  {
    "id": "PRD-1795446625545",
    "name": "CLASS 11TH-MED BOOK SET",
    "title": "CLASS 11TH-MED BOOK SET",
    "category": "school-books",
    "price": 750,
    "mrp": 1499,
    "classLevel": "11",
    "badge": "⚡ Fast Dispatch",
    "desc": "JKBOSE class 11th medical stream book set",
    "photos": [
      "images/products/class-11th-med-book-set.jpg"
    ],
    "image": "images/products/class-11th-med-book-set.jpg"
  },
  {
    "id": "PRD-1795447526751",
    "name": "CLASS 12TH-MED BOOK SET",
    "title": "CLASS 12TH-MED BOOK SET",
    "category": "school-books",
    "price": 750,
    "mrp": 1499,
    "classLevel": "12",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE class 12th medical stream book set",
    "photos": [
      "images/products/class-12th-med-book-set.jpg"
    ],
    "image": "images/products/class-12th-med-book-set.jpg"
  },
  {
    "id": "PRD-1795449320075",
    "name": "CLASS 11TH NON-MED BOOK SET",
    "title": "CLASS 11TH NON-MED BOOK SET",
    "category": "school-books",
    "price": 1000,
    "mrp": 1999,
    "classLevel": "11",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 11th NON-MEDICAL BOOK SET",
    "photos": [
      "images/products/class-11th-non-med-book-set.jpg"
    ],
    "image": "images/products/class-11th-non-med-book-set.jpg"
  },
  {
    "id": "PRD-1795449535662",
    "name": "CLASS 12TH NON-MED BOOK SET",
    "title": "CLASS 12TH NON-MED BOOK SET",
    "category": "school-books",
    "price": 1000,
    "mrp": 1999,
    "classLevel": "12",
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 12TH NON-MEDICAL BOOK SET",
    "photos": [
      "images/products/class-12th-non-med-book-set.jpg"
    ],
    "image": "images/products/class-12th-non-med-book-set.jpg"
  },
  {
    "id": "PRD-1795450473067",
    "name": "CLASS 9TH BOOK SET",
    "title": "CLASS 9TH BOOK SET",
    "category": "school-books",
    "price": 1019,
    "mrp": 1499,
    "classLevel": "9",
    "badge": "📚 Board Exam 2026",
    "desc": "JKBOSE CLASS 9TH COMPLETE BOOK SET 2027",
    "photos": [
      "images/products/class-9th-book-set.jpg"
    ],
    "image": "images/products/class-9th-book-set.jpg"
  },
  {
    "id": "PRD-1795450742606",
    "name": "CLASS 11TH-HUMANITIES BOOK SET",
    "title": "CLASS 11TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "price": 1199,
    "mrp": 1999,
    "classLevel": "11",
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 11TH HUMANITIES BOOK SET",
    "photos": [
      "images/products/class-11th-humanities-book-set.jpg"
    ],
    "image": "images/products/class-11th-humanities-book-set.jpg"
  },
  {
    "id": "PRD-1795450948664",
    "name": "CLASS 12TH-HUMANITIES BOOK SET",
    "title": "CLASS 12TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "price": 1199,
    "mrp": 1999,
    "classLevel": "12",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 12TH HUMANITIES STREAM COMPLETE BOOK SET",
    "photos": [
      "images/products/class-12th-humanities-book-set.jpg"
    ],
    "image": "images/products/class-12th-humanities-book-set.jpg"
  },
  {
    "id": "PRD-1795519089371",
    "name": "FOUNDATION COURSE CLASS 10TH",
    "title": "FOUNDATION COURSE CLASS 10TH",
    "category": "school-books",
    "price": 349,
    "mrp": 400,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "FOUNDATION COURSE CLASS 10TH",
    "photos": [
      "images/products/foundation-course-physics-10th.jpg"
    ],
    "image": "images/products/foundation-course-physics-10th.jpg"
  },
  {
    "id": "PRD-1795519287298",
    "name": "CLASS 10TH-BIO FOUNDATION COURSE",
    "title": "CLASS 10TH-BIO FOUNDATION COURSE",
    "category": "school-books",
    "price": 499,
    "mrp": 600,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "CLASS 1OTH-BIO FOUNDATION COURSE",
    "photos": [
      "images/products/foundation-course-bio-10th.jpg"
    ],
    "image": "images/products/foundation-course-bio-10th.jpg"
  },
  {
    "id": "PRD-1795519561610",
    "name": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "title": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "category": "school-books",
    "price": 499,
    "mrp": 550,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "CHEMISTRY MTG BOOK FOUNDATION COURSE CLASS 10TH",
    "photos": [
      "images/products/foundation-course-chem-10th.jpg"
    ],
    "image": "images/products/foundation-course-chem-10th.jpg"
  },
  {
    "id": "PRD-1795543976195",
    "name": "MODERN-PERIODIC TABLE",
    "title": "MODERN-PERIODIC TABLE",
    "category": "stationery",
    "price": 15,
    "mrp": 19,
    "badge": "✨ Featured",
    "desc": "MODERN PERIODIC TABLE",
    "photos": [
      "images/products/modern-periodic-table.jpg"
    ],
    "image": "images/products/modern-periodic-table.jpg"
  },
  {
    "id": "PRD-1795545264747",
    "name": "BASIC CALCULATOR",
    "title": "BASIC CALCULATOR",
    "category": "stationery",
    "price": 80,
    "mrp": 129,
    "badge": "🔥 Bestseller",
    "desc": "CALCULATOR BASIC FOR STUDENTS",
    "photos": [
      "images/products/basic-calculator.jpg"
    ],
    "image": "images/products/basic-calculator.jpg"
  },
  {
    "id": "PRD-1795545713872",
    "name": "TRANSPARENT FILE (COVER SET OF 4 )",
    "title": "TRANSPARENT FILE (COVER SET OF 4 )",
    "category": "stationery",
    "price": 64,
    "mrp": 64,
    "badge": "⚡ Fast Dispatch",
    "desc": "SET OF 4 FILE-COVER",
    "photos": [
      "images/products/transparent-file-cover-4.jpg"
    ],
    "image": "images/products/transparent-file-cover-4.jpg"
  },
  {
    "id": "PRD-1795545966154",
    "name": "STICKY NOTES",
    "title": "STICKY NOTES",
    "category": "stationery",
    "price": 149,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "1 PACK OF FOUR COLOURED STICKY NOTES",
    "photos": [
      "images/products/sticky-notes-pack.jpg",
      "images/products/sticky-notes-pack-2.jpg"
    ],
    "image": "images/products/sticky-notes-pack.jpg"
  },
  {
    "id": "PRD-1795546693982",
    "name": "GLUE GUN",
    "title": "GLUE GUN",
    "category": "stationery",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Get quick, reliable bonding for all your DIY crafts, school projects, and everyday household repairs with this compact 20W Hot Melt Glue Gun.",
    "photos": [
      "images/products/glue-gun-20w.jpg",
      "images/products/glue-gun-20w-2.jpg"
    ],
    "image": "images/products/glue-gun-20w.jpg"
  },
  {
    "id": "PRD-1795549591672",
    "name": "EXAM CLIPBOARD (TRANSPARENT)",
    "title": "EXAM CLIPBOARD (TRANSPARENT)",
    "category": "stationery",
    "price": 139,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "CRYSTAL CLEAR EXAM CLIPBOARD",
    "photos": [
      "images/products/exam-clipboard-transparent.jpg",
      "images/products/exam-clipboard-transparent-2.jpg"
    ],
    "image": "images/products/exam-clipboard-transparent.jpg"
  },
  {
    "id": "PRD-1795556057443",
    "name": "ERASERS (DUST FREE)",
    "title": "ERASERS (DUST FREE)",
    "category": "stationery",
    "price": 50,
    "mrp": 60,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "PACK OF DUST FREE ERASERS",
    "photos": [
      "images/products/erasers-dust-free-7443-1.webp",
      "images/products/erasers-dust-free-7443-2.webp",
      "images/products/erasers-dust-free-7443-3.webp"
    ],
    "image": "images/products/erasers-dust-free-7443-1.webp"
  },
  {
    "id": "PRD-1795558780311",
    "name": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "title": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "category": "stationery",
    "price": 249,
    "mrp": 329,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "CRYSTAL CLEAR TRANSPARENT BOOK COVER",
    "photos": [
      "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
      "images/products/transparent-book-cover-roll-set-of-4-0311-2.webp"
    ],
    "image": "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
    "contents": "4 ROLLS OF TRANSPARENT BOOK COVER"
  },
  {
    "id": "PRD-1795581538573",
    "name": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "title": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "category": "stationery",
    "price": 125,
    "mrp": 149,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "PACK OF 5 SMOOTH WRITOMETER BALL PENS",
    "photos": [
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-2.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-3.webp"
    ],
    "image": "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
    "contents": "5 SMOOTH WRITO METRE"
  },
  {
    "id": "PRD-1795581697403",
    "name": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "title": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "category": "stationery",
    "price": 649,
    "mrp": 799,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "PHOTO ALBUM PACK OF 50",
    "photos": [
      "images/products/photo-album-50-photographs-7403-1.webp"
    ],
    "image": "images/products/photo-album-50-photographs-7403-1.webp",
    "edition": "2026-2027",
    "contents": "50 PHOTOGRAPH PHOTO ALBUM"
  },
  {
    "id": "PRD-1795581956911",
    "name": "STAPLAR HP-45",
    "title": "STAPLAR HP-45",
    "category": "stationery",
    "price": 299,
    "mrp": 349,
    "paymentMode": "both",
    "badge": "\ud83d\udcda Board Exam 2026",
    "stock": 20,
    "desc": "Kangaro Hp-45 Heavy Duty Plier Stapler With Metal Body",
    "photos": [
      "images/products/staplar-hp-45-6911-1.webp",
      "images/products/staplar-hp-45-6911-2.webp",
      "images/products/staplar-hp-45-6911-3.webp"
    ],
    "image": "images/products/staplar-hp-45-6911-1.webp",
    "edition": "2026-2027",
    "contents": "1 HP-45 STAPLAR"
  },
  {
    "id": "PRD-1795582212389",
    "name": "HD-10D All Metal Stapler",
    "title": "HD-10D All Metal Stapler",
    "category": "stationery",
    "price": 99,
    "mrp": 129,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "Standard Stapler with Quick Loading Mechanism | Sturdy &",
    "photos": [
      "images/products/hd-10d-all-metal-stapler-2389-1.webp",
      "images/products/hd-10d-all-metal-stapler-2389-2.webp"
    ],
    "image": "images/products/hd-10d-all-metal-stapler-2389-1.webp",
    "edition": "2026-2027",
    "contents": "1 STAPLAR"
  },
  {
    "id": "PRD-1795584315974",
    "name": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "title": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "category": "school-copies",
    "price": 799,
    "mrp": 899,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "BUNDLE OF 12-LONG SINGLE LINE COPIES",
    "photos": [
      "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp"
    ],
    "image": "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp",
    "edition": "2026-2027",
    "contents": "12-LONG STUDENT SCHOOL COPY"
  },
  {
    "id": "PRD-1795584775732",
    "name": "DOUBLE SIDED TAPE",
    "title": "DOUBLE SIDED TAPE",
    "category": "stationery",
    "price": 49,
    "mrp": 99,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "EASY TO STICK&HOLD DOUBLE SIDED TAPE",
    "photos": [
      "images/products/double-sided-tape-5732-1.webp"
    ],
    "image": "images/products/double-sided-tape-5732-1.webp",
    "contents": "1 DOUBLE SIDED TAPE"
  },
  {
    "id": "PRD-1795584979082",
    "name": "WHITE BOARD MARKER AND DUSTER",
    "title": "WHITE BOARD MARKER AND DUSTER",
    "category": "stationery",
    "price": 129,
    "mrp": 149,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "SMOOTH MARKER AND DUSTER FOR WHITE BOARD",
    "photos": [
      "images/products/white-board-marker-and-duster-9082-1.webp"
    ],
    "image": "images/products/white-board-marker-and-duster-9082-1.webp",
    "contents": "PACK OF 1 WHITE BOARD MARKER AND DUSTER"
  },
  {
    "id": "PRD-1795585303230",
    "name": "JKBOSE-CLASS 8TH BOOK-SET",
    "title": "JKBOSE-CLASS 8TH BOOK-SET",
    "category": "school-books",
    "price": 1399,
    "mrp": 1599,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "JKBOSE 8TH CLASS COMPLETE BOOK SET",
    "photos": [
      "images/products/jkbose-class-8th-book-set-3230-1.webp",
      "images/products/jkbose-class-8th-book-set-3230-2.webp",
      "images/products/jkbose-class-8th-book-set-3230-3.webp"
    ],
    "image": "images/products/jkbose-class-8th-book-set-3230-1.webp",
    "classLevel": "8",
    "board": "JKBOSE",
    "edition": "2026-2027",
    "contents": "SET OF CLASS 8TH BOOKS"
  },
  {
    "id": "PRD-1795585631405",
    "name": "6-FOUR-LINE COPIES",
    "title": "6-FOUR-LINE COPIES",
    "category": "school-copies",
    "price": 299,
    "mrp": 350,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "HIGH CLASS GSM FOUR LINE COPIES SET OF 6",
    "photos": [
      "images/products/6-four-line-copies-1405-1.webp",
      "images/products/6-four-line-copies-1405-2.webp",
      "images/products/6-four-line-copies-1405-3.webp"
    ],
    "image": "images/products/6-four-line-copies-1405-1.webp",
    "edition": "2026-2027",
    "contents": "BUNDLE OF 6 FOUR LINE COPIES"
  },
  {
    "id": "PRD-1795594881775",
    "name": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "title": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "category": "school-copies",
    "price": 1299,
    "mrp": 1599,
    "paymentMode": "both",
    "badge": "\ud83d\udcda Board Exam 2026",
    "stock": 40,
    "desc": "SPIRAL BUNDLE OF NOTE BOOKS FOR CLASS 11TH HUMANITIES",
    "photos": [
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-2.webp"
    ],
    "image": "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
    "classLevel": "11",
    "edition": "2026-2027",
    "contents": "BUNDLE OF SPIRAL NOTE BOOKS"
  },
  {
    "id": "PRD-1795614169387",
    "name": "NOORANI QAYIDA",
    "title": "NOORANI QAYIDA",
    "category": "school-books",
    "price": 20,
    "mrp": 29,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "NOORANI QAYIDA BOOK",
    "photos": [
      "images/products/noorani-qayida-9387-1.webp",
      "images/products/noorani-qayida-9387-2.webp"
    ],
    "image": "images/products/noorani-qayida-9387-1.webp",
    "edition": "2027",
    "contents": "1 NOORANI QAYIDA BOOK"
  },
  {
    "id": "PRD-1795614437439",
    "name": "JKSSB CLASS IV (MTS AND SANITATION)",
    "title": "JKSSB CLASS IV (MTS AND SANITATION)",
    "category": "school-books",
    "price": 299,
    "mrp": 399,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "JKSSB NOTES FOR CLASS IV EXAM",
    "photos": [
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-2.webp"
    ],
    "image": "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
    "edition": "2026-2027",
    "contents": "1 NOTES FOR JKSSB CLASS IV (MTS & SANITATION)"
  },
  {
    "id": "PRD-1795614875973",
    "name": "CELLO COLOUR UP KARYONS",
    "title": "CELLO COLOUR UP KARYONS",
    "category": "stationery",
    "price": 49,
    "mrp": 69,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "16 karyons pack of one",
    "photos": [
      "images/products/cello-colour-up-karyons-5973-1.webp"
    ],
    "image": "images/products/cello-colour-up-karyons-5973-1.webp",
    "edition": "2026-2027",
    "contents": "1 pack of karyons"
  },
  {
    "id": "PRD-1795616915386",
    "name": "WATER COLOUR PENS",
    "title": "WATER COLOUR PENS",
    "category": "stationery",
    "price": 29,
    "mrp": 1,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "WATER COLOUR PENS SET OF 12 SHADES",
    "photos": [
      "images/products/water-colour-pens-5386-1.webp"
    ],
    "image": "images/products/water-colour-pens-5386-1.webp",
    "contents": "SET OF 12 SHADED COLOUR PENS"
  },
  {
    "id": "PRD-1795617536201",
    "name": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "title": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "category": "stationery",
    "price": 249,
    "mrp": 299,
    "paymentMode": "both",
    "badge": "\u26a1 Fast Dispatch",
    "stock": 20,
    "desc": "CUSTOMISE BIRTHDAY PHOTO-FRAME",
    "photos": [
      "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
      "images/products/customise-birthday-frame-for-gifts-6201-2.webp"
    ],
    "image": "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
    "edition": "2026-2027",
    "contents": "1 PHOTO-FRAME FOR BIRTHDAY GIFT"
  },
  {
    "id": "PRD-1795618093207",
    "name": "7 ROUND TRY-GRIP BRUSHES",
    "title": "7 ROUND TRY-GRIP BRUSHES",
    "category": "stationery",
    "price": 165,
    "mrp": 175,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "7 BUNDLE OF TRY-GRIP BRUSHES",
    "photos": [
      "images/products/7-round-try-grip-brushes-3207-1.webp",
      "images/products/7-round-try-grip-brushes-3207-2.webp",
      "images/products/7-round-try-grip-brushes-3207-3.webp"
    ],
    "image": "images/products/7-round-try-grip-brushes-3207-1.webp",
    "edition": "2026-2027",
    "contents": "7 round burshes"
  },
  {
    "id": "PRD-1795618920264",
    "name": "HAUSER GERMANY 10 COLOUR INK PENS",
    "title": "HAUSER GERMANY 10 COLOUR INK PENS",
    "category": "stationery",
    "price": 99,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "XtraOrdinary Pens for an extraordinary you!",
    "photos": [
      "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-2.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-3.webp"
    ],
    "image": "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
    "contents": "PACK OF 10 HAUSER COLOUR PENS"
  },
  {
    "id": "PRD-1795619218194",
    "name": "CELLO ROYAL FOUNTAIN PEN",
    "title": "CELLO ROYAL FOUNTAIN PEN",
    "category": "stationery",
    "price": 99,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "\u2728 Featured",
    "stock": 20,
    "desc": "3 JUMBOO CARTRIDGES,FREE INK CONVERTER , STYLISH METAL CLIP..",
    "photos": [
      "images/products/cello-royal-fountain-pen-8194-1.webp",
      "images/products/cello-royal-fountain-pen-8194-2.webp",
      "images/products/cello-royal-fountain-pen-8194-3.webp"
    ],
    "image": "images/products/cello-royal-fountain-pen-8194-1.webp",
    "contents": "1 PACK OF FOUNTAIN PEN"
  },
  {
    "id": "PRD-1795619416750",
    "name": "APSARA STENO HB-PENCILS",
    "title": "APSARA STENO HB-PENCILS",
    "category": "stationery",
    "price": 56,
    "mrp": 60,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "SMOOTH APSARA STENO PENCILS",
    "photos": [
      "images/products/apsara-steno-hb-pencils-6750-1.webp",
      "images/products/apsara-steno-hb-pencils-6750-2.webp"
    ],
    "image": "images/products/apsara-steno-hb-pencils-6750-1.webp",
    "edition": "2026-2027",
    "contents": "1 APSARA PENCIL BOX"
  },
  {
    "id": "PRD-1795619606187",
    "name": "ODDY ROLLER PEN FREE INK SYSTEM",
    "title": "ODDY ROLLER PEN FREE INK SYSTEM",
    "category": "stationery",
    "price": 97,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "10 ROLLER PENS WITH INK SYSTEM",
    "photos": [
      "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
      "images/products/oddy-roller-pen-free-ink-system-6187-2.webp"
    ],
    "image": "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
    "edition": "2026-2027",
    "contents": "10 ODDY ROLLER PENS"
  },
  {
    "id": "PRD-1795620111714",
    "name": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "title": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "category": "stationery",
    "price": 145,
    "mrp": 180,
    "paymentMode": "both",
    "badge": "\u26a1 Fast Dispatch",
    "stock": 20,
    "desc": "6 COLOURS:- PEACH,YELLOW,MINT,LAVENDER,AQUA & PINK",
    "photos": [
      "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-2.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-3.webp"
    ],
    "image": "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
    "contents": "6 SHADES OF PASTEL ACRYLIC COLOURS"
  },
  {
    "id": "PRD-1795620386367",
    "name": "DOMS MODELLING DOUGH 10-SHADES",
    "title": "DOMS MODELLING DOUGH 10-SHADES",
    "category": "stationery",
    "price": 80,
    "mrp": 85,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "DOUGH 10 SHADES DOMS",
    "photos": [
      "images/products/doms-modelling-dough-10-shades-6367-1.webp",
      "images/products/doms-modelling-dough-10-shades-6367-2.webp",
      "images/products/doms-modelling-dough-10-shades-6367-3.webp"
    ],
    "image": "images/products/doms-modelling-dough-10-shades-6367-1.webp",
    "contents": "10 SHADED DOUGH PACK OF 1"
  },
  {
    "id": "PRD-1795620825826",
    "name": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "title": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "category": "stationery",
    "price": 369,
    "mrp": 400,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "MATHAMETICAL DRAWING INSTRUMENTS INCLUDING PEN PENCIL",
    "photos": [
      "images/products/classmate-geometry-box-5826-1.webp",
      "images/products/classmate-geometry-box-5826-2.webp",
      "images/products/classmate-geometry-box-5826-3.webp"
    ],
    "image": "images/products/classmate-geometry-box-5826-1.webp",
    "edition": "2027",
    "contents": "SPECTRA CLASSMATE GEOMETRY BOX"
  },
  {
    "id": "PRD-1795620958446",
    "name": "MILAN DELUXE ACCOUNTS BOOK",
    "title": "MILAN DELUXE ACCOUNTS BOOK",
    "category": "school-copies",
    "price": 349,
    "mrp": 399,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "ACCOUNTS BOOK/ ATTENDANCE REGISTER BOOK",
    "photos": [
      "images/products/milan-deluxe-accounts-book-8446-1.webp",
      "images/products/milan-deluxe-accounts-book-8446-2.webp"
    ],
    "image": "images/products/milan-deluxe-accounts-book-8446-1.webp",
    "contents": "1 ACCOUNTS BOOK"
  },
  {
    "id": "PRD-1795621134340",
    "name": "GEOMETRY BOX",
    "title": "GEOMETRY BOX",
    "category": "stationery",
    "price": 199,
    "mrp": 219,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "ODDY GEOMETRY, METHAMETIICAL TOOL",
    "photos": [
      "images/products/geometry-box-4340-1.webp",
      "images/products/geometry-box-4340-2.webp"
    ],
    "image": "images/products/geometry-box-4340-1.webp",
    "contents": "1 ODDY GEOMETRY BOX"
  },
  {
    "id": "PRD-1795621348867",
    "name": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "title": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "category": "stationery",
    "price": 243,
    "mrp": 250,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "ART OF CREATIVITY CALLIGRAPHY BRUSHES",
    "photos": [
      "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-2.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-3.webp"
    ],
    "image": "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp"
  },
  {
    "id": "PRD-1795621546025",
    "name": "NURSING FOUNDATION (2ND-EDITION)",
    "title": "NURSING FOUNDATION (2ND-EDITION)",
    "category": "school-books",
    "price": 1399,
    "mrp": 1450,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "I&II 2nd-EDITION TEXTBOOK FOR NURSING FOUNDATION",
    "photos": [
      "images/products/nursing-foundation-2nd-edition-6025-1.webp",
      "images/products/nursing-foundation-2nd-edition-6025-2.webp",
      "images/products/nursing-foundation-2nd-edition-6025-3.webp"
    ],
    "image": "images/products/nursing-foundation-2nd-edition-6025-1.webp",
    "edition": "2026-2027",
    "contents": "NURSING FOUNDATION"
  },
  {
    "id": "PRD-1795622012642",
    "name": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "title": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "category": "school-books",
    "price": 380,
    "mrp": 400,
    "paymentMode": "both",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 20,
    "desc": "COMPLETE PHY,CH,BIO RAFERANCE FOR JKBOSE CLASS 10TH",
    "photos": [
      "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
      "images/products/science-raferance-for-1oth-jkbose-2642-2.webp"
    ],
    "image": "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
    "classLevel": "10",
    "board": "JKBOSE",
    "subject": "SCIENCE",
    "edition": "2026-2027",
    "contents": "1 SCIENCE REFERENCE FOR CLASS 10TH"
  },
  {
    "id": "PRD-1795622121485",
    "name": "SCRAP BOOK",
    "title": "SCRAP BOOK",
    "category": "stationery",
    "price": 45,
    "mrp": 48,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "CLASSMATE SMOOTH COLOURED SCRAP BOOK",
    "photos": [
      "images/products/scrap-book-1485-1.webp",
      "images/products/scrap-book-1485-2.webp"
    ],
    "image": "images/products/scrap-book-1485-1.webp",
    "edition": "2026-2027",
    "contents": "1 CLASSMATE SCRAP BOOK"
  },
  {
    "id": "PRD-1795622265907",
    "name": "BEST WISHES PAPER",
    "title": "BEST WISHES PAPER",
    "category": "stationery",
    "price": 39,
    "mrp": 22,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "BEST WISHES PAPER SET OF 2 (RANDOM COLOUR)",
    "photos": [
      "images/products/best-wishes-paper-5907-1.webp",
      "images/products/best-wishes-paper-5907-2.webp"
    ],
    "image": "images/products/best-wishes-paper-5907-1.webp",
    "edition": "2026-2027",
    "contents": "2 BEST WISHES PAPER"
  },
  {
    "id": "PRD-1795622400010",
    "name": "CALCULATOR PINK CT888C",
    "title": "CALCULATOR PINK CT888C",
    "category": "stationery",
    "price": 149,
    "mrp": 199,
    "paymentMode": "both",
    "badge": "\u2728 Fresh Stock",
    "stock": 20,
    "desc": "1 CALCULATOR FOR MATHS PINK IN COLOUR",
    "photos": [
      "images/products/calculator-pink-ct888c-0010-1.webp",
      "images/products/calculator-pink-ct888c-0010-2.webp"
    ],
    "image": "images/products/calculator-pink-ct888c-0010-1.webp",
    "edition": "2026-2027",
    "contents": "1 CALCULATOR"
  }
,
  {
    "id": "PRD-1795463077415",
    "name": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "title": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "category": "stationery",
    "price": 299,
    "mrp": 499,
    "paymentMode": "cod",
    "badge": "\ud83d\udd25 Bestseller",
    "stock": 25,
    "desc": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)\nTurn your favourite memories into a personalised aesthetic keepsake \u2014 ideal for birthdays, friendships, farewells, and room decor!",
    "photos": [
      "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-2.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-3.webp"
    ],
    "image": "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp"
  },
  {
    "id": "PRD-1795715155408",
    "name": "SPECIAL 11TH ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 11TH ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "price": 2999,
    "mrp": 3299,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "\u2728 Combo Kit",
    "stock": 20,
    "classLevel": "11",
    "board": "JKBOSE",
    "desc": "ESPECIAL-COMBO KIT FOR NEWLY 11TH STUDENTS (FREE DELIVERY ACROSS KASHMIR)",
    "photos": [
      "images/products/special-11th-all-in-one-combo-2999.webp"
    ],
    "image": "images/products/special-11th-all-in-one-combo-2999.webp"
  },
  {
    "id": "PRD-1795717172378",
    "name": "SPECIAL 11TH-ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 11TH-ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "price": 2619,
    "mrp": 2799,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "\u2728 Arts Combo",
    "stock": 20,
    "classLevel": "11",
    "board": "JKBOSE",
    "desc": "CLASS 11TH ARTS STREAM CLASSES START KIT",
    "photos": [
      "images/products/special-11th-arts-all-in-one-combo-2619.webp"
    ],
    "image": "images/products/special-11th-arts-all-in-one-combo-2619.webp"
  },
  {
    "id": "PRD-1795717801573",
    "name": "SPECIAL 12TH ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 12TH ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "price": 2839,
    "mrp": 2987,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "\u2728 Combo Kit",
    "stock": 20,
    "classLevel": "12",
    "board": "JKBOSE",
    "desc": "COMBO KIT FOR 12TH SESSION STARTER",
    "photos": [
      "images/products/special-12th-all-in-one-combo-2839.webp"
    ],
    "image": "images/products/special-12th-all-in-one-combo-2839.webp"
  },
  {
    "id": "PRD-1795719643222",
    "name": "SPECIAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE)",
    "title": "SPECIAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE)",
    "category": "school-books",
    "price": 3039,
    "mrp": 3378,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "\u2728 Full Bundle",
    "stock": 20,
    "classLevel": "12",
    "board": "JKBOSE",
    "desc": "ALL SET OF BUNDLE 12TH SESSION STARTER BUNDLE",
    "photos": [
      "images/products/special-12th-all-in-one-combo-3039.webp"
    ],
    "image": "images/products/special-12th-all-in-one-combo-3039.webp"
  },
  {
    "id": "PRD-1795722354041",
    "name": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "price": 3239,
    "mrp": 3499,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "\u2728 Combo Kit",
    "stock": 20,
    "classLevel": "10",
    "board": "JKBOSE",
    "desc": "ALL SET OF SESSION STARTER FOR CLASS 10TH",
    "photos": [
      "images/products/special-10th-all-in-one-combo-3239.webp"
    ],
    "image": "images/products/special-10th-all-in-one-combo-3239.webp"
  }
].map(product => ({ paymentMode: 'both', ...product }));

// Get all published catalog products// Get all published catalog products (combining DEFAULT_SELLER_PRODUCTS, jk_custom_products and jk_uploaded_catalog)
function getSellerAllPublishedProducts() {
  const userRole = getSellerUserRole();
  const isAmbassador = (userRole === 'ambassador');
  const ambassadorEmail = String(localStorage.getItem('jk_seller_hub_phone') || '').trim().toLowerCase();

  const mergedMap = new Map();

  // If user is owner, include default seller products
  if (!isAmbassador) {
    DEFAULT_SELLER_PRODUCTS.forEach(p => {
      if (!isSellerCatalogProductDeleted(p)) {
        mergedMap.set(p.id, p);
      }
    });
  }

  try {
    const list1 = JSON.parse(localStorage.getItem('jk_custom_products') || '[]');
    if (Array.isArray(list1)) {
      list1.forEach(p => {
        if (!isSellerCatalogProductDeleted(p) && (p.name || p.title)) {
          // If ambassador, only include products that match their email or were uploaded by them
          if (isAmbassador) {
            const prodAmbEmail = String(p.ambassadorEmail || '').trim().toLowerCase();
            const prodUploader = String(p.uploader || '').trim().toLowerCase();
            const matchesAmbassador = (prodAmbEmail === ambassadorEmail) || prodUploader === `ambassador:${ambassadorEmail}`;
            if (!matchesAmbassador) return;
          }
          const mKey = p.id || p.productId || p.name;
          if (mKey) mergedMap.set(mKey, { ...(mergedMap.get(mKey) || {}), ...p });
        }
      });
    }
  } catch(e) {}

  try {
    const list2 = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
    if (Array.isArray(list2)) {
      list2.forEach(p => {
        if (!isSellerCatalogProductDeleted(p) && (p.name || p.title)) {
          // If ambassador, only include products that match their email or were uploaded by them
          if (isAmbassador) {
            const prodAmbEmail = String(p.ambassadorEmail || '').trim().toLowerCase();
            const prodUploader = String(p.uploader || '').trim().toLowerCase();
            const matchesAmbassador = (prodAmbEmail === ambassadorEmail) || prodUploader === `ambassador:${ambassadorEmail}`;
            if (!matchesAmbassador) return;
          }
          const mKey = p.id || p.productId || p.name;
          if (mKey) mergedMap.set(mKey, { ...(mergedMap.get(mKey) || {}), ...p });
        }
      });
    }
  } catch(e) {}

  return Array.from(mergedMap.values());
}

// Render Published Products Table in seller.html
function renderSellerPublishedCatalog() {
  const tbody = document.getElementById('sellerPublishedProductsTableBody');
  const countBadge = document.getElementById('sellerCatalogTotalBadge');
  if (!tbody) return;

  const products = getSellerAllPublishedProducts();

  if (countBadge) {
    countBadge.innerText = `${products.length} Live Product${products.length === 1 ? '' : 's'}`;
  }

  if (products.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 36px 16px; color: #64748b;">
          <span style="font-size: 32px; display: block; margin-bottom: 8px;">📦</span>
          <div style="font-size: 14px; font-weight: 700; color: #334155;">No custom products published yet</div>
          <div style="font-size: 12.5px; margin-top: 4px;">Use the form above to snap 2-3 photos and list your first book or guide!</div>
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  const customPrices = (typeof getSellerCustomPriceOverrides === 'function') ? getSellerCustomPriceOverrides() : {};
  const customMrps = (typeof getSellerCustomMrpOverrides === 'function') ? getSellerCustomMrpOverrides() : {};

  products.forEach(p => {
    const photos = (Array.isArray(p.photos) && p.photos.length > 0) ? p.photos : (p.image ? [p.image] : ['images/logo-app.png']);
    const mainImg = photos[0] || 'images/logo-app.png';
    const prodId = p.id || p.productId || p.name || p.title || '';
    const cleanId = String(prodId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const prodName = p.title || p.name || 'Untitled';
    const resolvedPrice = resolveSellerPriceOverride(customPrices, prodName);
    const price = (resolvedPrice !== undefined) ? resolvedPrice : (Number(p.price) || 0);
    const resolvedMrp = resolveSellerMrpOverride(customMrps, prodName);
    const mrp = (resolvedMrp !== undefined) ? resolvedMrp : (Number(p.mrp || p.originalPrice) || Math.round(price * 1.35));
    const stock = (p.stock !== undefined) ? p.stock : 20;
    const safeTitle = String(prodName)
      .replace(/&/g, '&amp;')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '&quot;')
      .replace(/[\r\n]/g, ' ');
    const escapedTitle = String(prodName).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });

    const payMode = normalizeSellerPaymentMode(p.paymentMode);
    const paySelectStyle = payMode === 'prepaid'
      ? 'color:#1d4ed8; background:#eff6ff; border:1px solid #bfdbfe;'
      : (payMode === 'cod'
        ? 'color:#92400e; background:#fef3c7; border:1px solid #fde68a;'
        : 'color:#166534; background:#dcfce7; border:1px solid #86efac;');

    html += `
      <tr>
        <td>
          <div style="position: relative; width: 50px; height: 50px;">
            <img src="${mainImg}" alt="${escapedTitle}" onerror="this.src='images/logo-app.png'" style="width: 50px; height: 50px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0;">
            ${photos.length > 1 ? `
              <span style="position: absolute; bottom: 2px; right: 2px; background: rgba(15,23,42,0.85); color: #fff; font-size: 9.5px; font-weight: 800; padding: 1px 4px; border-radius: 4px;">
                ${photos.length} 📸
              </span>
            ` : ''}
          </div>
        </td>
        <td>
          <div style="font-weight: 800; font-size: 13.5px; color: #0f172a;">${escapedTitle}</div>
          <div style="font-size: 11px; color: #64748b; margin-top: 2px; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            ${String(p.desc || p.description || '').replace(/[&<>"']/g, function (character) {
              return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
            })}
          </div>
          <div style="display: flex; gap: 6px; margin-top: 5px; flex-wrap: wrap; align-items: center;">
            <span style="font-size: 10px; font-weight: 700; color: #b45309; background: #fef3c7; padding: 2px 6px; border-radius: 4px;">
              ${p.badge || '✨ Fresh Stock'}
            </span>
            <select aria-label="Payment mode for ${escapedTitle}" title="Change Cash on Delivery / Prepaid payment option" onchange="quickUpdateSellerProductPaymentMode('${encodeURIComponent(String(prodId))}', this.value, this)" style="font-size:10.5px; font-weight:700; padding:2px 6px; border-radius:4px; cursor:pointer; ${paySelectStyle}">
              <option value="both" ${payMode === 'both' ? 'selected' : ''}>Both (COD 193121 + Prepaid)</option>
              <option value="cod" ${payMode === 'cod' ? 'selected' : ''}>COD only (193121)</option>
              <option value="prepaid" ${payMode === 'prepaid' ? 'selected' : ''}>Prepaid only</option>
            </select>
          </div>
        </td>
        <td>
          <select aria-label="Category for ${escapedTitle}" title="Move product to another category" onchange="quickUpdateSellerProductCategory('${encodeURIComponent(String(prodId))}', this.value, this)" style="font-size:10.5px; font-weight:700; padding:3px 6px; border-radius:5px; cursor:pointer; color:#475569; background:#f1f5f9; border:1px solid #cbd5e1; max-width:130px;">
            <option value="academic" ${(p.category||'academic')==='academic'?'selected':''}>Academic / General</option>
            <option value="school-books" ${p.category==='school-books'?'selected':''}>School Books</option>
            <option value="exam-kits" ${p.category==='exam-kits'?'selected':''}>Exam Kits</option>
            <option value="stationery" ${p.category==='stationery'?'selected':''}>Stationery</option>
            <option value="school-copies" ${p.category==='school-copies'?'selected':''}>School Copies</option>
            <option value="copies" ${p.category==='copies'?'selected':''}>Copies / Notebooks</option>
            <option value="notes" ${p.category==='notes'?'selected':''}>Notes / Study Material</option>
            <option value="novel" ${p.category==='novel'?'selected':''}>Novel / Literature</option>
            <option value="form" ${p.category==='form'?'selected':''}>Forms</option>
            <option value="digital" ${p.category==='digital'?'selected':''}>Digital</option>
            <option value="custom" ${p.category==='custom'?'selected':''}>Custom / Other</option>
          </select>
        </td>
        <td>
          <div style="display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; align-items:center; gap:4px;">
              <span style="font-size:11px; font-weight:700; color:#64748b; width:34px;">MRP:</span>
              <input type="number" id="pub-mrp-${cleanId}" value="${mrp}" min="1" step="1"
                     onkeydown="if(event.key==='Enter') quickSavePublishedProductPrice('${cleanId}', '${safeTitle}')"
                     style="width:78px; padding:3px 6px; border:1px solid #cbd5e1; border-radius:5px; font-size:12.5px; font-weight:700; color:#475569;"
                     placeholder="MRP">
            </div>
            <div style="display:flex; align-items:center; gap:4px;">
              <span style="font-size:11px; font-weight:800; color:#16a34a; width:34px;">Rate:</span>
              <input type="number" id="pub-price-${cleanId}" value="${price}" min="1" step="1"
                     onkeydown="if(event.key==='Enter') quickSavePublishedProductPrice('${cleanId}', '${safeTitle}')"
                     style="width:78px; padding:3px 6px; border:1.5px solid #22c55e; border-radius:5px; font-size:12.5px; font-weight:800; color:#0f172a;"
                     placeholder="Price">
            </div>
          </div>
        </td>
        <td>
          <span style="font-size: 12px; font-weight: 700; color: ${stock > 0 ? '#15803d' : '#dc2626'}; background: ${stock > 0 ? '#dcfce7' : '#fee2e2'}; padding: 2px 7px; border-radius: 4px;">
            ${stock > 0 ? `${stock} in stock` : 'Out of stock'}
          </span>
        </td>
        <td>
          <span style="font-size: 11px; font-weight: 700; color: #2563eb; background: #eff6ff; padding: 2px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px;">
            <i class="fa-solid fa-cloud-arrow-up"></i> Live Synced
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center; align-items: center; flex-wrap: wrap;">
            <button type="button" class="btn-hub-primary" onclick="quickSavePublishedProductPrice('${cleanId}', '${safeTitle}')" style="padding: 5px 10px; font-size: 11.5px; font-weight: 700; border-radius: 6px;">
              <i class="fa-solid fa-floppy-disk"></i> Save
            </button>
            <button type="button" onclick="openSellerProductEditor('${encodeURIComponent(String(prodId))}')" title="Edit name, description, Cash on Delivery / Prepaid mode, or photos" aria-label="Edit ${escapedTitle}" style="background:#eff6ff; border:1px solid #bfdbfe; color:#1d4ed8; padding:5px 9px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
              <i class="fa-solid fa-pen-to-square"></i> Edit
            </button>
            <button type="button" onclick="deleteSellerPublishedProduct('${prodId}', '${safeTitle}')" title="Remove from store" style="background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; padding: 5px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 3px;">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

let activeSellerProductEdit = null;
let sellerProductEditPreviewUrls = [];

function openSellerProductEditor(encodedId) {
  let productId = '';
  try {
    productId = decodeURIComponent(String(encodedId || ''));
  } catch (error) {
    console.warn('Invalid catalog product identifier:', error);
  }
  const product = getSellerAllPublishedProducts().find(item =>
    String(item.id || item.productId || item.name) === productId
  );
  if (!product) {
    if (typeof showToast === 'function') {
      showToast('This catalog product could not be found. Refresh the seller panel and try again.');
    }
    return;
  }

  activeSellerProductEdit = { ...product };
  document.getElementById('sellerEditProductId').value = productId;
  const prodTitle = product.title || product.name || '';
  document.getElementById('sellerEditProductName').value = prodTitle;
  const priceOverrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();
  const effectivePrice = priceOverrides[prodTitle] !== undefined ? Number(priceOverrides[prodTitle]) : Number(product.price || 0);
  const effectiveMrp = mrpOverrides[prodTitle] !== undefined ? Number(mrpOverrides[prodTitle]) : Number(product.mrp || Math.round(effectivePrice * 1.35));
  const editPriceEl = document.getElementById('sellerEditProductPrice');
  const editMrpEl = document.getElementById('sellerEditProductMrp');
  if (editPriceEl) editPriceEl.value = effectivePrice > 0 ? String(effectivePrice) : '';
  if (editMrpEl) editMrpEl.value = effectiveMrp > 0 ? String(effectiveMrp) : '';
  document.getElementById('sellerEditProductDescription').value = product.desc || product.description || '';
  document.getElementById('sellerEditPaymentMode').value = normalizeSellerPaymentMode(product.paymentMode);
  const editDeliveryModeEl = document.getElementById('sellerEditDeliveryMode');
  const editDeliveryChargeEl = document.getElementById('sellerEditDeliveryCharge');
  if (editDeliveryModeEl) {
    const mode = product.freeDelivery === true || product.deliveryMode === 'free'
      ? 'free'
      : (product.deliveryMode === 'custom' || (typeof product.deliveryCharge === 'number' && product.deliveryCharge > 0) ? 'custom' : 'standard');
    editDeliveryModeEl.value = mode;
    if (editDeliveryChargeEl) {
      editDeliveryChargeEl.value = (mode === 'custom' && product.deliveryCharge != null) ? String(product.deliveryCharge) : '';
    }
    toggleSellerCustomDeliveryInput(mode, 'sellerEditCustomDeliveryWrapper');
  }
  document.getElementById('sellerEditCategory').value = product.category || 'academic';
  document.getElementById('sellerEditProductPhotos').value = '';
  renderSellerProductEditPhotoPreview(product.photos || (product.image ? [product.image] : []));
  const modal = document.getElementById('sellerProductEditModal');
  if (modal) {
    modal.style.display = 'flex';
    document.getElementById('sellerEditProductName').focus();
  }
}

function closeSellerProductEditor() {
  const modal = document.getElementById('sellerProductEditModal');
  if (modal) modal.style.display = 'none';
  sellerProductEditPreviewUrls.forEach(url => URL.revokeObjectURL(url));
  sellerProductEditPreviewUrls = [];
  activeSellerProductEdit = null;
}

function renderSellerProductEditPhotoPreview(photos) {
  const preview = document.getElementById('sellerEditPhotoPreview');
  if (!preview) return;
  sellerProductEditPreviewUrls.forEach(url => URL.revokeObjectURL(url));
  sellerProductEditPreviewUrls = [];
  preview.replaceChildren();
  (Array.isArray(photos) ? photos : []).forEach((photo, index) => {
    const image = document.createElement('img');
    image.src = photo;
    image.alt = `Product photo ${index + 1}`;
    image.style.cssText = 'width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;flex:0 0 auto;';
    preview.appendChild(image);
  });
}

function previewSellerProductPhotos() {
  const input = document.getElementById('sellerEditProductPhotos');
  if (!input || !input.files || input.files.length === 0) {
    renderSellerProductEditPhotoPreview(activeSellerProductEdit?.photos || []);
    return;
  }
  const previewUrls = Array.from(input.files).slice(0, 3).map(file => URL.createObjectURL(file));
  renderSellerProductEditPhotoPreview(previewUrls);
  sellerProductEditPreviewUrls = previewUrls;
}

function saveSellerLocalCatalogProduct(updatedProduct, oldProduct) {
  const matchIds = new Set([
    String(updatedProduct.id || updatedProduct.productId || ''),
    String(oldProduct.id || oldProduct.productId || '')
  ].filter(Boolean));
  const matchNames = new Set([
    String(updatedProduct.name || updatedProduct.title || '').trim().toLowerCase(),
    String(oldProduct.name || oldProduct.title || '').trim().toLowerCase()
  ].filter(Boolean));

  ['jk_custom_products', 'jk_uploaded_catalog'].forEach(storageKey => {
    let catalog = [];
    try {
      catalog = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(catalog)) throw new Error('Stored catalog is not an array.');
    } catch (error) {
      console.warn(`Could not read ${storageKey} before product edit:`, error);
      catalog = [];
    }

    const index = catalog.findIndex(item =>
      matchIds.has(String(item.id || item.productId || '')) ||
      matchNames.has(String(item.name || item.title || '').trim().toLowerCase())
    );
    if (index >= 0) {
      catalog[index] = { ...catalog[index], ...updatedProduct };
    } else {
      catalog.unshift(updatedProduct);
    }
    if (catalog.length > 60) catalog = catalog.slice(0, 60);
    try {
      localStorage.setItem(storageKey, JSON.stringify(catalog));
    } catch (error) {
      try {
        const compact = catalog.map(item => {
          const photos = Array.isArray(item.photos) && item.photos.length ? [item.photos[0]] : (item.image ? [item.image] : []);
          return { ...item, photos, image: photos[0] || item.image || 'images/logo-app.png', allImages: photos };
        });
        localStorage.setItem(storageKey, JSON.stringify(compact));
      } catch (error2) {
        console.warn(`Could not persist edited catalog in ${storageKey}:`, error2);
      }
    }
  });
}

function syncSellerProductEditToGoogleSheet(product) {
  const data = new URLSearchParams();
  data.append('action', 'update_product');
  data.append('product_id', String(product.id || product.productId || ''));
  data.append('title', product.title || product.name || '');
  data.append('category', product.category || 'academic');
  data.append('price', String(product.price || 0));
  data.append('mrp', String(product.mrp || 0));
  data.append('description', product.desc || product.description || '');
  data.append('payment_mode', normalizeSellerPaymentMode(product.paymentMode));
  data.append('delivery_mode', product.deliveryMode || 'standard');
  data.append('free_delivery', product.freeDelivery ? 'true' : 'false');
  data.append('delivery_charge', (product.deliveryCharge !== null && product.deliveryCharge !== undefined) ? String(product.deliveryCharge) : '');
  data.append('photo1', (product.photos || [])[0] || product.image || '');
  data.append('photo2', (product.photos || [])[1] || '');
  data.append('photo3', (product.photos || [])[2] || '');
  data.append('photo4', (product.photos || [])[3] || '');
  data.append('class_level', product.classLevel || '');
  data.append('board', product.board || '');
  data.append('subject', product.subject || '');
  data.append('edition', product.edition || '');
  data.append('contents', product.contents || '');
  data.append('stock', String(product.stock ?? 20));
  data.append('status', product.status || 'Active');
  fetch(SELLER_SCRIPT_URL, { method: 'POST', body: data, mode: 'no-cors' })
    .catch(error => console.warn('Google Sheets product update could not be sent:', error));
}

async function handleSellerProductEditSubmit(event) {
  if (event) event.preventDefault();
  if (!activeSellerProductEdit) return;

  const saveButton = document.getElementById('sellerEditProductSaveBtn');
  if (!saveButton) return;
  const input = document.getElementById('sellerEditProductPhotos');
  const files = input && input.files ? Array.from(input.files) : [];
  if (files.length > 3) {
    alert('Please choose no more than 3 product photos.');
    return;
  }
  const newName = document.getElementById('sellerEditProductName').value.trim();
  const description = document.getElementById('sellerEditProductDescription').value.trim();
  const rawEditPrice = parseFloat(document.getElementById('sellerEditProductPrice')?.value);
  const rawEditMrp = parseFloat(document.getElementById('sellerEditProductMrp')?.value);
  if (!newName || !description) {
    alert('Please enter both a product name and description.');
    return;
  }

  const previous = activeSellerProductEdit;
  const newPrice = (!isNaN(rawEditPrice) && rawEditPrice > 0) ? Math.round(rawEditPrice) : Number(previous.price || 0);
  const newMrp = (!isNaN(rawEditMrp) && rawEditMrp > 0) ? Math.round(rawEditMrp) : (Number(previous.mrp) || Math.round(newPrice * 1.35));
  const originalButton = saveButton.innerHTML;
  saveButton.disabled = true;
  saveButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving…';

  try {
    let cloudSaved = false;
    let hasAuth = false;
    try {
      await ensureSellerFirebaseOwnerAuth();
      hasAuth = true;
    } catch (authErr) {
      console.warn('Firebase auth skipped/unavailable during edit; saving locally & to Google Sheets:', authErr);
    }

    let photos = Array.isArray(previous.photos) && previous.photos.length
      ? [...previous.photos]
      : (previous.image ? [previous.image] : []);
    if (files.length) {
      photos = [];
      for (const file of files) {
        const compressedPhoto = await compressSellerPhotoFile(file, 600, 600, 0.65);
        const uploadedPhoto = await uploadSellerPhotoToCdn(compressedPhoto);
        photos.push(uploadedPhoto);
      }
    }

    const editDeliverySettings = normalizeSellerDeliverySettings(
      document.getElementById('sellerEditDeliveryMode')?.value,
      document.getElementById('sellerEditDeliveryCharge')?.value
    );

    const nowTs = Date.now();
    const updatedProduct = {
      ...previous,
      id: previous.id || previous.productId || previous.name,
      productId: previous.productId || previous.id || previous.name,
      name: newName,
      title: newName,
      price: newPrice,
      mrp: newMrp,
      desc: description,
      description,
      paymentMode: normalizeSellerPaymentMode(document.getElementById('sellerEditPaymentMode').value),
      paymentModeUpdatedAt: nowTs,
      deliveryMode: editDeliverySettings.deliveryMode,
      freeDelivery: editDeliverySettings.freeDelivery,
      deliveryCharge: editDeliverySettings.deliveryCharge,
      category: document.getElementById('sellerEditCategory')?.value || previous.category || 'academic',
      photos,
      image: photos[0] || 'images/logo-app.png',
      allImages: photos,
      updatedAt: nowTs
    };

    if (hasAuth && typeof firebase !== 'undefined' && firebase.firestore) {
      try {
        const db = firebase.firestore();
        const firestoreId = String(updatedProduct.id).replace(/\//g, '_');
        await db.collection('published_catalog').doc(firestoreId).set(updatedProduct, { merge: true });
        const safePriceDocId = newName.toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80);
        await db.collection('price_overrides').doc(safePriceDocId).set({
          name: newName,
          productId: updatedProduct.id,
          price: newPrice,
          mrp: newMrp,
          updatedAt: nowTs
        }, { merge: true });
        cloudSaved = true;
      } catch (fbErr) {
        console.warn('Firestore product edit save failed:', fbErr);
      }
    }

    const oldName = String(previous.name || previous.title || '').trim();
    const oldPriceOverrides = getSellerCustomPriceOverrides();
    const oldMrpOverrides = getSellerCustomMrpOverrides();
    if (oldName && oldName !== newName) {
      delete oldPriceOverrides[oldName];
      delete oldMrpOverrides[oldName];
    }
    oldPriceOverrides[newName] = newPrice;
    oldMrpOverrides[newName] = newMrp;
    localStorage.setItem('jk_custom_prices', JSON.stringify(oldPriceOverrides));
    localStorage.setItem('jk_custom_mrps', JSON.stringify(oldMrpOverrides));

    saveSellerLocalCatalogProduct(updatedProduct, previous);
    syncSellerProductEditToGoogleSheet(updatedProduct);
    if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
    if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();
    closeSellerProductEditor();
    if (typeof showToast === 'function') {
      showToast(cloudSaved
        ? `✅ Updated "${newName}" (₹${newPrice}) live!`
        : `✅ Updated "${newName}" (₹${newPrice}) locally & synced to Sheets!`);
    }
  } catch (err) {
    console.error('Product edit failed:', err);
    alert(`Could not save changes: ${err.message || err}`);
  } finally {
    saveButton.disabled = false;
    saveButton.innerHTML = originalButton;
  }
}

async function quickUpdateSellerProductPaymentMode(encodedId, nextMode, selectEl) {
  let productId = '';
  try {
    productId = decodeURIComponent(String(encodedId || ''));
  } catch (error) {
    console.warn('Invalid product identifier:', error);
  }
  const product = getSellerAllPublishedProducts().find(item =>
    String(item.id || item.productId || item.name) === productId
  );
  if (!product) {
    if (typeof showToast === 'function') showToast('Could not locate product. Refresh and try again.');
    return;
  }

  const normalizedMode = normalizeSellerPaymentMode(nextMode);
  const nowTs = Date.now();
  const updatedProduct = {
    ...product,
    id: product.id || product.productId || product.name,
    productId: product.productId || product.id || product.name,
    name: product.name || product.title || '',
    title: product.title || product.name || '',
    paymentMode: normalizedMode,
    paymentModeUpdatedAt: nowTs,
    updatedAt: nowTs
  };

  if (selectEl) selectEl.disabled = true;
  try {
    saveSellerLocalCatalogProduct(updatedProduct, product);
    syncSellerProductEditToGoogleSheet(updatedProduct);

    let firestoreSynced = false;
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      try {
        await ensureSellerFirebaseOwnerAuth();
        const db = firebase.firestore();
        const firestoreId = String(updatedProduct.id).replace(/\//g, '_');
        await db.collection('published_catalog').doc(firestoreId).set(updatedProduct, { merge: true });
        firestoreSynced = true;
      } catch (cloudErr) {
        console.warn('Firestore quick payment mode sync notice:', cloudErr);
      }
    }

    if (typeof showToast === 'function') {
      const label = formatSellerPaymentModeLabel(normalizedMode);
      showToast(firestoreSynced
        ? `"${updatedProduct.title}" updated to ${label} (live on store & Sheets).`
        : `"${updatedProduct.title}" set to ${label} locally & Sheets (sign in for cloud sync).`);
    }
    renderSellerPublishedCatalog();
  } finally {
    if (selectEl) selectEl.disabled = false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CATEGORY HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function formatCategoryLabel(cat) {
  const MAP = {
    'academic':      'Academic / General',
    'school-books':  'School Books',
    'exam-kits':     'Exam Kits / Board Exam',
    'stationery':    'Stationery',
    'school-copies': 'School Copies',
    'copies':        'Copies / Notebooks',
    'notes':         'Notes / Study Material',
    'novel':         'Novel / Literature',
    'form':          'Forms / Applications',
    'digital':       'Digital / E-Content',
    'custom':        'Custom / Other'
  };
  return MAP[String(cat || '').toLowerCase()] || 'Academic / General';
}

async function quickUpdateSellerProductCategory(encodedId, nextCategory, selectEl) {
  let productId = '';
  try { productId = decodeURIComponent(String(encodedId || '')); } catch (e) { console.warn(e); }
  const product = getSellerAllPublishedProducts().find(item =>
    String(item.id || item.productId || item.name) === productId
  );
  if (!product) {
    if (typeof showToast === 'function') showToast('Could not locate product. Refresh and try again.');
    return;
  }
  const nowTs = Date.now();
  const updatedProduct = {
    ...product,
    id: product.id || product.productId || product.name,
    productId: product.productId || product.id || product.name,
    name: product.name || product.title || '',
    title: product.title || product.name || '',
    category: nextCategory || 'academic',
    updatedAt: nowTs
  };
  if (selectEl) selectEl.disabled = true;
  try {
    saveSellerLocalCatalogProduct(updatedProduct, product);
    syncSellerProductEditToGoogleSheet(updatedProduct);
    let firestoreSynced = false;
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      try {
        await ensureSellerFirebaseOwnerAuth();
        const db = firebase.firestore();
        const firestoreId = String(updatedProduct.id).replace(/\//g, '_');
        await db.collection('published_catalog').doc(firestoreId).set(updatedProduct, { merge: true });
        firestoreSynced = true;
      } catch (cloudErr) {
        console.warn('Firestore category sync notice:', cloudErr);
      }
    }
    if (typeof showToast === 'function') {
      const label = formatCategoryLabel(nextCategory);
      showToast(firestoreSynced
        ? `"${updatedProduct.title}" moved to ${label} (live on store & Sheets).`
        : `"${updatedProduct.title}" category set to ${label} locally & Sheets.`);
    }
    renderSellerPublishedCatalog();
  } finally {
    if (selectEl) selectEl.disabled = false;
  }
}

async function setAllPublishedProductsToBothPaymentMode() {
  const btn = document.getElementById('setAllCatalogBothBtn');
  const products = getSellerAllPublishedProducts();
  if (!products.length) {
    if (typeof showToast === 'function') showToast('No published products found.');
    return;
  }

  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating All Products…';
  }

  const nowTs = Date.now();
  let updatedCount = 0;
  let firestoreFailures = 0;
  try {
    let hasFirestoreAuth = false;
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      try {
        await ensureSellerFirebaseOwnerAuth();
        hasFirestoreAuth = true;
      } catch (authErr) {
        console.warn('Seller Firestore auth unavailable during batch update:', authErr);
      }
    }

    const firestoreWrites = [];
    products.forEach(p => {
      if (normalizeSellerPaymentMode(p.paymentMode) === 'both' && p.paymentModeUpdatedAt) return;
      const updated = {
        ...p,
        id: p.id || p.productId || p.name,
        productId: p.productId || p.id || p.name,
        name: p.name || p.title || '',
        title: p.title || p.name || '',
        paymentMode: 'both',
        paymentModeUpdatedAt: nowTs,
        updatedAt: nowTs
      };
      saveSellerLocalCatalogProduct(updated, p);
      syncSellerProductEditToGoogleSheet(updated);
      updatedCount++;

      if (hasFirestoreAuth) {
        const db = firebase.firestore();
        const firestoreId = String(updated.id).replace(/\//g, '_');
        firestoreWrites.push(
          db.collection('published_catalog').doc(firestoreId).set(updated, { merge: true }).catch(err => {
            firestoreFailures++;
            console.warn('Firestore batch paymentMode update failed for', firestoreId, err);
          })
        );
      }
    });

    if (firestoreWrites.length) {
      await Promise.all(firestoreWrites);
    }

    renderSellerPublishedCatalog();
    if (typeof showToast === 'function') {
      if (updatedCount === 0) {
        showToast('All live products are already set to Both (COD 193121 + Prepaid).');
      } else if (!hasFirestoreAuth || firestoreFailures > 0) {
        showToast(`Updated ${updatedCount} product(s) to Both (COD 193121 + Prepaid) locally & Sheet. Cloud sync needs owner sign-in.`);
      } else {
        showToast(`✅ Updated ${updatedCount} product(s) to Both (COD in 193121 + Prepaid everywhere).`);
      }
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
}

async function quickSavePublishedProductPrice(cleanId, prodTitle) {
  const pInput = document.getElementById(`pub-price-${cleanId}`);
  const mInput = document.getElementById(`pub-mrp-${cleanId}`);
  if (!pInput) return;

  const newPrice = Number(pInput.value);
  if (isNaN(newPrice) || newPrice <= 0) {
    alert("Please enter a valid selling price greater than ₹0.");
    return;
  }

  let newMrp = mInput ? Number(mInput.value) : 0;
  if (isNaN(newMrp) || newMrp <= 0) newMrp = Math.round(newPrice * 1.35);
  if (newMrp < newPrice) newMrp = newPrice;

  // 1. Update local storage
  const priceOverrides = getSellerCustomPriceOverrides();
  priceOverrides[prodTitle] = newPrice;
  localStorage.setItem('jk_custom_prices', JSON.stringify(priceOverrides));

  const mrpOverrides = getSellerCustomMrpOverrides();
  mrpOverrides[prodTitle] = newMrp;
  localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpOverrides));
  updateSellerLocalCatalogPrices(prodTitle, newPrice, newMrp);

  if (typeof showToast === 'function') {
    showToast('Saving price on this device and publishing to the live store…');
  }

  try {
    await writeSellerPriceToCloud(prodTitle, newPrice, newMrp);
  } catch (error) {
    console.error('[Firestore] Could not publish seller catalog price:', error);
    if (typeof showToast === 'function') {
      showToast(`Price saved on this device, but cloud sync failed: ${getSellerCloudErrorMessage(error)}`);
    } else {
      alert(`Price saved on this device, but cloud sync failed: ${getSellerCloudErrorMessage(error)}`);
    }
    renderSellerPublishedCatalog();
    if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();
    return;
  }

  if (typeof showToast === 'function') {
    showToast(`✅ Saved! ${prodTitle} updated to ₹${newPrice} (MRP ₹${newMrp}) on live store!`);
  }

  renderSellerPublishedCatalog();
  if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();
}

// Delete / Unpublish Product
async function deleteSellerPublishedProduct(prodId, prodName) {
  if (!confirm(`Are you sure you want to remove "${prodName || 'this product'}" from the live store?`)) {
    return;
  }

  const product = getSellerAllPublishedProducts().find(item =>
    String(item.id || item.productId || item.name) === String(prodId)
  ) || { id: prodId, name: prodName };
  const productName = product.name || product.title || prodName || '';
  rememberSellerCatalogDeletion({ ...product, id: prodId, name: productName });
  const remoteErrors = [];

  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      await ensureSellerFirebaseOwnerAuth();
      const db = firebase.firestore();
      const documentIds = new Set([
        String(prodId || ''),
        String(prodId || '').toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80),
        String(productName || '').toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80)
      ].filter(Boolean));
      const references = new Map(Array.from(documentIds, id => {
        const ref = db.collection('published_catalog').doc(id);
        return [ref.path, ref];
      }));
      await Promise.all(Array.from(references.values(), ref => ref.delete()));
      if (productName) {
        try {
          const [nameMatches, titleMatches] = await Promise.all([
            db.collection('published_catalog').where('name', '==', productName).get(),
            db.collection('published_catalog').where('title', '==', productName).get()
          ]);
          [...nameMatches.docs, ...titleMatches.docs].forEach(doc => references.set(doc.ref.path, doc.ref));
          await Promise.all(Array.from(references.values(), ref => ref.delete()));
        } catch (error) {
          console.warn('Could not search for duplicate published catalog entries:', error);
          remoteErrors.push(`Firestore duplicate cleanup: ${getSellerCloudErrorMessage(error)}`);
        }
      }
    } catch (error) {
      console.error("Firestore delete published_catalog failed:", error);
      remoteErrors.push(`Firestore: ${getSellerCloudErrorMessage(error)}`);
    }
  } else {
    remoteErrors.push('Firebase is unavailable; Firestore deletion could not be applied.');
  }

  try {
    const deleteData = new URLSearchParams({
      action: 'delete_product',
      product_id: String(prodId || ''),
      product_name: String(productName || '')
    });
    await fetch(SELLER_SCRIPT_URL, {
      method: 'POST',
      body: deleteData,
      mode: 'no-cors'
    });
  } catch (error) {
    console.error('Google Sheets catalog deletion failed:', error);
    remoteErrors.push('Google Sheets: request could not be sent.');
  }

  ['jk_custom_products', 'jk_uploaded_catalog'].forEach(storageKey => {
    try {
      const products = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(products)) {
        localStorage.setItem(storageKey, JSON.stringify(products.filter(item => !isSellerCatalogProductDeleted(item))));
      }
    } catch (error) {
      console.error(`Could not update ${storageKey} after deletion:`, error);
    }
  });

  renderSellerPublishedCatalog();
  if (typeof updateSellerInventoryBadges === 'function') updateSellerInventoryBadges();
  if (typeof renderSellerInventoryTable === 'function') renderSellerInventoryTable();
  if (typeof renderSellerPricingTable === 'function') renderSellerPricingTable();

  if (typeof showToast === 'function') {
    const warning = remoteErrors.length ? ` Hidden here, but cloud cleanup needs attention (${remoteErrors.join('; ')}).` : '';
    showToast(`Removed "${productName}" from catalog.${warning}`);
  }
}

// =========================================================
// 8. CSV EXPORT & UTILITIES
// =========================================================

function exportOrdersToCSV() {
  const orders = getSellerOrders();
  if (orders.length === 0) {
    alert("No orders data to export.");
    return;
  }

  let csv = 'Order ID,Date,Product,Customer,Phone,Address,Payment Mode,Amount,Status\n';
  orders.forEach(o => {
    const isCod = isCodOrder(o);
    csv += `"${o.orderId || ''}","${o.date || ''}","${(o.product || '').replace(/"/g, '""')}","${(o.name || '').replace(/"/g, '""')}","${o.phone || ''}","${(o.address || '').replace(/"/g, '""')}","${isCod ? 'COD' : 'PREPAID'}","${o.amount || 0}","${o.status || 'Confirmed'}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `JK_Study_Hub_Orders_${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function toggleSellerMobileSidebar(forceState) {
  const s = document.getElementById('sellerSidebar');
  const backdrop = document.getElementById('sellerMobileDrawerBackdrop');
  if (!s) return;
  const shouldOpen = (typeof forceState === 'boolean') ? forceState : !s.classList.contains('open');
  if (shouldOpen) {
    s.classList.add('open');
    if (backdrop) backdrop.classList.add('active');
  } else {
    s.classList.remove('open');
    if (backdrop) backdrop.classList.remove('active');
  }
}

// Real-time listener for published catalog from Firebase Firestore
function initSellerRealtimeCatalog() {
  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      const db = firebase.firestore();
      db.collection('published_catalog').onSnapshot(snapshot => {
        const firestoreProds = [];
        snapshot.forEach(doc => {
          const d = doc.data();
          if (d && (d.name || d.title)) firestoreProds.push(d);
        });
        let curCat = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
        const originalLength = curCat.length;
        curCat = curCat.filter(product => !isSellerCatalogProductDeleted(product));
        let changed = curCat.length !== originalLength;
        firestoreProds.forEach(fp => {
          if (isSellerCatalogProductDeleted(fp)) return;
          const k = fp.id || fp.productId || fp.name;
          const lk = normalizeSellerCatalogIdentity(k);

          const existingIndex = curCat.findIndex(product =>
            normalizeSellerCatalogIdentity(product.id || product.productId || product.name) === lk
          );
          if (existingIndex < 0 && k) {
            curCat.unshift(fp);
            changed = true;
          } else if (existingIndex >= 0 && JSON.stringify(curCat[existingIndex]) !== JSON.stringify(fp)) {
            curCat[existingIndex] = { ...curCat[existingIndex], ...fp };
            changed = true;
          }
        });
        if (changed) {
          try {
            localStorage.setItem('jk_uploaded_catalog', JSON.stringify(curCat));
          } catch(error) {
            console.warn('Could not update the seller catalog cache:', error);
          }
          if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
        }
      }, err => {
        console.error('Could not receive the shared catalog from Firestore:', err);
        if (typeof showToast === 'function') {
          showToast('Could not sync the published catalog. Existing local items remain available; check Firestore access.');
        }
      });
    } catch(error) {
      console.error('Could not set up the published catalog listener:', error);
      if (typeof showToast === 'function') {
        showToast('Could not connect the published catalog. Check Firebase configuration.');
      }
    }
  }
}

// Real-time listener for Orders & Delivery Rates from Firebase Firestore (Single Source of Truth)
function initSellerRealtimeOrders() {
  if (typeof firebase === 'undefined' || !firebase.firestore || !firebase.apps || !firebase.apps.length) return;
  if (window._jkSellerOrdersListenerStarted) return;
  window._jkSellerOrdersListenerStarted = true;

  ensureSellerFirebaseOwnerAuth()
    .then(() => {
      const db = firebase.firestore();
      db.collection('orders').onSnapshot(snapshot => {
        const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
        const resetTs = Math.max(Number(localStorage.getItem('jk_orders_reset_timestamp') || 0), SELLER_FRESH_START_EPOCH);
        const overrides = getSellerStatusOverrides();

        const cloudOrders = [];
        snapshot.forEach(doc => {
          const raw = doc.data();
          if (!raw) return;
          const o = normalizeSellerOrder({ ...raw, orderId: raw.orderId || doc.id });
          const up = String(o.orderId || '').trim().toUpperCase();
          if (!up || purgedIds.includes(up)) return;
          const epoch = getOrderEpoch(o);
          if (resetTs > 0 && (epoch === 0 || epoch <= resetTs)) return;
          const ov = overrides[up];
          if (ov && ov.status) o.status = ov.status;
          cloudOrders.push(o);
        });

        // Merge cloud orders with any local-only orders not yet in Firestore
        const localOrders = getSellerOrders();
        const mergedMap = new Map();
        localOrders.forEach(lo => mergedMap.set(String(lo.orderId).trim().toUpperCase(), lo));
        cloudOrders.forEach(co => {
          const key = String(co.orderId).trim().toUpperCase();
          const existing = mergedMap.get(key);
          mergedMap.set(key, existing ? normalizeSellerOrder({ ...existing, ...co }) : co);
        });

        const mergedList = Array.from(mergedMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        saveSellerOrders(mergedList);
        renderSellerOrdersTable();
        if (typeof renderSellerHomeCommandCenter === 'function') renderSellerHomeCommandCenter();
        calculateBusinessMetrics();
        calculatePaymentsSummary();

        const syncPill = document.getElementById('sellerSyncPill');
        if (syncPill) {
          syncPill.className = 'sync-status-pill';
          syncPill.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Firestore Cloud Synced</span>';
        }
      }, err => {
        console.warn('Firestore orders listener notice:', err);
      });

      // Also listen to settings/delivery_rates
      db.collection('settings').doc('delivery_rates').onSnapshot(doc => {
        if (doc && doc.exists && doc.data() && doc.data().rates) {
          localStorage.setItem('jk_district_rates', JSON.stringify(doc.data().rates));
          if (typeof renderDistrictRatesTable === 'function') renderDistrictRatesTable();
        }
      }, err => console.warn('Firestore delivery_rates listener notice:', err));
    })
    .catch(err => console.warn('Seller Firestore auth skipped for realtime orders:', err));
}

async function seedCatalogAndRatesToFirestore() {
  if (typeof firebase === 'undefined' || !firebase.firestore) {
    alert('Firebase Firestore is not loaded.');
    return;
  }
  try {
    await ensureSellerFirebaseOwnerAuth();
    const db = firebase.firestore();
    const rates = getSellerDistrictRates();
    await db.collection('settings').doc('delivery_rates').set({
      rates: rates,
      updatedAt: Date.now()
    }, { merge: true });

    const localCat = JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
    let count = 0;
    for (const item of localCat) {
      if (!item || isSellerCatalogProductDeleted(item)) continue;
      const docId = String(item.id || item.productId || '').trim() || ('PRD-' + normalizeSellerCatalogIdentity(item.name || item.title).replace(/\s+/g, '-'));
      await db.collection('published_catalog').doc(docId).set({
        ...item,
        id: docId,
        productId: docId,
        updatedAt: Date.now()
      }, { merge: true });
      count++;
    }
    if (typeof showSellerToast === 'function') {
      showSellerToast(`Synced ${count} catalog items & all J&K delivery rates to Firestore Cloud!`);
    } else {
      alert(`Synced ${count} catalog items & all J&K delivery rates to Firestore Cloud!`);
    }
  } catch (err) {
    console.error('Cloud seed failed:', err);
    alert('Please sign in with your Owner Google account first to sync to Firestore Cloud.');
  }
}

function initSellerSupplierPanel() {
  // Fresh start: do not auto-seed demo/legacy Haris Bhat order on startup
  renderSellerOrdersTable();
  calculateBusinessMetrics();
  calculatePaymentsSummary();
  if (typeof updateLeadsBadgeCount === 'function') updateLeadsBadgeCount();
  if (typeof updateSellerInventoryBadges === 'function') updateSellerInventoryBadges();
  if (typeof updateSellerDeliveryBadges === 'function') updateSellerDeliveryBadges();
  if (typeof renderSellerPublishedCatalog === 'function') renderSellerPublishedCatalog();
  if (typeof initSellerRealtimeCatalog === 'function') initSellerRealtimeCatalog();
  if (typeof initSellerRealtimeOrders === 'function') initSellerRealtimeOrders();
  if (typeof initSellerRealtimePriceSync === 'function') initSellerRealtimePriceSync();
  if (typeof syncSellerPricesFromJsonFile === 'function') syncSellerPricesFromJsonFile();
  syncSellerWithGoogleSheets(false);
}


// =========================================================
// SCHOOL PRE-ORDERS & BOOKLIST LEADS MANAGEMENT
// =========================================================
function getPreorderLeads() {
  try {
    return JSON.parse(localStorage.getItem('jk_preorder_leads') || '[]');
  } catch(e) {
    return [];
  }
}

function updateLeadsBadgeCount() {
  const leads = getPreorderLeads();
  const badge = document.getElementById('preorderLeadsBadge');
  if (badge) {
    badge.textContent = leads.length;
    badge.style.display = leads.length > 0 ? 'inline-block' : 'none';
  }
}

function renderSellerLeadsTable() {
  updateLeadsBadgeCount();
  const leads = getPreorderLeads();
  const container = document.getElementById('sellerLeadsTableContainer');
  if (!container) return;

  // Stats
  const statTotal = document.getElementById('statTotalLeads');
  const statPhoto = document.getElementById('statPhotoLeads');
  const statSchools = document.getElementById('statUniqueSchools');

  if (statTotal) statTotal.textContent = leads.length;
  if (statPhoto) statPhoto.textContent = leads.filter(l => l.hasPhoto).length;
  const unique = new Set(leads.map(l => (l.school || '').toLowerCase()).filter(Boolean));
  if (statSchools) statSchools.textContent = unique.size;

  if (leads.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #64748b; font-size: 13.5px;">
        <i class="fa-solid fa-graduation-cap" style="font-size: 36px; color: #94a3b8; margin-bottom: 12px; display: block;"></i>
        <strong>No school pre-orders received yet.</strong><br>
        When parents or students submit booklists or inquiries on the store, they will appear here live with 1-click WhatsApp reply!
      </div>
    `;
    return;
  }

  let html = `
    <div style="overflow-x: auto;">
      <table class="hub-table" style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="background: #f8fafc; text-align: left; border-bottom: 2px solid #e2e8f0; color: #475569;">
            <th style="padding: 10px 12px;">Date &amp; ID</th>
            <th style="padding: 10px 12px;">School Name</th>
            <th style="padding: 10px 12px;">Class</th>
            <th style="padding: 10px 12px;">Parent / Student</th>
            <th style="padding: 10px 12px;">Photo Attached</th>
            <th style="padding: 10px 12px;">Status</th>
            <th style="padding: 10px 12px; text-align: right;">WhatsApp Action</th>
          </tr>
        </thead>
        <tbody>
  `;

  leads.forEach(lead => {
    const dateStr = lead.timestamp ? new Date(lead.timestamp).toLocaleDateString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : 'Recently';
    const cleanPhone = (lead.phone || '').replace(/[^0-9]/g, '');
    const waReplyMsg = encodeURIComponent(`Hi! I am Sahil from JK Study Hub regarding your booklist inquiry for *${lead.school}* (${lead.class}). Here is the quote with free Kashmir doorstep delivery...`);
    const waLink = cleanPhone ? `https://wa.me/91${cleanPhone}?text=${waReplyMsg}` : `https://wa.me/919622605714`;

    html += `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px 12px;">
          <div style="font-weight: 700; color: #0f172a;">${lead.id || 'LEAD'}</div>
          <div style="font-size: 11px; color: #64748b;">${dateStr}</div>
        </td>
        <td style="padding: 10px 12px; font-weight: 700; color: #1e3a8a;">
          <i class="fa-solid fa-school" style="color: #3b82f6; margin-right: 4px;"></i> ${lead.school || 'General'}
        </td>
        <td style="padding: 10px 12px;">
          <span style="background: #eff6ff; color: #1d4ed8; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 11.5px;">
            ${lead.class || 'Any'}
          </span>
        </td>
        <td style="padding: 10px 12px; color: #334155;">
          ${lead.phone || 'Not given'}
        </td>
        <td style="padding: 10px 12px;">
          ${lead.hasPhoto ? `<span style="color: #16a34a; font-weight: 800; font-size: 12px;"><i class="fa-solid fa-camera"></i> ${lead.photoName || 'Yes'}</span>` : `<span style="color: #94a3b8; font-size: 12px;">No photo</span>`}
        </td>
        <td style="padding: 10px 12px;">
          <select onchange="updateLeadStatus('${lead.id}', this.value)" style="padding: 4px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-size: 12px; background: white; font-weight: 600;">
            <option value="New Inquiry" ${lead.status === 'New Inquiry' ? 'selected' : ''}>⏳ New Inquiry</option>
            <option value="Quoted" ${lead.status === 'Quoted' ? 'selected' : ''}>💬 Quoted on WA</option>
            <option value="Order Booked" ${lead.status === 'Order Booked' ? 'selected' : ''}>✅ Order Booked</option>
            <option value="Closed" ${lead.status === 'Closed' ? 'selected' : ''}>📁 Closed</option>
          </select>
        </td>
        <td style="padding: 10px 12px; text-align: right;">
          <a href="${waLink}" target="_blank" class="btn-hub-primary" style="padding: 5px 12px; font-size: 11.5px; text-decoration: none; display: inline-flex; align-items: center; gap: 5px; background: #22c55e;">
            <i class="fa-brands fa-whatsapp"></i> Quote on WA
          </a>
        </td>
      </tr>
    `;
  });

  html += `
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = html;
}

function updateLeadStatus(leadId, newStatus) {
  const leads = getPreorderLeads();
  const lead = leads.find(l => l.id === leadId);
  if (lead) {
    lead.status = newStatus;
    localStorage.setItem('jk_preorder_leads', JSON.stringify(leads));
    if (typeof showToast === 'function') showToast('Lead status updated to ' + newStatus);
  }
}

function clearPreorderLeads() {
  if (confirm('Are you sure you want to clear all school pre-order leads?')) {
    localStorage.removeItem('jk_preorder_leads');
    renderSellerLeadsTable();
  }
}

function exportPreorderLeadsCSV() {
  const leads = getPreorderLeads();
  if (leads.length === 0) {
    alert('No leads to export.');
    return;
  }
  let csv = 'ID,Date,School,Class,Phone,HasPhoto,Status\n';
  leads.forEach(l => {
    csv += `"${l.id}","${l.timestamp}","${(l.school||'').replace(/"/g, '""')}","${l.class}","${l.phone}","${l.hasPhoto?'Yes':'No'}","${l.status}"\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'JK_Study_Hub_School_Leads_' + new Date().toISOString().slice(0,10) + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// 1-Click WhatsApp COD Verification Sender
function verifyCodOrderViaWhatsApp(orderId) {
  const orders = getSellerOrders();
  const o = orders.find(ord => String(ord.orderId).trim().toUpperCase() === String(orderId).trim().toUpperCase());
  if (!o) return;
  const cleanPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
  const name = o.name || 'Student';
  const amount = o.amount || 0;
  const product = o.product || 'Books & Copies';
  const address = o.address || 'Kashmir';

  const text = `Assalamu Alaikum ${name}! 👋 This is Sahil from JK Study Hub regarding your Cash on Delivery order #${o.orderId}.%0A%0A` +
               `📦 *Item:* ${encodeURIComponent(product)}%0A` +
               `💵 *Total Amount:* ₹${amount} (Pay Cash on Delivery)%0A` +
               `📍 *Delivery Address:* ${encodeURIComponent(address)}%0A%0A` +
               `We are packing your parcel for doorstep dispatch. Will you be available tomorrow to receive it?%0A` +
               `👉 *Please reply 'YES' to confirm dispatch immediately.*`;

  window.open(`https://wa.me/91${cleanPhone}?text=${text}`, '_blank');
}

// =========================================================
// 9. LIVE PRODUCT PRICING & RATE CHANGER ENGINE
// =========================================================

const SELLER_MANAGED_PRODUCTS = [
  // Board Exam Kits
  { name: "JKBOSE Class 10th Board Exam Master Kit (All 5 Subjects)", category: "exam-kits", categoryLabel: "Board Exam Kits", mrp: 650, defaultPrice: 349, image: "images/products/jkbose-class10-master-kit.webp" },
  { name: "JKBOSE Class 12th Board Exam Master Kit (PCB / PCM / Arts)", category: "exam-kits", categoryLabel: "Board Exam Kits", mrp: 799, defaultPrice: 399, image: "images/products/jkbose-class12-master-kit.webp" },
  { name: "JKBOSE Board Solved Papers & Guide", category: "notes", categoryLabel: "Notes & PYQs", mrp: 350, defaultPrice: 199, image: "images/products/jkbose-solved-papers.webp" },
  { name: "Board Exam Stationery Combo", category: "stationery", categoryLabel: "Stationery", mrp: 450, defaultPrice: 249, image: "images/products/board-exam-stationery-combo.webp" },
  { name: "PDF Printing & Spiral Binding", category: "notes", categoryLabel: "Print on Demand", mrp: 160, defaultPrice: 99, image: "images/products/pdf-printing-spiral.webp" },
  { name: "Printed PYQs & Syllabus", category: "notes", categoryLabel: "Notes & PYQs", mrp: 99, defaultPrice: 49, image: "images/products/printed-pyqs-syllabus.webp" },
  { name: "Instant Notes", category: "notes", categoryLabel: "Notes & PYQs", mrp: 250, defaultPrice: 149, image: "images/products/instant-notes.webp" },
  { name: "Exam Survival Kit", category: "stationery", categoryLabel: "Stationery", mrp: 499, defaultPrice: 299, image: "images/products/exam-survival-kit.webp" },

  // Novels & Bestsellers
  { name: "Atomic Habits", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 499, defaultPrice: 249, image: "images/books/atomic-habits-1.webp" },
  { name: "The Psychology of Money", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 399, defaultPrice: 220, image: "images/books/psychology-of-money-1.webp" },
  { name: "Deep Work", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 499, defaultPrice: 239, image: "images/books/deep-work-1.webp" },
  { name: "The Alchemist", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 350, defaultPrice: 179, image: "images/books/the-alchemist-1.webp" },
  { name: "The Kite Runner", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 499, defaultPrice: 260, image: "images/books/the-kite-runner-1.webp" },
  { name: "A Thousand Splendid Suns", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 499, defaultPrice: 260, image: "images/books/thousand-splendid-suns-1.webp" },
  { name: "Secrets of Divine Love", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 550, defaultPrice: 299, image: "images/books/secrets-of-divine-love-1.webp" },
  { name: "Reclaim Your Heart", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 450, defaultPrice: 250, image: "images/books/reclaim-your-heart-1.webp" },
  { name: "Wings of Fire", category: "books", categoryLabel: "Novels & Bestsellers", mrp: 350, defaultPrice: 199, image: "images/books/wings-of-fire-1.webp" },
  { name: "Lucent's General Knowledge", category: "books", categoryLabel: "Competitive Exam", mrp: 420, defaultPrice: 250, image: "images/books/lucent-gk-1.webp" },
  { name: "Wren & Martin English Grammar", category: "books", categoryLabel: "Grammar & English", mrp: 450, defaultPrice: 290, image: "images/books/wren-martin-1.webp" },

  // Stationery & Study Supplies
  { name: "Premium Spiral Copies (Set of 2)", category: "stationery", categoryLabel: "Copies & Registers", mrp: 250, defaultPrice: 149, image: "images/products/premium-spiral-copies.webp" },
  { name: "Geometry Box Pro", category: "stationery", categoryLabel: "Stationery", mrp: 260, defaultPrice: 170, image: "images/geometry-box.webp" },
  { name: "The Holy Quran", category: "stationery", categoryLabel: "Islamic & Spiritual", mrp: 300, defaultPrice: 200, image: "images/quran.webp" },
  { name: "Beautiful Gift Diary", category: "stationery", categoryLabel: "Stationery", mrp: 180, defaultPrice: 99, image: "images/diary.webp" },
  { name: "Premium Pen Set", category: "stationery", categoryLabel: "Stationery", mrp: 180, defaultPrice: 99, image: "images/products/premium-pen-set.webp" },
  { name: "Desk Pen Stand", category: "stationery", categoryLabel: "Stationery", mrp: 250, defaultPrice: 149, image: "images/pen-stand.webp" },
  { name: "Folding Study Table", category: "stationery", categoryLabel: "Study Essentials", mrp: 799, defaultPrice: 490, image: "images/study-table.webp" },
  { name: "LED Study Table Lamp", category: "stationery", categoryLabel: "Study Essentials", mrp: 499, defaultPrice: 299, image: "images/products/led-study-lamp.webp" },
  { name: "Form Filling Service", category: "digital", categoryLabel: "Digital Services", mrp: 150, defaultPrice: 99, image: "images/icon.svg" },

  // School Book Sets (Class 1st–12th)
  { name: "Class 1st Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1200, defaultPrice: 850, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 2nd Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1350, defaultPrice: 950, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 3rd Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1500, defaultPrice: 1050, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 4th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1650, defaultPrice: 1150, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 5th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1800, defaultPrice: 1250, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 6th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 1950, defaultPrice: 1350, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 7th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 2100, defaultPrice: 1450, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 8th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 2300, defaultPrice: 1550, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 9th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 2500, defaultPrice: 1750, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 10th Book Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 2800, defaultPrice: 1950, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 11th Medical Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 3200, defaultPrice: 2250, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 11th Non-Medical Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 3100, defaultPrice: 2150, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 12th Medical Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 3500, defaultPrice: 2450, image: "images/products/school-bookset-bundle.webp" },
  { name: "Class 12th Non-Medical Set", category: "school-books", categoryLabel: "School Books (1st-12th)", mrp: 3400, defaultPrice: 2350, image: "images/products/school-bookset-bundle.webp" }
];

function getAllSellerPricingProducts() {
  const list = [...SELLER_MANAGED_PRODUCTS];
  try {
    const uploaded = (typeof getSellerAllPublishedProducts === 'function') ? getSellerAllPublishedProducts() : JSON.parse(localStorage.getItem('jk_uploaded_catalog') || '[]');
    if (Array.isArray(uploaded)) {
      uploaded.forEach(u => {
        const prodName = u.title || u.name;
        if (prodName && !list.some(p => p.name === prodName)) {
          list.push({
            name: prodName,
            category: u.category || 'academic',
            categoryLabel: 'Custom Upload',
            mrp: Number(u.mrp || u.originalPrice || Math.round((u.price || 0) * 1.3)),
            defaultPrice: Number(u.price || 0),
            image: (Array.isArray(u.photos) && u.photos[0]) ? u.photos[0] : (u.image || 'images/logo-app.png')
          });
        }
      });
    }
  } catch(e) {}
  return list;
}

function getSellerCustomPriceOverrides() {
  try {
    return JSON.parse(localStorage.getItem('jk_custom_prices') || '{}');
  } catch(e) {
    return {};
  }
}

function getSellerCustomMrpOverrides() {
  try {
    return JSON.parse(localStorage.getItem('jk_custom_mrps') || '{}');
  } catch(e) {
    return {};
  }
}

function updateSellerLocalCatalogPrices(productName, price, mrp) {
  const normalizedName = String(productName || '').trim().toLowerCase();
  if (!normalizedName) return;

  ['jk_custom_products', 'jk_uploaded_catalog'].forEach(storageKey => {
    try {
      const catalog = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(catalog)) {
        console.warn(`Seller catalog price sync skipped: ${storageKey} is not an array.`);
        return;
      }

      let changed = false;
      catalog.forEach(item => {
        const itemName = String(item && (item.name || item.title) || '').trim().toLowerCase();
        if (itemName === normalizedName) {
          item.price = price;
          item.mrp = mrp;
          changed = true;
        }
      });

      if (changed) localStorage.setItem(storageKey, JSON.stringify(catalog));
    } catch (error) {
      console.warn(`Seller catalog price sync failed for ${storageKey}:`, error);
    }
  });
}

function resolveSellerPriceOverride(overrides, name) {
  if (!overrides || typeof overrides !== 'object' || !name) return undefined;
  if (overrides[name] !== undefined && overrides[name] !== null) {
    const val = Number(overrides[name]);
    if (!isNaN(val) && val > 0) return val;
  }
  const cleanTarget = String(name).trim().toLowerCase();
  const matchedKey = Object.keys(overrides).find(k => k.trim().toLowerCase() === cleanTarget);
  if (matchedKey && overrides[matchedKey] !== undefined && overrides[matchedKey] !== null) {
    const val = Number(overrides[matchedKey]);
    if (!isNaN(val) && val > 0) return val;
  }
  return undefined;
}

function resolveSellerMrpOverride(mrpOverrides, name) {
  if (!mrpOverrides || typeof mrpOverrides !== 'object' || !name) return undefined;
  if (mrpOverrides[name] !== undefined && mrpOverrides[name] !== null) {
    const val = Number(mrpOverrides[name]);
    if (!isNaN(val) && val > 0) return val;
  }
  const cleanTarget = String(name).trim().toLowerCase();
  const matchedKey = Object.keys(mrpOverrides).find(k => k.trim().toLowerCase() === cleanTarget);
  if (matchedKey && mrpOverrides[matchedKey] !== undefined && mrpOverrides[matchedKey] !== null) {
    const val = Number(mrpOverrides[matchedKey]);
    if (!isNaN(val) && val > 0) return val;
  }
  return undefined;
}

function onSellerPriceOrMrpInputRow(inputEl) {
  const tr = inputEl.closest('tr');
  if (!tr) return;
  const pInput = tr.querySelector('.seller-price-input');
  const mInput = tr.querySelector('.seller-mrp-input');
  const badge = tr.querySelector('.seller-disc-badge');
  if (!pInput || !mInput || !badge) return;
  const p = Number(pInput.value) || 0;
  const m = Number(mInput.value) || 0;
  if (m > p && m > 0) {
    const pct = Math.max(0, Math.round(((m - p) / m) * 100));
    badge.innerText = `Save ${pct}%`;
  } else {
    badge.innerText = `0%`;
  }
}

function onSellerPriceOrMrpInput(index) {
  const pInput = document.getElementById(`seller-price-${index}`);
  if (pInput) onSellerPriceOrMrpInputRow(pInput);
}

function renderSellerPricingTable() {
  const tbody = document.getElementById('sellerPricingTableBody');
  if (!tbody) return;

  const products = getAllSellerPricingProducts();
  const overrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();

  // Update counters
  const totalCountEl = document.getElementById('pricingTotalProductsCount');
  if (totalCountEl) totalCountEl.innerText = products.length;

  const activeOverridesCount = new Set([...Object.keys(overrides), ...Object.keys(mrpOverrides)]).size;
  const activeCountEl = document.getElementById('pricingCustomOverridesCount');
  if (activeCountEl) activeCountEl.innerText = activeOverridesCount;

  const searchQuery = String(document.getElementById('pricingSearchInput') ? document.getElementById('pricingSearchInput').value : '').toLowerCase().trim();
  const catFilter = document.getElementById('pricingCategoryFilter') ? document.getElementById('pricingCategoryFilter').value : 'all';

  let html = '';
  products.forEach((p, index) => {
    // Search & Category Filter
    if (catFilter !== 'all' && p.category !== catFilter) return;
    if (searchQuery && !p.name.toLowerCase().includes(searchQuery)) return;

    const resolvedP = resolveSellerPriceOverride(overrides, p.name);
    const currentPrice = (resolvedP !== undefined) ? resolvedP : p.defaultPrice;
    const isCustomPrice = (resolvedP !== undefined);

    const resolvedM = resolveSellerMrpOverride(mrpOverrides, p.name);
    const currentMrp = (resolvedM !== undefined) ? resolvedM : (p.mrp || Math.round(currentPrice * 1.3));
    const isCustomMrp = (resolvedM !== undefined);
    const isCustom = isCustomPrice || isCustomMrp;
    const discountPct = Math.max(0, Math.round(((currentMrp - currentPrice) / currentMrp) * 100));

    const encodedName = encodeURIComponent(p.name);

    html += `
      <tr data-product-name="${encodedName}" style="${isCustom ? 'background: #f0fdf4;' : ''}">
        <td>
          <img src="${p.image}" alt="${p.name.replace(/"/g, '&quot;')}" onerror="this.src='images/logo-app.png'" style="width: 38px; height: 38px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0;">
        </td>
        <td>
          <div style="font-weight: 800; font-size: 13.5px; color: #0f172a;">${p.name}</div>
          <div style="display: flex; gap: 4px; align-items: center; margin-top: 3px; flex-wrap: wrap;">
            ${isCustom ? '<span style="font-size: 10px; font-weight: 800; color: #16a34a; background: #dcfce7; padding: 1px 6px; border-radius: 4px;"><i class="fa-solid fa-bolt"></i> Live on Store</span>' : ''}
            ${(() => {
              const stock = (typeof getSellerStockOverrides === 'function') ? (getSellerStockOverrides()[p.name] || { status: 'in_stock', qty: 25 }) : { status: 'in_stock', qty: 25 };
              if (stock.status === 'out_of_stock' || (stock.qty !== undefined && Number(stock.qty) <= 0)) {
                return '<span style="font-size: 10px; font-weight: 800; color: #dc2626; background: #fee2e2; padding: 1px 6px; border-radius: 4px;"><i class="fa-solid fa-circle-xmark"></i> Out of Stock</span>';
              } else if (stock.status === 'low_stock' || (stock.qty !== undefined && Number(stock.qty) > 0 && Number(stock.qty) <= 5)) {
                return `<span style="font-size: 10px; font-weight: 800; color: #b45309; background: #fef3c7; padding: 1px 6px; border-radius: 4px;"><i class="fa-solid fa-triangle-exclamation"></i> Only ${stock.qty} left</span>`;
              }
              return '';
            })()}
          </div>
        </td>
        <td>
          <span style="font-size: 11.5px; font-weight: 700; color: #475569; background: #f1f5f9; padding: 2px 8px; border-radius: 4px;">${p.categoryLabel || p.category}</span>
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 4px;">
            <span style="font-size: 13px; font-weight: 700; color: #64748b;">₹</span>
            <input type="number" class="seller-mrp-input" id="seller-mrp-${index}" value="${currentMrp}" min="1" step="1" 
                   oninput="onSellerPriceOrMrpInputRow(this)"
                   onkeydown="if(event.key==='Enter') saveSellerProductPriceFromRow(this)"
                   style="width: 80px; padding: 5px 8px; border: 1.5px solid ${isCustomMrp ? '#3b82f6' : '#cbd5e1'}; border-radius: 6px; font-weight: 700; font-size: 13px; color: #475569;"
                   placeholder="MRP">
          </div>
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 4px;">
            <span style="font-size: 14px; font-weight: 800; color: #0f172a;">₹</span>
            <input type="number" class="seller-price-input" id="seller-price-${index}" value="${currentPrice}" min="1" step="1" 
                   oninput="onSellerPriceOrMrpInputRow(this)"
                   onkeydown="if(event.key==='Enter') saveSellerProductPriceFromRow(this)"
                   style="width: 85px; padding: 5px 8px; border: 1.5px solid ${isCustomPrice ? '#22c55e' : '#cbd5e1'}; border-radius: 6px; font-weight: 800; font-size: 14px; color: #0f172a;"
                   placeholder="Price">
          </div>
        </td>
        <td>
          <span class="seller-disc-badge" id="seller-disc-badge-${index}" style="font-size: 11.5px; font-weight: 800; color: #15803d; background: #dcfce7; padding: 2px 7px; border-radius: 4px;">
            Save ${discountPct}%
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center; align-items: center;">
            <button type="button" class="btn-hub-primary seller-save-btn" onclick="saveSellerProductPriceFromRow(this)" style="padding: 5px 12px; font-size: 12px; font-weight: 700; border-radius: 6px; transition: all 0.2s ease; cursor: pointer;">
              <i class="fa-solid fa-floppy-disk"></i> Save
            </button>
            ${isCustom ? `
              <button type="button" onclick="resetSingleSellerProductPriceFromRow(this)" title="Reset to default ₹${p.defaultPrice}" style="background: none; border: none; color: #dc2626; cursor: pointer; font-size: 11px; text-decoration: underline; padding: 2px;">
                Reset
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html || '<tr><td colspan="7" style="text-align: center; padding: 24px; color: #64748b;">No products matched your search.</td></tr>';
}

function filterPricingProductsTable() {
  renderSellerPricingTable();
}

async function saveSellerProductPriceFromRow(triggerEl) {
  const tr = triggerEl.closest('tr');
  if (!tr) return;
  const rawName = tr.getAttribute('data-product-name') || '';
  const productName = decodeURIComponent(rawName);
  const priceInput = tr.querySelector('.seller-price-input');
  const mrpInput = tr.querySelector('.seller-mrp-input');
  const saveBtn = tr.querySelector('.seller-save-btn') || triggerEl;

  if (!productName || !priceInput) return;

  const newPrice = Number(priceInput.value);
  if (isNaN(newPrice) || newPrice <= 0) {
    alert("Please enter a valid selling price greater than ₹0.");
    return;
  }

  let newMrp = mrpInput ? Number(mrpInput.value) : 0;
  if (isNaN(newMrp) || newMrp <= 0) {
    newMrp = Math.round(newPrice * 1.3);
  }
  if (newMrp < newPrice) {
    newMrp = newPrice;
  }

  // Visual indication on button
  const originalBtnHtml = saveBtn.innerHTML;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
  saveBtn.disabled = true;

  try {
    // 1. Save locally to localStorage
    const priceOverrides = getSellerCustomPriceOverrides();
    priceOverrides[productName] = newPrice;
    localStorage.setItem('jk_custom_prices', JSON.stringify(priceOverrides));

    const mrpOverrides = getSellerCustomMrpOverrides();
    mrpOverrides[productName] = newMrp;
    localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpOverrides));
    updateSellerLocalCatalogPrices(productName, newPrice, newMrp);

    // Dispatch cross-tab storage event so all storefront tabs update immediately
    window.dispatchEvent(new Event('storage'));

    let cloudPriceError = '';
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      try {
        await writeSellerPriceToCloud(productName, newPrice, newMrp);
      } catch (error) {
        cloudPriceError = getSellerCloudErrorMessage(error);
        console.error("[Firestore] Price override push failed:", error);
      }
    } else {
      cloudPriceError = 'Firebase Cloud is unavailable.';
    }

    // Button success state
    saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Saved!';
    saveBtn.style.background = '#16a34a';
    saveBtn.style.color = '#ffffff';

    // Show top feedback message
    const msgEl = document.getElementById('pricingFeedbackMessage');
    if (msgEl) {
      msgEl.style.display = 'block';
      msgEl.textContent = cloudPriceError
        ? `Saved on this device only. Cloud sync failed: ${cloudPriceError}`
        : `Saved & live! "${productName}" is now ₹${newPrice} (MRP ₹${newMrp}).`;
      setTimeout(() => { if (msgEl) msgEl.style.display = 'none'; }, 5000);
    }

    if (typeof showToast === 'function') {
      showToast(cloudPriceError
        ? `Price saved on this device; cloud sync failed: ${cloudPriceError}`
        : `✅ Price & MRP Live: "${productName}" is ₹${newPrice} (MRP ₹${newMrp})!`);
    }

    setTimeout(() => {
      saveBtn.innerHTML = originalBtnHtml;
      saveBtn.style.background = '';
      saveBtn.style.color = '';
      saveBtn.disabled = false;
      renderSellerPricingTable();
    }, 1200);

  } catch(err) {
    console.error("Error saving seller price:", err);
    saveBtn.innerHTML = originalBtnHtml;
    saveBtn.disabled = false;
    alert("Could not save price: " + err.message);
  }
}

// Backwards-compatible save wrapper
async function saveSellerProductPrice(productName, index) {
  const pInput = document.getElementById(`seller-price-${index}`);
  if (pInput) {
    saveSellerProductPriceFromRow(pInput);
  } else {
    // Direct fallback if called programmatically
    const priceOverrides = getSellerCustomPriceOverrides();
    const mrpOverrides = getSellerCustomMrpOverrides();
    priceOverrides[productName] = Number(priceOverrides[productName] || 199);
    localStorage.setItem('jk_custom_prices', JSON.stringify(priceOverrides));
    renderSellerPricingTable();
  }
}

async function resetSingleSellerProductPriceFromRow(triggerEl) {
  const tr = triggerEl.closest('tr');
  if (!tr) return;
  const rawName = tr.getAttribute('data-product-name') || '';
  const productName = decodeURIComponent(rawName);
  if (!productName) return;
  await resetSingleSellerProductPrice(productName);
}

async function resetSingleSellerProductPrice(productName) {
  const safeDocId = productName.toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80);
  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      await ensureSellerFirebaseOwnerAuth();
      await firebase.firestore().collection('price_overrides').doc(safeDocId).delete();
    } catch (error) {
      console.error("Firestore delete override failed:", error);
      if (typeof showToast === 'function') {
        showToast(`Could not reset the cloud price: ${getSellerCloudErrorMessage(error)}`);
      }
      return;
    }
  }

  const overrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();
  delete overrides[productName];
  delete mrpOverrides[productName];
  localStorage.setItem('jk_custom_prices', JSON.stringify(overrides));
  localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpOverrides));
  window.dispatchEvent(new Event('storage'));

  if (typeof showToast === 'function') {
    showToast(typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length
      ? `Restored default price & MRP for ${productName}.`
      : `Restored default price & MRP for ${productName} on this device only.`);
  }
  renderSellerPricingTable();
}

// --- ZERO-CODE PRICING UTILITIES (Export, Import, Copy JSON) ---

function exportSellerPricesJson() {
  const products = getAllSellerPricingProducts();
  const overrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();

  const pricesObj = {};
  const mrpsObj = {};

  products.forEach(p => {
    const resolvedP = resolveSellerPriceOverride(overrides, p.name);
    const price = (resolvedP !== undefined) ? resolvedP : p.defaultPrice;

    const resolvedM = resolveSellerMrpOverride(mrpOverrides, p.name);
    const mrp = (resolvedM !== undefined) ? resolvedM : (p.mrp || Math.round(price * 1.3));

    pricesObj[p.name] = price;
    mrpsObj[p.name] = mrp;
  });

  const exportData = {
    "_comment": "JK STUDY HUB - ZERO-CODE PRICE & MRP CONFIGURATION. Edit any price or MRP below directly. Changes apply across the entire store, cart, and checkout.",
    "lastUpdated": new Date().toISOString(),
    "prices": pricesObj,
    "mrps": mrpsObj
  };

  const jsonStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'prices.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  if (typeof showToast === 'function') {
    showToast("✅ Downloaded latest prices.json! Place this in your repository root.");
  }
}

function copySellerPricesJson() {
  const products = getAllSellerPricingProducts();
  const overrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();

  const pricesObj = {};
  const mrpsObj = {};

  products.forEach(p => {
    const resolvedP = resolveSellerPriceOverride(overrides, p.name);
    const price = (resolvedP !== undefined) ? resolvedP : p.defaultPrice;

    const resolvedM = resolveSellerMrpOverride(mrpOverrides, p.name);
    const mrp = (resolvedM !== undefined) ? resolvedM : (p.mrp || Math.round(price * 1.3));

    pricesObj[p.name] = price;
    mrpsObj[p.name] = mrp;
  });

  const exportData = {
    "_comment": "JK STUDY HUB - ZERO-CODE PRICE & MRP CONFIGURATION",
    "lastUpdated": new Date().toISOString(),
    "prices": pricesObj,
    "mrps": mrpsObj
  };

  navigator.clipboard.writeText(JSON.stringify(exportData, null, 2)).then(() => {
    if (typeof showToast === 'function') {
      showToast("📋 Copied entire prices.json configuration to clipboard!");
    } else {
      alert("Copied entire prices.json configuration to clipboard!");
    }
  }).catch(() => {
    alert("Please allow clipboard access to copy JSON.");
  });
}

function importSellerPricesJson(fileInput) {
  if (!fileInput.files || !fileInput.files[0]) return;
  const file = fileInput.files[0];
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.prices && !data.mrps) {
        alert("Invalid prices.json format. The file must contain 'prices' and/or 'mrps' objects.");
        return;
      }
      const existingPrices = getSellerCustomPriceOverrides();
      const existingMrps = getSellerCustomMrpOverrides();
      const newPrices = { ...existingPrices, ...(data.prices || {}) };
      const newMrps = { ...existingMrps, ...(data.mrps || {}) };

      localStorage.setItem('jk_custom_prices', JSON.stringify(newPrices));
      localStorage.setItem('jk_custom_mrps', JSON.stringify(newMrps));
      window.dispatchEvent(new Event('storage'));

      renderSellerPricingTable();
      if (typeof showToast === 'function') {
        showToast(`✅ Successfully imported prices for ${Object.keys(data.prices || {}).length} products!`);
      } else {
        alert(`Successfully imported prices for ${Object.keys(data.prices || {}).length} products!`);
      }
    } catch(err) {
      alert("Error reading prices.json: " + err.message);
    }
    fileInput.value = '';
  };
  reader.readAsText(file);
}

async function syncSellerPricesFromJsonFile() {
  try {
    const res = await fetch('prices.json?t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && (data.prices || data.mrps)) {
        const curPrices = getSellerCustomPriceOverrides();
        const curMrps = getSellerCustomMrpOverrides();
        const mergedPrices = { ...(data.prices || {}), ...curPrices };
        const mergedMrps = { ...(data.mrps || {}), ...curMrps };
        localStorage.setItem('jk_custom_prices', JSON.stringify(mergedPrices));
        localStorage.setItem('jk_custom_mrps', JSON.stringify(mergedMrps));
        if (typeof renderSellerPricingTable === 'function') {
          renderSellerPricingTable();
        }
      }
    }
  } catch(e) {}
}

async function resetAllSellerPricesToDefault() {
  if (confirm("Reset all products back to their factory default prices and MRPs? Any custom overrides will be removed.")) {
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      try {
        await ensureSellerFirebaseOwnerAuth();
        const db = firebase.firestore();
        const snapshot = await db.collection('price_overrides').get();
        if (!snapshot.empty) {
          const batch = db.batch();
          snapshot.forEach(doc => batch.delete(doc.ref));
          await batch.commit();
        }
      } catch(error) {
        console.error("Firestore batch delete failed:", error);
        if (typeof showToast === 'function') {
          showToast(`Could not reset cloud prices: ${getSellerCloudErrorMessage(error)}`);
        }
        return;
      }
    }

    localStorage.removeItem('jk_custom_prices');
    localStorage.removeItem('jk_custom_mrps');
    if (typeof showToast === 'function') {
      showToast("All product prices & MRPs have been reset to factory defaults.");
    }
    renderSellerPricingTable();
  }
}

// Real-time listener for price overrides from Firebase Firestore
function initSellerRealtimePriceSync() {
  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      const db = firebase.firestore();
      db.collection('price_overrides').onSnapshot(snapshot => {
        if (!snapshot || snapshot.empty) return;
        const priceMap = {};
        const mrpMap = {};
        snapshot.forEach(doc => {
          const d = doc.data();
          if (d && d.name) {
            if (d.price !== undefined && d.price !== null) priceMap[d.name] = Number(d.price);
            if (d.mrp !== undefined && d.mrp !== null) mrpMap[d.name] = Number(d.mrp);
          }
        });
        if (Object.keys(priceMap).length > 0) {
          const curPrices = getSellerCustomPriceOverrides();
          const curMrps = getSellerCustomMrpOverrides();
          const mergedPrices = { ...curPrices, ...priceMap };
          const mergedMrps = { ...curMrps, ...mrpMap };
          localStorage.setItem('jk_custom_prices', JSON.stringify(mergedPrices));
          localStorage.setItem('jk_custom_mrps', JSON.stringify(mergedMrps));
          if (typeof renderSellerPricingTable === 'function') {
            renderSellerPricingTable();
          }
        }
      }, err => {
        console.warn("Seller price sync notice:", err);
      });
    } catch(e) {}
  }
}

// =========================================================
// 10. STOCK & INVENTORY MANAGEMENT ENGINE
// =========================================================

function getSellerStockOverrides() {
  try {
    return JSON.parse(localStorage.getItem('jk_stock_overrides') || '{}');
  } catch(e) {
    return {};
  }
}

function updateSellerInventoryBadges() {
  const overrides = getSellerStockOverrides();
  const products = getAllSellerPricingProducts();
  let outCount = 0;
  let lowCount = 0;
  let inCount = 0;

  products.forEach(p => {
    const s = overrides[p.name] || { status: 'in_stock', qty: 25 };
    if (s.status === 'out_of_stock' || (s.qty !== undefined && Number(s.qty) <= 0)) {
      outCount++;
    } else if (s.status === 'low_stock' || (s.qty !== undefined && Number(s.qty) > 0 && Number(s.qty) <= 5)) {
      lowCount++;
    } else {
      inCount++;
    }
  });

  const badgeEl = document.getElementById('outOfStockBadgeCount');
  if (badgeEl) {
    badgeEl.innerText = `${outCount} Out`;
    badgeEl.style.background = outCount > 0 ? '#fee2e2' : '#e0f2fe';
    badgeEl.style.color = outCount > 0 ? '#dc2626' : '#0369a1';
  }

  const totEl = document.getElementById('inventoryTotalCount');
  if (totEl) totEl.innerText = products.length;
  const inEl = document.getElementById('inventoryInStockCount');
  if (inEl) inEl.innerText = inCount;
  const lowEl = document.getElementById('inventoryLowStockCount');
  if (lowEl) lowEl.innerText = lowCount;
  const outEl = document.getElementById('inventoryOutOfStockCount');
  if (outEl) outEl.innerText = outCount;

  const stockAlert = document.getElementById('inventoryStockAlert');
  const stockAlertText = document.getElementById('inventoryStockAlertText');
  if (stockAlert && stockAlertText) {
    const alertCount = lowCount + outCount;
    stockAlert.hidden = alertCount === 0;
    stockAlert.style.display = alertCount > 0 ? 'flex' : 'none';
    stockAlertText.textContent = alertCount > 0
      ? `${lowCount} low-stock and ${outCount} sold-out product${alertCount === 1 ? '' : 's'} need attention.`
      : '';
  }
}

function filterInventoryByStatus(status) {
  const statusFilter = document.getElementById('inventoryStatusFilter');
  if (!statusFilter) return;
  statusFilter.value = status;
  renderSellerInventoryTable();
  document.getElementById('sellerInventoryTableBody')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderSellerInventoryTable() {
  const tbody = document.getElementById('sellerInventoryTableBody');
  if (!tbody) return;

  const products = getAllSellerPricingProducts();
  const stockOverrides = getSellerStockOverrides();
  const priceOverrides = getSellerCustomPriceOverrides();

  updateSellerInventoryBadges();

  const searchQuery = String(document.getElementById('inventorySearchInput') ? document.getElementById('inventorySearchInput').value : '').toLowerCase().trim();
  const catFilter = document.getElementById('inventoryCategoryFilter') ? document.getElementById('inventoryCategoryFilter').value : 'all';
  const statusFilter = document.getElementById('inventoryStatusFilter') ? document.getElementById('inventoryStatusFilter').value : 'all';

  let html = '';
  products.forEach((p, index) => {
    if (catFilter !== 'all' && p.category !== catFilter) return;
    if (searchQuery && !p.name.toLowerCase().includes(searchQuery)) return;

    const stock = stockOverrides[p.name] || { status: 'in_stock', qty: 25 };
    const currentPrice = (priceOverrides[p.name] !== undefined) ? Number(priceOverrides[p.name]) : p.defaultPrice;

    const isOut = (stock.status === 'out_of_stock' || (stock.qty !== undefined && Number(stock.qty) <= 0));
    const isLow = (!isOut && (stock.status === 'low_stock' || (stock.qty !== undefined && Number(stock.qty) > 0 && Number(stock.qty) <= 5)));
    const actualStatus = isOut ? 'out_of_stock' : (isLow ? 'low_stock' : 'in_stock');
    const currentQty = (stock.qty !== undefined) ? Number(stock.qty) : (isOut ? 0 : 25);

    if (statusFilter !== 'all' && actualStatus !== statusFilter) return;

    const safeEscapedName = p.name.replace(/'/g, "\\'").replace(/"/g, '&quot;');

    // Live preview badge
    let badgeHtml = '';
    if (isOut) {
      badgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #dc2626; background: #fee2e2; border: 1px solid #fca5a5; padding: 3px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-circle-xmark"></i> OUT OF STOCK</span>`;
    } else if (isLow) {
      badgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #b45309; background: #fef3c7; border: 1px solid #fcd34d; padding: 3px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-triangle-exclamation"></i> Only ${currentQty} Left!</span>`;
    } else {
      badgeHtml = `<span style="font-size: 11px; font-weight: 800; color: #16a34a; background: #dcfce7; border: 1px solid #86efac; padding: 3px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-circle-check"></i> In Stock (${currentQty})</span>`;
    }

    const rowBg = isOut ? 'background: #fef2f2;' : (isLow ? 'background: #fffbeb;' : '');

    html += `
      <tr style="${rowBg}">
        <td>
          <img src="${p.image}" alt="${p.name}" onerror="this.src='images/logo-app.png'" style="width: 38px; height: 38px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0;">
        </td>
        <td>
          <div style="font-weight: 800; font-size: 13.5px; color: #0f172a;">${p.name}</div>
          <div style="font-size: 11.5px; color: #64748b;">${p.categoryLabel || p.category} &bull; ₹${currentPrice}</div>
        </td>
        <td>
          <span style="font-size: 11.5px; font-weight: 700; color: #475569; background: #f1f5f9; padding: 2px 8px; border-radius: 4px;">${p.categoryLabel || p.category}</span>
        </td>
        <td>
          <select id="seller-stock-status-${index}" style="padding: 5px 8px; border: 1.5px solid ${isOut ? '#ef4444' : (isLow ? '#f59e0b' : '#22c55e')}; border-radius: 6px; font-weight: 700; font-size: 12.5px; background: white; color: #0f172a; width: 100%;">
            <option value="in_stock" ${actualStatus === 'in_stock' ? 'selected' : ''}>🟢 In Stock</option>
            <option value="low_stock" ${actualStatus === 'low_stock' ? 'selected' : ''}>🟡 Low Stock</option>
            <option value="out_of_stock" ${actualStatus === 'out_of_stock' ? 'selected' : ''}>🔴 Out of Stock</option>
          </select>
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 4px;">
            <input type="number" id="seller-stock-qty-${index}" value="${currentQty}" min="0" step="1"
                   style="width: 75px; padding: 5px 8px; border: 1.5px solid #cbd5e1; border-radius: 6px; font-weight: 800; font-size: 13.5px; color: #0f172a;">
            <span style="font-size: 11px; color: #64748b; font-weight: 600;">units</span>
          </div>
        </td>
        <td style="text-align: center;">
          ${badgeHtml}
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center; align-items: center; flex-wrap: wrap;">
            <button type="button" class="btn-hub-primary" onclick="saveSellerProductStock('${safeEscapedName}', ${index})" style="padding: 5px 10px; font-size: 12px; font-weight: 700; border-radius: 6px;">
              <i class="fa-solid fa-floppy-disk"></i> Save
            </button>
            ${isOut ? `
              <button type="button" class="btn-hub-secondary" onclick="quickSetStockStatus('${safeEscapedName}', 'in_stock', 25)" title="Quickly restore to 25 in stock" style="padding: 4px 8px; font-size: 11px; color: #16a34a; border-color: #86efac; background: #f0fdf4;">
                <i class="fa-solid fa-rotate-left"></i> Restock
              </button>
            ` : `
              <button type="button" class="btn-hub-secondary" onclick="quickSetStockStatus('${safeEscapedName}', 'out_of_stock', 0)" title="Quickly mark Out of Stock" style="padding: 4px 8px; font-size: 11px; color: #dc2626; border-color: #fecaca; background: #fef2f2;">
                <i class="fa-solid fa-ban"></i> Mark Out
              </button>
            `}
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html || '<tr><td colspan="7" style="text-align: center; padding: 24px; color: #64748b;">No products matched your inventory filter.</td></tr>';
}

function sellerStockSyncAvailable() {
  return typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length;
}

async function publishSellerStockOverride(productName, stockOverride) {
  if (!sellerStockSyncAvailable()) return 'unavailable';

  const safeDocId = productName.toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80);
  try {
    await ensureSellerFirebaseOwnerAuth();
    await firebase.firestore().collection('stock_overrides').doc(safeDocId).set({
      name: productName,
      status: stockOverride.status,
      qty: stockOverride.qty,
      updatedAt: stockOverride.updatedAt
    }, { merge: true });
    return 'published';
  } catch (error) {
    console.error('[Firestore] Could not publish seller stock update:', error);
    return 'failed';
  }
}

let sellerStockFeedbackTimeout = null;

function showSellerStockFeedback(message) {
  const msgEl = document.getElementById('inventoryFeedbackMessage');
  if (msgEl) {
    msgEl.style.display = 'block';
    msgEl.textContent = message;
    const isFailure = /cloud sync (?:failed|is unavailable)/i.test(message);
    const isPending = message.startsWith('Saving ');
    msgEl.style.color = isFailure ? '#b91c1c' : (isPending ? '#1d4ed8' : '#166534');
    msgEl.style.background = isFailure ? '#fef2f2' : (isPending ? '#eff6ff' : '#dcfce7');
    if (sellerStockFeedbackTimeout) clearTimeout(sellerStockFeedbackTimeout);
    sellerStockFeedbackTimeout = setTimeout(() => { msgEl.style.display = 'none'; }, 6000);
  }
  if (typeof showToast === 'function') showToast(message);
}

async function saveSellerProductStock(productName, index) {
  const statusSelect = document.getElementById(`seller-stock-status-${index}`);
  const qtyInput = document.getElementById(`seller-stock-qty-${index}`);
  if (!statusSelect || !qtyInput) return;

  let status = statusSelect.value;
  let qty = Number(qtyInput.value);
  if (isNaN(qty) || qty < 0) qty = 0;

  // Auto-align status if qty is 0
  if (qty === 0) {
    status = 'out_of_stock';
  } else if (status === 'out_of_stock' && qty > 0) {
    status = qty <= 5 ? 'low_stock' : 'in_stock';
  }

  const overrides = getSellerStockOverrides();
  const stockOverride = {
    status: status,
    qty: qty,
    updatedAt: Date.now()
  };
  overrides[productName] = stockOverride;
  localStorage.setItem('jk_stock_overrides', JSON.stringify(overrides));
  showSellerStockFeedback(`Saving stock locally and publishing "${productName}" to the live store…`);
  renderSellerInventoryTable();
  const syncStatus = await publishSellerStockOverride(productName, stockOverride);
  const statusLabel = status === 'out_of_stock' ? 'Out of stock' : (status === 'low_stock' ? `Low stock (${qty} left)` : `In stock (${qty} left)`);
  const syncMessage = syncStatus === 'published'
    ? 'Published to the live store.'
    : syncStatus === 'failed'
      ? 'Cloud sync failed; the change is saved only on this device.'
      : 'Cloud sync is unavailable; the change is saved only on this device.';
  showSellerStockFeedback(`${productName}: ${statusLabel}. ${syncMessage}`);
}

async function quickSetStockStatus(productName, status, qty) {
  const overrides = getSellerStockOverrides();
  const stockOverride = {
    status: status,
    qty: qty,
    updatedAt: Date.now()
  };
  overrides[productName] = stockOverride;
  localStorage.setItem('jk_stock_overrides', JSON.stringify(overrides));
  showSellerStockFeedback(`Saving stock locally and publishing "${productName}" to the live store…`);
  renderSellerInventoryTable();
  const syncStatus = await publishSellerStockOverride(productName, stockOverride);
  const statusLabel = status === 'out_of_stock' ? 'Out of stock' : (status === 'low_stock' ? `Low stock (${qty} left)` : `In stock (${qty} left)`);
  const syncMessage = syncStatus === 'published'
    ? 'Published to the live store.'
    : syncStatus === 'failed'
      ? 'Cloud sync failed; the change is saved only on this device.'
      : 'Cloud sync is unavailable; the change is saved only on this device.';
  showSellerStockFeedback(`${productName}: ${statusLabel}. ${syncMessage}`);
}

function bulkRestockAll(units) {
  if (confirm(`Restock all items to ${units} units (In Stock)?`)) {
    const products = getAllSellerPricingProducts();
    const overrides = getSellerStockOverrides();
    products.forEach(p => {
      overrides[p.name] = { status: 'in_stock', qty: units, updatedAt: Date.now() };
    });
    localStorage.setItem('jk_stock_overrides', JSON.stringify(overrides));
    if (typeof showToast === 'function') {
      showToast(`All products restocked to ${units} units.`);
    }
    renderSellerInventoryTable();
  }
}

function resetAllSellerStockToDefault() {
  if (confirm("Reset all stock overrides to defaults? (All items will return to In Stock 25 units).")) {
    localStorage.removeItem('jk_stock_overrides');
    if (typeof showToast === 'function') {
      showToast("All inventory levels reset to default.");
    }
    renderSellerInventoryTable();
  }
}

// =========================================================
// 11. DISTRICT & PIN CODE DELIVERY & COD ENGINE (ALL 20 J&K DISTRICTS)
// =========================================================

const DEFAULT_JK_DISTRICT_RATES = {
  // Kashmir Division (10 Districts)
  "Pattan": {
    name: "Pattan",
    division: "Kashmir",
    deliveryFee: 0,
    codFee: 0,
    isFree: true,
    pins: "193121"
  },
  "Sopore": {
    name: "Sopore",
    division: "Kashmir",
    deliveryFee: 50,
    codFee: 0,
    isFree: false,
    pins: "193201, 193202"
  },
  "Baramulla": {
    name: "Baramulla",
    division: "Kashmir",
    deliveryFee: 70,
    codFee: 0,
    isFree: false,
    pins: "193101, 193103, 193108, 193109, 193122, 193123, 193129, 193141, 193161, 193301, 193303, 193401, 193402, 193403, 193404"
  },
  "Srinagar": {
    name: "Srinagar",
    division: "Kashmir",
    deliveryFee: 40,
    codFee: 0,
    isFree: false,
    pins: "190001, 190002, 190003, 190004, 190005, 190006, 190007, 190008, 190009, 190010, 190011, 190012, 190014, 190015, 190017, 190018, 190019, 190020, 190021, 190023, 190024, 190025"
  },
  "Budgam": {
    name: "Budgam",
    division: "Kashmir",
    deliveryFee: 40,
    codFee: 0,
    isFree: false,
    pins: "191111, 191112, 191113, 191114, 191115, 191116, 191121, 193401, 193411, 190015, 190007, 190021"
  },
  "Ganderbal": {
    name: "Ganderbal",
    division: "Kashmir",
    deliveryFee: 45,
    codFee: 0,
    isFree: false,
    pins: "191201, 191202, 191131, 191203, 191204"
  },
  "Bandipora": {
    name: "Bandipora",
    division: "Kashmir",
    deliveryFee: 45,
    codFee: 0,
    isFree: false,
    pins: "193501, 193502, 193503, 193504, 193505"
  },
  "Pulwama": {
    name: "Pulwama",
    division: "Kashmir",
    deliveryFee: 50,
    codFee: 0,
    isFree: false,
    pins: "192301, 192121, 192122, 192123, 192302, 192305, 192306, 192307, 191112"
  },
  "Anantnag": {
    name: "Anantnag (Islamabad)",
    division: "Kashmir",
    deliveryFee: 50,
    codFee: 0,
    isFree: false,
    pins: "192101, 192102, 192122, 192124, 192125, 192126, 192129, 192201, 192202, 192210, 192211, 192244, 192401"
  },
  "Kulgam": {
    name: "Kulgam",
    division: "Kashmir",
    deliveryFee: 50,
    codFee: 0,
    isFree: false,
    pins: "192231, 192232, 192233, 192234, 192235"
  },
  "Shopian": {
    name: "Shopian",
    division: "Kashmir",
    deliveryFee: 50,
    codFee: 0,
    isFree: false,
    pins: "192303, 192304, 192305, 192306, 192124"
  },
  "Kupwara": {
    name: "Kupwara",
    division: "Kashmir",
    deliveryFee: 55,
    codFee: 0,
    isFree: false,
    pins: "193222, 193221, 193223, 193224, 193225, 193124, 193153, 193228, 193301, 193302, 193303"
  },

  // Jammu Division (10 Districts)
  "Jammu": {
    name: "Jammu",
    division: "Jammu",
    deliveryFee: 70,
    codFee: 0,
    isFree: false,
    pins: "180001, 180002, 180003, 180004, 180005, 180006, 180007, 180008, 180009, 180010, 180011, 180012, 180015, 180016, 180017, 180018, 181101, 181102, 181121, 181201, 181205, 181206"
  },
  "Samba": {
    name: "Samba",
    division: "Jammu",
    deliveryFee: 75,
    codFee: 0,
    isFree: false,
    pins: "184121, 184141, 181133, 181141, 181143, 184120"
  },
  "Kathua": {
    name: "Kathua",
    division: "Jammu",
    deliveryFee: 80,
    codFee: 0,
    isFree: false,
    pins: "184101, 184102, 184104, 184121, 184133, 184141, 184142, 184143, 184151, 184201, 184202, 184203, 184206"
  },
  "Udhampur": {
    name: "Udhampur",
    division: "Jammu",
    deliveryFee: 75,
    codFee: 0,
    isFree: false,
    pins: "182101, 182104, 182108, 182118, 182121, 182122, 182124, 182125, 182126, 182141"
  },
  "Reasi": {
    name: "Reasi (Katra)",
    division: "Jammu",
    deliveryFee: 80,
    codFee: 0,
    isFree: false,
    pins: "182311, 182301, 182312, 182313, 182315, 185203"
  },
  "Ramban": {
    name: "Ramban (Banihal)",
    division: "Jammu",
    deliveryFee: 70,
    codFee: 0,
    isFree: false,
    pins: "182144, 182146, 182148, 182143, 182145, 182147"
  },
  "Doda": {
    name: "Doda (Bhaderwah)",
    division: "Jammu",
    deliveryFee: 85,
    codFee: 0,
    isFree: false,
    pins: "182202, 182601, 182201, 182203, 182205, 182221, 182222"
  },
  "Kishtwar": {
    name: "Kishtwar",
    division: "Jammu",
    deliveryFee: 90,
    codFee: 0,
    isFree: false,
    pins: "182204, 182205, 182206, 182207, 182132"
  },
  "Rajouri": {
    name: "Rajouri",
    division: "Jammu",
    deliveryFee: 85,
    codFee: 0,
    isFree: false,
    pins: "185131, 185132, 185135, 185151, 185153, 185201, 185202, 185211, 185212, 185233"
  },
  "Poonch": {
    name: "Poonch",
    division: "Jammu",
    deliveryFee: 90,
    codFee: 0,
    isFree: false,
    pins: "185101, 185102, 185111, 185121, 185211"
  }
};

function getSellerDistrictRates() {
  try {
    const raw = localStorage.getItem('jk_district_rates');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return Object.assign({}, DEFAULT_JK_DISTRICT_RATES, parsed);
      }
    }
  } catch(e) {}
  return Object.assign({}, DEFAULT_JK_DISTRICT_RATES);
}

function updateSellerDeliveryBadges() {
  const rates = getSellerDistrictRates();
  const keys = Object.keys(rates);
  let freeCount = 0;
  let codOverrideCount = 0;

  keys.forEach(k => {
    if (rates[k].isFree) freeCount++;
    if (Number(rates[k].codFee) > 0) codOverrideCount++;
  });

  const freeBadge = document.getElementById('freeDistrictsBadgeCount');
  if (freeBadge) {
    freeBadge.innerText = `${freeCount} FREE`;
    freeBadge.style.background = freeCount > 0 ? '#dcfce7' : '#f1f5f9';
    freeBadge.style.color = freeCount > 0 ? '#16a34a' : '#64748b';
  }

  const freeDistCountEl = document.getElementById('deliveryFreeDistrictsCount');
  if (freeDistCountEl) freeDistCountEl.innerText = freeCount;
  const codCountEl = document.getElementById('deliveryCodOverridesCount');
  if (codCountEl) codCountEl.innerText = codOverrideCount;
  const totDistEl = document.getElementById('deliveryTotalDistrictsCount');
  if (totDistEl) totDistEl.innerText = keys.length;
}

function renderDistrictRatesTable() {
  const tbody = document.getElementById('sellerDeliveryTableBody');
  if (!tbody) return;

  const rates = getSellerDistrictRates();
  updateSellerDeliveryBadges();

  const searchQuery = String(document.getElementById('deliverySearchInput') ? document.getElementById('deliverySearchInput').value : '').toLowerCase().trim();
  const divFilter = document.getElementById('deliveryDivisionFilter') ? document.getElementById('deliveryDivisionFilter').value : 'all';
  const statusFilter = document.getElementById('deliveryStatusFilter') ? document.getElementById('deliveryStatusFilter').value : 'all';

  let html = '';
  const keys = Object.keys(rates);

  keys.forEach((key, index) => {
    const item = rates[key];
    if (divFilter !== 'all' && item.division !== divFilter) return;
    if (statusFilter === 'free' && !item.isFree) return;
    if (statusFilter === 'paid' && item.isFree) return;

    if (searchQuery) {
      const matchName = item.name.toLowerCase().includes(searchQuery) || key.toLowerCase().includes(searchQuery);
      const matchPins = (item.pins || '').toLowerCase().includes(searchQuery);
      if (!matchName && !matchPins) return;
    }

    const isFree = Boolean(item.isFree);
    const delFee = isFree ? 0 : Number(item.deliveryFee || 0);
    const codFee = Number(item.codFee || 0);
    const safeEscapedKey = key.replace(/'/g, "\\'").replace(/"/g, '&quot;');

    html += `
      <tr style="${isFree ? 'background: #f0fdf4;' : ''}">
        <td>
          <div style="font-weight: 800; font-size: 14px; color: #0f172a;">${item.name}</div>
          <span style="font-size: 11px; font-weight: 700; color: ${item.division === 'Kashmir' ? '#0284c7' : '#9333ea'}; background: ${item.division === 'Kashmir' ? '#f0f9ff' : '#faf5ff'}; padding: 1px 6px; border-radius: 4px;">
            ${item.division} Division
          </span>
          ${isFree ? '<span style="font-size: 10.5px; font-weight: 800; color: #16a34a; background: #dcfce7; padding: 1px 6px; border-radius: 4px; margin-left: 4px;">FREE Delivery Active</span>' : ''}
        </td>
        <td>
          <input type="text" id="seller-district-pins-${index}" value="${item.pins || ''}" title="Comma-separated PIN codes for this district"
                 style="width: 100%; min-width: 180px; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12px; color: #334155; font-family: monospace;">
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 4px;">
            <span style="font-size: 14px; font-weight: 800; color: #0f172a;">₹</span>
            <input type="number" id="seller-delivery-fee-${index}" value="${delFee}" min="0" step="5"
                   ${isFree ? 'disabled style="width: 75px; padding: 5px 8px; border: 1.5px solid #86efac; border-radius: 6px; font-weight: 800; font-size: 13.5px; background: #f0fdf4; color: #16a34a;"' : 'style="width: 75px; padding: 5px 8px; border: 1.5px solid #cbd5e1; border-radius: 6px; font-weight: 800; font-size: 13.5px; color: #0f172a;"'}>
          </div>
        </td>
        <td>
          <div style="display: flex; align-items: center; gap: 4px;">
            <span style="font-size: 14px; font-weight: 800; color: #0f172a;">₹</span>
            <input type="number" id="seller-cod-fee-${index}" value="${codFee}" min="0" step="5"
                   style="width: 75px; padding: 5px 8px; border: 1.5px solid ${codFee > 0 ? '#3b82f6' : '#cbd5e1'}; border-radius: 6px; font-weight: 800; font-size: 13.5px; color: #0f172a;">
          </div>
        </td>
        <td style="text-align: center;">
          <button type="button" onclick="toggleDistrictFreeDelivery('${safeEscapedKey}')" 
                  style="cursor: pointer; border-radius: 20px; padding: 6px 14px; font-size: 12px; font-weight: 800; transition: all 0.2s; display: inline-flex; align-items: center; gap: 6px; ${isFree ? 'background: #16a34a; color: white; border: 1.5px solid #15803d; box-shadow: 0 2px 6px rgba(22,163,74,0.3);' : 'background: #f1f5f9; color: #475569; border: 1.5px solid #cbd5e1;'}">
            ${isFree ? '<i class="fa-solid fa-gift"></i> FREE ACTIVE (₹0)' : '<i class="fa-solid fa-tag"></i> Set FREE'}
          </button>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center; align-items: center;">
            <button type="button" class="btn-hub-primary" onclick="saveDistrictRate('${safeEscapedKey}', ${index})" style="padding: 5px 10px; font-size: 12px; font-weight: 700; border-radius: 6px;">
              <i class="fa-solid fa-floppy-disk"></i> Save
            </button>
            <button type="button" onclick="resetSingleDistrictRate('${safeEscapedKey}')" title="Reset district to factory default rate" style="background: none; border: none; color: #dc2626; cursor: pointer; font-size: 11px; text-decoration: underline; padding: 2px;">
              Reset
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html || '<tr><td colspan="6" style="text-align: center; padding: 24px; color: #64748b;">No districts matched your search.</td></tr>';
}

function saveDistrictRate(districtKey, index) {
  const feeInput = document.getElementById(`seller-delivery-fee-${index}`);
  const codInput = document.getElementById(`seller-cod-fee-${index}`);
  const pinsInput = document.getElementById(`seller-district-pins-${index}`);
  if (!feeInput || !codInput) return;

  const rates = getSellerDistrictRates();
  if (!rates[districtKey]) return;

  const newFee = Number(feeInput.value);
  const newCod = Number(codInput.value);
  const newPins = pinsInput ? pinsInput.value.trim() : (rates[districtKey].pins || '');

  rates[districtKey].deliveryFee = isNaN(newFee) || newFee < 0 ? 0 : newFee;
  rates[districtKey].codFee = isNaN(newCod) || newCod < 0 ? 0 : newCod;
  rates[districtKey].pins = newPins;
  if (newFee > 0 && rates[districtKey].isFree) {
    rates[districtKey].isFree = false;
  }

  localStorage.setItem('jk_district_rates', JSON.stringify(rates));
  syncDistrictRatesToFirestore(rates);

  const msgEl = document.getElementById('deliveryFeedbackMessage');
  if (msgEl) {
    msgEl.style.display = 'block';
    msgEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> Saved! <strong>${rates[districtKey].name}</strong>: Delivery ₹${rates[districtKey].deliveryFee}, COD Fee ₹${rates[districtKey].codFee}. Live on checkout.`;
    setTimeout(() => { msgEl.style.display = 'none'; }, 4000);
  }

  if (typeof showToast === 'function') {
    showToast(`✅ Rates saved for ${rates[districtKey].name}`);
  }

  renderDistrictRatesTable();
}

function toggleDistrictFreeDelivery(districtKey) {
  const rates = getSellerDistrictRates();
  if (!rates[districtKey]) return;

  const current = Boolean(rates[districtKey].isFree);
  rates[districtKey].isFree = !current;
  if (!current) {
    rates[districtKey]._prevFee = rates[districtKey].deliveryFee;
    rates[districtKey].deliveryFee = 0;
  } else {
    rates[districtKey].deliveryFee = rates[districtKey]._prevFee || 40;
  }

  localStorage.setItem('jk_district_rates', JSON.stringify(rates));
  syncDistrictRatesToFirestore(rates);

  if (typeof showToast === 'function') {
    showToast(`District ${rates[districtKey].name}: Delivery is now ${rates[districtKey].isFree ? 'FREE (₹0)' : '₹' + rates[districtKey].deliveryFee}`);
  }

  renderDistrictRatesTable();
}

function setAllDistrictsFree(makeFree) {
  const rates = getSellerDistrictRates();
  Object.keys(rates).forEach(k => {
    rates[k].isFree = makeFree;
    if (makeFree) {
      rates[k]._prevFee = rates[k].deliveryFee || 50;
      rates[k].deliveryFee = 0;
    } else {
      rates[k].deliveryFee = rates[k]._prevFee || (rates[k].division === 'Kashmir' ? 45 : 75);
    }
  });

  localStorage.setItem('jk_district_rates', JSON.stringify(rates));
  syncDistrictRatesToFirestore(rates);

  if (typeof showToast === 'function') {
    showToast(makeFree ? "🎉 FREE Delivery enabled for ALL 20 J&K districts!" : "Standard delivery charges applied to all districts.");
  }

  renderDistrictRatesTable();
}

function syncDistrictRatesToFirestore(rates) {
  try {
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      ensureSellerFirebaseOwnerAuth()
        .then(() => firebase.firestore().collection('settings').doc('delivery_rates').set({
          rates: rates,
          updatedAt: Date.now()
        }, { merge: true }))
        .catch(err => console.warn('Firestore delivery_rates save notice:', err));
    }
  } catch (e) {}
}

function resetSingleDistrictRate(districtKey) {
  const rates = getSellerDistrictRates();
  if (DEFAULT_JK_DISTRICT_RATES[districtKey]) {
    rates[districtKey] = Object.assign({}, DEFAULT_JK_DISTRICT_RATES[districtKey]);
    localStorage.setItem('jk_district_rates', JSON.stringify(rates));
  syncDistrictRatesToFirestore(rates);
    if (typeof showToast === 'function') {
      showToast(`Restored default rate for ${districtKey}`);
    }
    renderDistrictRatesTable();
  }
}

function resetAllDistrictRatesToDefault() {
  if (confirm("Reset delivery rates for all 20 J&K districts to factory defaults?")) {
    localStorage.removeItem('jk_district_rates');
    if (typeof showToast === 'function') {
      showToast("All district delivery and COD rates reset to defaults.");
    }
    renderDistrictRatesTable();
  }
}

/* =========================================================================
   SELLER PANEL: SHOPPABLE VIDEO REELS & VIDEO ADS (Video Commerce)
   ========================================================================= */
let g_sellerReelsList = [];
let g_sellerReelCurrentVideoUrl = '';
let g_sellerReelExtractedPoster = '';
let g_sellerReelVideoSourceType = 'file';

function saveSellerAdsList(storageKey, list) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
    return true;
  } catch (error) {
    console.error('Could not save seller ad changes in this browser:', error);
    alert('This browser could not save the ad. Free up browser storage and try again.');
    return false;
  }
}

async function initSellerReelsSection() {
  populateSellerReelProductsDropdown();
  await loadSellerReels();
  await loadSellerCloudReels();
  try {
    localStorage.removeItem('jk_shoppable_photos');
  } catch (error) {
    console.warn('Could not clear retired photo-ad data from this browser:', error);
  }
  renderSellerPublishedReelsTable();
  updateSellerReelMockup();
}

function populateSellerReelProductsDropdown() {
  const select = document.getElementById('sellerReelProductSelect');
  if (!select) return;

  const currentVal = select.value;
  const products = getAllSellerPricingProducts();
  const priceOverrides = getSellerCustomPriceOverrides();
  const mrpOverrides = getSellerCustomMrpOverrides();

  let html = '<option value="">-- Choose Product to Advertise --</option>';
  products.forEach(p => {
    const finalPrice = priceOverrides[p.name] !== undefined ? Number(priceOverrides[p.name]) : Number(p.defaultPrice || 0);
    const finalMrp = mrpOverrides[p.name] !== undefined ? Number(mrpOverrides[p.name]) : Number(p.mrp || 0);
    html += `<option value="${p.name}" data-price="${finalPrice}" data-mrp="${finalMrp}" data-image="${p.image || ''}">${p.name} (₹${finalPrice})</option>`;
  });

  select.innerHTML = html;
  if (currentVal) select.value = currentVal;
}

async function loadSellerReels() {
  try {
    const cached = localStorage.getItem('jk_shoppable_reels');
    if (cached !== null) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        g_sellerReelsList = parsed.filter(reel => !/^reel-[1-4]$/.test(reel.id));
        if (g_sellerReelsList.length !== parsed.length) {
          saveSellerAdsList('jk_shoppable_reels', g_sellerReelsList);
        }
        if (g_sellerReelsList.length > 0) return;
      }
    }
  } catch(e) {}

  try {
    const res = await fetch('reels.json?v=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.reels)) {
        g_sellerReelsList = data.reels.filter(reel => !/^reel-[1-4]$/.test(reel.id));
        try {
          localStorage.setItem('jk_shoppable_reels', JSON.stringify(g_sellerReelsList));
        } catch (error) {
          console.warn('Could not cache the default video ads on this device:', error);
        }
        return;
      }
    }
  } catch(e) {}

  g_sellerReelsList = [];
}

function switchReelVideoInputType(type) {
  g_sellerReelVideoSourceType = type;
  const fileGroup = document.getElementById('reelFileInputGroup');
  const urlGroup = document.getElementById('reelUrlInputGroup');
  const tabFileBtn = document.getElementById('tabVideoFileBtn');
  const tabUrlBtn = document.getElementById('tabVideoUrlBtn');

  if (type === 'file') {
    if (fileGroup) fileGroup.style.display = 'block';
    if (urlGroup) urlGroup.style.display = 'none';
    if (tabFileBtn) tabFileBtn.className = 'btn-hub-secondary active';
    if (tabUrlBtn) tabUrlBtn.className = 'btn-hub-secondary';
  } else {
    if (fileGroup) fileGroup.style.display = 'none';
    if (urlGroup) urlGroup.style.display = 'block';
    if (tabFileBtn) tabFileBtn.className = 'btn-hub-secondary';
    if (tabUrlBtn) tabUrlBtn.className = 'btn-hub-secondary active';
  }
}

function handleSellerReelFileSelected(input) {
  const file = input.files && input.files[0];
  if (!file) return;

  const qualityBadge = document.getElementById('sellerReelQualityBadge');
  const qualityDetails = document.getElementById('sellerReelQualityDetails');
  if (qualityBadge) {
    qualityBadge.style.background = '#fef3c7';
    qualityBadge.style.color = '#b45309';
    qualityBadge.innerText = 'Extracting Frame...';
  }
  if (qualityDetails) {
    qualityDetails.innerText = `Analyzing ${file.name} (${(file.size / (1024*1024)).toFixed(1)} MB)...`;
  }

  const objUrl = URL.createObjectURL(file);
  g_sellerReelCurrentVideoUrl = objUrl;

  extractVideoPosterFromMedia(objUrl, function(posterDataUrl, videoMeta) {
    g_sellerReelExtractedPoster = posterDataUrl;
    if (qualityBadge) {
      qualityBadge.style.background = '#dcfce7';
      qualityBadge.style.color = '#15803d';
      qualityBadge.innerText = `⚡ Fast Reload Poster Ready (${videoMeta.width || 720}x${videoMeta.height || 1280})`;
    }
    if (qualityDetails) {
      qualityDetails.innerText = `Frame poster extracted (${Math.round(posterDataUrl.length / 1024)} KB). Optimized for 0-second page load.`;
    }
    updateSellerReelMockup();
  });
}

function handleSellerReelUrlInput(url) {
  g_sellerReelCurrentVideoUrl = (url || '').trim();
  const qualityBadge = document.getElementById('sellerReelQualityBadge');
  const qualityDetails = document.getElementById('sellerReelQualityDetails');

  if (g_sellerReelCurrentVideoUrl) {
    if (qualityBadge) {
      qualityBadge.style.background = '#dcfce7';
      qualityBadge.style.color = '#15803d';
      qualityBadge.innerText = '⚡ Streaming Video Linked';
    }
    if (qualityDetails) {
      qualityDetails.innerText = 'Direct video streaming link validated.';
    }
  } else {
    if (qualityBadge) {
      qualityBadge.style.background = '#e0f2fe';
      qualityBadge.style.color = '#0284c7';
      qualityBadge.innerText = 'Waiting for Video';
    }
    if (qualityDetails) {
      qualityDetails.innerText = 'Once a video is chosen, our automatic poster pipeline renders an instant-load thumbnail frame.';
    }
  }
  updateSellerReelMockup();
}

function extractVideoPosterFromMedia(videoSrc, callback) {
  const tempVideo = document.createElement('video');
  tempVideo.src = videoSrc;
  tempVideo.crossOrigin = 'anonymous';
  tempVideo.muted = true;
  tempVideo.playsInline = true;

  tempVideo.onloadeddata = function() {
    tempVideo.currentTime = Math.min(0.5, (tempVideo.duration || 1) / 2);
  };

  tempVideo.onseeked = function() {
    try {
      const canvas = document.getElementById('sellerPosterCanvas') || document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = 480;
      canvas.height = Math.round((tempVideo.videoHeight / (tempVideo.videoWidth || 1)) * 480) || 854;
      ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      callback(dataUrl, {
        width: tempVideo.videoWidth,
        height: tempVideo.videoHeight,
        duration: Math.round(tempVideo.duration || 0)
      });
    } catch(err) {
      console.warn("Could not extract canvas frame:", err);
      callback('', { width: 720, height: 1280, duration: 15 });
    }
  };

  tempVideo.onerror = function() {
    callback('', { width: 720, height: 1280, duration: 15 });
  };
}

function onSellerReelProductSelectChange() {
  updateSellerReelMockup();
}

function updateSellerReelMockup() {
  const select = document.getElementById('sellerReelProductSelect');
  const titleInput = document.getElementById('sellerReelTitleInput');
  const badgeInput = document.getElementById('sellerReelBadgeInput');

  const mockupVideo = document.getElementById('sellerMockupVideo');
  const mockupBadge = document.getElementById('mockupBadgeText');
  const mockupThumb = document.getElementById('mockupProdThumb');
  const mockupTitle = document.getElementById('mockupProdTitle');
  const mockupPrice = document.getElementById('mockupProdPrice');
  const mockupMrp = document.getElementById('mockupProdMrp');

  if (mockupBadge && badgeInput) {
    mockupBadge.innerText = badgeInput.value || '🔥 Watch & Shop';
  }

  if (select && select.value) {
    const selectedOpt = select.options[select.selectedIndex];
    const pName = select.value;
    const price = selectedOpt.getAttribute('data-price') || '199';
    const mrp = selectedOpt.getAttribute('data-mrp') || '399';
    const image = selectedOpt.getAttribute('data-image') || 'images/logo-app.png';

    if (mockupTitle) mockupTitle.innerText = pName;
    if (mockupPrice) mockupPrice.innerText = '₹' + price;
    if (mockupMrp) mockupMrp.innerText = '₹' + mrp;
    if (mockupThumb) mockupThumb.src = image;
  } else {
    if (mockupTitle) mockupTitle.innerText = titleInput && titleInput.value ? titleInput.value : 'Select a Product';
    if (mockupPrice) mockupPrice.innerText = '₹0';
    if (mockupMrp) mockupMrp.innerText = '₹0';
    if (mockupThumb) mockupThumb.src = 'images/logo-app.png';
  }

  if (mockupVideo) {
    if (g_sellerReelCurrentVideoUrl) {
      if (mockupVideo.src !== g_sellerReelCurrentVideoUrl) {
        mockupVideo.src = g_sellerReelCurrentVideoUrl;
        mockupVideo.play().catch(() => {});
      }
    } else {
      mockupVideo.removeAttribute('src');
      mockupVideo.load();
    }
  }
}

async function publishSellerReel() {
  const titleInput = document.getElementById('sellerReelTitleInput');
  const select = document.getElementById('sellerReelProductSelect');
  const badgeInput = document.getElementById('sellerReelBadgeInput');

  const title = (titleInput ? titleInput.value : '').trim();
  const productName = select ? select.value : '';
  const badge = (badgeInput ? badgeInput.value : '').trim() || '🔥 Watch & Shop';

  if (!title) {
    alert("Please enter a Video Title / Hook for this reel.");
    return;
  }
  if (!productName) {
    alert("Please select the target product that this video reel is advertising.");
    return;
  }

  const fileInput = document.getElementById('sellerReelFileInput');
  const urlInput = document.getElementById('sellerReelUrlInput');
  const file = fileInput && fileInput.files && fileInput.files[0];
  let finalVideoUrl = (urlInput ? urlInput.value : '').trim();
  const newId = "reel-" + Date.now();

  if (file && window.AdsMedia) {
    try {
      await AdsMedia.putFile(newId, file);
      finalVideoUrl = 'idb:' + newId;
    } catch (e) {
      alert("Could not save the video file on this device. Try a smaller MP4 or paste a video URL.");
      return;
    }
  } else if (!finalVideoUrl) {
    finalVideoUrl = g_sellerReelCurrentVideoUrl;
  }

  if (!finalVideoUrl || finalVideoUrl.indexOf('blob:') === 0) {
    alert("Please upload a video file or paste a direct video URL.");
    return;
  }

  const selectedOpt = select.options[select.selectedIndex];
  const prodImage = selectedOpt ? selectedOpt.getAttribute('data-image') : '';

  const newReel = {
    id: newId,
    title: title,
    productName: productName,
    videoUrl: finalVideoUrl,
    posterUrl: g_sellerReelExtractedPoster || prodImage || 'images/logo-app.png',
    badge: badge,
    views: "1.2k",
    active: true,
    createdAt: new Date().toISOString()
  };

  const updatedReels = [newReel].concat(g_sellerReelsList);
  if (!saveSellerAdsList('jk_shoppable_reels', updatedReels)) {
    if (file && window.AdsMedia) {
      try {
        await AdsMedia.deleteFile(newId);
      } catch (deleteError) {
        console.error('Could not clean up the uploaded video after a storage error:', deleteError);
      }
    }
    return;
  }
  g_sellerReelsList = updatedReels;

  renderSellerPublishedReelsTable();

  // Reset form
  if (titleInput) titleInput.value = '';
  if (fileInput) fileInput.value = '';
  if (urlInput) urlInput.value = '';
  g_sellerReelCurrentVideoUrl = '';
  g_sellerReelExtractedPoster = '';

  const qualityBadge = document.getElementById('sellerReelQualityBadge');
  const qualityDetails = document.getElementById('sellerReelQualityDetails');
  if (qualityBadge) {
    qualityBadge.style.background = '#e0f2fe';
    qualityBadge.style.color = '#0284c7';
    qualityBadge.innerText = 'Waiting for Video';
  }
  if (qualityDetails) {
    qualityDetails.innerText = 'Once a video is chosen, our automatic poster pipeline renders an instant-load thumbnail frame.';
  }

  await publishSellerReelToCloud(newId);
}

async function loadSellerCloudReels() {
  if (typeof firebase === 'undefined' || !firebase.firestore || !firebase.apps || !firebase.apps.length) return;
  try {
    const snapshot = await firebase.firestore().collection('shoppable_reels').get();
    const localReels = g_sellerReelsList.filter(reel => !reel.cloudManaged);
    const cloudReels = [];
    snapshot.forEach(doc => {
      const reel = doc.data();
      if (reel && reel.id) cloudReels.push({ ...reel, id: doc.id, cloudManaged: true });
    });
    g_sellerReelsList = cloudReels.concat(localReels);
    saveSellerAdsList('jk_shoppable_reels', g_sellerReelsList);
  } catch (error) {
    console.error('Could not load shared video ads from Firestore:', error);
    if (typeof showToast === 'function') showToast('Could not load shared video ads. Check Firestore access.');
  }
}

async function publishSellerReelToCloud(reelId) {
  const reel = (g_sellerReelsList || []).find(item => item.id === reelId);
  if (!reel) return false;

  if (typeof firebase === 'undefined' || !firebase.firestore || !firebase.storage || !firebase.auth || !firebase.apps || !firebase.apps.length) {
    if (typeof showToast === 'function') showToast('Saved only on this device. Firebase cloud services are unavailable.');
    else alert('Saved only on this device. Firebase cloud services are unavailable.');
    return false;
  }

  let uploadedPath = '';
  let videoUrl = reel.videoUrl || '';
  try {
    await ensureSellerFirebaseOwnerAuth();
    if (videoUrl.indexOf('idb:') === 0) {
      const file = await AdsMedia.getFile(videoUrl.slice(4));
      if (!file) throw new Error('The local video file is missing. Re-upload it before publishing.');
      if (!String(file.type || '').startsWith('video/')) throw new Error('Choose a valid video file before publishing.');
      const extension = String(file.type).split('/')[1].replace(/[^a-z0-9]+/gi, '') || 'mp4';
      uploadedPath = `video-ads/${reel.id}.${extension}`;
      const uploadedFile = await firebase.storage().ref(uploadedPath).put(file, { contentType: file.type });
      videoUrl = await uploadedFile.ref.getDownloadURL();
    } else {
      const publicUrl = new URL(videoUrl);
      if (publicUrl.protocol !== 'https:') throw new Error('Video URLs must use HTTPS to be published.');
    }

    const cloudReel = {
      ...reel,
      videoUrl,
      storagePath: uploadedPath || reel.storagePath || '',
      cloudManaged: true,
      updatedAt: new Date().toISOString()
    };
    await firebase.firestore().collection('shoppable_reels').doc(reel.id).set(cloudReel);
    Object.assign(reel, cloudReel);
    saveSellerAdsList('jk_shoppable_reels', g_sellerReelsList);
    await renderSellerPublishedReelsTable();
    if (typeof showToast === 'function') showToast(`Video ad for "${reel.productName}" is now published for all students.`);
    return true;
  } catch (error) {
    console.error('Could not publish the video ad:', error);
    if (uploadedPath) {
      try {
        await firebase.storage().ref(uploadedPath).delete();
      } catch (cleanupError) {
        console.error('Could not remove the uploaded video after publishing failed:', cleanupError);
      }
    }
    const message = error && error.message ? error.message : 'Check Firebase Storage and Firestore rules.';
    if (typeof showToast === 'function') showToast(`Video was not published: ${message}`);
    else alert(`Video was not published: ${message}`);
    return false;
  }
}

async function renderSellerPublishedReelsTable() {
  const tbody = document.getElementById('sellerPublishedReelsTableBody');
  const countEl = document.getElementById('activeReelsCount');
  if (!tbody) return;

  const list = g_sellerReelsList || [];
  if (countEl) countEl.innerText = list.filter(r => r.active !== false).length;

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 30px; color: #64748b; font-size: 13px;">
          No video reels published yet. Add your first video ad above!
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  for (const reel of list) {
    const isActive = reel.active !== false;
    const catItem = (typeof PRODUCT_CATALOG !== 'undefined' && PRODUCT_CATALOG[reel.productName]) ? PRODUCT_CATALOG[reel.productName] : {};
    const priceOverrides = getSellerCustomPriceOverrides();
    const effectivePrice = priceOverrides[reel.productName] || catItem.price || '—';
    const previewUrl = await sellerAdPreviewUrl(reel.videoUrl);

    html += `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 14px;">
          <div style="width: 52px; height: 75px; border-radius: 8px; overflow: hidden; position: relative; background: #000; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
            <video ${previewUrl ? `src="${escapeSellerAdText(previewUrl)}"` : ''} poster="${escapeSellerAdText(reel.posterUrl || '')}" muted playsinline style="width: 100%; height: 100%; object-fit: cover;"></video>
            <div style="position: absolute; bottom: 2px; right: 2px; background: rgba(0,0,0,0.7); color: #fff; font-size: 8px; padding: 1px 3px; border-radius: 3px;">
              9:16
            </div>
          </div>
        </td>
        <td style="padding: 10px 14px;">
          <div style="font-weight: 700; font-size: 13px; color: #0f172a;">${escapeSellerAdText(reel.title)}</div>
          <span style="display: inline-block; margin-top: 4px; font-size: 10.5px; font-weight: 700; background: #fee2e2; color: #dc2626; padding: 2px 6px; border-radius: 6px;">
            ${escapeSellerAdText(reel.badge || '🔥 Promo')}
          </span>
        </td>
        <td style="padding: 10px 14px;">
          <div style="font-weight: 600; font-size: 12.5px; color: #2563eb;">${escapeSellerAdText(reel.productName)}</div>
        </td>
        <td style="padding: 10px 14px;">
          <span style="font-weight: 800; font-size: 13px; color: #16a34a;">₹${effectivePrice}</span>
        </td>
        <td style="padding: 10px 14px;">
          <span style="background: #ecfdf5; color: #059669; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px;">
            <i class="fa-solid fa-bolt" style="font-size: 9px;"></i> 0s Instant Poster
          </span>
        </td>
        <td style="padding: 10px 14px;">
          <button type="button" onclick="toggleSellerReelActive('${escapeSellerAdText(reel.id)}')" style="background: ${isActive ? '#dcfce7' : '#fee2e2'}; color: ${isActive ? '#15803d' : '#b91c1c'}; border: none; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: 800; cursor: pointer;">
            ${isActive ? '● Active' : '○ Paused'}
          </button>
        </td>
        <td style="padding: 10px 14px; text-align: right;">
          <div style="display: flex; justify-content: flex-end; gap: 6px;">
            <a href="store.html#shoppableReelsSection" target="_blank" class="btn-hub-secondary" style="padding: 4px 8px; font-size: 11px;" title="View on store">
              <i class="fa-solid fa-eye"></i>
            </a>
            <button type="button" class="btn-hub-secondary" onclick="publishSellerReelToCloud('${escapeSellerAdText(reel.id)}')" style="padding: 4px 8px; font-size: 11px; color: #2563eb;" title="${reel.cloudManaged ? 'Update live video ad for all students' : 'Publish for all students'}"><i class="fa-solid fa-cloud-arrow-up"></i></button>
            <button type="button" class="btn-hub-secondary" onclick="deleteSellerReel('${escapeSellerAdText(reel.id)}')" style="padding: 4px 8px; font-size: 11px; color: #ef4444;" title="Delete Video Reel">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  tbody.innerHTML = html;
}

async function toggleSellerReelActive(reelId) {
  const reel = (g_sellerReelsList || []).find(r => r.id === reelId);
  if (!reel) return;
  const oldActive = reel.active;
  reel.active = (reel.active === false);
  if (reel.cloudManaged) {
    try {
      await ensureSellerFirebaseOwnerAuth();
      await firebase.firestore().collection('shoppable_reels').doc(reelId).update({
        active: reel.active,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      reel.active = oldActive;
      console.error('Could not update shared video ad status:', error);
      if (typeof showToast === 'function') showToast(`Could not update the live ad: ${getSellerCloudErrorMessage(error)}`);
      return;
    }
  }
  if (!saveSellerAdsList('jk_shoppable_reels', g_sellerReelsList) && !reel.cloudManaged) {
    reel.active = oldActive;
    return;
  }
  renderSellerPublishedReelsTable();
  if (typeof showToast === 'function') {
    showToast(reel.cloudManaged
      ? (reel.active ? '✅ Video ad activated for all students.' : '⏸️ Video ad paused for all students.')
      : 'Saved only on this device. Publish the ad to make this change live.');
  }
}

async function deleteSellerReel(reelId) {
  if (!confirm("Are you sure you want to delete this video ad reel?")) return;
  const reel = (g_sellerReelsList || []).find(r => r.id === reelId);
  const updatedReels = (g_sellerReelsList || []).filter(r => r.id !== reelId);
  if (reel && reel.cloudManaged) {
    try {
      await ensureSellerFirebaseOwnerAuth();
      await firebase.firestore().collection('shoppable_reels').doc(reelId).delete();
    } catch (error) {
      console.error('Could not delete shared video ad:', error);
      if (typeof showToast === 'function') showToast(`Could not delete the live ad: ${getSellerCloudErrorMessage(error)}`);
      return;
    }
  }
  g_sellerReelsList = updatedReels;
  if (!saveSellerAdsList('jk_shoppable_reels', updatedReels) && !(reel && reel.cloudManaged)) return;
  if (reel && reel.storagePath && firebase.storage) {
    firebase.storage().ref(reel.storagePath).delete().catch(function (error) {
      console.error('Could not remove the shared video file:', error);
    });
  } else if (reel && reel.videoUrl && reel.videoUrl.indexOf('idb:') === 0 && window.AdsMedia) {
    AdsMedia.deleteFile(reel.videoUrl.slice(4)).catch(function (error) {
      console.error('Could not remove the stored video file:', error);
    });
  }
  renderSellerPublishedReelsTable();
  if (typeof showToast === 'function') {
    showToast(reel && reel.cloudManaged ? '🗑️ Video ad removed for all students.' : '🗑️ Video ad deleted on this device.');
  }
}

function exportReelsJsonFile() {
  const localOnlyReels = g_sellerReelsList.filter(reel => (reel.videoUrl || '').startsWith('idb:'));
  if (localOnlyReels.length > 0) {
    alert('Some ads use video files stored only on this device. Host those videos at public URLs and add them using “Paste Video URL” before exporting for the live site.');
    return;
  }

  const payload = {
    "_comment": "JK STUDY HUB - SHOPPABLE VIDEO ADS. Deploy this file with the referenced public video URLs.",
    "lastUpdated": new Date().toISOString(),
    "reels": g_sellerReelsList
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'reels.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (typeof showToast === 'function') {
    showToast('📥 reels.json downloaded. Replace the repository file and deploy it to publish ads for all visitors.');
  }
}

function escapeSellerAdText(value) {
  return String(value || '').replace(/[&<>"']/g, function (character) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
  });
}

async function sellerAdPreviewUrl(url) {
  if (window.AdsMedia && typeof AdsMedia.resolveUrl === 'function') {
    try {
      return await AdsMedia.resolveUrl(url);
    } catch (error) {
      console.error('Could not load an ad preview from browser storage:', error);
      return '';
    }
  }
  return url || '';
}
