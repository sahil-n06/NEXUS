import { ipcMain, net } from 'electron';
import axios from 'axios';
import { ENV_CONFIG } from '../config/environment';

// Get backend configuration from centralized config
const BACKEND_API_URL = ENV_CONFIG.BACKEND_API_URL;
const API_PREFIX = ENV_CONFIG.BACKEND_API_PREFIX; 
console.log('[Network] Backend configured:', `${BACKEND_API_URL}${API_PREFIX}`);

/**
 * Simple internet connectivity check using Electron's net module
 * Similar to navigator.onLine in CustomTitleBar
 */
async function checkInternetConnectivity(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const request = net.request({
        method: 'HEAD',
        url: 'https://www.google.com',
      });

      const timeout = setTimeout(() => {
        request.abort();
        resolve(false);
      }, 3000);

      request.on('response', (response) => {
        clearTimeout(timeout);
        resolve(response.statusCode === 200 || response.statusCode === 301 || response.statusCode === 204);
      });

      request.on('error', () => {
        clearTimeout(timeout);
        resolve(false);
      });

      request.end();
    } catch (error) {
      resolve(false);
    }
  });
}

/**
 * Check backend health endpoint
 */
async function checkBackendHealth(): Promise<{ reachable: boolean; status?: number; error?: string }> {
  try {
    const healthUrl = `${BACKEND_API_URL}${API_PREFIX}/health`;
    
    const response = await axios.get(healthUrl, {
      timeout: 5000,
      validateStatus: (status) => status >= 200 && status < 500,
    });

    return {
      reachable: response.status === 200,
      status: response.status,
    };
  } catch (error: any) {
    return {
      reachable: false,
      error: error.message,
    };
  }
}

/**
 * Network Status Handlers
 * Simple and clean implementation following CustomTitleBar pattern
 */
export function registerNetworkHandlers() {
  // Check if online - simple internet connectivity check
  ipcMain.handle('network:check-online', async () => {
    try {
      const hasInternet = await checkInternetConnectivity();
      
      if (!hasInternet) {
        return {
          isOnline: false,
          canReachBackend: false,
          message: 'No internet connection',
        };
      }

      // Internet is available, now check backend
      const backendStatus = await checkBackendHealth();
      
      if (backendStatus.reachable) {
        return {
          isOnline: true,
          canReachBackend: true,
          message: 'Connected to cloud backend',
        };
      }

      // Internet available but backend unreachable
      return {
        isOnline: true,
        canReachBackend: false,
        message: 'Internet available but backend unreachable',
      };
    } catch (error: any) {
      return {
        isOnline: false,
        canReachBackend: false,
        message: 'Network check failed',
        error: error.message,
      };
    }
  });

  // Get current network status (fast check, no backend ping)
  ipcMain.handle('network:is-online', async () => {
    try {
      const isOnline = await checkInternetConnectivity();
      return { isOnline };
    } catch (error) {
      return { isOnline: false };
    }
  });

  // Get backend connectivity status only
  ipcMain.handle('network:check-backend', async () => {
    try {
      const result = await checkBackendHealth();
      
      if (result.reachable) {
        return {
          reachable: true,
          status: result.status,
          message: 'Backend connected',
          url: `${BACKEND_API_URL}${API_PREFIX}`,
        };
      }

      return {
        reachable: false,
        message: 'Cannot connect to backend',
        error: result.error,
        url: `${BACKEND_API_URL}${API_PREFIX}`,
      };
    } catch (error: any) {
      return {
        reachable: false,
        message: 'Backend check failed',
        error: error.message,
        url: `${BACKEND_API_URL}${API_PREFIX}`,
      };
    }
  });

  console.log('✅ Network handlers registered');
}
