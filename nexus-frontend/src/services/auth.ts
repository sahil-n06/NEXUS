import { api } from "@/lib/api";
import apiFetch from "@/lib/api"; // Keep for register (not in api layer yet)

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  token?: string;
  user?: any;
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem("authToken", token);
  } else {
    localStorage.removeItem("authToken");
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem("authToken") || null;
}

/**
 * Register a new user
 * Note: Register is not yet in the unified API layer, using apiFetch directly
 */
export async function register(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const res = await apiFetch("auth/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (res && (res.token || res.accessToken)) {
    const token = (res.token as string) || (res.accessToken as string);
    setAuthToken(token);
  }

  return res;
}

/**
 * Login a user using unified API layer
 * Automatically routes to IPC (Electron) or REST API (Web)
 */
export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await api.auth.login(payload);

  if (res && (res.token || res.accessToken)) {
    const token = (res.token as string) || (res.accessToken as string);
    setAuthToken(token);
  }

  // Persist the full login response (user, settings, meta, organization) so the frontend
  // can use it instead of calling /auth/me. This simplifies the auth flow.
  try {
    if (res) {
      // Store the complete auth profile including organization data
      localStorage.setItem("authProfile", JSON.stringify(res));
      
      // For unified auth compatibility, also store user type
      localStorage.setItem("userType", "user");
      
      // Store organization data separately if available for compatibility
      if (res.organization) {
        localStorage.setItem("userOrganization", JSON.stringify(res.organization));
      }
    } else {
      localStorage.removeItem("authProfile");
      localStorage.removeItem("userType");
      localStorage.removeItem("userOrganization");
    }
  } catch (_) {}

  return res;
}

/**
 * Logout user using unified API layer
 */
export async function logout(): Promise<void> {
  try {
    await api.auth.logout();
  } catch (_) {
  } finally {
    setAuthToken(null);
    try {
      localStorage.removeItem("authProfile");
      localStorage.removeItem("userType");
      localStorage.removeItem("userOrganization");
    } catch (_) {}
  }
}

/**
 * Fetch current user info using unified API layer
 */
export async function me(): Promise<any> {
  // First try localStorage cache
  try {
    const raw = localStorage.getItem("authProfile");
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn("Failed to parse auth profile from localStorage");
  }
  
  // Fallback to API call
  return api.auth.getCurrentUser();
}
