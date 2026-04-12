/**
 * Environment Configuration
 * ========================================
 * NEXUS-FIRST MODE
 * ========================================
 * No cloud. No login. No limits.
 * All data stays on the user's machine.
 */

import { app } from 'electron';

let isDev = true;
try {
    isDev = !app.isPackaged;
} catch (e) {
    isDev = process.env.NODE_ENV !== 'production';
}

// ─────────────────────────────────────────────────────────────
// PRODUCTION CONFIG (when app is packaged and distributed)
// ─────────────────────────────────────────────────────────────
const PRODUCTION_CONFIG = {
    BACKEND_API_URL: 'http://localhost:3000',   // Local only — no cloud
    BACKEND_API_PREFIX: '/api',
    FRONTEND_DEV_URL: 'http://localhost:8080',

    APP_NAME: 'NexusApp',
    APP_VERSION: '1.0.0',

    WINDOW_WIDTH: 1400,
    WINDOW_HEIGHT: 900,
    WINDOW_MIN_WIDTH: 1024,
    WINDOW_MIN_HEIGHT: 768,

    ELECTRON_DEV_TOOLS: false,
    ELECTRON_RELOAD_ON_CHANGE: false,
    ELECTRON_IGNORE_CERTIFICATE_ERRORS: false,

    LOG_LEVEL: 'error',
    AUTO_OPEN_DEVTOOLS: false,
    ENABLE_HOT_RELOAD: false,
    SHOW_CONSOLE_LOGS: false,

    // All analytics/telemetry/tracking DISABLED permanently
    ENABLE_ANALYTICS: false,
    ENABLE_ERROR_REPORTING: false,

    // Auto-updater still works in production
    ENABLE_AUTO_UPDATER: true,
    UPDATE_CHECK_INTERVAL: 86400000, // 24 hours

    SSL_VERIFY: true,
    CSRF_PROTECTION: false,
    SECURE_HEADERS: false,

    HARDWARE_ACCELERATION: true,
    MEMORY_LIMIT: 512,

    UPDATE_SERVER_URL: 'https://github.com/Tussle-Digital/NexusAIApp',
    UPDATE_FEED_URL: 'https://github.com/Tussle-Digital/NexusAIApp/releases',

    AUTO_SAVE_ENABLED: true,
    DEBUG_MODE: false
};

// ─────────────────────────────────────────────────────────────
// DEVELOPMENT CONFIG (when running with `npm run dev`)
// ─────────────────────────────────────────────────────────────
const DEVELOPMENT_CONFIG = {
    BACKEND_API_URL: 'http://localhost:3000',
    BACKEND_API_PREFIX: '/api',
    FRONTEND_DEV_URL: 'http://localhost:8080',

    APP_NAME: 'NexusApp [DEV]',
    APP_VERSION: '1.0.0-dev',

    WINDOW_WIDTH: 1400,
    WINDOW_HEIGHT: 900,
    WINDOW_MIN_WIDTH: 1024,
    WINDOW_MIN_HEIGHT: 768,

    // Dev tools enabled for debugging
    ELECTRON_DEV_TOOLS: true,
    ELECTRON_RELOAD_ON_CHANGE: true,
    ELECTRON_IGNORE_CERTIFICATE_ERRORS: true,

    LOG_LEVEL: 'debug',
    AUTO_OPEN_DEVTOOLS: false,  // Set to true if you want devtools auto-opening
    ENABLE_HOT_RELOAD: true,
    SHOW_CONSOLE_LOGS: true,

    // All cloud features OFF in dev
    ENABLE_ANALYTICS: false,
    ENABLE_ERROR_REPORTING: false,
    ENABLE_AUTO_UPDATER: false,
    UPDATE_CHECK_INTERVAL: 0,

    SSL_VERIFY: false,
    CSRF_PROTECTION: false,
    SECURE_HEADERS: false,

    HARDWARE_ACCELERATION: true,
    MEMORY_LIMIT: 1024,

    UPDATE_SERVER_URL: '',
    UPDATE_FEED_URL: '',

    AUTO_SAVE_ENABLED: true,
    DEBUG_MODE: true
};

// ─────────────────────────────────────────────────────────────
// Select Config based on environment
// ─────────────────────────────────────────────────────────────
const BASE_CONFIG = isDev ? DEVELOPMENT_CONFIG : PRODUCTION_CONFIG;

export const ENV_CONFIG = {
    ...BASE_CONFIG,
    IS_DEV: isDev,
    NODE_ENV: isDev ? 'development' : 'production'
};

console.log('[ENV_CONFIG] ✅ Configuration loaded:', {
    NODE_ENV: ENV_CONFIG.NODE_ENV,
    IS_DEV: ENV_CONFIG.IS_DEV,
    APP_NAME: ENV_CONFIG.APP_NAME,
    BACKEND_URL: ENV_CONFIG.BACKEND_API_URL,
    ANALYTICS: ENV_CONFIG.ENABLE_ANALYTICS,
    AUTO_UPDATER: ENV_CONFIG.ENABLE_AUTO_UPDATER,
    SOURCE: isDev ? 'DEVELOPMENT_CONFIG' : 'PRODUCTION_CONFIG'
});

export default ENV_CONFIG;