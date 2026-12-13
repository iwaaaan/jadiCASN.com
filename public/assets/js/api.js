const TOKEN_KEY = 'maucasn_jwt_token';
const USER_KEY = 'maucasn_auth_user';

export function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
}

export function getStoredUser() {
    try {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function setAuthSession(token, user) {
    if (token) {
        localStorage.setItem(TOKEN_KEY, token);
    }
    if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
}

export function clearAuthSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

export async function apiRequest(path, options = {}, allowRefresh = true) {
    const headers = {
        'Accept': 'application/json',
        ...(options.headers || {}),
    };
    if (options.body && typeof options.body !== 'string') {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
    }
    const token = getToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`/api/v1${path}`, {
        ...options,
        headers,
    });

    if (res.status === 401 && allowRefresh && token && !path.startsWith('/auth/')) {
        const refreshed = await tryRefreshToken(token);
        if (refreshed) {
            return apiRequest(path, options, false);
        }
        clearAuthSession();
        window.location.hash = '#/login';
    }

    let payload = null;
    try {
        payload = await res.json();
    } catch {
        payload = null;
    }

    if (!res.ok) {
        const msg = payload?.error?.message || `Permintaan gagal (HTTP ${res.status})`;
        const err = new Error(msg);
        err.status = res.status;
        err.code = payload?.error?.code || 'HTTP_ERROR';
        throw err;
    }

    return payload?.data;
}

async function tryRefreshToken(oldToken) {
    try {
        const res = await fetch('/api/v1/auth/refresh', {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Authorization': `Bearer ${oldToken}`,
            },
        });
        if (!res.ok) return false;
        const json = await res.json();
        if (json?.data?.token) {
            localStorage.setItem(TOKEN_KEY, json.data.token);
            return true;
        }
        return false;
    } catch {
        return false;
    }
}
