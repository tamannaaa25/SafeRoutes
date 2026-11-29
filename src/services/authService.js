// SafeRoutes 2.0 - Authentication & Role Management Service

const TOKEN_KEY = 'saferoutes_jwt_token';
const USER_KEY = 'saferoutes_active_user';

// Demo credentials for fast evaluator / presentation login
export const DEMO_ACCOUNTS = {
  authority: {
    email: 'authority@saferoutes.chd.gov.in',
    password: 'Authority@123',
    role: 'authority',
    title: 'Traffic & Municipal Authority',
    badge: 'CHD-TRAFFIC-ADM-01'
  },
  citizen: {
    email: 'citizen@example.com',
    password: 'Citizen@123',
    role: 'citizen',
    title: 'Registered Chandigarh Citizen',
    badge: 'CHD-CITIZEN'
  }
};

const rawApiBase = (import.meta.env?.VITE_API_BASE_URL || '/api').trim();
const normalizeApiBase = (url) => {
  const clean = (url || '/api').trim().replace(/\/+$/, '');
  if (clean.startsWith('http') && !clean.endsWith('/api')) {
    return `${clean}/api`;
  }
  return clean || '/api';
};
const API_BASE = normalizeApiBase(rawApiBase);

export const authService = {
  isTokenExpired(token) {
    if (!token || typeof token !== 'string') return true;
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return true;
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (!payload.exp) return false;
      // Expire 10 seconds early to avoid clock skew edge cases
      return payload.exp * 1000 <= Date.now() + 10000;
    } catch {
      return true;
    }
  },

  getToken() {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw || raw === 'undefined' || raw === 'null' || !raw.trim()) {
      return null;
    }
    const cleanToken = raw.startsWith('Bearer ') ? raw.slice(7).trim() : raw.trim();
    if (!cleanToken || this.isTokenExpired(cleanToken)) {
      if (cleanToken && this.isTokenExpired(cleanToken)) {
        console.warn('[authService] Stored JWT token has expired. Clearing session.');
        this.logout();
      }
      return null;
    }
    return cleanToken;
  },

  setToken(token) {
    if (token) {
      const cleanToken = typeof token === 'string' && token.startsWith('Bearer ') ? token.slice(7).trim() : (token || '').trim();
      localStorage.setItem(TOKEN_KEY, cleanToken);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  },

  getUser() {
    // Only return an active user if a valid, non-expired token is present
    if (!this.getToken()) {
      return null;
    }
    try {
      const data = localStorage.getItem(USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  setUser(user) {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  },

  isAuthenticated() {
    return !!this.getToken();
  },

  getUserRole() {
    const user = this.getUser();
    return user ? user.role : 'citizen';
  },

  async login(email, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Login failed' }));
      throw new Error(err.detail || 'Invalid email or password');
    }

    const data = await res.json();
    this.setToken(data.access_token);
    this.setUser(data.user);
    try {
      window.dispatchEvent(new CustomEvent('saferoutes:auth-change', { detail: data.user }));
    } catch (_) {}
    return data;
  },

  async register(registrationData) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(registrationData)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Registration failed' }));
      throw new Error(err.detail || 'Registration failed');
    }

    const data = await res.json();
    this.setToken(data.access_token);
    this.setUser(data.user);
    try {
      window.dispatchEvent(new CustomEvent('saferoutes:auth-change', { detail: data.user }));
    } catch (_) {}
    return data;
  },

  async ensureDemoSession(role = 'authority') {
    const creds = DEMO_ACCOUNTS[role] || DEMO_ACCOUNTS.authority;
    return this.login(creds.email, creds.password);
  },

  async getProfile() {
    const token = this.getToken();
    if (!token) return null;

    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const user = await res.json();
        this.setUser(user);
        return user;
      } else if (res.status === 401) {
        this.logout();
      }
    } catch (e) {
      console.warn('Profile fetch error:', e);
    }
    return null;
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    try {
      window.dispatchEvent(new CustomEvent('saferoutes:auth-change', { detail: null }));
    } catch (_) {}
  }
};
