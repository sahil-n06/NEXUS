/**
 * Smart Authentication Service - Automatic routing between Electron IPC and REST API
 * 
 * This service detects the runtime environment (Electron vs Web Browser)
 * and automatically routes authentication operations to either:
 * - Local backend (via IPC) when running in Electron
 * - Backend API (via REST) when running in web browser
 * 
 * This allows the same frontend code to work in both environments!
 */

import * as authService from './auth';
import telemetryService from './telemetry';

// Detect if running in Electron
export const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

/**
 * ========================================
 * USER AUTHENTICATION
 * ========================================
 */

export async function login(credentials: { email: string; password: string }) {
  console.log('[smartAuth] 🔐 login() called, isElectron:', isElectron());
  
  if (isElectron()) {
    try {
      console.log('[smartAuth] Calling electronAPI.auth.login...');
      const result = await (window as any).electronAPI!.auth.login(credentials);
      console.log('[smartAuth] Login result:', result);
      
      if (!result.success) {
        // Track login failure
        console.log('[smartAuth] Login failed, calling trackError...');
        await telemetryService.trackError('login', result.error || 'Login failed', {
          email: credentials.email
        });
        throw new Error(result.error || 'Login failed');
      }
      
      // Store authentication data in localStorage for consistency
      if (result.data.token) {
        localStorage.setItem('authToken', result.data.token);
      }
      if (result.data.user) {
        localStorage.setItem('authProfile', JSON.stringify({ user: result.data.user }));
      }
      
      // Track successful login
      console.log('[smartAuth] Login successful, calling trackPhase...');
      await telemetryService.trackPhase('login', {
        userId: result.data.user?.id || result.data.user?._id,
        email: credentials.email
      });
      console.log('[smartAuth] trackPhase completed');
      
      return result.data;
    } catch (error: any) {
      // Track unexpected errors
      await telemetryService.trackError('login', error.message || 'Unexpected error', {
        email: credentials.email
      });
      throw error;
    }
  } else {
    return authService.login(credentials);
  }
}

export async function register(userData: { name: string; email: string; password: string }) {
  if (isElectron()) {
    try {
      const result = await (window as any).electronAPI!.auth.register(userData);
      if (!result.success) {
        // Track registration failure
        await telemetryService.trackError('register', result.error || 'Registration failed', {
          email: userData.email,
          name: userData.name
        });
        throw new Error(result.error || 'Registration failed');
      }
      
      // Store authentication data in localStorage for consistency
      if (result.data.token) {
        localStorage.setItem('authToken', result.data.token);
      }
      if (result.data.user) {
        localStorage.setItem('authProfile', JSON.stringify({ user: result.data.user }));
      }
      
      // Track successful registration
      await telemetryService.trackPhase('account_created', {
        userId: result.data.user?.id || result.data.user?._id,
        email: userData.email,
        name: userData.name
      });
      
      return result.data;
    } catch (error: any) {
      // Track unexpected errors
      await telemetryService.trackError('register', error.message || 'Unexpected error', {
        email: userData.email
      });
      throw error;
    }
  } else {
    return authService.register(userData);
  }
}

export async function logout() {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.auth.logout();
    
    // Clear local storage
    localStorage.removeItem('authToken');
    localStorage.removeItem('authProfile');
    localStorage.removeItem('userId');
    
    if (!result.success) {
      throw new Error(result.error || 'Logout failed');
    }
  } else {
    await authService.logout();
  }
}

export async function getCurrentUser() {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.auth.getCurrentUser();
    if (!result.success) {
      // Check localStorage for cached user data
      const authProfile = localStorage.getItem('authProfile');
      if (authProfile) {
        try {
          const profile = JSON.parse(authProfile);
          return profile.user;
        } catch (e) {
          console.error('Failed to parse cached profile:', e);
        }
      }
      return null;
    }
    return result.data;
  } else {
    // For web mode, try to get user from localStorage or make API call
    const authProfile = localStorage.getItem('authProfile');
    if (authProfile) {
      try {
        const profile = JSON.parse(authProfile);
        return profile.user;
      } catch (e) {
        console.error('Failed to parse cached profile:', e);
      }
    }
    return null;
  }
}

export async function updateProfile(updates: any) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.auth.updateProfile(updates);
    if (!result.success) {
      throw new Error(result.error || 'Profile update failed');
    }
    
    // Update localStorage cache
    const authProfile = localStorage.getItem('authProfile');
    if (authProfile) {
      try {
        const profile = JSON.parse(authProfile);
        profile.user = { ...profile.user, ...updates };
        localStorage.setItem('authProfile', JSON.stringify(profile));
      } catch (e) {
        console.error('Failed to update cached profile:', e);
      }
    }
    
    return result.data;
  } else {
    // Use existing auth service for web
    throw new Error('Profile update not implemented for web yet');
  }
}

export async function changePassword(oldPassword: string, newPassword: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.auth.changePassword(oldPassword, newPassword);
    if (!result.success) {
      throw new Error(result.error || 'Password change failed');
    }
    return result;
  } else {
    // Use existing auth service for web
    throw new Error('Password change not implemented for web yet');
  }
}

/**
 * ========================================
 * HELPER FUNCTIONS
 * ========================================
 */

// Get current user ID (Unified approach)
const getCurrentUserId = (): string => {
  try {
    const authProfileStr = localStorage.getItem('authProfile');
    if (authProfileStr) {
      const authProfile = JSON.parse(authProfileStr);
      const id = authProfile.user?.id || authProfile.user?._id;
      if (id) return id;
    }
  } catch (error) {
    console.warn('[smartAuth] Failed to parse authProfile:', error);
  }

  console.error('[smartAuth] ❌ NO PROFILE FOUND in localStorage');
  throw new Error('Authentication required');
};

export function isAuthenticated(): boolean {
  try {
    const profile = localStorage.getItem('authProfile');
    return !!profile;
  } catch {
    return false;
  }
}

export function getToken(): string | null {
  return localStorage.getItem('authToken');
}

export function getEnvironmentInfo() {
  return {
    isElectron: isElectron(),
    platform: isElectron() ? (window as any).electronAPI!.platform : 'web',
    storage: isElectron() ? 'local-sqlite' : 'remote-mongodb',
  };
}

// Export for debugging
if (typeof window !== 'undefined') {
  (window as any).__authEnvironment = getEnvironmentInfo();
  console.log('💡 Auth Environment:', getEnvironmentInfo());
}