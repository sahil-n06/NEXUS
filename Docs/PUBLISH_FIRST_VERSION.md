# 🚀 Publishing v1.0.0 to GitHub Releases

## Step-by-Step Guide (Hinglish)

---

## ✅ Prerequisites (Already Done)

1. ✅ GitHub Token: Set in `environment.ts` (Line 64)
2. ✅ Repository: `dev-am-tussle/NexusAI-desk-releases` (Empty - Ready to use)
3. ✅ electron-builder.yml: Configured correctly
4. ✅ package.json: Version 1.0.0
5. ✅ electron-log: Installed

---

## 🎯 Step 1: Environment Variable Set Karo

Electron-builder ko GitHub token access karne ke liye environment variable chahiye:

**CMD:**
```cmd
set GH_TOKEN=ghp_your_github_token_here
```

**PowerShell:**
```powershell
$env:GH_TOKEN="ghp_your_github_token_here"
```

**Verify karo:**
```cmd
echo %GH_TOKEN%
```

---

## 🎯 Step 2: Frontend Build Karo

```cmd
cd c:\Users\AshutoshMaurya\DEV-SPC\NexusAI_Personal\nexus-frontend
npm run build
```

**Expected Output:**
```
✓ built in 45s
dist/index.html                  5.21 kB
dist/assets/index-a1b2c3d4.js   842.15 kB
```

---

## 🎯 Step 3: TypeScript Compile Karo

```cmd
cd c:\Users\AshutoshMaurya\DEV-SPC\NexusAI_Personal\nexus-electron
npm run compile
```

**Expected Output:**
```
✓ TypeScript compiled successfully
src/main.ts -> dist/main.js
src/preload.ts -> dist/preload.js
```

---

## 🎯 Step 4: GitHub Pe Publish Karo 🚀

**Ek hi command se sab kuch ho jayega:**

```cmd
npm run publish:github
```

### Ye Command Kya Karega:

1. **Frontend build** (automatically)
2. **TypeScript compile** (automatically)
3. **Electron app package** (.exe banaega)
4. **GitHub release create** (v1.0.0)
5. **3 files upload**:
   - `NexusApp-Setup-1.0.0.exe` (~150 MB)
   - `NexusApp-Setup-1.0.0.exe.blockmap` (~200 KB)
   - `latest.yml` (~500 bytes)

### Expected Output:

```
• packaging       platform=win32 arch=x64 electron=39.1.0 appOutDir=build\win-unpacked
• building        target=nsis file=build\NexusApp-Setup-1.0.0.exe archs=x64 oneClick=false perMachine=false
• building        block map  blockMapFile=build\NexusApp-Setup-1.0.0.exe.blockmap
  
• uploading       file=NexusApp-Setup-1.0.0.exe provider=GitHub
  ⠸ Uploading (12%)
  
• publishing      to GitHub Releases owner=dev-am-tussle repo=NexusAI-desk-releases version=1.0.0
• uploaded        NexusApp-Setup-1.0.0.exe
• uploaded        NexusApp-Setup-1.0.0.exe.blockmap  
• uploaded        latest.yml

✓ published to GitHub Releases successfully
```

**Time:** ~5-10 minutes (depending on internet speed)

---

## 🎯 Step 5: Verify GitHub Release

### Browser me check karo:

```
https://github.com/dev-am-tussle/NexusAI-desk-releases/releases
```

**Dekhna chahiye:**
- ✅ Release: `v1.0.0` (with green "Latest" tag)
- ✅ 3 Assets attached:
  - `NexusApp-Setup-1.0.0.exe`
  - `NexusApp-Setup-1.0.0.exe.blockmap`
  - `latest.yml`

### latest.yml Content Check:

Click on `latest.yml` and verify:
```yaml
version: 1.0.0
files:
  - url: NexusApp-Setup-1.0.0.exe
    sha512: [long hash]
    size: 157286400
path: NexusApp-Setup-1.0.0.exe
sha512: [hash]
releaseDate: '2025-12-09T07:43:00.000Z'
```

---

## 🎯 Step 6: Test Installation

### Download and Install:

1. GitHub releases page se `NexusApp-Setup-1.0.0.exe` download karo
2. Installer run karo
3. Installation directory choose karo
4. Install complete hone tak wait karo

### First Launch:

1. App open karo
2. Onboarding flow complete karo
3. Preferences → Advanced → Updates section
4. Verify: **"Version 1.0.0"** dikhe

---

## 🧪 Testing Auto-Update (Optional)

### Test Update Detection:

**Step 1: Create v1.0.1**

Edit `nexus-electron/package.json`:
```json
{
  "version": "1.0.1"  // Changed from 1.0.0
}
```

**Step 2: Publish v1.0.1**
```cmd
set GH_TOKEN=ghp_your_github_token_here
npm run publish:github
```

**Step 3: Test in v1.0.0 App**

1. v1.0.0 app open karo (jo pehle install kiya tha)
2. Preferences → Advanced
3. Click "Check for Updates"
4. Expected:
   ```
   🔄 Checking for updates...
   ✅ Update available: v1.0.1
   📥 Download button visible
   ```

---

## 🔧 Troubleshooting

### Error: "GitHub token not found"

**Check karo:**
```cmd
echo %GH_TOKEN%
```

**Agar empty hai:**
```cmd
set GH_TOKEN=ghp_your_github_token_here
```

### Error: "Repository not found" or "403 Forbidden"

**Checklist:**
1. Repository public hai? (private nahi honi chahiye)
2. Token me `repo` scope hai?
3. Token expired to nahi?

**Verify Repository:**
```
https://github.com/dev-am-tussle/NexusAI-desk-releases
```

### Error: "Upload failed"

**Causes:**
- Internet connection slow/unstable
- GitHub servers busy (rare)
- File too large (>2 GB limit)

**Solution:**
- Wait 5 minutes
- Try again: `npm run publish:github`
- Check GitHub status: https://www.githubstatus.com/

### Build Fails with "Cannot find frontend/dist"

**Agar frontend build nahi hua:**
```cmd
cd nexus-frontend
npm run build
cd ../nexus-electron
npm run publish:github
```

---

## 📊 What Happens After Publishing

### Automatic Process:

1. **Installed users** (v1.0.0) ko notification milegi:
   - After 6 hours (automatic check)
   - Or manual check via "Check for Updates" button

2. **Update notification** dikhayi degi:
   ```
   Update Available: v1.0.1
   Release Notes: [Your release notes]
   [Download] [Remind Later]
   ```

3. **Download** (if auto-download enabled):
   - Background me download hoga
   - Progress bar dikhayi degi
   - "Update ready to install" notification

4. **Install**:
   - User clicks "Install and Restart"
   - Or app close karne par auto-install (if enabled)
   - App restart hoga with v1.0.1

---

## 📝 Release Notes (Optional but Recommended)

### Edit Release on GitHub:

1. Go to: https://github.com/dev-am-tussle/NexusAI-desk-releases/releases
2. Click "Edit" on v1.0.0 release
3. Add description:

```markdown
## 🎉 NexusAI Desktop v1.0.0

First stable release of NexusAI Desktop Application!

### ✨ Features

- 🤖 AI-powered chat interface
- 📊 Dashboard with analytics
- 🔐 Secure offline mode
- 🌙 Dark mode support
- 🔄 Auto-update system
- 💾 Local data storage

### 📥 Installation

Download `NexusApp-Setup-1.0.0.exe` and run the installer.

### 🔄 Auto-Updates

Future updates will be delivered automatically!

### 🐛 Known Issues

None reported yet.

### 📞 Support

For issues or questions, please contact support.
```

---

## 🎯 Quick Command Reference

**Full publish command (all-in-one):**
```cmd
cd c:\Users\AshutoshMaurya\DEV-SPC\NexusAI_Personal\nexus-electron
set GH_TOKEN=ghp_your_github_token_here
npm run publish:github
```

**Verify after publish:**
```
https://github.com/dev-am-tussle/NexusAI-desk-releases/releases
```

**Test installed app:**
```
Preferences → Advanced → Updates → Version should show "1.0.0"
```

---

## ✅ Success Checklist

After completing these steps:

- ✅ v1.0.0 release visible on GitHub
- ✅ 3 files uploaded (exe, blockmap, yml)
- ✅ latest.yml shows version 1.0.0
- ✅ .exe downloads successfully
- ✅ Installer runs without errors
- ✅ App launches and shows version 1.0.0
- ✅ "Check for Updates" button works (in packaged app)
- ✅ Shows "You're up to date"

---

## 🚀 Next Steps

1. **Future Updates:** Change version in package.json → Run `npm run publish:github`
2. **Monitor:** Check logs at `C:\Users\AshutoshMaurya\AppData\Roaming\NexusApp\logs\main.log`
3. **Analytics:** Track how many users update successfully
4. **Feedback:** Gather user feedback for v1.0.1

---

**Ready to publish?** Run the commands from Step 1! 🚀

**Last Updated:** 2025-12-09  
**Version:** 1.0.0
