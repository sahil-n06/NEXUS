// Unified authentication service for user login (Desktop app - user only)
import apiFetch from "@/lib/api";

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  data: {
    token: string;
    redirectTo: string;
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
      created_at: string;
      last_login: string;
    };
    organization?: {
      id: string;
      name: string;
      slug?: string;
      status: string;
      subscription: any;
    };
    settings?: any;
  };
  message: string;
}

export interface ProfileResponse {
  success: boolean;
  data: {
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
      created_at: string;
      last_login: string;
    };
    organization?: {
      id: string;
      name: string;
      slug?: string;
      status: string;
      subscription: any;
      settings: any;
    };
    settings?: any;
  };
}

// User login function (Desktop app)
export async function unifiedLogin(email: string, password: string): Promise<LoginResponse> {
  try {
    const response = await apiFetch('/unified-auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        userType: 'user'
      })
    }) as LoginResponse;

    if (response.success && response.data.token) {
      // Store authentication data
      localStorage.setItem('authToken', response.data.token);
      localStorage.setItem('authProfile', JSON.stringify(response.data.user));
      
      if (response.data.settings) {
        localStorage.setItem('userSettings', JSON.stringify(response.data.settings));
      }
    }

    return response;
  } catch (error: any) {
    console.error('User login error:', error);
    throw new Error(error.message || 'User login failed');
  }
}

// Get unified profile
export async function getUnifiedProfile(): Promise<ProfileResponse> {
  try {
    const response = await apiFetch('/unified-auth/profile', {
      method: 'GET'
    }) as ProfileResponse;
    return response;
  } catch (error: any) {
    console.error('Get unified profile error:', error);
    throw new Error(error.message || 'Failed to get profile');
  }
}

// User logout
export async function unifiedLogout(): Promise<void> {
  try {
    await apiFetch('/unified-auth/logout', {
      method: 'POST'
    });
  } catch (error) {
    console.error('Logout error:', error);
  } finally {
    // Clear all authentication data
    localStorage.removeItem('authToken');
    localStorage.removeItem('authProfile');
    localStorage.removeItem('userSettings');
  }
}

// Check if user is authenticated
export function isAuthenticated(): boolean {
  const token = localStorage.getItem('authToken');
  return !!token;
}

// Get stored user profile
export function getStoredUserProfile() {
  const authProfile = localStorage.getItem('authProfile');
  const userProfile = authProfile ? JSON.parse(authProfile) : null;
  
  // Return the user profile with organization data if available
  if (userProfile) {
    return {
      ...userProfile,
      // Ensure organization is at the top level for compatibility
      organization: userProfile.organization || null
    };
  }
  
  return null;
}