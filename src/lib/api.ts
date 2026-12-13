import { toast } from "sonner";
import type { User } from "@/types/api";

const TOKEN_KEY = "maucasn_jwt_token";
const USER_KEY = "maucasn_auth_user";
const REQUEST_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = "HTTP_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token?: string, user?: User | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  }
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function tryRefreshToken(oldToken: string): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${oldToken}`,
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

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestOptions = {},
  allowRefresh = true
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  let bodyPayload: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData || typeof options.body === "string") {
      bodyPayload = options.body;
    } else {
      headers["Content-Type"] = "application/json";
      bodyPayload = JSON.stringify(options.body);
    }
  }

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      ...options,
      headers,
      body: bodyPayload,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    window.clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "Server terlalu lama merespons. Periksa koneksi Anda, lalu coba lagi.",
        408,
        "TIMEOUT"
      );
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      throw new ApiError(
        "Koneksi internet terputus. Sambungkan kembali jaringan Anda, lalu coba lagi.",
        0,
        "OFFLINE"
      );
    }
    throw new ApiError(
      "Tidak dapat terhubung ke server jadiCASN. Pastikan koneksi internet aktif dan coba lagi.",
      0,
      "NETWORK_ERROR"
    );
  } finally {
    window.clearTimeout(timeoutId);
  }

  let payload: { data?: T; error?: { message?: string; code?: string } } | null = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (res.status === 401 && token && !path.startsWith("/auth/")) {
    const errCode = payload?.error?.code || "";
    if (errCode !== "SESSION_REVOKED" && allowRefresh) {
      const refreshed = await tryRefreshToken(token);
      if (refreshed) {
        return apiRequest<T>(path, options, false);
      }
    }
    clearAuthSession();
    const msg =
      errCode === "SESSION_REVOKED"
        ? payload?.error?.message ||
          "Akun Anda sedang aktif di perangkat atau browser lain. Sesi ini otomatis keluar."
        : "Sesi login Anda telah berakhir. Silakan masuk kembali.";
    toast.error(msg);
    window.dispatchEvent(new CustomEvent("maucasn:session-expired"));
    window.location.hash = "#/login";
    throw new ApiError(msg, 401, errCode || "SESSION_EXPIRED");
  }

  if (!res.ok) {
    let msg = payload?.error?.message;
    if (!msg) {
      if (res.status === 429) {
        msg = "Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.";
      } else if (res.status >= 500) {
        msg = "Terjadi gangguan sementara pada server. Data Anda aman—silakan coba lagi sebentar lagi.";
      } else {
        msg = `Permintaan gagal diproses (HTTP ${res.status}). Silakan coba lagi.`;
      }
    }
    throw new ApiError(msg, res.status, payload?.error?.code || "HTTP_ERROR");
  }

  return payload?.data as T;
}
