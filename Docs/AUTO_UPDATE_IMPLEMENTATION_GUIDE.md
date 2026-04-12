# 🔄 AUTO-UPDATE IMPLEMENTATION GUIDE
### NexusApp Desktop - Automatic Update System

**Document Version:** 1.0  
**Last Updated:** December 3, 2025  
**Status:** Implementation Ready

---

## 📑 TABLE OF CONTENTS

1. [Overview](#overview)
2. [Current Status](#current-status)
3. [Auto-Update Flow](#auto-update-flow)
4. [Architecture](#architecture)
5. [Implementation Steps](#implementation-steps)
6. [Configuration](#configuration)
7. [Code Examples](#code-examples)
8. [Testing Strategy](#testing-strategy)
9. [Deployment Process](#deployment-process)
10. [Cost & Resources](#cost--resources)
11. [Troubleshooting](#troubleshooting)

---

## 🎯 OVERVIEW

### Purpose
Automatic update system jo users ko latest version of NexusApp seamlessly deliver kare without manual download/install process.

### Key Benefits
- ✅ **Zero Manual Effort:** Users ko manually download/install nahi karna
- ✅ **Fast Security Patches:** Critical updates instantly deploy ho sakte hain
- ✅ **Professional Experience:** Production-grade app feel
- ✅ **Version Control:** Centralized version management
- ✅ **Silent Updates:** Background me download, minimal interruption

### How It Works
```
App Launch → Check Update Server → Download (if available) → Notify User → Install & Restart
```

---

## 📊 CURRENT STATUS

### ❌ What's Missing
- `electron-updater` package not installed
- Update checking logic not implemented
- Update server/hosting not configured
- Code signing setup pending
- Update notification UI missing

### ✅ What's Already There
- `electron-builder` installed (update-ready builder)
- Production build system working
- IPC communication infrastructure ready
- Environment configuration system in place

### Current Files Involved
```
nexus-electron/
├── package.json                    [Needs: electron-updater dependency]
├── electron-builder.yml            [Needs: publish configuration]
├── src/main.ts                     [Needs: update initialization]
├── src/config/environment.ts       [Has: UPDATE_SERVER_URL placeholders]
└── src/ipc/system.handlers.ts      [Needs: update IPC handlers]
```

---

## 🔄 AUTO-UPDATE FLOW

### User Experience Flow

```mermaid
graph TD
    A[App Starts] --> B{Check for Updates}
    B -->|No Update| C[App Runs Normally]
    B -->|Update Available| D[Show Notification]
    D --> E{User Action}
    E -->|Update Now| F[Download in Background]
    E -->|Later| C
    F --> G[Download Complete]
    G --> H[Show Install Button]
    H --> I{User Clicks Install}
    I --> J[Quit & Install]
    J --> K[App Restarts with New Version]
```

### Technical Flow

#### 1. **App Startup** (main.ts)
```typescript
app.whenReady().then(() => {
  createWindow()
  setupIPC()
  
  // Check for updates 5 seconds after startup
  setTimeout(() => {
    autoUpdater.checkForUpdates()
  }, 5000)
})
```

#### 2. **Update Check** (Background)
- Connects to update server
- Compares current version with latest version
- Downloads update metadata (latest.yml)

#### 3. **Update Available** (Event Triggered)
```typescript
autoUpdater.on('update-available', (info) => {
  // Send notification to renderer
  mainWindow.webContents.send('update:available', {
    version: info.version,
    releaseDate: info.releaseDate
  })
})
```

#### 4. **Download Process** (Automatic)
```typescript
autoUpdater.on('download-progress', (progress) => {
  // Send progress to UI
  mainWindow.webContents.send('update:progress', {
    percent: progress.percent,
    transferred: progress.transferred,
    total: progress.total
  })
})
```

#### 5. **Installation** (User Triggered)
```typescript
autoUpdater.on('update-downloaded', () => {
  // User clicks "Install & Restart"
  autoUpdater.quitAndInstall()
})
```

---

## 🏗️ ARCHITECTURE

### Components Overview

```
┌─────────────────────────────────────────────────────────┐
│                    UPDATE SERVER                        │
│  (GitHub Releases / Custom Server / S3 + CloudFront)   │
│                                                         │
│  Files:                                                 │
│  ├── latest.yml (version info)                         │
│  ├── NexusApp-Setup-1.0.1.exe                     │
│  └── NexusApp-Setup-1.0.1.exe.blockmap            │
└────────────────────┬────────────────────────────────────┘
                     │ HTTPS
                     ↓
┌─────────────────────────────────────────────────────────┐
│              ELECTRON APP (Main Process)                │
│                                                         │
│  ┌──────────────────────────────────────────┐          │
│  │      UpdateService.ts                    │          │
│  │  - checkForUpdates()                     │          │
│  │  - downloadUpdate()                      │          │
│  │  - quitAndInstall()                      │          │
│  └──────────────┬───────────────────────────┘          │
│                 │ Events                                │
│                 ↓                                       │
│  ┌──────────────────────────────────────────┐          │
│  │      update.handlers.ts (IPC)            │          │
│  │  - update:check                          │          │
│  │  - update:download                       │          │
│  │  - update:install                        │          │
│  └──────────────┬───────────────────────────┘          │
└─────────────────┼───────────────────────────────────────┘
                  │ IPC Communication
                  ↓
┌─────────────────────────────────────────────────────────┐
│           RENDERER PROCESS (Frontend UI)                │
│                                                         │
│  ┌──────────────────────────────────────────┐          │
│  │   UpdateNotification.tsx                 │          │
│  │   - Shows update available banner        │          │
│  │   - Progress bar during download         │          │
│  │   - Install & Restart button             │          │
│  └──────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────┘
```

### File Structure After Implementation

```
nexus-electron/
├── package.json                          [Modified]
├── electron-builder.yml                  [Modified]
├── src/
│   ├── main.ts                          [Modified]
│   ├── preload.ts                       [Modified]
│   ├── services/
│   │   └── UpdateService.ts             [NEW]
│   └── ipc/
│       └── update.handlers.ts           [NEW]
│
nexus-frontend/
└── src/
    └── components/
        └── UpdateNotification.tsx       [NEW]
```

---

## 🛠️ IMPLEMENTATION STEPS

### Phase 1: Dependencies & Setup (30 mins)

#### Step 1.1: Install electron-updater
```bash
cd nexus-electron
npm install electron-updater --save
```

#### Step 1.2: Update package.json
Add repository information for auto-update:
```json
{
  "name": "nexus-electron",
  "version": "1.0.0",
  "repository": {
    "type": "git",
    "url": "https://github.com/Tussle-Digital/NexusAI_Personal.git"
  }
}
```

---

### Phase 2: Backend Implementation (1 hour)

#### Step 2.1: Create UpdateService.ts
**Location:** `nexus-electron/src/services/UpdateService.ts`

```typescript
import { autoUpdater } from 'electron-updater';
import { BrowserWindow, dialog } from 'electron';
import { ENV_CONFIG } from '../config/environment';

class UpdateService {
  private mainWindow: BrowserWindow | null = null;

  /**
   * Initialize update service
   */
  initialize(window: BrowserWindow): void {
    this.mainWindow = window;
    this.setupAutoUpdater();
    this.registerEventHandlers();
  }

  /**
   * Configure auto-updater settings
   */
  private setupAutoUpdater(): void {
    // Configure update server
    if (ENV_CONFIG.UPDATE_FEED_URL) {
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: ENV_CONFIG.UPDATE_FEED_URL
      });
    }

    // Auto-download updates
    autoUpdater.autoDownload = false; // User confirmation chahiye
    autoUpdater.autoInstallOnAppQuit = true;

    // Logging
    autoUpdater.logger = require('electron-log');
    (autoUpdater.logger as any).transports.file.level = 'info';

    console.log('✅ UpdateService initialized');
  }

  /**
   * Register all update event handlers
   */
  private registerEventHandlers(): void {
    // Checking for update
    autoUpdater.on('checking-for-update', () => {
      console.log('🔍 Checking for updates...');
      this.sendToRenderer('update:checking');
    });

    // Update available
    autoUpdater.on('update-available', (info) => {
      console.log('✅ Update available:', info.version);
      this.sendToRenderer('update:available', {
        version: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: info.releaseNotes
      });
    });

    // No update available
    autoUpdater.on('update-not-available', (info) => {
      console.log('✅ App is up-to-date:', info.version);
      this.sendToRenderer('update:not-available');
    });

    // Download progress
    autoUpdater.on('download-progress', (progress) => {
      console.log(`⬇️ Download progress: ${progress.percent.toFixed(2)}%`);
      this.sendToRenderer('update:progress', {
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond
      });
    });

    // Update downloaded
    autoUpdater.on('update-downloaded', (info) => {
      console.log('✅ Update downloaded:', info.version);
      this.sendToRenderer('update:downloaded', {
        version: info.version
      });
    });

    // Error occurred
    autoUpdater.on('error', (error) => {
      console.error('❌ Update error:', error);
      this.sendToRenderer('update:error', {
        message: error.message
      });
    });
  }

  /**
   * Send message to renderer process
   */
  private sendToRenderer(channel: string, data?: any): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * Check for updates
   */
  async checkForUpdates(): Promise<void> {
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      console.error('❌ Failed to check for updates:', error);
    }
  }

  /**
   * Download update
   */
  async downloadUpdate(): Promise<void> {
    try {
      await autoUpdater.downloadUpdate();
    } catch (error) {
      console.error('❌ Failed to download update:', error);
    }
  }

  /**
   * Install update and restart app
   */
  quitAndInstall(): void {
    try {
      autoUpdater.quitAndInstall(false, true);
    } catch (error) {
      console.error('❌ Failed to install update:', error);
    }
  }
}

export default new UpdateService();
```

#### Step 2.2: Create update.handlers.ts
**Location:** `nexus-electron/src/ipc/update.handlers.ts`

```typescript
import { ipcMain } from 'electron';
import UpdateService from '../services/UpdateService';

/**
 * Register update IPC handlers
 */
export function registerUpdateHandlers(): void {
  // Check for updates
  ipcMain.handle('update:check', async () => {
    try {
      await UpdateService.checkForUpdates();
      return { success: true };
    } catch (error: any) {
      console.error('Update check error:', error);
      return { success: false, error: error.message };
    }
  });

  // Download update
  ipcMain.handle('update:download', async () => {
    try {
      await UpdateService.downloadUpdate();
      return { success: true };
    } catch (error: any) {
      console.error('Update download error:', error);
      return { success: false, error: error.message };
    }
  });

  // Install and restart
  ipcMain.handle('update:install', async () => {
    try {
      UpdateService.quitAndInstall();
      return { success: true };
    } catch (error: any) {
      console.error('Update install error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Update IPC handlers registered');
}
```

#### Step 2.3: Modify main.ts
Add these imports and initialization:

```typescript
// Add import
import UpdateService from './services/UpdateService';
import { registerUpdateHandlers } from './ipc/update.handlers';

// In createWindow() function, after window is ready:
mainWindow.once('ready-to-show', () => {
  console.log('✓ Window ready to show');
  mainWindow?.show();
  mainWindow?.focus();
  
  // Initialize update service
  if (mainWindow) {
    UpdateService.initialize(mainWindow);
    
    // Check for updates after 5 seconds
    setTimeout(() => {
      UpdateService.checkForUpdates();
    }, 5000);
  }
});

// In setupIPC() function, add:
registerUpdateHandlers();
```

#### Step 2.4: Update preload.ts
Add update APIs:

```typescript
// Add to electronAPI object:
electronAPI: {
  // ... existing APIs ...
  
  // Update APIs
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateChecking: (callback: () => void) => 
    ipcRenderer.on('update:checking', callback),
  onUpdateAvailable: (callback: (info: any) => void) => 
    ipcRenderer.on('update:available', (_, info) => callback(info)),
  onUpdateNotAvailable: (callback: () => void) => 
    ipcRenderer.on('update:not-available', callback),
  onUpdateProgress: (callback: (progress: any) => void) => 
    ipcRenderer.on('update:progress', (_, progress) => callback(progress)),
  onUpdateDownloaded: (callback: (info: any) => void) => 
    ipcRenderer.on('update:downloaded', (_, info) => callback(info)),
  onUpdateError: (callback: (error: any) => void) => 
    ipcRenderer.on('update:error', (_, error) => callback(error)),
}
```

---

### Phase 3: Frontend Implementation (45 mins)

#### Step 3.1: Create UpdateNotification.tsx
**Location:** `nexus-frontend/src/components/UpdateNotification.tsx`

```typescript
import React, { useEffect, useState } from 'react';
import { Bell, Download, RefreshCw, X } from 'lucide-react';

interface UpdateInfo {
  version: string;
  releaseDate?: string;
  releaseNotes?: string;
}

interface DownloadProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

export const UpdateNotification: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Listen for update events
    window.electronAPI.onUpdateAvailable((info: UpdateInfo) => {
      console.log('Update available:', info);
      setUpdateAvailable(true);
      setUpdateInfo(info);
      setDismissed(false);
    });

    window.electronAPI.onUpdateProgress((prog: DownloadProgress) => {
      console.log('Download progress:', prog.percent);
      setProgress(prog);
    });

    window.electronAPI.onUpdateDownloaded((info: UpdateInfo) => {
      console.log('Update downloaded:', info);
      setDownloading(false);
      setDownloaded(true);
    });

    window.electronAPI.onUpdateError((err: { message: string }) => {
      console.error('Update error:', err);
      setError(err.message);
      setDownloading(false);
    });

    return () => {
      // Cleanup listeners if needed
    };
  }, []);

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    await window.electronAPI.downloadUpdate();
  };

  const handleInstall = async () => {
    await window.electronAPI.installUpdate();
  };

  const handleDismiss = () => {
    setDismissed(true);
  };

  const handleCheckUpdate = async () => {
    setError(null);
    await window.electronAPI.checkForUpdates();
  };

  // Don't show if dismissed
  if (dismissed) return null;

  // Update Downloaded - Ready to Install
  if (downloaded) {
    return (
      <div className="fixed top-4 right-4 z-50 bg-green-600 text-white rounded-lg shadow-lg p-4 max-w-md animate-slide-in">
        <div className="flex items-start gap-3">
          <RefreshCw className="w-5 h-5 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold">Update Ready</h3>
            <p className="text-sm text-green-100 mt-1">
              Version {updateInfo?.version} has been downloaded and is ready to install.
            </p>
            <div className="flex gap-2 mt-3">
              <button
                onClick={handleInstall}
                className="bg-white text-green-600 px-4 py-2 rounded-md text-sm font-medium hover:bg-green-50"
              >
                Install & Restart
              </button>
              <button
                onClick={handleDismiss}
                className="bg-green-700 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-green-800"
              >
                Later
              </button>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="text-green-200 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // Downloading Update
  if (downloading && progress) {
    return (
      <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white rounded-lg shadow-lg p-4 max-w-md">
        <div className="flex items-start gap-3">
          <Download className="w-5 h-5 mt-0.5 animate-pulse" />
          <div className="flex-1">
            <h3 className="font-semibold">Downloading Update</h3>
            <p className="text-sm text-blue-100 mt-1">
              Version {updateInfo?.version}
            </p>
            <div className="mt-3">
              <div className="w-full bg-blue-800 rounded-full h-2">
                <div
                  className="bg-white h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="text-xs text-blue-200 mt-1">
                {progress.percent.toFixed(1)}% - {(progress.transferred / 1024 / 1024).toFixed(2)} MB / {(progress.total / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Update Available
  if (updateAvailable) {
    return (
      <div className="fixed top-4 right-4 z-50 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg shadow-lg p-4 max-w-md animate-slide-in">
        <div className="flex items-start gap-3">
          <Bell className="w-5 h-5 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold">Update Available</h3>
            <p className="text-sm text-blue-100 mt-1">
              Version {updateInfo?.version} is now available. Would you like to update?
            </p>
            {error && (
              <p className="text-xs text-red-200 mt-2 bg-red-500/20 p-2 rounded">
                {error}
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="bg-white text-blue-600 px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-50 disabled:opacity-50"
              >
                Download
              </button>
              <button
                onClick={handleDismiss}
                className="bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-800"
              >
                Later
              </button>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="text-blue-200 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};

// CSS Animation (add to index.css)
/*
@keyframes slide-in {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.animate-slide-in {
  animation: slide-in 0.3s ease-out;
}
*/
```

#### Step 3.2: Add to App.tsx
```typescript
import { UpdateNotification } from './components/UpdateNotification';

function App() {
  return (
    <>
      {/* Existing app content */}
      <UpdateNotification />
    </>
  );
}
```

---

### Phase 4: Configuration (30 mins)

#### Step 4.1: Update electron-builder.yml

**Option A: GitHub Releases (Recommended)**
```yaml
publish:
  provider: github
  owner: Tussle-Digital
  repo: NexusAI_Personal
  releaseType: release
  private: false
```

**Option B: Generic Server (Custom)**
```yaml
publish:
  provider: generic
  url: https://updates.nexusai.com
  channel: latest
```

**Option C: S3 (AWS)**
```yaml
publish:
  provider: s3
  bucket: nexus-app-updates
  region: us-east-1
  acl: public-read
```

#### Step 4.2: Update environment.ts
Ensure UPDATE_FEED_URL is set:

```typescript
const PRODUCTION_CONFIG = {
  // ... existing config ...
  
  // Auto-updater settings
  UPDATE_SERVER_URL: 'https://github.com/Tussle-Digital/NexusAI_Personal/releases',
  UPDATE_FEED_URL: 'https://github.com/Tussle-Digital/NexusAI_Personal/releases/latest',
};
```

---

## ⚙️ CONFIGURATION

### Environment Variables

**Development (.env)**
```bash
# Update settings
UPDATE_SERVER_URL=http://localhost:3000/updates
UPDATE_FEED_URL=http://localhost:3000/updates/latest.yml
AUTO_UPDATE_ENABLED=false
```

**Production (electron-builder.yml)**
```yaml
publish:
  provider: github
  owner: Tussle-Digital
  repo: NexusAI_Personal
```

### Auto-Updater Options

```typescript
autoUpdater.autoDownload = false;        // User se permission lega
autoUpdater.autoInstallOnAppQuit = true; // App close pe auto-install
autoUpdater.allowPrerelease = false;     // Beta versions skip
autoUpdater.allowDowngrade = false;      // Downgrade prevent
```

---

## 💻 CODE EXAMPLES

### Manual Update Check (For Settings Page)

```typescript
// In Settings component
const handleCheckUpdate = async () => {
  try {
    setChecking(true);
    await window.electronAPI.checkForUpdates();
  } catch (error) {
    console.error('Update check failed:', error);
  } finally {
    setChecking(false);
  }
};

return (
  <button onClick={handleCheckUpdate} disabled={checking}>
    {checking ? 'Checking...' : 'Check for Updates'}
  </button>
);
```

### Update with User Confirmation

```typescript
autoUpdater.on('update-available', async (info) => {
  const { response } = await dialog.showMessageBox({
    type: 'info',
    title: 'Update Available',
    message: `Version ${info.version} is available. Download now?`,
    buttons: ['Yes', 'No']
  });
  
  if (response === 0) {
    autoUpdater.downloadUpdate();
  }
});
```

---

## 🧪 TESTING STRATEGY

### Test Environment Setup

#### 1. Create Test Versions
```bash
# Version 1.0.0 (Current)
package.json -> "version": "1.0.0"
npm run build

# Version 1.0.1 (Update)
package.json -> "version": "1.0.1"
npm run build
```

#### 2. GitHub Release Testing

```bash
# Step 1: Push to GitHub
git add .
git commit -m "Version 1.0.0"
git tag v1.0.0
git push origin main --tags

# Step 2: Build and publish
npm run build
# Manually upload to GitHub Releases

# Step 3: Create new version
# Update package.json to 1.0.1
npm run build

# Step 4: Upload to GitHub Releases
# Run old version (1.0.0) - should detect 1.0.1
```

#### 3. Local Testing

```bash
# Terminal 1: Start local update server
cd test-update-server
npm install -g http-server
http-server -p 3000 --cors

# Terminal 2: Place build files
mkdir updates
cp build/*.exe updates/
cp build/*.yml updates/

# Terminal 3: Run app with local server
NODE_ENV=development UPDATE_FEED_URL=http://localhost:3000/updates npm start
```

### Test Cases

| Test Case | Expected Result |
|-----------|----------------|
| App starts with no update | No notification shown |
| Update available | Banner shows with version info |
| Click "Download" | Progress bar appears, downloads update |
| Download completes | "Install & Restart" button appears |
| Click "Install & Restart" | App closes and restarts with new version |
| Click "Later" | Notification dismissed |
| Network error during check | Error message shown |
| Download interrupted | Error handling, retry option |
| Manual check (Settings) | Forces update check |

---

## 🚀 DEPLOYMENT PROCESS

### Publishing New Version

#### Step 1: Version Bump
```bash
# Update version
npm version patch  # 1.0.0 → 1.0.1
# or
npm version minor  # 1.0.0 → 1.1.0
# or
npm version major  # 1.0.0 → 2.0.0
```

#### Step 2: Build
```bash
npm run build
```

#### Step 3: Publish (GitHub Releases)

**Automatic (with GH_TOKEN):**
```bash
# Set GitHub token
set GH_TOKEN=your_github_personal_access_token

# Build and publish
npm run build
# electron-builder will auto-upload to GitHub Releases
```

**Manual:**
1. Go to GitHub repo
2. Click "Releases" → "Create new release"
3. Tag: `v1.0.1`
4. Upload files from `build/` folder:
   - `NexusApp-Setup-1.0.1.exe`
   - `NexusApp-Setup-1.0.1.exe.blockmap`
   - `latest.yml` (auto-generated)
5. Publish release

#### Step 4: Verify
```bash
# Check latest.yml is accessible
curl https://github.com/Tussle-Digital/NexusAI_Personal/releases/download/v1.0.1/latest.yml
```

### CI/CD Automation (Optional)

**GitHub Actions (.github/workflows/release.yml)**
```yaml
name: Build and Release

on:
  push:
    tags:
      - 'v*'

jobs:
  release:
    runs-on: windows-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: |
          cd nexus-electron
          npm ci
          cd ../nexus-frontend
          npm ci
      
      - name: Build
        run: |
          cd nexus-electron
          npm run build
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
      
      - name: Upload Release
        uses: softprops/action-gh-release@v1
        with:
          files: nexus-electron/build/*
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

---

## 💰 COST & RESOURCES

### Hosting Options

#### Option 1: GitHub Releases (FREE)
- ✅ **Cost:** FREE for public repos
- ✅ **Bandwidth:** Unlimited
- ✅ **Setup:** Easy
- ✅ **CDN:** Built-in
- ❌ **Private repo:** Limited space

#### Option 2: AWS S3 + CloudFront
- 💰 **Cost:** ~₹500-2000/month
- ✅ **Control:** Full
- ✅ **Private:** Yes
- ✅ **Analytics:** Yes
- **Setup:** Medium complexity

#### Option 3: Custom Server
- 💰 **Cost:** ₹500-5000/month (VPS)
- ✅ **Control:** Complete
- ✅ **Privacy:** Full
- ❌ **Maintenance:** Required
- ❌ **CDN:** Extra setup

### Code Signing Certificate

**Why Needed?**
- Windows SmartScreen warning remove karne ke liye
- Professional trust build karne ke liye
- Auto-update security ke liye

**Cost:**
- **Standard:** ₹5,000-10,000/year
- **EV Certificate:** ₹15,000-30,000/year

**Providers:**
- DigiCert
- Sectigo
- GlobalSign

### Total Investment

| Item | Cost (Annual) | Required? |
|------|---------------|-----------|
| GitHub Releases | FREE | ✅ Yes |
| electron-updater | FREE | ✅ Yes |
| Code Signing Cert | ₹5,000-15,000 | ⚠️ Recommended |
| Custom Server (optional) | ₹6,000-24,000 | ❌ No |
| **Total Minimum** | **₹0-15,000** | |

---

## ⏱️ TIME ESTIMATE

### Implementation Timeline

| Phase | Task | Time | Skill Level |
|-------|------|------|-------------|
| **Phase 1** | Install dependencies | 15 mins | Easy |
| | Update package.json | 15 mins | Easy |
| **Phase 2** | Create UpdateService.ts | 30 mins | Medium |
| | Create update.handlers.ts | 15 mins | Medium |
| | Modify main.ts | 15 mins | Easy |
| | Update preload.ts | 15 mins | Easy |
| **Phase 3** | Create UpdateNotification.tsx | 30 mins | Medium |
| | Add to App.tsx | 15 mins | Easy |
| **Phase 4** | Configure electron-builder.yml | 15 mins | Easy |
| | Update environment.ts | 15 mins | Easy |
| **Phase 5** | Testing | 1-2 hours | Medium |
| | Documentation | 30 mins | Easy |
| **Total** | | **4-5 hours** | |

### Post-Implementation

| Task | Frequency | Time |
|------|-----------|------|
| Publishing updates | Per release | 15-30 mins |
| Testing new version | Per release | 30-45 mins |
| Monitoring | Weekly | 10 mins |

---

## 🔧 TROUBLESHOOTING

### Common Issues

#### Issue 1: "Update not detected"

**Symptoms:**
- App says "Up to date" even when newer version exists

**Solutions:**
```typescript
// Check feed URL
console.log(autoUpdater.getFeedURL());

// Force check
autoUpdater.checkForUpdates();

// Verify latest.yml is accessible
// Visit: https://github.com/USER/REPO/releases/latest/download/latest.yml
```

#### Issue 2: "Download fails"

**Symptoms:**
- Download starts but errors out

**Solutions:**
```typescript
// Check network
autoUpdater.on('error', (error) => {
  console.error('Update error:', error);
});

// Disable SSL verify (development only)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Check file permissions
// Ensure build files are publicly accessible
```

#### Issue 3: "Code signing verification failed"

**Symptoms:**
- Windows blocks installation

**Solutions:**
- Sign the executable with valid certificate
- Use `electron-builder` with signing config:

```yaml
win:
  certificateFile: path/to/cert.pfx
  certificatePassword: ${env.CERT_PASSWORD}
  signingHashAlgorithms:
    - sha256
```

#### Issue 4: "App doesn't restart after update"

**Symptoms:**
- Update downloads but app doesn't close

**Solutions:**
```typescript
// Use proper flags
autoUpdater.quitAndInstall(
  false,  // isSilent: false - show errors
  true    // forceRunAfter: true - force restart
);
```

#### Issue 5: "Rate limit exceeded (GitHub)"

**Symptoms:**
- Too many update checks from same IP

**Solutions:**
```typescript
// Add rate limiting
let lastCheck = 0;
const CHECK_INTERVAL = 3600000; // 1 hour

function checkForUpdates() {
  if (Date.now() - lastCheck < CHECK_INTERVAL) {
    console.log('Skipping update check (rate limit)');
    return;
  }
  lastCheck = Date.now();
  autoUpdater.checkForUpdates();
}
```

### Debugging

**Enable detailed logging:**
```typescript
import log from 'electron-log';

// Set log level
log.transports.file.level = 'debug';
autoUpdater.logger = log;

// Log location
console.log('Logs:', log.transports.file.getFile().path);
// Windows: %USERPROFILE%\AppData\Roaming\NexusApp\logs\main.log
```

**Check update server response:**
```bash
# Verify latest.yml
curl -v https://github.com/USER/REPO/releases/latest/download/latest.yml

# Should return YAML with version info
version: 1.0.1
files:
  - url: NexusApp-Setup-1.0.1.exe
    sha512: ...
    size: 123456789
path: NexusApp-Setup-1.0.1.exe
sha512: ...
releaseDate: '2025-12-03T...'
```

---

## 📋 CHECKLIST

### Pre-Implementation
- [ ] `electron-updater` installed
- [ ] Update server decided (GitHub/Custom/S3)
- [ ] Repository info in package.json
- [ ] electron-builder.yml configured
- [ ] Code signing plan (if Windows)

### Implementation
- [ ] UpdateService.ts created
- [ ] update.handlers.ts created
- [ ] main.ts modified
- [ ] preload.ts updated
- [ ] UpdateNotification.tsx created
- [ ] Added to App.tsx
- [ ] Environment variables set

### Testing
- [ ] Local update server tested
- [ ] Update detection works
- [ ] Download progress shows
- [ ] Installation works
- [ ] App restarts correctly
- [ ] Error handling works
- [ ] "Later" button works

### Deployment
- [ ] Version bumped in package.json
- [ ] Production build created
- [ ] Files uploaded to release server
- [ ] latest.yml generated/uploaded
- [ ] Release tagged (if GitHub)
- [ ] Update URL accessible publicly

### Post-Deployment
- [ ] Monitor update logs
- [ ] Track adoption rate
- [ ] Collect user feedback
- [ ] Document any issues

---

## 🎓 BEST PRACTICES

### 1. Versioning Strategy
```
MAJOR.MINOR.PATCH

1.0.0 → 1.0.1  (Bug fix)
1.0.1 → 1.1.0  (New feature)
1.1.0 → 2.0.0  (Breaking change)
```

### 2. Update Frequency
- **Critical bugs:** Immediate
- **Security patches:** Within 24 hours
- **New features:** Weekly/Biweekly
- **Major releases:** Monthly/Quarterly

### 3. Release Notes
Always include in GitHub release:
```markdown
## What's New in v1.0.1

### 🎉 New Features
- Added dark mode support
- Improved chat performance

### 🐛 Bug Fixes
- Fixed login issue on Windows 10
- Resolved file upload errors

### ⚠️ Breaking Changes
- None

### 📦 Download
- [Windows Installer](link)
```

### 4. Staged Rollout (Advanced)
```typescript
// Release to 10% users first
if (Math.random() < 0.1) {
  autoUpdater.checkForUpdates();
}

// After 24 hours, release to all
setTimeout(() => {
  autoUpdater.checkForUpdates();
}, 24 * 60 * 60 * 1000);
```

### 5. Monitoring
Track metrics:
- Update success rate
- Download completion rate
- Installation success rate
- Time to update
- Error frequency

---

## 📚 ADDITIONAL RESOURCES

### Documentation Links
- [electron-updater Official Docs](https://www.electron.build/auto-update)
- [Electron Builder Publishing](https://www.electron.build/configuration/publish)
- [GitHub Releases API](https://docs.github.com/en/rest/releases)
- [Code Signing Guide](https://www.electron.build/code-signing)

### Tools
- **electron-log:** Better logging
- **electron-store:** Update preferences storage
- **Sentry:** Error tracking for updates

### Support
- GitHub Issues: Report bugs
- Electron Discord: Community help
- Stack Overflow: Q&A

---

## 📞 SUPPORT & MAINTENANCE

### After Implementation

**Weekly Tasks:**
- Check update server health
- Review update logs
- Monitor error reports

**Monthly Tasks:**
- Analyze adoption metrics
- Plan next release
- Update documentation

**Per Release:**
- Test update flow
- Verify code signing
- Monitor rollout

---

## ✅ SUCCESS METRICS

### KPIs to Track

1. **Update Adoption Rate**
   - Target: >80% within 7 days

2. **Download Success Rate**
   - Target: >95%

3. **Installation Success Rate**
   - Target: >98%

4. **Time to Update**
   - Target: <5 minutes

5. **Error Rate**
   - Target: <2%

---

## 🎯 CONCLUSION

### Summary
Auto-update system implementation approximately **4-5 hours** ka kaam hai with following benefits:

✅ Professional user experience  
✅ Fast bug fixes and security patches  
✅ Reduced support burden  
✅ Better version control  
✅ Improved user retention  

### Next Steps

1. **Phase 1 (Now):** Install dependencies & basic setup
2. **Phase 2 (Day 1):** Backend implementation
3. **Phase 3 (Day 1):** Frontend UI
4. **Phase 4 (Day 1):** Configuration & testing
5. **Phase 5 (Day 2):** Deploy first update

### Ready to Implement?

Implementation start karne ke liye ready ho? Simply follow the steps sequentially:

```bash
# Start here
cd nexus-electron
npm install electron-updater --save
```

Phir Phase 2 se continue karo! 🚀

---

**Document End** | Version 1.0 | December 3, 2025
