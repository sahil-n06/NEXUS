# Nexus - Pre-Deployment Setup Guide

## Prerequisites Installation

### For All Platforms

1. **Node.js & npm**
```bash
# Download from https://nodejs.org/
# Choose LTS version (v18 or higher recommended)
# Verify installation:
node --version
npm --version
```

2. **Git** (for version control)
```bash
# Download from https://git-scm.com/
# Verify installation:
git --version
```

---

## Windows Setup (Detailed)

### Step 1: Install Visual C++ Build Tools
```bash
# Option A: Using Chocolatey (if installed)
choco install visualstudio2019buildtools -y

# Option B: Manual Download
# Download from: https://visualstudio.microsoft.com/downloads/
# Select "Desktop development with C++"
```

### Step 2: Install Python
```bash
# Using Chocolatey
choco install python3 -y

# Or download from: https://www.python.org/downloads/
# During installation, CHECK "Add Python to PATH"

# Verify:
python --version
```

### Step 3: Install NSIS (for creating installers)
```bash
# Using Chocolatey
choco install nsis -y

# Or download from: https://nsis.sourceforge.io/
```

### Step 4: Set Up Project
```bash
# Clone/extract your project
cd Soverieng-Electron

# Install dependencies
npm install

# Navigate to frontend
cd nexus-frontend
npm install

# Navigate to backend
cd ..\nexus-electron
npm install
```

### Step 5: Build for Windows
```bash
# From project root
build-windows.bat
```

---

## macOS Setup (Detailed)

### Step 1: Install Xcode Command Line Tools
```bash
xcode-select --install

# Verify:
xcode-select --print-path
```

### Step 2: Install Homebrew (if not installed)
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Verify:
brew --version
```

### Step 3: Install Required Dependencies
```bash
brew install python3
brew install node
brew install npm

# Verify:
python3 --version
node --version
npm --version
```

### Step 4: Set Up Project
```bash
# Clone/extract your project
cd Soverieng-Electron

# Install dependencies
npm install

# Frontend
cd nexus-frontend
npm install

# Backend
cd ../nexus-electron
npm install
```

### Step 5: Make Build Script Executable
```bash
chmod +x build-macos.sh
```

### Step 6: Build for macOS
```bash
./build-macos.sh
```

### Step 7: Optional - Code Sign for Distribution
```bash
# Get your Team ID
security find-identity -v -p codesigning

# Code sign the app
codesign -s "Developer ID Application: Your Name" \
  --timestamp \
  --entitlements build/entitlements.mac.plist \
  ./build/Nexus\ App-1.0.0-x64.app

# Notarize (required for distribution)
xcrun altool --notarize-app \
  -f "NexusApp-1.0.0-x64.dmg" \
  -t osx \
  -u your-apple-id@icloud.com \
  -p your-app-specific-password
```

---

## Linux Setup (Detailed)

### Debian/Ubuntu

```bash
# Update package manager
sudo apt-get update

# Install Node.js (from NodeSource)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install build essentials
sudo apt-get install -y build-essential python3

# Install additional dependencies for AppImage/DEB
sudo apt-get install -y fakeroot

# Verify
node --version
npm --version
python3 --version
```

### Fedora/RHEL

```bash
# Install Node.js
sudo dnf install nodejs npm -y

# Install build essentials
sudo dnf install gcc gcc-c++ make python3 -y

# Install additional dependencies
sudo dnf install fakeroot -y

# Verify
node --version
npm --version
python3 --version
```

### Arch Linux

```bash
# Install dependencies
sudo pacman -S nodejs npm base-devel python fakeroot -y

# Verify
node --version
npm --version
python --version
```

### Set Up Project

```bash
# Clone/extract your project
cd Soverieng-Electron

# Install dependencies
npm install

# Frontend
cd nexus-frontend
npm install

# Backend
cd ../nexus-electron
npm install
```

### Make Build Script Executable
```bash
chmod +x build-linux.sh
```

### Build for Linux
```bash
./build-linux.sh
```

---

## Environment Configuration

### 1. Create Production .env File
```bash
# nexus-electron/.env.production

NODE_ENV=production
DEBUG=false
LOG_LEVEL=warn
VITE_API_URL=https://your-production-api.com
```

### 2. Update Version Number
```json
// nexus-electron/package.json
{
  "version": "1.0.0",
  "productName": "Nexus"
}
```

### 3. Configure electron-builder.yml
```yaml
# Already provided as electron-builder.production.yml
# Copy or rename to electron-builder.yml for production builds

appId: com.nexusai.desktop
productName: Nexus

# Configure signing certificates here
# win:
#   certificateFile: "path/to/cert.pfx"
#   certificatePassword: "${CERTIFICATE_PASSWORD}"
```

---

## Application Icons

Create proper icons for each platform and place in `resources/` folder:

### Windows
- **filename:** `icon.ico`
- **size:** 256×256 or higher (ICO format)
- **location:** `nexus-electron/resources/icon.ico`

### macOS
- **filename:** `icon.icns`
- **size:** 512×512 minimum
- **location:** `nexus-electron/resources/icon.icns`

**To convert PNG to ICNS on macOS:**
```bash
sips -s format icns icon.png -o icon.icns
```

### Linux
- **filename:** `icon.png`
- **size:** 256×256 or higher (PNG format)
- **location:** `nexus-electron/resources/icon.png`

---

## Testing the Build

### Windows
```bash
# Test installer
"nexus-electron/build/NexusApp-Setup-1.0.0.exe"

# Test portable version
"nexus-electron/build/NexusApp-1.0.0.exe"

# Checklist:
# ✓ Installation completes without errors
# ✓ Shortcuts created on desktop/start menu
# ✓ App launches successfully
# ✓ All features work (chat, models, etc.)
# ✓ Database initializes
# ✓ Can uninstall cleanly
```

### macOS
```bash
# Mount DMG
open "nexus-electron/build/NexusApp-1.0.0-x64.dmg"

# Drag app to Applications folder
# Launch app and verify

# Checklist:
# ✓ DMG mounts without errors
# ✓ App can be dragged to Applications
# ✓ App launches successfully
# ✓ All features work
# ✓ Database initializes
# ✓ Can delete app cleanly
```

### Linux
```bash
# Test AppImage
chmod +x "nexus-electron/build/NexusApp-1.0.0.AppImage"
"./nexus-electron/build/NexusApp-1.0.0.AppImage"

# Test DEB package
sudo dpkg -i "nexus-electron/build/nexus-app-1.0.0.deb"

# Test RPM package (on Fedora/RHEL)
sudo rpm -i "nexus-electron/build/nexus-app-1.0.0.rpm"

# Checklist:
# ✓ Installer/AppImage launches successfully
# ✓ All features work
# ✓ Database initializes
# ✓ Can uninstall cleanly
```

---

## Performance Optimization

Before releasing, optimize your application:

### 1. Enable Production Mode
```bash
# In main.ts
if (process.env.NODE_ENV === 'production') {
  // Disable debugging
  if (mainWindow) mainWindow.webContents.closeDevTools();
}
```

### 2. Remove Debug Logs
```typescript
// Search and remove or comment out:
console.log('debug message')
console.debug()

// Use error logging instead:
console.error('Error:', err)
console.warn('Warning:', message)
```

### 3. Code Splitting
```typescript
// Split large components
const HeavyComponent = lazy(() => import('./HeavyComponent'));
```

### 4. Asset Compression
```bash
# Image optimization
npx imagemin resources/* --out-dir=resources-optimized

# Use optimized images in build
```

---

## Deployment Checklist

- [ ] Code committed to Git
- [ ] Version updated in package.json
- [ ] CHANGELOG.md created/updated
- [ ] All tests passing
- [ ] No console errors in development
- [ ] Icons created for all platforms
- [ ] .env.production configured
- [ ] Database migrations tested
- [ ] Build scripts tested locally
- [ ] Cross-platform tested (on actual machines if possible)
- [ ] Release notes prepared
- [ ] Download page ready
- [ ] Support documentation created

---

## Common Issues & Solutions

### Issue: "Module not found" after build
**Solution:**
```json
// Ensure in package.json
{
  "files": ["dist/**/*", "node_modules/**/*", "package.json"]
}
```

### Issue: "Port already in use"
**Solution:** Use dynamic port selection
```typescript
const port = process.env.PORT || 0;
```

### Issue: Database not initializing
**Solution:** Ensure migrations run on first launch
```typescript
async function initializeDatabase() {
  const db = new Database();
  await db.runMigrations();
}
```

### Issue: App crashes on startup
**Solution:** Check logs
```bash
# Windows
%APPDATA%\Nexus\logs\

# macOS
~/Library/Application Support/Nexus/logs/

# Linux
~/.config/Nexus/logs/
```

---

## Next Steps

1. Run the appropriate build script for your platform
2. Test the generated installer
3. Fix any issues
4. Repeat until satisfied
5. Move to distribution phase (see DEPLOYMENT_GUIDE.md)
