// Initialize DOM polyfills for document processing libraries
// Inline polyfills to avoid module loading issues
(() => {
  // Polyfill for DOMMatrix
  if (typeof (global as any).DOMMatrix === 'undefined') {
    (global as any).DOMMatrix = class DOMMatrix {
      constructor(
        public a: number = 1,
        public b: number = 0,
        public c: number = 0,
        public d: number = 1,
        public e: number = 0,
        public f: number = 0
      ) { }
      translate(x: number, y: number) { return this; }
      scale(x: number, y?: number) { return this; }
    };
  }

  // Polyfill for basic document object
  if (typeof (global as any).document === 'undefined') {
    (global as any).document = {
      createElement: () => ({}),
      addEventListener: () => { },
      removeEventListener: () => { },
      body: {},
      head: {}
    };
  }

  console.log('✅ DOM polyfills initialized for Electron main process');
})();

import { app, BrowserWindow, ipcMain, shell, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import DatabaseConnection from './database/connection';
import { LocalBackendManager } from './services/LocalBackendManager';
import ConfigManager from './services/ConfigManager';
import { ENV_CONFIG } from './config/environment';
import StorageManager from './services/StorageManager';
import UserDatabaseManager from './services/UserDatabaseManager';
import AppPaths from './config/paths';
import { registerConversationHandlers } from './ipc/conversation.handlers';
import { registerMessageHandlers } from './ipc/message.handlers';
import { registerSavedPromptHandlers } from './ipc/savedPrompt.handlers';
import { registerOllamaHandlers } from './ipc/ollama.handlers';
import { registerModelEngineHandlers } from './ipc/modelEngine.handlers';
import { registerOnboardingHandlers } from './ipc/onboarding.handlers';
import { registerAuthHandlers } from './ipc/auth.handlers';
import { registerBackendHandlers } from './ipc/backend.handlers';
import { registerNetworkHandlers } from './ipc/network.handlers';
import { registerSessionHandlers } from './ipc/session.handlers';
import { registerSubscriptionHandlers } from './ipc/subscription.handlers';
import { registerExternalApiHandlers } from './ipc/externalApi.handlers';
import { registerApiKeysHandlers } from './ipc/apiKeys.handlers';
import { registerModelsHandlers } from './ipc/models.handlers';
import { registerOrganizationHandlers } from './ipc/organization.handlers';
import { registerFilesHandlers } from './ipc/files.handlers';
import { registerChatHandlers } from './ipc/chat.handlers';
import { registerEntitlementsHandlers } from './ipc/entitlements.handlers';
import { registerUsageHandlers } from './ipc/usage.handlers';
import { registerTelemetryHandlers } from './ipc/telemetry.handlers';
// import { registerSyncHandlers } from './ipc/sync.handlers'; // Sync feature disabled
import { registerConfigHandlers } from './ipc/config.handlers';
import { registerStorageHandlers } from './ipc/storage.handlers';
import { registerSystemHandlers } from './ipc/system.handlers';
import { registerProfileHandlers } from './ipc/profile.handlers';
import { registerMCPHandlers } from './ipc/mcp.handlers';
import { registerDashboardHandlers } from './ipc/dashboard.handlers';
import { registerUserHandlers } from './ipc/user.handlers';
import { registerDownloadHandlers } from './ipc/download.handlers';
import { registerSupportHandlers } from './ipc/support.handlers';
import { mcpLifecycleManager } from './services/MCPLifecycleManager';
import { EntitlementManager } from './services/EntitlementManager';
import { runtimeManager } from './services/ai-runtime/RuntimeManager';
import SessionManager from './services/SessionManager';
import { autoUpdater } from 'electron-updater';
import log from 'electron-log';

// Environment detection using centralized config
const isDev = ENV_CONFIG.IS_DEV;
const FRONTEND_DEV_URL = ENV_CONFIG.FRONTEND_DEV_URL;

console.log(`🔧 Environment loaded from centralized config`);
console.log(`📍 NODE_ENV: ${ENV_CONFIG.NODE_ENV}`);
console.log(`📍 IS_DEV: ${isDev}`);
console.log(`📍 APP: ${ENV_CONFIG.APP_NAME} v${ENV_CONFIG.APP_VERSION}`);

// Get platform information
const isMac = process.platform === 'darwin';

// Keep a global reference of the window object
let mainWindow: BrowserWindow | null = null;

/**
 * Create the main application window
 */
function createWindow(): void {
  console.log('========================================');
  console.log('🚀 NexusApp - ELECTRON STARTING');
  console.log('========================================');
  console.log(`📍 Environment: ${isDev ? 'DEVELOPMENT' : 'PRODUCTION'}`);
  console.log(`📅 Started at: ${new Date().toISOString()}`);
  console.log('========================================\n');

  // Create the browser window
  mainWindow = new BrowserWindow({
    width: ENV_CONFIG.WINDOW_WIDTH,
    height: ENV_CONFIG.WINDOW_HEIGHT,
    minWidth: ENV_CONFIG.WINDOW_MIN_WIDTH,
    minHeight: ENV_CONFIG.WINDOW_MIN_HEIGHT,
    title: ENV_CONFIG.APP_NAME,
    icon: path.join(__dirname, '../resources/icon.png'),
    // Platform specific frame settings
    frame: false, // Hidden frame for custom titlebar on all platforms
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden', // hiddenInset for traffic lights on Mac
    backgroundColor: '#1a1a1a', // Match your app's background
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // Disable for local file loading
      allowRunningInsecureContent: !ENV_CONFIG.SSL_VERIFY,
    },
    show: false, // Don't show until ready
  });

  // Load the appropriate URL based on environment
  const loadURL = async () => {
    try {
      console.log(`🔍 Environment Detection:`);
      console.log(`  - isDev: ${isDev}`);
      console.log(`  - app.isPackaged: ${app.isPackaged}`);
      console.log(`  - NODE_ENV: ${process.env.NODE_ENV}`);
      console.log(`  - ENV_CONFIG.IS_DEV: ${ENV_CONFIG.IS_DEV}`);
      console.log(`  - ENV_CONFIG.NODE_ENV: ${ENV_CONFIG.NODE_ENV}`);

      if (isDev) {
        console.log(`🌐 Loading dev server: ${FRONTEND_DEV_URL}`);
        if (!FRONTEND_DEV_URL) {
          // Fail fast in development if URL is not configured
          throw new Error('FRONTEND_DEV_URL is not set in development mode');
        }
        if (mainWindow) {
          await mainWindow.loadURL(FRONTEND_DEV_URL);
        }

        // Open DevTools in development (only if enabled in env)
        if (ENV_CONFIG.AUTO_OPEN_DEVTOOLS) {
          mainWindow?.webContents.openDevTools();
        }
      } else {
        // In production, frontend files are in extraResources/frontend
        const indexPath = path.join(process.resourcesPath, 'frontend/index.html');
        console.log(`📁 Loading production build: ${indexPath}`);
        console.log(`📁 Resources path: ${process.resourcesPath}`);
        console.log(`📁 __dirname: ${__dirname}`);

        // Check if file exists before loading
        const fs = require('fs');
        if (fs.existsSync(indexPath)) {
          console.log(`✅ Frontend file exists: ${indexPath}`);
          await mainWindow?.loadFile(indexPath);
        } else {
          console.error(`❌ Frontend file not found: ${indexPath}`);
          throw new Error(`Frontend file not found: ${indexPath}`);
        }
      }
    } catch (error) {
      console.error('❌ Failed to load URL:', error);
      // Show error dialog
      const { dialog } = require('electron');
      dialog.showErrorBox(
        'Failed to Load',
        `Could not load application: ${error instanceof Error ? error.message : 'Unknown error'}\n\nResources Path: ${process.resourcesPath}`
      );
    }
  };

  loadURL();

  // Register Shortcut for DevTools (Cmd+Option+I on Mac, Ctrl+Shift+I on Windows)
  mainWindow?.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown') {
      const isMacShortcut = process.platform === 'darwin' && input.meta && input.alt && input.key.toLowerCase() === 'i';
      const isWinShortcut = process.platform === 'win32' && input.control && input.shift && input.key.toLowerCase() === 'i';

      if (isMacShortcut || isWinShortcut) {
        mainWindow?.webContents.toggleDevTools();
        event.preventDefault();
      }
    }
  });

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    console.log('✓ Window ready to show');
    mainWindow?.show();
    mainWindow?.focus();

    // ✅ LAZY MCP INITIALIZATION
    // Don't auto-start MCP on app launch
    // Only initialize when user explicitly enables web search
    // This keeps the app lightweight and offline-safe
    console.log('📡 MCP ready to start (lazy initialization on first web search)');
  });

  // Handle window closed
  mainWindow.on('closed', () => {
    console.log('🔒 Main window closed');
    mainWindow = null;
  });

  // Handle external links - open in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Error handlers for renderer process
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`❌ Failed to load: [${errorCode}] ${errorDescription}`);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('❌ Renderer process gone:', details);
    const { dialog } = require('electron');
    dialog.showErrorBox('Application Crashed', 'The application has crashed. Please restart.');
  });

  mainWindow.on('unresponsive', () => {
    console.warn('⚠️  Window became unresponsive');
  });

  mainWindow.on('responsive', () => {
    console.log('✓ Window became responsive again');
  });

  // Handle downloads for this window
  mainWindow.webContents.session.on('will-download', (event, item, webContents) => {
    const fileName = item.getFilename();
    // 🔥 BONUS: Use app-controlled folder instead of system Downloads
    const downloadDir = path.join(app.getPath('userData'), 'downloads');
    const savePath = path.join(downloadDir, fileName);

    // Ensure download directory exists
    if (!fs.existsSync(downloadDir)) {
      fs.mkdirSync(downloadDir, { recursive: true });
    }

    item.setSavePath(savePath);

    console.log(`📥 [Main] Download started: ${fileName} -> ${savePath}`);

    item.on('updated', (event, state) => {
      if (state === 'progressing') {
        const received = item.getReceivedBytes();
        const total = item.getTotalBytes();
        const percent = total > 0 ? Math.floor((received / total) * 100) : 0;

        mainWindow?.webContents.send('download:progress', {
          percent,
          receivedBytes: received,
          totalBytes: total
        });
      }
    });

    item.once('done', (event, state) => {
      if (state === 'completed') {
        console.log(`✅ [Main] Download completed: ${fileName}`);
        mainWindow?.webContents.send('download:completed', {
          filePath: savePath,
          fileName
        });
      } else {
        console.error(`❌ [Main] Download failed: ${state}`);
        mainWindow?.webContents.send('download:error', `Download failed: ${state}`);
      }
    });
  });
}


/**
 * Auto Updater Setup
 * Implements intelligent update checking with retry logic, rate limiting, and comprehensive error handling
 */
function setupAutoUpdater(): void {
  // Configure update behavior - USER CONTROLLED
  autoUpdater.autoDownload = false; // ❌ Manual download - user will click to download
  autoUpdater.autoInstallOnAppQuit = true; // Install automatically on quit after download

  // Enable logging
  const log = require('electron-log');
  log.transports.file.level = 'info';
  autoUpdater.logger = log;

  // Configure cache directory for updates (important!)
  const { app } = require('electron');
  const path = require('path');
  const cacheDir = path.join(app.getPath('userData'), 'update-cache');

  // Ensure cache directory exists
  const fs = require('fs');
  if (!fs.existsSync(cacheDir)) {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      log.info(`✅ Created update cache directory: ${cacheDir}`);
    } catch (err) {
      log.error(`❌ Failed to create update cache directory: ${err}`);
    }
  }

  // Set the cache directory for electron-updater
  (autoUpdater as any).cacheDir = cacheDir;

  // Configure GitHub releases (from electron-builder.yml)
  log.info('🔧 Auto-updater configuration:');
  log.info('  - Auto-download:', autoUpdater.autoDownload);
  log.info('  - Auto-install on quit:', autoUpdater.autoInstallOnAppQuit);
  log.info('  - Cache directory:', cacheDir);
  log.info('  - Current version:', app.getVersion());
  log.info('  - Update feed: GitHub Releases (dev-am-tussle/NexusAI-desk-releases)');

  // State tracking
  let lastCheckTime = 0;
  let isChecking = false;
  let retryCount = 0;
  let updatePriority: 'critical' | 'feature' | 'normal' = 'normal';
  const MAX_RETRIES = 3;
  const MIN_CHECK_INTERVAL = 60 * 60 * 1000; // 1 hour
  const REGULAR_CHECK_INTERVAL = 6 * 60 * 60 * 1000; // 6 hours
  const RETRY_DELAYS = [5000, 15000, 60000]; // 5s, 15s, 1m

  // Helper to send to renderer safely
  const sendToRenderer = (channel: string, data?: any) => {
    const allWindows = BrowserWindow.getAllWindows();
    if (allWindows.length > 0 && !allWindows[0].isDestroyed()) {
      try {
        allWindows[0].webContents.send(channel, data);
        log.info(`Sent ${channel} to renderer`, data);
      } catch (error) {
        log.error(`Failed to send ${channel}:`, error);
      }
    }
  };

  // Smart check function with rate limiting
  const checkForUpdatesWithRateLimit = (isManual = false) => {
    const now = Date.now();
    const timeSinceLastCheck = now - lastCheckTime;

    // Skip if already checking
    if (isChecking) {
      log.info('Update check already in progress, skipping');
      return;
    }

    // Rate limiting (except for manual checks)
    if (!isManual && timeSinceLastCheck < MIN_CHECK_INTERVAL) {
      const waitTime = Math.ceil((MIN_CHECK_INTERVAL - timeSinceLastCheck) / 1000 / 60);
      log.info(`Skipping update check, last check was ${Math.ceil(timeSinceLastCheck / 1000 / 60)}m ago (minimum ${MIN_CHECK_INTERVAL / 1000 / 60}m)`);
      sendToRenderer('update:rate-limited', { waitMinutes: waitTime });
      return;
    }

    log.info(isManual ? 'Manual update check initiated' : 'Automatic update check initiated');
    isChecking = true;
    lastCheckTime = now;

    autoUpdater.checkForUpdates().catch((error) => {
      log.error('Failed to check for updates:', error);
      isChecking = false;

      // Retry logic for network errors
      if (retryCount < MAX_RETRIES && error.message?.includes('net::')) {
        retryCount++;
        const delay = RETRY_DELAYS[retryCount - 1] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
        log.info(`Scheduling retry ${retryCount}/${MAX_RETRIES} in ${delay / 1000}s`);
        setTimeout(() => checkForUpdatesWithRateLimit(isManual), delay);
      } else {
        sendToRenderer('update:error', {
          message: error.message || 'Failed to check for updates',
          code: error.code,
          isNetworkError: error.message?.includes('net::') || false,
          retryable: retryCount < MAX_RETRIES
        });
        retryCount = 0;
      }
    });
  };

  // Event handlers
  autoUpdater.on("checking-for-update", () => {
    log.info("🔍 Checking for updates...");
    sendToRenderer('update:checking');
    isChecking = true;
  });

  autoUpdater.on("update-available", (info) => {
    log.info(`⬇️  Update available: ${info.version}`, {
      currentVersion: app.getVersion(),
      newVersion: info.version,
      releaseDate: info.releaseDate,
      filesCount: info.files?.length || 0,
      autoDownloadEnabled: autoUpdater.autoDownload
    });
    isChecking = false;
    retryCount = 0;

    // Detect update priority from release notes
    const releaseNotesText = Array.isArray(info.releaseNotes)
      ? info.releaseNotes.map(note => typeof note === 'string' ? note : note.version || '').join(' ')
      : (info.releaseNotes || '');
    const releaseNotes = releaseNotesText.toLowerCase();
    if (releaseNotes.includes('critical') || releaseNotes.includes('security') || releaseNotes.includes('hotfix')) {
      updatePriority = 'critical';
      log.warn(`🚨 CRITICAL UPDATE detected: ${info.version}`);
    } else if (releaseNotes.includes('feature') || releaseNotes.includes('new')) {
      updatePriority = 'feature';
    } else {
      updatePriority = 'normal';
    }

    sendToRenderer('update:available', {
      version: info.version,
      currentVersion: app.getVersion(),
      releaseNotes: info.releaseNotes || '',
      releaseDate: info.releaseDate,
      size: info.files?.[0]?.size || 0,
      priority: updatePriority,
      isCritical: updatePriority === 'critical'
    });

    // ⚠️ Manual download mode - User will click "Download" button
    log.info(`ℹ️  Update v${info.version} available - waiting for user action`);
    log.info(`📋 User can download manually via UI button`);
  });

  autoUpdater.on("update-not-available", (info) => {
    log.info(`✅ App is up-to-date (v${app.getVersion()})`);
    log.info('Update check details:', {
      currentVersion: app.getVersion(),
      latestVersion: info.version || 'unknown',
      releaseName: info.releaseName || 'unknown'
    });
    isChecking = false;
    retryCount = 0;

    sendToRenderer('update:not-available', {
      currentVersion: app.getVersion(),
      message: 'You are running the latest version'
    });
  });

  autoUpdater.on("error", (err) => {
    log.error(`❌ Update check error: ${err.message}`, {
      fullError: err,
      stack: err.stack,
      code: (err as any).code
    });
    isChecking = false;

    // Retry for network errors
    if ((err.message || '').includes('net::') && retryCount < MAX_RETRIES) {
      retryCount++;
      const delay = RETRY_DELAYS[retryCount - 1] || 60000;
      log.info(`🔄 Retrying update check in ${delay}ms (attempt ${retryCount}/${MAX_RETRIES})`);
      setTimeout(() => checkForUpdatesWithRateLimit(true), delay);
    }

    sendToRenderer('update:error', {
      message: err.message || 'Failed to check for updates',
      code: (err as any).code
    });
  });

  autoUpdater.on("download-progress", (progress) => {
    log.info(`📥 Download progress:`, {
      percent: `${progress.percent.toFixed(2)}%`,
      transferred: `${(progress.transferred / 1024 / 1024).toFixed(2)} MB`,
      total: `${(progress.total / 1024 / 1024).toFixed(2)} MB`,
      speed: `${(progress.bytesPerSecond / 1024 / 1024).toFixed(2)} MB/s`
    });

    sendToRenderer('update:progress', {
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total,
      bytesPerSecond: progress.bytesPerSecond
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    log.info(`✅ Update downloaded: ${info.version}`, {
      currentVersion: app.getVersion(),
      newVersion: info.version
    });
    isChecking = false;

    sendToRenderer('update:downloaded', {
      version: info.version,
      currentVersion: app.getVersion(),
      releaseNotes: info.releaseNotes || ''
    });
  });

  autoUpdater.on("error", (err) => {
    log.error("❌ Auto-updater error:", err);
    isChecking = false;

    const errorMessage = err.message || 'Unknown error occurred';
    const isNetworkError = errorMessage.includes('net::') || errorMessage.includes('ENOTFOUND') || errorMessage.includes('ETIMEDOUT');

    sendToRenderer('update:error', {
      message: errorMessage,
      code: (err as any).code,
      isNetworkError,
      retryable: isNetworkError && retryCount < MAX_RETRIES
    });

    // Auto-retry for network errors
    if (isNetworkError && retryCount < MAX_RETRIES) {
      retryCount++;
      const delay = RETRY_DELAYS[retryCount - 1] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
      log.info(`Auto-retry ${retryCount}/${MAX_RETRIES} scheduled in ${delay / 1000}s due to network error`);
      setTimeout(() => checkForUpdatesWithRateLimit(), delay);
    }
  });

  // Initial check after app startup (5 seconds delay)
  setTimeout(() => {
    log.info("🔄 Starting initial update check...");
    checkForUpdatesWithRateLimit(false);
  }, 5000);

  // Regular interval checks (every 6 hours)
  setInterval(() => {
    log.info("🔄 Running scheduled update check (6-hour interval)");
    checkForUpdatesWithRateLimit(false);
  }, REGULAR_CHECK_INTERVAL);

  // Expose manual check via IPC (will be called from system.handlers.ts)
  (autoUpdater as any).checkForUpdatesManually = () => {
    log.info("📋 Manual update check requested");
    checkForUpdatesWithRateLimit(true);
  };
}

/**
 * Setup Periodic Telemetry Sync
 * Syncs telemetry data to cloud every 5 minutes (non-blocking)
 * This utilizes EntitlementManager's combined sync flow
 */
function setupPeriodicTelemetrySync(): void {
  const TELEMETRY_SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes

  log.info('[TelemetrySync] 📊 Setting up periodic telemetry sync (every 5 minutes)');

  const triggerSync = async () => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (session && session.accessToken) {
        log.info('[TelemetrySync] 🔄 Running combined sync via EntitlementManager...');
        await EntitlementManager.getInstance().performSync(session.userId, session.accessToken);
      } else {
        log.info('[TelemetrySync] ℹ️ Skipping sync: No active session');
      }
    } catch (err: any) {
      log.warn('[TelemetrySync] ⚠️ Periodic sync failed:', err.message);
    }
  };

  // Initial sync after 30 seconds (non-blocking)
  setTimeout(triggerSync, 30 * 1000);

  // Periodic sync every 5 minutes (non-blocking)
  setInterval(triggerSync, TELEMETRY_SYNC_INTERVAL);
}

/**
 * IPC Handlers - Secure communication between renderer and main
 */
function setupIPC(): void {
  // Note: Window control handlers moved to system.handlers.ts
  // Note: App info and external URLs moved to system.handlers.ts

  // ========================================
  // TEST HANDLERS - LocalBackendManager
  // ========================================
  ipcMain.handle('test:conversation', async () => {
    try {
      const backendManager = LocalBackendManager.getInstance();

      // Create a test conversation
      const createResult = await backendManager.handleConversations('create', {
        userId: 'test-user-123',
        title: 'My Test Chat'
      });

      if (!createResult.success) {
        throw new Error(createResult.error);
      }

      console.log('[Test] Created conversation:', createResult.data);

      // Find all conversations for this user
      const listResult = await backendManager.handleConversations('list', {
        userId: 'test-user-123',
        limit: 50
      });

      if (!listResult.success) {
        throw new Error(listResult.error);
      }

      console.log('[Test] Found conversations:', listResult.data.length);

      // Test search
      const searchResult = await backendManager.handleConversations('search', {
        userId: 'test-user-123',
        query: 'Test'
      });

      if (!searchResult.success) {
        throw new Error(searchResult.error);
      }

      console.log('[Test] Search results:', searchResult.data.length);

      return {
        success: true,
        created: createResult.data,
        all: listResult.data,
        searchResults: searchResult.data
      };
    } catch (error) {
      console.error('[Test] LocalBackendManager test failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  // Database info handler
  ipcMain.handle('db:getInfo', async () => {
    try {
      return DatabaseConnection.getInfo();
    } catch (error) {
      console.error('[DB] Failed to get database info:', error);
      return {
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  // Register all IPC handlers
  registerAuthHandlers();
  registerBackendHandlers();
  registerNetworkHandlers();
  registerSessionHandlers();
  registerSubscriptionHandlers(); // ✅ Register subscription handlers
  registerOnboardingHandlers();  // ✅ Register onboarding handlers
  registerConversationHandlers();
  registerMessageHandlers();
  registerSavedPromptHandlers();
  registerExternalApiHandlers();
  registerApiKeysHandlers();
  registerModelsHandlers();
  registerOrganizationHandlers();
  registerFilesHandlers();
  registerChatHandlers(); // ✅ Register chat handlers for API models
  // registerSyncHandlers(); // Sync feature disabled
  registerConfigHandlers();
  registerStorageHandlers();
  registerSystemHandlers();
  registerProfileHandlers();
  registerMCPHandlers(); // ✅ Register MCP handlers for web search
  registerDashboardHandlers();
  registerUserHandlers();
  registerEntitlementsHandlers(); // ✅ Register entitlements handlers
  registerUsageHandlers(); // ✅ Register usage handlers
  registerTelemetryHandlers(); // ✅ Register telemetry handlers

  // Register Download Handlers (No dependency on mainWindow at this point)
  // Internal handlers don't strictly require windows to be registered
  registerDownloadHandlers();

  // Register Support Handlers for error reporting
  registerSupportHandlers();

  console.log('✓ All IPC handlers registered');
}

/**
 * App event handlers
 */

// When Electron has finished initialization
app.whenReady().then(async () => {
  // Create minimal menu with development shortcuts
  // This allows Ctrl+R (reload) and Ctrl+Shift+I (DevTools) to work
  const template: any = [
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
      ]
    }
  ];

  // Add app menu for macOS
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  // Initialize database and backend manager before anything else
  try {
    console.log('========================================');
    console.log('🗄️  INITIALIZING NexusApp');
    console.log('========================================');

    // Ensure all required directories exist
    AppPaths.ensureDirectories();
    console.log('✓ Application directories created');
    console.log('📁 Database path:', AppPaths.database);

    // Initialize UserDatabaseManager (master database for user accounts)
    const userDbManager = UserDatabaseManager.getInstance();
    await userDbManager.initializeMasterDb();
    console.log('✓ UserDatabaseManager initialized successfully');

    // Initialize SessionManager
    const sessionManager = SessionManager.getInstance();
    console.log('✓ SessionManager initialized successfully');

    // Always use the single shared database
    const userDbPath = AppPaths.database;
    console.log(`📂 Using database: ${userDbPath}`);

    // Initialize ConfigManager
    const configManager = ConfigManager.getInstance();
    await configManager.initialize();
    console.log('✓ ConfigManager initialized successfully');

    // Initialize StorageManager
    const storageManager = StorageManager.getInstance();
    await storageManager.initialize();
    console.log('✓ StorageManager initialized successfully');

    // Initialize SQLite database
    await DatabaseConnection.initialize(userDbPath);
    const dbInfo = DatabaseConnection.getInfo();
    console.log('✓ Database initialized successfully');
    console.log(`📊 Tables: ${dbInfo.tables || 'N/A'} tables`);
    console.log(`📂 Database file: ${userDbPath}`);

    // Initialize LocalBackendManager (this will ensure repositories are ready)
    await LocalBackendManager.getInstance().initialize();
    console.log('✓ LocalBackendManager initialized successfully');

    // Senior SDE Optimization: Pre-warm AI runtimes for zero-latency first response
    // We do NOT await this here to ensure the window opens immediately.
    // Proactive loading happens in the background.
    runtimeManager.initialize().catch(error => {
      console.warn('⚠️ AI Pre-warm failed (non-critical):', error);
    });
    console.log('✓ AI Runtime background initialization triggered');

    console.log('========================================\n');
  } catch (error) {
    console.error('❌ Application initialization failed:', error);
    const { dialog } = require('electron');
    dialog.showErrorBox(
      'Initialization Error',
      `Failed to initialize application: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    app.quit();
    return;
  }

  setupIPC();
  createWindow();

  // Register Ollama handlers after database initialization is complete
  const mainWindow = BrowserWindow.getAllWindows()[0];
  if (mainWindow) {
    console.log('🔄 Registering Ollama handlers...');
    registerOllamaHandlers(mainWindow);
    console.log('✅ Ollama IPC handlers registered');

    console.log('🔄 Registering Model Engine handlers...');
    registerModelEngineHandlers(mainWindow);
    console.log('✅ Model Engine IPC handlers registered');
  }

  // On macOS, re-create window when dock icon is clicked and no windows are open
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  if (!isDev) {
    console.log('🔄 Initializing auto-updater...');
    setupAutoUpdater();
  }

  // Telemetry sync: DISABLED in Nexus mode.
  // No usage data is ever sent to any external server.
  console.log('🔒 Nexus mode: Telemetry sync disabled. All data stays local.');

});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    console.log('👋 All windows closed - quitting application');
    app.quit();
  }
});

// Handle app quit
app.on('before-quit', async () => {
  console.log('⚠️  Application is quitting...');
  console.log('🛑 Stopping MCP server...');
  await mcpLifecycleManager.stop();
});

app.on('will-quit', () => {
  console.log('✓ Application cleanup complete');
});

/**
 * Global error handlers
 */
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  // Log to file in production
  if (!isDev) {
    // Future: Add electron-log integration
  }
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

// Disable hardware acceleration if needed (uncomment if issues with GPU)
// app.disableHardwareAcceleration();

console.log('📦 Electron version:', process.versions.electron);
console.log('🌐 Chrome version:', process.versions.chrome);
console.log('⚡ Node version:', process.versions.node);
