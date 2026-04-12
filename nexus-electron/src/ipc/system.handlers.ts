/**
 * ========================================
 * SYSTEM IPC HANDLERS
 * ========================================
 * 
 * Handles system-level operations and information
 * - App version
 * - System paths
 * - System info
 * - Window controls
 */

import { ipcMain, app, BrowserWindow } from 'electron';
import path from 'path';
import AppPaths from '../config/paths';
import StorageManager from '../services/StorageManager';
import TelemetryService from '../services/TelemetryService';
import { SystemScanner, SystemInfo } from '../services/ai-runtime/SystemScanner';

let cachedSystemInfo: SystemInfo | null = null;

/**
 * Register all system IPC handlers
 */
export function registerSystemHandlers(): void {
  const storageManager = StorageManager.getInstance();

  // New hardware-aware system scanner
  ipcMain.handle('system:get', async (_event, forceRefresh = false) => {
    try {
      const scanner = new SystemScanner();
      cachedSystemInfo = await scanner.scan();
      return cachedSystemInfo;
    } catch (error: any) {
      console.error('System hardware scan error:', error);
      throw error;
    }
  });

  // Get app info
  ipcMain.handle('app:getInfo', async () => {
    try {
      return {
        success: true,
        data: {
          name: app.getName(),
          version: app.getVersion(),
          platform: process.platform
        }
      };
    } catch (error: any) {
      console.error('System getInfo error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get app version
  ipcMain.handle('system:getVersion', async () => {
    try {
      return { success: true, data: { version: app.getVersion() } };
    } catch (error: any) {
      console.error('System getVersion error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get app paths
  ipcMain.handle('system:getPaths', async () => {
    try {
      const paths = AppPaths.getPathInfo();
      const storageInfo = storageManager.getStorageInfo();
      
      return {
        success: true,
        data: {
          ...paths,
          storage: storageInfo
        }
      };
    } catch (error: any) {
      console.error('System getPaths error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get system info
  ipcMain.handle('system:getInfo', async () => {
    try {
      const os = require('os');
      
      const info = {
        platform: process.platform,
        arch: process.arch,
        version: process.getSystemVersion(),
        nodeVersion: process.versions.node,
        electronVersion: process.versions.electron,
        chromeVersion: process.versions.chrome,
        cpus: os.cpus().length,
        totalMemory: os.totalmem(),
        freeMemory: os.freemem(),
        hostname: os.hostname(),
        userInfo: os.userInfo().username
      };
      
      return { success: true, data: info };
    } catch (error: any) {
      console.error('System getInfo error:', error);
      return { success: false, error: error.message };
    }
  });

  // Run shell command (for Mac setup)
  ipcMain.handle('system:runSetupScript', async () => {
    try {
      const { exec } = require('child_process');
      const path = require('path');
      const fs = require('fs');
      
      // ===========================================
      // ✅ PRODUCTION PATH - Directly in Resources
      // ===========================================
      let scriptPath = path.join(process.resourcesPath, 'setup-mac-python.sh');
      
      // Agar production path nahi mila to dev path try karo
      if (!fs.existsSync(scriptPath)) {
        scriptPath = path.join(__dirname, '../../setup-mac-python.sh');
      }
      
      // Agar dev path bhi nahi mila to cwd try karo
      if (!fs.existsSync(scriptPath)) {
        scriptPath = path.join(process.cwd(), 'setup-mac-python.sh');
      }
      
      console.log('[System] Script path resolved to:', scriptPath);
      
      // Check if script exists
      if (!fs.existsSync(scriptPath)) {
        throw new Error(`Setup script not found at: ${scriptPath}`);
      }
      
      // Check if script is executable
      try {
        fs.accessSync(scriptPath, fs.constants.X_OK);
      } catch (err) {
        console.log('[System] Script not executable, attempting to fix...');
        exec(`chmod +x "${scriptPath}"`);
      }
      
      const targetDir = path.join(app.getPath('userData'), 'runtime', 'mcp-env');
      
      return new Promise((resolve) => {
        console.log(`[System] Running setup script: ${scriptPath} ${targetDir}`);
        
        exec(`bash "${scriptPath}" "${targetDir}"`, {
          timeout: 120000, // 2 minute timeout
          maxBuffer: 10 * 1024 * 1024 // 10MB buffer
        }, (error: any, stdout: string, stderr: string) => {
          if (error) {
            console.error('[System] Setup script error:', error);
            console.error('[System] stderr:', stderr);
            resolve({ 
              success: false, 
              error: stderr || error.message,
              details: { scriptPath, targetDir }
            });
          } else {
            console.log('[System] Setup script output:', stdout);
            resolve({ success: true, data: stdout });
          }
        });
      });
    } catch (error: any) {
      console.error('[System] Setup script handler error:', error);
      return { success: false, error: error.message };
    }
  });

  // Window controls (for custom title bar)
  ipcMain.on('window:minimize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.minimize();
  });

  // Open DevTools (Dev Utility)
  ipcMain.on('system:openDevTools', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.webContents.openDevTools();
  });

  ipcMain.on('window:maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win?.isMaximized()) {
      win.unmaximize();
    } else {
      win?.maximize();
    }
  });

  ipcMain.on('window:close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.close();
  });

  // Check if window is maximized
  ipcMain.handle('window:isMaximized', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return { success: true, data: { isMaximized: win?.isMaximized() || false } };
  });

  // Open external link
  ipcMain.handle('system:openExternal', async (event, url: string) => {
    try {
      const { shell } = require('electron');
      await shell.openExternal(url);
      return { success: true };
    } catch (error: any) {
      console.error('System openExternal error:', error);
      return { success: false, error: error.message };
    }
  });

  // Open Stripe Checkout in new BrowserWindow
  ipcMain.handle('payment:openCheckout', async (event, checkoutUrl: string) => {
    try {
      console.log('💳 Opening Stripe Checkout in new window:', checkoutUrl);

      const paymentWindow = new BrowserWindow({
        width: 900,
        height: 780,
        autoHideMenuBar: true,
        title: 'Secure Payment - Stripe',
        modal: true,
        parent: BrowserWindow.fromWebContents(event.sender) || undefined,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: true,
        },
      });

      // Remove menu bar
      paymentWindow.setMenuBarVisibility(false);

      // Load Stripe Checkout URL
      await paymentWindow.loadURL(checkoutUrl);

      // 📊 TELEMETRY: Track checkout reached
      try {
        const telemetryService = TelemetryService.getInstance();
        telemetryService.trackEvent({
          phase: 'checkout_reached',
          status: 'success',
          metadata: {
            checkoutUrl: checkoutUrl.split('?')[0], // Remove sensitive params
            timestamp: Date.now()
          }
        });
      } catch (telemetryErr) {
        console.warn('[System] Telemetry tracking failed for checkout:', telemetryErr);
      }

      // Handle window close
      paymentWindow.on('closed', () => {
        console.log('💳 Payment window closed');
        // Send event to main window that payment window was closed
        const mainWindow = BrowserWindow.fromWebContents(event.sender);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('payment:window-closed');
        }
      });

      // Intercept navigation for success/cancel callbacks
      paymentWindow.webContents.on('will-redirect', (redirectEvent, url) => {
        console.log('🔄 Payment redirect:', url);
        
        // Get main window (parent of payment window)
        const mainWindow = paymentWindow.getParentWindow();
        
        // Check if redirected to success or cancel URL
        if (url.includes('myapp://payment-success') || url.includes('/payment/success') || url.includes('checkout.stripe.com/success')) {
          console.log('✅ Payment success detected - closing window automatically');
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('payment:success');
          }
          // Auto-close payment window after 1 second
          setTimeout(() => {
            if (!paymentWindow.isDestroyed()) {
              paymentWindow.close();
            }
          }, 1000);
        } else if (url.includes('myapp://payment-cancel') || url.includes('/payment/cancel')) {
          console.log('❌ Payment cancelled detected');
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('payment:cancelled');
          }
          paymentWindow.close();
        }
      });

      // Also handle did-finish-load to detect Stripe success page
      paymentWindow.webContents.on('did-finish-load', () => {
        const currentUrl = paymentWindow.webContents.getURL();
        if (currentUrl.includes('checkout.stripe.com') && currentUrl.includes('success')) {
          console.log('✅ Stripe success page loaded - closing window');
          const mainWindow = paymentWindow.getParentWindow();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('payment:success');
          }
          setTimeout(() => {
            if (!paymentWindow.isDestroyed()) {
              paymentWindow.close();
            }
          }, 1500);
        }
      });
 
      return { success: true, data: { windowId: paymentWindow.id } };
    } catch (error: any) {
      console.error('❌ Payment window error:', error);
      return { success: false, error: error.message };
    }
  });

  // Window tracking for debouncing (prevent multiple windows for same URL)
  const openWindowMap = new Map<string, BrowserWindow>();
  const windowOpeningMap = new Map<string, boolean>();

  // Open URL in new BrowserWindow (generic browser)
  ipcMain.handle('browser:openWindow', async (event, url: string, options?: { width?: number; height?: number; title?: string }) => {
    try {
      console.log('🌐 Opening URL in new browser window:', url);
      
      // ⚠️ CRITICAL: Check if a window for this URL is already being opened
      if (windowOpeningMap.get(url)) {
        console.log('⏭️ Window for this URL is already opening, returning existing...');
        const existingWindow = openWindowMap.get(url);
        if (existingWindow && !existingWindow.isDestroyed()) {
          console.log('✅ Window already exists, focusing it');
          existingWindow.focus();
          return { success: true, data: { windowId: existingWindow.id }, alreadyOpen: true };
        }
      }

      // ⚠️ Mark that we're opening a window for this URL
      windowOpeningMap.set(url, true);
      
      const browserWindow = new BrowserWindow({
        width: options?.width || 1200,
        height: options?.height || 800,
        autoHideMenuBar: true,
        title: options?.title || 'Browser',
        modal: false,
        parent: BrowserWindow.fromWebContents(event.sender) || undefined,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: true,
        },
      });

      // Remove menu bar
      browserWindow.setMenuBarVisibility(false);

      // Load the URL
      await browserWindow.loadURL(url);

      // ⚠️ Store the window reference
      openWindowMap.set(url, browserWindow);
      console.log('✅ Browser window opened for URL:', url, 'ID:', browserWindow.id);

      // Handle window close
      browserWindow.on('closed', () => {
        console.log('🌐 Browser window closed, ID:', browserWindow.id);
        // Remove from tracking
        openWindowMap.delete(url);
        windowOpeningMap.delete(url);
        
        // Send event to main window that browser window was closed
        const mainWindow = BrowserWindow.fromWebContents(event.sender);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('browser:window-closed', browserWindow.id);
        }
      });
 
      // ⚠️ Reset the opening flag
      windowOpeningMap.set(url, false);

      return { success: true, data: { windowId: browserWindow.id } };
    } catch (error: any) {
      console.error('❌ Browser window error:', error);
      windowOpeningMap.set(url, false);
      return { success: false, error: error.message };
    }
  });

  // Legacy handler for backward compatibility
  ipcMain.handle('shell:openExternal', async (event, url: string) => {
    try {
      const { shell } = require('electron');
      await shell.openExternal(url);
      return { success: true };
    } catch (error: any) {
      console.error('Shell openExternal error:', error);
      return { success: false, error: error.message };
    }
  });

  // Show item in folder
  ipcMain.handle('system:showItemInFolder', async (event, fullPath: string) => {
    try {
      const { shell } = require('electron');
      shell.showItemInFolder(fullPath);
      return { success: true };
    } catch (error: any) {
      console.error('System showItemInFolder error:', error);
      return { success: false, error: error.message };
    }
  });

  // Log error from renderer
  ipcMain.handle('system:logError', async (event, errorData: { message: string; stack?: string; componentStack?: string }) => {
    try {
      console.error('==================================================');
      console.error('❌ RENDERER ERROR:');
      console.error('==================================================');
      console.error('Message:', errorData.message);
      if (errorData.stack) {
        console.error('Stack:', errorData.stack);
      }
      if (errorData.componentStack) {
        console.error('Component Stack:', errorData.componentStack);
      }
      console.error('==================================================');
      
      return { success: true };
    } catch (error: any) {
      console.error('System logError error:', error);
      return { success: false, error: error.message };
    }
  });

  // ==================================================
  // AUTO-UPDATE HANDLERS
  // ==================================================
  
  // Check for updates (manual or automatic)
  ipcMain.handle('update:check', async () => {
    try {
      const { autoUpdater } = require('electron-updater');
      const log = require('electron-log');
      
      log.info('Update check requested via IPC');
      
      // Use the manual check function if available (has rate limiting)
      if (typeof autoUpdater.checkForUpdatesManually === 'function') {
        autoUpdater.checkForUpdatesManually();
        return { 
          success: true, 
          message: 'Update check initiated',
          timestamp: Date.now()
        };
      }
      
      // Fallback to standard check
      const result = await autoUpdater.checkForUpdates();
      return { 
        success: true, 
        data: {
          updateInfo: result?.updateInfo,
          currentVersion: app.getVersion()
        }
      };
    } catch (error: any) {
      console.error('Update check error:', error);
      const log = require('electron-log');
      log.error('IPC update:check failed:', error);
      
      return { 
        success: false, 
        error: error.message || 'Failed to check for updates',
        code: error.code,
        isNetworkError: error.message?.includes('net::') || false
      };
    }
  });

  // Download update (manual trigger)
  ipcMain.handle('update:download', async () => {
    try {
      const { autoUpdater } = require('electron-updater');
      const log = require('electron-log');
      
      log.info('[IPC] Update download requested via frontend');
      log.info('[IPC] Auto-updater state:', {
        updateAvailable: (autoUpdater as any).updateAvailable,
        updateInfo: (autoUpdater as any).updateInfo
      });
      
      // Try to download directly without checking updateAvailable flag
      // because it might not be properly set
      log.info('[IPC] Calling autoUpdater.downloadUpdate()...');
      const downloadPromise = autoUpdater.downloadUpdate();
      
      if (!downloadPromise) {
        log.warn('[IPC] downloadUpdate() returned falsy - no download started');
        return { 
          success: false, 
          error: 'Could not start download - no update available',
          needsCheck: true
        };
      }
      
      // Wait for the download to start (not necessarily complete)
      downloadPromise
        .then((path: string) => {
          log.info('[IPC] Download completed:', path);
        })
        .catch((downloadErr: any) => {
          log.error('[IPC] Download failed:', {
            message: downloadErr.message,
            code: downloadErr.code,
            stack: downloadErr.stack
          });
        });
      
      log.info('[IPC] Download started successfully');
      return { 
        success: true,
        message: 'Update download started'
      };
    } catch (error: any) {
      console.error('Update download error:', error);
      const log = require('electron-log');
      log.error('[IPC] update:download failed:', {
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      
      return { 
        success: false, 
        error: error.message || 'Failed to download update',
        code: error.code,
        isNetworkError: error.message?.includes('net::') || false
      };
    }
  });

  // Install update and restart app
  ipcMain.handle('update:install', async () => {
    try {
      const { autoUpdater } = require('electron-updater');
      const log = require('electron-log');
      
      log.info('Update installation requested via IPC');
      
      // Notify all windows about impending restart
      const allWindows = BrowserWindow.getAllWindows();
      allWindows.forEach(win => {
        if (!win.isDestroyed()) {
          win.webContents.send('update:installing', {
            message: 'Application will restart to apply update...'
          });
        }
      });
      
      // Small delay to let UI update
      setTimeout(() => {
        // quitAndInstall parameters:
        // - isSilent: false = show native dialogs
        // - isForceRunAfter: true = launch app after update
        autoUpdater.quitAndInstall(false, true);
      }, 500);
      
      return { 
        success: true,
        message: 'Restarting to install update...'
      };
    } catch (error: any) {
      console.error('Update install error:', error);
      const log = require('electron-log');
      log.error('IPC update:install failed:', error);
      
      return { 
        success: false, 
        error: error.message || 'Failed to install update'
      };
    }
  });

  // Get current update status
  ipcMain.handle('update:getStatus', async () => {
    try {
      const { autoUpdater } = require('electron-updater');
      
      const responseData = {
        currentVersion: app.getVersion(),
        autoDownload: !!autoUpdater.autoDownload,
        autoInstallOnAppQuit: !!autoUpdater.autoInstallOnAppQuit,
        allowPrerelease: !!autoUpdater.allowPrerelease,
        updateAvailable: !!(autoUpdater as any).updateAvailable,
        updateDownloaded: !!(autoUpdater as any).updateDownloaded
      };

      return {
        success: true,
        data: JSON.parse(JSON.stringify(responseData))
      };
    } catch (error: any) {
      console.error('Update status error:', error);
      return { 
        success: false, 
        error: error.message 
      };
    }
  });

  // Update user preferences
  ipcMain.handle('update:setPreferences', async (_event, preferences) => {
    try {
      const { autoUpdater } = require('electron-updater');
      const log = require('electron-log');
      
      log.info('Update preferences changed:', preferences);
      
      // Apply preferences
      if (typeof preferences.autoDownload === 'boolean') {
        autoUpdater.autoDownload = preferences.autoDownload;
      }
      
      if (typeof preferences.autoInstallOnAppQuit === 'boolean') {
        autoUpdater.autoInstallOnAppQuit = preferences.autoInstallOnAppQuit;
      }
      
      if (typeof preferences.allowPrerelease === 'boolean') {
        autoUpdater.allowPrerelease = preferences.allowPrerelease;
      }
      
      // Store preferences (will be implemented with electron-store later)
      // For now, just return success
      
      return {
        success: true,
        message: 'Update preferences saved',
        applied: {
          autoDownload: autoUpdater.autoDownload,
          autoInstallOnAppQuit: autoUpdater.autoInstallOnAppQuit,
          allowPrerelease: autoUpdater.allowPrerelease
        }
      };
    } catch (error: any) {
      console.error('Update preferences error:', error);
      return { 
        success: false, 
        error: error.message 
      };
    }
  });

  console.log('✅ System IPC handlers registered');
}

