import { ipcMain } from 'electron';
import axios from 'axios';
import { ENV_CONFIG } from '../config/environment';
import SubscriptionRepository from '../database/repositories/SubscriptionRepository';
import { machineId } from 'node-machine-id'; // You might need to install this package: npm install node-machine-id
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';

// Get backend configuration from centralized environment
const BACKEND_API_URL = ENV_CONFIG.BACKEND_API_URL;
const API_PREFIX = ENV_CONFIG.BACKEND_API_PREFIX;

// Create axios instance with base configuration
const api = axios.create({
  baseURL: `${BACKEND_API_URL}${API_PREFIX}`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
  validateStatus: function (status) {
    return status >= 200 && status < 500; // Accept all status codes to handle them properly
  },
});

console.log('🔗 Backend API configured:', `${BACKEND_API_URL}${API_PREFIX}`);

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('Backend API Error:', error.response?.data || error.message);
    return Promise.reject(error);
  }
);

// Add request interceptor for logging all API calls
api.interceptors.request.use(
  (config) => {
    const timestamp = new Date().toISOString();
    console.log('╔════════════════════════════════════════════════════════════════');
    console.log('║ 🌐 API CALL LOG');
    console.log('╠════════════════════════════════════════════════════════════════');
    console.log(`║ ⏰ Timestamp: ${timestamp}`);
    console.log(`║ 🎯 Method:    ${config.method?.toUpperCase()}`);
    console.log(`║ 📡 URL:       ${config.baseURL}${config.url}`);

    // Handle data logging safely
    if (config.data) {
      try {
        const dataStr = typeof config.data === 'string' ? config.data : JSON.stringify(config.data);
        const dataObj = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        console.log(`║ 📦 Data:      ${JSON.stringify(dataObj, null, 2).split('\n').join('\n║           ')}`);
      } catch (e) {
        console.log(`║ 📦 Data:      ${config.data}`);
      }
    } else {
      console.log('║ 📦 Data:      None');
    }

    console.log('╚════════════════════════════════════════════════════════════════');
    return config;
  },
  (error) => {
    console.error('❌ Request Error:', error);
    return Promise.reject(error);
  }
);

export function registerBackendHandlers() {
  // User Registration
  ipcMain.handle('backend:register', async (_event, userData: { name: string; email: string; password: string; consent?: { termsAccepted: boolean; termsAcceptedAt?: string; termsVersion?: string } }) => {
    try {
      console.log('📝 Registering user:', userData.email);
      console.log('🔍 Consent data included:', !!userData.consent);

      // Build payload with consent included
      const payload: any = {
        name: userData.name,
        email: userData.email,
        password: userData.password,
      };

      // Include consent if provided
      if (userData.consent) {
        payload.consent = {
          termsAccepted: userData.consent.termsAccepted,
          termsAcceptedAt: userData.consent.termsAcceptedAt || new Date().toISOString(),
          termsVersion: userData.consent.termsVersion || 'v1'
        };
        console.log('✅ Consent attached to payload:', payload.consent);
      } else {
        console.warn('⚠️ No consent data provided in registration request');
      }

      const response = await api.post('/auth/register', payload);

      console.log('✅ Registration successful');
      console.log('╔════════════════════════════════════════════════════════════════');
      console.log('║ ✅ RESPONSE LOG');
      console.log('╠════════════════════════════════════════════════════════════════');
      console.log(`║ 📊 Status:    ${response.status}`);
      console.log(`║ 📦 Data:      ${JSON.stringify(response.data, null, 2).split('\n').join('\n║           ')}`);
      console.log('╚════════════════════════════════════════════════════════════════');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Registration failed:', error.response?.data || error.message);

      // Return full error object (including validation details)
      return {
        success: false,
        error: error.response?.data?.error || {
          message: error.message || 'Registration failed',
          code: 'UNKNOWN_ERROR'
        },
      };
    }
  });

  // User Login
  ipcMain.handle('backend:login', async (_event, credentials: { email: string; password: string }) => {
    try {
      console.log('🔐 Logging in user:', credentials.email);

      const response = await api.post('/auth/login', {
        email: credentials.email,
        password: credentials.password,
      });

      console.log('✅ Login successful');
      console.log('╔════════════════════════════════════════════════════════════════');
      console.log('║ ✅ LOGIN RESPONSE LOG');
      console.log('╠════════════════════════════════════════════════════════════════');
      console.log(`║ 📊 Status:    ${response.status}`);
      console.log(`║ 📦 Full Data: ${JSON.stringify(response.data, null, 2).split('\n').join('\n║           ')}`);
      console.log('╚════════════════════════════════════════════════════════════════');

      // Log the extracted data that we're returning
      console.log('📤 Returning to frontend:', JSON.stringify({
        success: true,
        data: response.data.data
      }, null, 2));

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Login failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Login failed',
      };
    }
  });

  // Token Refresh
  ipcMain.handle('backend:refresh-token', async (_event, refreshToken: string) => {
    try {
      console.log('🔄 Refreshing token');

      const response = await api.post('/auth/refresh', {
        refreshToken,
      });

      console.log('✅ Token refreshed');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Token refresh failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Token refresh failed',
      };
    }
  });

  // Verify Token
  ipcMain.handle('backend:verify-token', async (_event, token: string) => {
    try {
      console.log('✔️ Verifying token');

      const response = await api.get('/auth/verify', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('✅ Token verified');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Token verification failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Token verification failed',
      };
    }
  });

  // Create Subscription (Plan Selection)
  ipcMain.handle('backend:create-subscription', async (_event, data: { planId: string; token?: string }) => {
    try {
      console.log('📦 Creating subscription for plan:', data.planId);

      // For now, we'll simulate success for free trial
      // In production, this should call the actual backend API
      if (data.planId === 'free-trial') {
        return {
          success: true,
          data: {
            id: 'trial_' + Date.now(),
            planId: data.planId,
            status: 'trial',
            trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(), // 14 days
          },
        };
      }

      // For paid plans, call backend API
      const response = await api.post(
        '/subscriptions',
        {
          planId: data.planId,
        },
        {
          headers: data.token
            ? {
              Authorization: `Bearer ${data.token}`,
            }
            : {},
        }
      );

      console.log('✅ Subscription created');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Subscription creation failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Subscription creation failed',
      };
    }
  });

  // Get User Profile
  ipcMain.handle('backend:get-profile', async (_event, token: string) => {
    try {
      console.log('👤 Fetching user profile');

      const response = await api.get('/profile', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('✅ Profile fetched');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Profile fetch failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Failed to fetch profile',
      };
    }
  });

  // Logout
  ipcMain.handle('backend:logout', async (_event, token: string) => {
    try {
      console.log('🚪 Logging out user');

      const response = await api.post(
        '/auth/logout',
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log('✅ Logout successful');

      return {
        success: true,
        data: response.data.data,
      };
    } catch (error: any) {
      console.error('❌ Logout failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Logout failed',
      };
    }
  });

  // Get Subscription Plans
  ipcMain.handle('backend:get-plans', async (_event, token?: string) => {
    try {
      console.log('📋 Fetching subscription plans');

      // Add Authorization header if token provided
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const response = await api.get('/subscriptions/plans', { headers });

      console.log('✅ Plans fetched:', response.data);

      return {
        success: true,
        data: response.data.data,
        meta: response.data.meta, // Include meta for region detection
      };
    } catch (error: any) {
      console.error('❌ Failed to fetch plans:', error.response?.data || error.message);

      // Don't return fallback plans - let frontend show offline placeholder
      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Failed to fetch plans',
      };
    }
  });

  // Get Subscription Status
  ipcMain.handle('backend:get-subscription-status', async (_event, token: string) => {
    try {
      console.log('💳 Fetching subscription status');

      const response = await api.get('/payments/subscription-status', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('✅ Subscription status fetched');

      return {
        success: true,
        data: response.data.data || response.data,
      };
    } catch (error: any) {
      console.error('❌ Proxy check failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'Failed to fetch subscription status',
      };
    }
  });

  // Generic API Call Handler (for custom endpoints)
  ipcMain.handle('backend:api-call', async (_event, config: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    endpoint: string;
    data?: any;
    token?: string;
  }) => {
    try {
      console.log(`🌐 Generic API Call: ${config.method} ${config.endpoint}`);

      const requestConfig: any = {
        method: config.method.toLowerCase(),
        url: config.endpoint,
      };

      // Add token if provided
      if (config.token) {
        requestConfig.headers = {
          ...requestConfig.headers,
          Authorization: `Bearer ${config.token}`,
        };
      }

      // Add data for POST/PUT requests
      if (config.data && (config.method === 'POST' || config.method === 'PUT')) {
        requestConfig.data = config.data;
      }

      const response = await api(requestConfig);

      console.log('✅ API Call successful');

      return {
        success: true,
        data: response.data.data || response.data,
      };
    } catch (error: any) {
      console.error('❌ API Call failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message || 'API call failed',
      };
    }
  });

  // Coupon Redemption Handler
  ipcMain.handle('backend:redeemCoupon', async (_event, userId: string, couponCode: string, token?: string) => {
    try {
      console.log('🎟️ Redeeming coupon:', couponCode, 'for user:', userId);

      // Get device ID for binding
      let deviceId = 'unknown-device';
      try {
        deviceId = await machineId();
      } catch (e) {
        console.warn('Could not get machine ID, using fallback');
      }

      // Configure headers
      const headers: any = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      // Make API Request
      const response = await api.post('/coupons/redeem', {
        coupon_code: couponCode,
        device_id: deviceId
      }, { headers });

      console.log('✅ Coupon redeemed at server:', response.status);

      if (response.data && response.data.success) {
        // Enforce entitlement locally
        try {
          const subscriptionRepository = SubscriptionRepositoryFactory.getInstance();
          subscriptionRepository.updateFromCoupon(userId, response.data);
          console.log('✅ Local subscription/entitlement updated from coupon');

          return {
            success: true,
            data: response.data.data
          };
        } catch (dbError) {
          console.error('❌ Failed to save coupon entitlement locally:', dbError);
          // We still return success but warn, or we could fail. 
          // Better to return success but maybe a warning flag, or just fail to ensure consistency.
          // Let's assume if DB fails, the user essentially didn't get the product locally.
          return {
            success: false,
            error: 'Redemption successful but failed to activate locally. Please contact support.'
          };
        }
      } else {
        return {
          success: false,
          error: response.data.message || 'Coupon invalid or expired'
        };
      }

    } catch (error: any) {
      console.error('❌ Coupon redemption failed:', error.response?.data || error.message);

      const errorMessage = error.response?.data?.message || error.response?.data?.error || error.message || 'Redemption request failed';

      return {
        success: false,
        error: errorMessage,
      };
    }
  });

  // Support Ticket Submission Handler
  ipcMain.handle('backend:submit-support-ticket', async (_event, data: any, token?: string) => {
    try {
      console.log('📩 [IPC] Received support ticket request');

      // Get device info for support context
      let deviceId = 'unknown';
      try {
        deviceId = await machineId();
      } catch (e) { }

      // EXACT PAYLOAD FORMAT REQUESTED BY USER
      const payload = {
        name: data.name,
        email: data.email,
        message: data.message,
        consentChecked: data.consentChecked || false,
        metadata: {
          deviceId,
          platform: process.platform,
          appVersion: ENV_CONFIG.APP_VERSION || '1.0.0',
          timestamp: new Date().toISOString()
        }
      };

      console.log('📦 Final Payload for POST /api/support/contact:', JSON.stringify(payload, null, 2));

      // Configure headers
      const headers: any = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      // Proxy request to Admin Portal API
      const response = await api.post('/support/contact', payload, { headers });

      console.log('✅ Support ticket proxied to backend:', response.status);

      // 🛡️ CRITICAL: Check for server-side errors even if request technically "completed"
      // Axios instance 'api' handles status codes < 500, so we check status here.
      if (response.status >= 400) {
        console.error('❌ Server returned error status:', response.status, response.data);
        return {
          success: false,
          error: response.data?.message || response.data?.error || `Server error (${response.status})`
        };
      }

      return {
        success: true,
        data: response.data
      };

    } catch (error: any) {
      console.error('❌ Support submission failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to send message',
      };
    }
  });

  // Reset Password
  ipcMain.handle('backend:resetPassword', async (_event, data: { email: string; password: string }) => {
    try {
      console.log('🔑 resetting password for user:', data.email);

      const response = await api.patch('/auth/reset-password', {
        email: data.email,
        password: data.password,
      });

      console.log('✅ Password reset successful');
      console.log('╔════════════════════════════════════════════════════════════════');
      console.log('║ ✅ PASSWORD RESET RESPONSE LOG');
      console.log('╠════════════════════════════════════════════════════════════════');
      console.log(`║ 📊 Status:    ${response.status}`);
      console.log(`║ 📦 Full Data: ${JSON.stringify(response.data, null, 2).split('\n').join('\n║           ')}`);
      console.log('╚════════════════════════════════════════════════════════════════');

      // Check if response indicates success
      if (response.status === 200 || (response.data && response.data.success)) {
        return {
          success: true,
          message: response.data?.message || 'Password has been updated successfully.',
        };
      } else {
        console.warn('⚠️ Backend returned non-success response:', response.status);
        return {
          success: false,
          error: response.data?.error?.message || response.data?.message || 'Failed to reset password',
        };
      }
    } catch (error: any) {
      console.error('❌ Password reset failed:', error.response?.data || error.message);

      return {
        success: false,
        error: error.response?.data?.error?.message || error.response?.data?.message || error.message || 'Failed to reset password',
      };
    }
  });

  console.log('✅ Backend handlers registered');
}
