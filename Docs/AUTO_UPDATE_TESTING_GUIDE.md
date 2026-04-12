# 🧪 AUTO-UPDATE TESTING GUIDE
### How to Test NexusApp Auto-Update Feature

**Date:** December 9, 2025  
**Status:** Ready for Testing

---

## ✅ PRE-TESTING CHECKLIST

Yeh sab changes already complete ho gaye hain:

- ✅ `electron-updater` installed (v6.6.2)
- ✅ `electron-builder.yml` configured with GitHub publish
- ✅ `main.ts` - setupAutoUpdater() implemented & called
- ✅ `system.handlers.ts` - Update IPC handlers added
- ✅ `preload.ts` - Complete update APIs exposed
- ✅ `package.json` - publish:github script added

---

## 🎯 TESTING STRATEGY

### **Option 1: Local Testing (Recommended First)**
Test without actual GitHub releases

### **Option 2: GitHub Release Testing (Production-like)**
Full end-to-end testing with real releases

---

## 📦 OPTION 1: LOCAL BUILD TESTING

### **Step 1: Build Version 1.0.0**

```bash
cd c:\Users\AshutoshMaurya\DEV-SPC\NexusAI_Personal\nexus-electron

# Compile TypeScript
npm run compile

# Build Windows installer
npm run build:win
```

**Expected Output:**
```
build/
├── NexusApp-Setup-1.0.0.exe          ✅
├── NexusApp-Setup-1.0.0.exe.blockmap ✅
├── latest.yml                            ✅
└── win-unpacked/                         ✅
```

### **Step 2: Install Version 1.0.0**

1. Navigate to `build/` folder
2. Run `NexusApp-Setup-1.0.0.exe`
3. Install the app (choose any location)
4. Launch the app

**Verify Installation:**
- App opens successfully ✅
- No errors in console ✅
- Check logs for: "🔄 Initializing auto-updater..."

### **Step 3: Check Auto-Update Logs**

**Windows Log Location:**
```
C:\Users\AshutoshMaurya\AppData\Roaming\NexusApp\logs\main.log
```

**Open log file and check for:**
```
🔄 Initializing auto-updater...
🔍 Checking for updates...
✅ App is up-to-date
```

**OR (if no updates):**
```
❌ Auto-updater error: net::ERR_CONNECTION_REFUSED
```
*(This is expected if GitHub repo has no releases yet)*

### **Step 4: Verify Update Check (Developer Tools)**

In running app:
1. Press `Ctrl + Shift + I` (Open DevTools)
2. Go to Console tab
3. Type:
```javascript
window.electronAPI.system.checkForUpdates()
```
4. Check console output

**Expected:**
- Returns `{ success: true }`
- Backend logs show "Checking for updates..."

---

## 🚀 OPTION 2: GITHUB RELEASE TESTING (FULL FLOW)

### **Prerequisites:**

1. **GitHub Personal Access Token**
   - Go to: https://github.com/settings/tokens
   - Generate new token (classic)
   - Check: `repo` permissions
   - Copy token

2. **Set Environment Variable:**
```cmd
set GH_TOKEN=your_github_token_here
```

---

### **Step 1: Create Initial Release (v1.0.0)**

```bash
cd c:\Users\AshutoshMaurya\DEV-SPC\NexusAI_Personal\nexus-electron

# Ensure version is 1.0.0
# Check package.json: "version": "1.0.0"

# Build and publish to GitHub
npm run publish:github
```

**What Happens:**
1. Frontend builds ✅
2. Electron compiles ✅
3. Installer created ✅
4. Uploads to: `dev-am-tussle/NexusAI-desk-releases` ✅

**Verify on GitHub:**
- Go to: https://github.com/dev-am-tussle/NexusAI-desk-releases/releases
- Should see: Release `v1.0.0`
- Files present:
  - `NexusApp-Setup-1.0.0.exe`
  - `NexusApp-Setup-1.0.0.exe.blockmap`
  - `latest.yml`

---

### **Step 2: Install v1.0.0**

1. Download `NexusApp-Setup-1.0.0.exe` from GitHub release
2. Install the app
3. Run the app
4. Check logs (see location above)

**Expected Log:**
```
🔍 Checking for updates...
✅ App is up-to-date
```

---

### **Step 3: Create Update (v1.0.1)**

#### 3.1 Update Version Number

**Edit:** `nexus-electron/package.json`
```json
{
  "version": "1.0.1"
}
```

#### 3.2 Make a Small Change (Optional)

**Edit:** `nexus-electron/src/main.ts` (any visible change)
```typescript
console.log('📦 Electron version:', process.versions.electron);
console.log('🌐 Chrome version:', process.versions.chrome);
console.log('⚡ Node version:', process.versions.node);
console.log('🆕 App version: 1.0.1 - New Update!'); // Add this
```

#### 3.3 Build and Publish v1.0.1

```bash
cd nexus-electron

# Compile changes
npm run compile

# Publish new version
npm run publish:github
```

**Verify on GitHub:**
- New release: `v1.0.1`
- Files uploaded ✅

---

### **Step 4: Test Auto-Update Detection**

#### 4.1 Keep v1.0.0 App Running

The app installed in Step 2 should still be running.

#### 4.2 Wait for Auto-Check (or Force Check)

**Option A: Wait 5 seconds** (automatic check on startup)

**Option B: Manual check in DevTools:**
```javascript
window.electronAPI.system.checkForUpdates()
```

#### 4.3 Expected Behavior

**Console Output:**
```
🔍 Checking for updates...
⬇️  Update available: 1.0.1
📥 Download progress: 0.00%
📥 Download progress: 25.00%
📥 Download progress: 50.00%
📥 Download progress: 75.00%
📥 Download progress: 100.00%
✅ Update downloaded: 1.0.1
```

**App Behavior:**
- Update downloads in background
- On completion, app restarts automatically
- New version (1.0.1) loads

---

### **Step 5: Verify Update Success**

After app restarts:

1. Open DevTools: `Ctrl + Shift + I`
2. Check version:
```javascript
window.electronAPI.app.version
// Should return: "1.0.1"
```

3. Check console for new log:
```
🆕 App version: 1.0.1 - New Update!
```

4. Check logs:
```
C:\Users\AshutoshMaurya\AppData\Roaming\NexusApp\logs\main.log
```
Should show successful update installation.

---

## 🔍 VERIFICATION CHECKLIST

### ✅ Phase 1: Build Test
- [ ] Version 1.0.0 builds successfully
- [ ] .exe, .blockmap, latest.yml generated
- [ ] No build errors

### ✅ Phase 2: Installation Test
- [ ] App installs without errors
- [ ] App launches successfully
- [ ] Update check runs in background
- [ ] Logs show "Checking for updates"

### ✅ Phase 3: GitHub Release Test
- [ ] v1.0.0 publishes to GitHub
- [ ] Files accessible in release
- [ ] App detects "up-to-date" status

### ✅ Phase 4: Update Test
- [ ] v1.0.1 publishes successfully
- [ ] Old app (v1.0.0) detects update
- [ ] Download progress shows in logs
- [ ] App restarts automatically
- [ ] New version (1.0.1) runs

---

## 🐛 TROUBLESHOOTING

### Issue 1: "Build fails - electron-updater not found"

**Solution:**
```bash
npm install electron-updater --save
npm run compile
```

---

### Issue 2: "Publish fails - GH_TOKEN not set"

**Solution:**
```cmd
# Set token in current session
set GH_TOKEN=your_token_here

# Or permanently (Windows)
setx GH_TOKEN "your_token_here"
```

---

### Issue 3: "Update not detected"

**Check:**
1. GitHub release exists: https://github.com/dev-am-tussle/NexusAI-desk-releases/releases
2. `latest.yml` is accessible
3. Version in package.json > installed version

**Manual Check:**
```javascript
// In DevTools
window.electronAPI.system.checkForUpdates()
  .then(r => console.log('Check result:', r))
```

**Check logs:**
```
C:\Users\AshutoshMaurya\AppData\Roaming\NexusApp\logs\main.log
```

---

### Issue 4: "Download starts but fails"

**Check:**
1. Internet connection
2. GitHub release files are public
3. File size not too large (GitHub limit: 2GB)

**Retry:**
```javascript
window.electronAPI.system.downloadUpdate()
```

---

### Issue 5: "App doesn't restart after update"

**Manual restart:**
```javascript
window.electronAPI.system.installUpdate()
```

**Check logs for errors:**
```
❌ Auto-updater error: ...
```

---

## 📊 SUCCESS CRITERIA

✅ **Auto-update is working if:**

1. App checks for updates on startup
2. Detects new version when available
3. Downloads update in background
4. Installs and restarts automatically
5. New version runs without errors
6. All logs show expected messages

---

## 🎯 QUICK TEST COMMANDS

### Check Current Version
```javascript
window.electronAPI.app.version
```

### Force Update Check
```javascript
window.electronAPI.system.checkForUpdates()
```

### Manual Download (if needed)
```javascript
window.electronAPI.system.downloadUpdate()
```

### Manual Install (if needed)
```javascript
window.electronAPI.system.installUpdate()
```

---

## 📝 TEST RESULTS TEMPLATE

```
Date: December 9, 2025
Tester: [Your Name]

✅ Build v1.0.0: SUCCESS/FAIL
✅ Install v1.0.0: SUCCESS/FAIL
✅ Auto-check runs: SUCCESS/FAIL
✅ Publish v1.0.1: SUCCESS/FAIL
✅ Update detected: SUCCESS/FAIL
✅ Download complete: SUCCESS/FAIL
✅ Auto-restart: SUCCESS/FAIL
✅ v1.0.1 running: SUCCESS/FAIL

Notes:
- [Any issues encountered]
- [Log file excerpts]
- [Screenshots if applicable]
```

---

## 🚦 NEXT STEPS AFTER SUCCESSFUL TEST

1. ✅ Auto-update confirmed working
2. ✅ Document any issues found
3. ✅ Create release notes template
4. ✅ Plan version release schedule
5. ✅ Setup CI/CD (optional)
6. ✅ Add frontend update notification UI (optional)

---

## 💡 PRO TIPS

1. **Always test locally first** before publishing to GitHub
2. **Keep logs of each test** for debugging
3. **Use semantic versioning**: MAJOR.MINOR.PATCH
4. **Test on clean machine** (fresh Windows VM) before production
5. **Create pre-release tags** for beta testing

---

## 📞 SUPPORT

If issues persist:
1. Check logs: `C:\Users\AshutoshMaurya\AppData\Roaming\NexusApp\logs\`
2. Check GitHub releases: https://github.com/dev-am-tussle/NexusAI-desk-releases
3. Verify electron-updater docs: https://www.electron.build/auto-update

---

**Testing Guide Complete** ✅  
**Ready to Test:** YES  
**Estimated Time:** 30-45 minutes for full test cycle
