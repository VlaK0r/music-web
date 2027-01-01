export type UserRole = "owner" | "admin" | "user";

export interface User {
  id: string;
  username: string;
  role: UserRole;
}

export interface SessionInfo {
  id: string;
  device_id: string | null;
  expires_at: string;
  current: boolean;
}

export interface LoginResponse {
  user: User;
  session: SessionInfo;
  access_token?: string;
  token_type?: string;
  csrf_token?: string;
}

export interface CurrentSession {
  user: User;
  session: SessionInfo;
  csrf_token?: string;
}

export interface ServerInfo {
  server_id: string;
  application_version: string;
  api_version: string;
  capabilities: string[];
}

export interface AdminOverview {
  server: ServerInfo;
  uptime_seconds: number;
  database: { ready: boolean; schema_version: number };
  libraries: { count: number; indexed_files: number };
  active_scans: number;
}

export interface Library {
  id: string;
  name: string;
  root_count: number;
}

export interface LibraryRoot {
  id: string;
  display_name: string;
  is_enabled: boolean;
}

export interface PageInfo {
  limit: number;
  offset: number;
  total: number;
  has_more: boolean;
}

export interface Page<T> {
  items: T[];
  page: PageInfo;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface ScanProgress {
  scan_id: string;
  files_seen: number;
  files_discovered: number;
  files_added: number;
  files_updated: number;
  files_skipped: number;
  errors_count: number;
  elapsed_seconds: number;
  rate_files_per_second: number;
  current_relative_path: string | null;
}

export interface ScanRun {
  id: string;
  root_id: string;
  status: ScanStatus;
  started_at: string | null;
  finished_at: string | null;
  files_seen: number;
  files_added: number;
  files_updated: number;
  files_skipped: number;
  files_missing: number;
  errors_count: number;
  last_error: string | null;
  live_progress: ScanProgress | null;
}

export interface ScanError {
  id: string;
  relative_path: string | null;
  error_code: string;
  message: string;
}

export interface DeviceSession {
  id: string;
  device_id: string;
  expires_at: string;
  current: boolean;
}

export interface Device {
  id: string;
  device_name: string;
  platform: string;
  last_seen_at: string | null;
  sessions: DeviceSession[];
}

export interface MigrationStatus {
  version: number;
  name: string;
  applied: boolean;
}

export interface DatabaseStatus {
  schema_version: number;
  migrations: MigrationStatus[];
  integrity_check_available: boolean;
  last_integrity_check_at: string | null;
}

export interface DatabaseCheckResult {
  status: "ok" | "failed";
  checked_at: string;
  duration_ms: number;
  messages: string[];
  last_success_at: string | null;
}

export interface DatabaseCheckStatus {
  running: boolean;
  started_at: string | null;
  last_result: DatabaseCheckResult | null;
}

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  request_id?: string;
}

let csrfToken: string | null = null;
const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const deviceStorageKey = "music.admin.device-id";

export class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || `Request failed (${status})`);
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code || "request_failed";
    this.requestId = payload.request_id;
  }
}

function setCsrfToken(value: string | null | undefined): void {
  csrfToken = value || null;
}

function rememberDevice(deviceID: string | null | undefined): void {
  if (typeof localStorage === "undefined") return;
  if (deviceID) localStorage.setItem(deviceStorageKey, deviceID);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const method = (init.method || "GET").toUpperCase();
  if (csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-CSRF-Token", csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1${path}`, {
      ...init,
      method,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new Error("Cannot reach the Music Server. Check the server URL and network connection.");
  }

  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("Content-Type") || "";
  const payload = contentType.includes("json")
    ? await response.json().catch(() => ({}))
    : await response.text();

  if (!response.ok) {
    const errorPayload = payload && typeof payload === "object" ? payload as ApiErrorPayload : {};
    throw new ApiError(response.status, errorPayload);
  }
  return payload as T;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const deviceID = typeof localStorage !== "undefined" ? localStorage.getItem(deviceStorageKey) : null;
  const result = await request<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      username,
      password,
      client_type: "browser",
      platform: "web",
      device_name: typeof navigator !== "undefined" ? `Web · ${navigator.userAgent.slice(0, 72)}` : "Web browser",
      ...(deviceID ? { device_id: deviceID } : {}),
    }),
  });
  setCsrfToken(result.csrf_token);
  rememberDevice(result.session.device_id);
  return result;
}

export async function getSession(): Promise<CurrentSession> {
  const result = await request<CurrentSession>("/auth/session");
  setCsrfToken(result.csrf_token);
  rememberDevice(result.session.device_id);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await request<void>("/auth/logout", { method: "POST" });
  } finally {
    setCsrfToken(null);
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown, headers?: HeadersInit) => request<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers,
  }),
  patch: <T>(path: string, body: unknown) => request<T>(path, {
    method: "PATCH",
    body: JSON.stringify(body),
  }),
  delete: <T>(path: string, headers?: HeadersInit) => request<T>(path, {
    method: "DELETE",
    headers,
  }),
};

export function apiUrl(path: string): string {
  return `${apiBase}/api/v1${path}`;
}
