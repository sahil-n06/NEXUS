# Nexus - Production Deployment & Distribution Guide

## Table of Contents
1. [Pre-Deployment Checklist](#pre-deployment-checklist)
2. [Building for Production](#building-for-production)
3. [Platform-Specific Setup](#platform-specific-setup)
4. [Creating Installers](#creating-installers)
5. [Distribution Methods](#distribution-methods)
6. [Code Signing & Security](#code-signing--security)
7. [Auto-Updates Setup](#auto-updates-setup)
8. [Troubleshooting](#troubleshooting)

---

## Pre-Deployment Checklist

Before distributing your app, ensure:

### 1. **Code Quality & Testing**
- [ ] All tests passing: `npm test`
- [ ] No console errors in production build
- [ ] All features working as expected
- [ ] Debug logging removed or disabled for production
- [ ] Environment variables properly configured

### 2. **Version Management**
```json
// nexus-electron/package.json
{
  "version": "1.0.0",  // Update this for each release
  "productName": "Nexus",
  "description": "Your app description"
}
```

### 3. **Application Info**
- [ ] App name and description finalized
- [ ] App icon set (256x256 for Windows, 512x512 for Mac/Linux)
- [ ] License file included
- [ ] Privacy policy documented

### 4. **Environment Setup**
```bash
# Create production environment file
# nexus-electron/.env.production

NODE_ENV=production
VITE_API_URL=https://your-production-api.com
VITE_ENV=production
```

---

## Building for Production

### Step 1: Build Frontend Assets
```bash
cd nexus-frontend
npm run build
```

This creates optimized production bundle in `dist/`

### Step 2: Compile Backend TypeScript
```bash
cd nexus-electron
npm run compile
```

Compiles all TypeScript files to JavaScript in `dist/` or `out/` folder

### Step 3: Build Electron App Installer
```bash
cd nexus-electron
npm run build
```

This will:
- Package frontend assets into app
- Create installers for current platform
- Output to `nexus-electron/build/` folder

---

## Platform-Specific Setup

### Windows Setup

#### Prerequisites
```bash
# Install required tools (run as Administrator)
npm install --global windows-build-tools
npm install --global python

# Or use Chocolatey
choco install python
choco install visualstudio2019buildtools
```

#### Configuration in `electron-builder.yml`
```yaml
win:
  target:
    - nsis      # Creates .exe installer
    - portable  # Standalone .exe (no installation needed)
  certificateFile: null  # Add for code signing
  certificatePassword: null

nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  shortcutName: "Nexus"
```

#### Build Command
```bash
npm run build:win
```

**Output:**
- `Nexus-Setup-1.0.0.exe` - Installer
- `Nexus-1.0.0.exe` - Portable version

---

### Mac Setup

#### Prerequisites
```bash
# Install dependencies (macOS only)
npm install --global xcode-select
xcode-select --install

# Install node-gyp dependencies
brew install python3
```

#### Configuration in `electron-builder.yml`
```yaml
mac:
  target:
    - dmg      # Disk image for easy dragging
    - zip      # Compressed archive
  category: public.app-category.utilities
  identity: null  # Add for code signing
  
dmg:
  background: null  # Optional background image
  icon: build/icon.icns
```

#### Build Command
```bash
npm run build:mac
```

**Output:**
- `Nexus-1.0.0.dmg` - Installer disk image
- `Nexus-1.0.0.zip` - Compressed app

---

### Linux Setup

#### Prerequisites
```bash
# Ubuntu/Debian
sudo apt-get install libopenjp2-7

# Fedora
sudo dnf install openjpeg

# Arch
sudo pacman -S openjpeg2
```

#### Configuration in `electron-builder.yml`
```yaml
linux:
  target:
    - AppImage   # Single executable file
    - deb        # Debian package
    - rpm        # RedHat package
  category: Utility
  
appImage:
  artifactName: ${name}-${version}.${ext}
```

#### Build Command
```bash
npm run build:linux
```

**Output:**
- `Nexus-1.0.0.AppImage` - Standalone executable
- `nexus-ai-1.0.0.deb` - Debian package
- `nexus-ai-1.0.0.rpm` - RedHat package

---

## Creating Installers

### Complete Build Script for All Platforms

Create `build-all.sh` (macOS/Linux) or `build-all.bat` (Windows):

#### Windows Build Script (`build-all.bat`)
```batch
@echo off
echo Building Nexus for Windows...

cd nexus-frontend
echo Building frontend...
call npm run build
if errorlevel 1 exit /b 1

cd ..\nexus-electron
echo Compiling backend...
call npm run compile
if errorlevel 1 exit /b 1

echo Creating Windows installer...
call npm run build:win
if errorlevel 1 exit /b 1

echo Build complete! Check build/ folder
pause
```

#### macOS Build Script (`build-all.sh`)
```bash
#!/bin/bash

set -e  # Exit on error

echo "Building Nexus for macOS..."

cd nexus-frontend
echo "Building frontend..."
npm run build

cd ../nexus-electron
echo "Compiling backend..."
npm run compile

echo "Creating macOS installer..."
npm run build:mac

echo "Build complete! Check build/ folder"
```

#### Linux Build Script (`build-all.sh`)
```bash
#!/bin/bash

set -e

echo "Building Nexus for Linux..."

cd nexus-frontend
echo "Building frontend..."
npm run build

cd ../nexus-electron
echo "Compiling backend..."
npm run compile

echo "Creating Linux packages..."
npm run build:linux

echo "Build complete! Check build/ folder"
```

---

## Distribution Methods

### Option 1: GitHub Releases (Recommended)

1. **Create GitHub Repository**
```bash
git remote add origin https://github.com/yourusername/nexus-ai.git
git push origin main
```

2. **Create Release**
```bash
# Tag your release
git tag -a v1.0.0 -m "Version 1.0.0"
git push origin v1.0.0
```

3. **Upload Installers**
- Go to GitHub → Releases → Create new release
- Upload:
  - Windows: `.exe` and `.nsis.blockmap` files
  - macOS: `.dmg` and `.zip` files
  - Linux: `.AppImage`, `.deb`, `.rpm` files
- Add release notes

### Option 2: Website Download

1. **Create Download Page**
```html
<section class="downloads">
  <h2>Download Nexus</h2>
  
  <div class="platform">
    <h3>Windows</h3>
    <a href="/downloads/Nexus-AI-1.0.0.exe" class="btn">
      Download Installer
    </a>
    <a href="/downloads/Nexus-AI-1.0.0-portable.exe" class="btn">
      Download Portable
    </a>
  </div>
  
  <div class="platform">
    <h3>macOS</h3>
    <a href="/downloads/Nexus-AI-1.0.0.dmg" class="btn">
      Download for Intel
    </a>
    <a href="/downloads/Nexus-AI-1.0.0-arm64.dmg" class="btn">
      Download for Apple Silicon
    </a>
  </div>
  
  <div class="platform">
    <h3>Linux</h3>
    <a href="/downloads/Nexus-AI-1.0.0.AppImage" class="btn">
      AppImage
    </a>
    <a href="/downloads/Nexus-AI-1.0.0.deb" class="btn">
      Debian Package
    </a>
  </div>
</section>
```

2. **Host Files**
- Amazon S3
- Google Cloud Storage
- DigitalOcean Spaces
- Your own server

### Option 3: App Stores

#### Windows Store
```bash
# Create AppX package
npm run build:appx
```

Then submit to Microsoft Store

#### Mac App Store
```bash
# Create .pkg for Mac App Store
npm run build:mas
```

Then submit to App Store Connect

---

## Code Signing & Security

### Windows Code Signing

1. **Obtain Certificate**
   - Purchase from Sectigo, DigiCert, or similar
   - Get `.pfx` certificate file

2. **Configure in `electron-builder.yml`**
```yaml
win:
  certificateFile: "path/to/certificate.pfx"
  certificatePassword: "${CERTIFICATE_PASSWORD}"  # Use env variable!
  signingHashAlgorithms: ["sha256"]
```

3. **Set Environment Variable**
```bash
# Windows
set CERTIFICATE_PASSWORD=your_password

# Or in .env file (don't commit!)
CERTIFICATE_PASSWORD=your_password
```

### macOS Code Signing

1. **Generate Certificate**
```bash
# In Xcode
Xcode → Preferences → Accounts
Download certificate
```

2. **Configure in `electron-builder.yml`**
```yaml
mac:
  identity: "Developer ID Application: Your Name"
  entitlements: "build/entitlements.mac.plist"
  entitlementsInherit: "build/entitlements.mac.plist"
```

3. **Notarization (Required for distribution)**
```bash
# After building, notarize the app
xcrun altool --notarize-app \
  -f "Nexus-1.0.0.dmg" \
  -t osx \
  -u your-apple-id \
  -p your-app-password
```

### Linux Code Signing (Optional)

```bash
# Sign with GPG key
gpg --detach-sign Nexus-AI-1.0.0.AppImage
```

---

## Auto-Updates Setup

### Install electron-updater

```bash
cd nexus-electron
npm install electron-updater
```

### Configure in main.ts

```typescript
import { autoUpdater } from 'electron-updater';

// Configure auto-updater
autoUpdater.checkForUpdatesAndNotify();

// Check for updates on app start
app.whenReady().then(() => {
  autoUpdater.checkForUpdates();
});

// Handle update events
autoUpdater.on('update-available', () => {
  console.log('Update available');
  mainWindow?.webContents.send('update-available');
});

autoUpdater.on('update-downloaded', () => {
  autoUpdater.quitAndInstall();
});
```

### Configure in electron-builder.yml

```yaml
publish:
  provider: github
  owner: yourusername
  repo: nexus-ai
  
files:
  - "dist/**/*"
  - "node_modules/**/*"
  - "package.json"
```

### Release to GitHub

```bash
# Create release with auto-update files
npm run build -- -p always
```

---

## Troubleshooting

### Common Issues

#### 1. "App not Code Signed" (macOS)
**Solution:**
```bash
codesign -s - ./Nexus\ AI.app
```

#### 2. "Cannot find node_modules" after installation
**Solution:** Ensure `node_modules` is included in build files
```yaml
# electron-builder.yml
files:
  - dist/**/*
  - node_modules/**/*
  - package.json
```

#### 3. "NSIS Error" (Windows)
**Solution:**
```bash
# Update NSIS
choco upgrade nsis
npm run build:win
```

#### 4. Database Errors on First Run
**Solution:** Ensure database migrations run on first launch
```typescript
// In main.ts
const db = new Database();
db.runMigrations();
```

#### 5. Port Already in Use
**Solution:** Use dynamic port selection
```typescript
const PORT = process.env.PORT || 0; // 0 = random available port
```

---

## Complete Production Checklist

### Before Release
- [ ] Version bumped in package.json
- [ ] CHANGELOG.md updated
- [ ] All tests passing
- [ ] No debug logs in production code
- [ ] Environment variables configured
- [ ] Code signing certificates obtained (optional but recommended)
- [ ] Privacy policy updated
- [ ] Terms of service created
- [ ] Help documentation ready

### During Release
- [ ] Build all platforms
- [ ] Test installers on clean systems
- [ ] Verify auto-updates work
- [ ] Test uninstall/reinstall
- [ ] Check file associations work

### After Release
- [ ] Monitor crash reports
- [ ] Collect user feedback
- [ ] Have rollback plan ready
- [ ] Monitor server logs
- [ ] Update documentation

---

## Build Commands Reference

```bash
# Frontend
cd nexus-frontend
npm run build              # Production build
npm run build:analyze      # Analyze bundle size

# Backend
cd nexus-electron
npm run compile            # TypeScript compilation

# Installers
npm run build              # Build for current platform
npm run build:win          # Windows only
npm run build:mac          # macOS only
npm run build:linux        # Linux only
npm run build -- -p always # Build with publish (GitHub)
```

---

## Next Steps

1. **Obtain Code Signing Certificates** (if distributing)
2. **Set up GitHub Actions** for CI/CD
3. **Create Download Website**
4. **Test on Multiple Machines**
5. **Set up Analytics/Crash Reporting**
6. **Plan Update Strategy**

For more help, refer to:
- Electron Builder: https://www.electron.build/
- Electron Documentation: https://www.electronjs.org/docs
