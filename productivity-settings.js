/**
 * Общие настройки производительности склада (HTML-прототип).
 * Норма: по складу × процессу. Время отгрузки машины: по складу.
 * Роли: admin (табло + настройки), user (только табло).
 */
(function (global) {
  const ASSET_V = '20261201j';
  const STORAGE_KEY = 'wh_productivity_settings_v2';
  const LEGACY_KEY = 'wh_productivity_settings_v1';
  const AUTH_KEY = 'wh_productivity_auth_v1';

  function withAssetV(url) {
    const raw = String(url || 'sample-report.html');
    const hashIdx = raw.indexOf('#');
    const hash = hashIdx >= 0 ? raw.slice(hashIdx) : '';
    const noHash = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const qIdx = noHash.indexOf('?');
    const path = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
    const params = new URLSearchParams(qIdx >= 0 ? noHash.slice(qIdx + 1) : '');
    params.set('v', ASSET_V);
    return path + '?' + params.toString() + hash;
  }

  const USERS = [
    { login: 'admin', password: 'admin', role: 'admin', name: 'Администратор' },
    { login: 'user', password: 'user', role: 'user', name: 'Пользователь' },
  ];

  const WAREHOUSES = [
    { id: 'ekb', name: 'Екатеринбург' },
    { id: 'msk', name: 'Москва' },
    { id: 'spb', name: 'Санкт-Петербург' },
    { id: 'rst', name: 'Ростов' },
    { id: 'nsk', name: 'Новосибирск' },
  ];

  const PROCESSES = [
    { id: 'priem', name: 'Приёмка' },
    { id: 'otbor', name: 'Отбор' },
    { id: 'place', name: 'Размещение' },
    { id: 'pack', name: 'Упаковка' },
    { id: 'ret_wa', name: 'Приёмка возвратов' },
    { id: 'ship', name: 'Отгрузка' },
  ];

  const DEFAULTS = {
    version: 2,
    defaultNormDay: 80,
    defaultShipBy: '18:00',
    warehouses: {},
  };

  function defaultNorms(fill) {
    const n = Number(fill) || DEFAULTS.defaultNormDay;
    const out = {};
    for (const p of PROCESSES) out[p.id] = n;
    return out;
  }

  function emptyWarehouse(seed) {
    const src = seed || {};
    const legacyNorm = src.normDay;
    const norms = { ...defaultNorms(legacyNorm) };
    if (src.norms && typeof src.norms === 'object') {
      for (const p of PROCESSES) {
        const v = Number(src.norms[p.id]);
        if (Number.isFinite(v) && v > 0) norms[p.id] = Math.round(v);
      }
      // legacy v1/v2 keys from previous board
      const legacyOtbor = Number(src.norms.otbor);
      const legacyOtborPriem = Number(src.norms.otbor_priem);
      const legacyOtborStore = Number(src.norms.otbor_store);
      if (!Number(src.norms.otbor)) {
        const merged = (Number.isFinite(legacyOtborPriem) ? legacyOtborPriem : 0)
          + (Number.isFinite(legacyOtborStore) ? legacyOtborStore : 0);
        if (merged > 0) norms.otbor = Math.round(merged);
        else if (Number.isFinite(legacyOtbor) && legacyOtbor > 0) norms.otbor = Math.round(legacyOtbor);
      }
      if (Number.isFinite(legacyOtbor) && legacyOtbor > 0) {
        if (!Number(src.norms.priem)) norms.priem = Math.round(legacyOtbor);
        if (!Number(src.norms.place)) norms.place = Math.round(legacyOtbor);
      }
    }
    return {
      shipBy: src.shipBy || DEFAULTS.defaultShipBy,
      norms,
    };
  }

  function ensureWarehouses(settings) {
    const next = { ...settings, version: 2, warehouses: { ...(settings.warehouses || {}) } };
    for (const wh of WAREHOUSES) {
      next.warehouses[wh.id] = emptyWarehouse(next.warehouses[wh.id]);
    }
    return next;
  }

  function readRaw() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) return JSON.parse(legacy);
    return null;
  }

  function loadSettings() {
    try {
      const parsed = readRaw();
      if (!parsed) return ensureWarehouses({ ...DEFAULTS, warehouses: {} });
      return ensureWarehouses({ ...DEFAULTS, ...parsed });
    } catch (_) {
      return ensureWarehouses({ ...DEFAULTS, warehouses: {} });
    }
  }

  function saveSettings(settings) {
    const clean = ensureWarehouses(settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    return clean;
  }

  function getWarehouse(whId) {
    const s = loadSettings();
    if (whId && whId !== 'all' && s.warehouses[whId]) return s.warehouses[whId];
    return emptyWarehouse({
      shipBy: s.defaultShipBy,
      norms: defaultNorms(s.defaultNormDay),
    });
  }

  function normFor(whId, processId) {
    const wh = getWarehouse(whId);
    if (processId && processId !== 'all') {
      const v = Number(wh.norms[processId]);
      return Number.isFinite(v) && v > 0 ? v : DEFAULTS.defaultNormDay;
    }
    return PROCESSES.reduce((s, p) => s + (Number(wh.norms[p.id]) || DEFAULTS.defaultNormDay), 0);
  }

  function normForWarehouse(whId) {
    return normFor(whId, 'priem');
  }

  function shipByForWarehouse(whId) {
    return getWarehouse(whId).shipBy;
  }

  function getSession() {
    try {
      const raw = sessionStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ok || !parsed.login) return null;
      const user = USERS.find((u) => u.login === parsed.login);
      if (!user) return null;
      return {
        login: user.login,
        role: user.role,
        name: user.name,
        at: parsed.at || null,
      };
    } catch (_) {
      return null;
    }
  }

  function isAuthenticated() {
    return !!getSession();
  }

  function currentRole() {
    const s = getSession();
    return s ? s.role : null;
  }

  function isAdmin() {
    return currentRole() === 'admin';
  }

  function login(username, password) {
    const user = USERS.find((u) => u.login === username && u.password === password);
    if (!user) return false;
    sessionStorage.setItem(
      AUTH_KEY,
      JSON.stringify({ ok: true, login: user.login, role: user.role, at: Date.now() })
    );
    return true;
  }

  function logout() {
    sessionStorage.removeItem(AUTH_KEY);
  }

  function requireAuth(loginUrl, opts) {
    const options = opts || {};
    if (!isAuthenticated()) {
      const page = location.pathname.split('/').pop() || 'sample-report.html';
      const next = encodeURIComponent(withAssetV(page));
      location.replace(withAssetV(loginUrl || 'login.html') + '&next=' + next);
      return false;
    }
    if (options.adminOnly && !isAdmin()) {
      location.replace(withAssetV('sample-report.html?denied=settings'));
      return false;
    }
    return true;
  }

  function canEdit() {
    return isAdmin();
  }

  global.WhProductivitySettings = {
    ASSET_V,
    STORAGE_KEY,
    WAREHOUSES,
    PROCESSES,
    DEFAULTS,
    USERS: USERS.map(({ login, role, name }) => ({ login, role, name })),
    AUTH_USER: 'admin',
    withAssetV,
    loadSettings,
    saveSettings,
    getWarehouse,
    normFor,
    normForWarehouse,
    shipByForWarehouse,
    getSession,
    isAuthenticated,
    currentRole,
    isAdmin,
    login,
    logout,
    requireAuth,
    canEdit,
  };
})(window);
