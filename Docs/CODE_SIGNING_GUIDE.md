# 🔐 Code Signing Guide for Electron - Azure Trusted Signing

## 📋 Quick Overview

**Code Signing with Azure Trusted Signing** = Microsoft's modern cloud-based code signing solution

**Without it:** ❌ "Unknown Publisher" warning + SmartScreen alerts → Users abandon download (30% loss)
**With it:** ✅ "Verified publisher: 360 SAAS Pyt Ltd" + No SmartScreen warnings → Users download confidently

**Why Azure Trusted Signing?**
- ✅ Cheapest option for Windows code signing
- ✅ Cloud-based (no hardware USB required)
- ✅ Works in CI/CD (GitHub Actions, etc)
- ✅ Gets rid of SmartScreen warnings faster
- ✅ Modern alternative to expensive EV certificates

---

## 💰 COSTS & TIMELINE

| Item | Cost | Timeline |
|------|------|----------|
| Azure Trusted Signing | ~$100-150/month (pay-as-you-go) | Monthly billing |
| Setup & Testing | Free | 1-2 weeks |
| GitHub Actions | Free | Automatic |
| No renewal needed | Continuous service | Month-to-month |

**Note:** Requires 3+ years verifiable business history OR US/Canada-based individual developer
**ROI:** Removes SmartScreen warnings + 20-30% more downloads (pays for itself quickly)

---

## 🚀 5-PHASE IMPLEMENTATION (Azure Trusted Signing)

### Phase 1: Eligibility Check & Setup (Day 0-1)
**Requirements:**
- Organization with 3+ years verifiable business history, OR
- Individual developer in US/Canada

**Tasks:**
1. Verify business eligibility with Microsoft
2. Setup Azure account (free tier okay for setup)
3. Navigate to Azure Trusted Signing (available in Azure portal)

### Phase 2: Create Signing Certificate Profile (Days 2-3)
1. Login to Azure portal
2. Go to: Azure Trusted Signing
3. Create new certificate profile:
   - Profile name: "NexusApp-2026"
   - Organization details: 360 SAAS Pyt Ltd
   - Generate signing credentials (Azure provides)
4. Note down:
   - Tenant ID
   - Account ID
   - Certificate profile name
   - Client ID / Secret (for authentication)

### Phase 3: Configure GitHub Actions (Days 4-5)
1. Add GitHub secrets:
   - `AZURE_CLIENT_ID`: From Azure
   - `AZURE_CLIENT_SECRET`: From Azure
   - `AZURE_TENANT_ID`: From Azure
   - `AZURE_ACCOUNT_NAME`: Azure account name
   - `AZURE_CERT_PROFILE_NAME`: Certificate profile name

2. Configure GitHub Actions workflow (✅ already created)
   - Calls Azure Trusted Signing API
   - Signs executable remotely
   - No certificate stored locally

### Phase 4: Local Build Testing (Days 6-7)
1. Install Azure CLI:
   ```bash
   # Download from: https://learn.microsoft.com/en-us/cli/azure/install-azure-cli
   ```

2. Test signing locally:
   ```bash
   # Login to Azure
   az login

   # Sign executable with Azure Trusted Signing
   az codesigning sign --account-name "<account-name>" \
     --certificate-profile-name "<profile-name>" \
     --files-to-sign "build/resources/NexusApp.exe" \
     --timestamp-server "http://timestamp.digicert.com"
   ```

3. Verify signature:
   ```powershell
   Get-AuthenticodeSignature "build/resources/NexusApp.exe" | Format-List
   # Should show: Status = Valid
   ```

### Phase 5: First Release (Days 8-14)
```bash
git tag v1.0.0
git push origin v1.0.0
# GitHub Actions automatically signs using Azure & releases!
```

---

## 🔧 TECHNICAL DETAILS (Azure Trusted Signing)

### What Gets Signed?
- `NexusApp.exe` (main executable)
- `NexusApp-Setup-1.0.0.exe` (installer)

### How Azure Trusted Signing Works?
1. Credential request sent to Azure
2. Azure verifies authentication (tenant + client)
3. Azure signs with Trusted Signing key (in Azure data center)
4. Signed executable returned to your process
5. Windows verifies signature
6. If valid → "Verified publisher" + No SmartScreen warnings ✅

### Why Cloud-Based Signing?
**Traditional EV Certificates (Old Way):**
- ❌ Requires USB hardware key (FIPS 140-2 compliant)
- ❌ Can't use with CI/CD easily
- ❌ Expensive: $500-800/year
- ❌ Can't share among team members

**Azure Trusted Signing (New Way):**
- ✅ Cloud-based (no hardware needed)
- ✅ Works perfectly with CI/CD (GitHub Actions, etc)
- ✅ Cheap: ~$100-150/month
- ✅ Team can use via Azure credentials
- ✅ Modern Microsoft-recommended approach

### Certificate Chain (Trust Path with Azure)
```
Windows Trusted Store
    ↓
Microsoft Root Certificate
    ↓
Azure Trusted Signing Root
    ↓
Your Organization's Signing Key (in Azure)
    ↓
Your Signed App ✅
```

### Timestamp Authority
Ensures signature stays valid even after certificate expires:
- Azure Trusted Signing includes built-in timestamp service
- Signature valid permanently (with proof of signing date)
- No separate timestamp server configuration needed

---

## 📁 FILES TO UPDATE

### `nexus-electron/electron-builder.yml` (NEEDS UPDATE)

**Current (with DigiCert):**
```yaml
win:
  certificateFile: C:\Certs\certificate.pfx
  certificatePassword: ${CERT_PASSWORD}
```

**New (with Azure Trusted Signing):**
```yaml
win:
  certificateFile: null  # Not used with Azure
  signingHashAlgorithms:
    - sha256
  # Azure signing handled in GitHub Actions
```

### `.github/workflows/build-and-release.yml` (NEEDS UPDATE)

**Current step:**
```yaml
- name: Sign with DigiCert
  run: # signtool.exe command with local certificate
```

**New step:**
```yaml
- name: Sign with Azure Trusted Signing
  env:
    AZURE_CLIENT_ID: ${{ secrets.AZURE_CLIENT_ID }}
    AZURE_CLIENT_SECRET: ${{ secrets.AZURE_CLIENT_SECRET }}
    AZURE_TENANT_ID: ${{ secrets.AZURE_TENANT_ID }}
    AZURE_ACCOUNT_NAME: ${{ secrets.AZURE_ACCOUNT_NAME }}
    AZURE_CERT_PROFILE_NAME: ${{ secrets.AZURE_CERT_PROFILE_NAME }}
  run: |
    # Install Azure CLI
    choco install azure-cli -y
    
    # Login to Azure
    az login --service-principal -u $AZURE_CLIENT_ID -p $AZURE_CLIENT_SECRET --tenant $AZURE_TENANT_ID
    
    # Sign executable
    az codesigning sign --account-name "$AZURE_ACCOUNT_NAME" \
      --certificate-profile-name "$AZURE_CERT_PROFILE_NAME" \
      --files-to-sign "nexus-electron/build/resources/NexusApp.exe" \
      --timestamp-server "http://timestamp.digicert.com"
```

---

## 🐛 COMMON ISSUES & SOLUTIONS (Azure Trusted Signing)

| Problem | Solution |
|---------|----------|
| "Azure authentication failed" | Verify credentials: AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID |
| "Certificate profile not found" | Check AZURE_CERT_PROFILE_NAME matches exactly in Azure portal |
| "Signing failed in GitHub Actions" | Ensure Azure CLI installed in runner: `choco install azure-cli -y` |
| "Unknown Publisher" still shows | Sometimes takes 24-48 hours for Azure reputation |
| "File not found" | Verify build succeeded before signing step |
| GitHub Actions timeout | Azure signing can take 30-60 seconds, increase timeout |
| "No eligible certificate profiles" | Verify your Azure Trusted Signing account is active |

---

## ⚠️ SECURITY NOTES (Azure Trusted Signing)

**Advantages over Local Certificates:**
- ✅ Private key NEVER leaves Azure (more secure)
- ✅ Only Azure data center has signing capability
- ✅ GitHub Actions never sees the actual key
- ✅ Credentials are temporary/scoped certificates
- ✅ Full audit trail in Azure (who signed what when)

**GitHub Secrets to Protect:**
- ✅ AZURE_CLIENT_ID
- ✅ AZURE_CLIENT_SECRET (treat like password!)
- ✅ AZURE_TENANT_ID
- ✅ AZURE_ACCOUNT_NAME
- ✅ AZURE_CERT_PROFILE_NAME

**Don't Do:**
- ❌ Expose AZURE_CLIENT_SECRET in logs
- ❌ Commit secrets to git
- ❌ Share secrets with unauthorized people
- ❌ Use client secret for anything else

---

## ✅ SUCCESS CHECKLIST (Azure Trusted Signing)

- [ ] Azure account created
- [ ] Verified eligible for Azure Trusted Signing
- [ ] Azure Trusted Signing enabled in Azure portal
- [ ] Certificate profile created in Azure
- [ ] Credentials generated: Client ID, Secret, Tenant ID
- [ ] GitHub secrets added: All 5 Azure secrets
- [ ] Azure CLI installed locally for testing
- [ ] Local signing test successful
- [ ] GitHub Actions workflow updated for Azure
- [ ] First release tagged and pushed
- [ ] GitHub Actions workflow completed successfully
- [ ] Signed executable verified with Azure signature
- [ ] Test installation shows "Verified publisher" ✅

---

## 🎯 QUICK COMMANDS (Azure Trusted Signing)

### Setup Azure CLI
```bash
# Windows: Install via Chocolatey
choco install azure-cli -y

# Or download from: https://learn.microsoft.com/en-us/cli/azure/install-azure-cli
```

### Login to Azure (Local Testing)
```bash
az login --service-principal \
  -u YOUR_CLIENT_ID \
  -p YOUR_CLIENT_SECRET \
  --tenant YOUR_TENANT_ID
```

### Test Sign Executable Locally
```bash
az codesigning sign \
  --account-name "your-account-name" \
  --certificate-profile-name "your-profile-name" \
  --files-to-sign "path/to/app.exe" \
  --timestamp-server "http://timestamp.digicert.com"
```

### Verify Signature
```powershell
Get-AuthenticodeSignature "path/to/app.exe" | Format-List
```

### Create Automated Release
```bash
git tag v1.0.0
git push origin v1.0.0
# GitHub Actions automatically signs using Azure & releases!
```

---

## 📊 AZURE TRUSTED SIGNING vs TRADITIONAL CERTIFICATES

| Aspect | Azure Trusted Signing | DigiCert EV Certificate |
|--------|----------------------|------------------------|
| **Cost** | ~$100-150/month | $500-800/year |
| **Storage** | Cloud (Azure) | Hardware USB key (FIPS 140-2) |
| **CI/CD Integration** | ✅ Perfect | ❌ Difficult (hardware required) |
| **Setup Time** | 2-3 days | 1-2 weeks |
| **Key Protection** | ✅ Azure data center | ✅ Hardware, but you hold it |
| **Team Access** | ✅ Multiple team members via Azure | ❌ Only USB key holder |
| **Reputation** | Modern (Microsoft endorsed) | Traditional (industry standard) |
| **SmartScreen Bypass** | ✅ Yes | ✅ Yes (after reputation) |

---

## 📞 REFERENCES & SUPPORT

**Windows Code Signing:**
- https://learn.microsoft.com/en-us/windows/win32/seccrypto/authenticode

**Azure Trusted Signing Docs:**
- https://learn.microsoft.com/en-us/azure/trusted-signing/

**Electron Forge Code Signing:**
- https://www.electronforge.io/config/makers/windows

**Electron Builder:**
- https://www.electron.build/code-signing

**Azure CLI Documentation:**
- https://learn.microsoft.com/en-us/cli/azure/

---

## 🎬 NEXT STEPS

1. **Check eligibility** with Microsoft (3+ years business or US/Canada individual)
2. **Setup Azure account** if you don't have one
3. **Create Azure Trusted Signing certificate profile**
4. **Add GitHub secrets** (5 total from Azure)
5. **Update electron-builder.yml** to remove local certificate config
6. **Update GitHub Actions workflow** to use Azure signing
7. **Test locally** with Azure CLI
8. **Release** first signed version via v1.0.0 tag

---

**Status:** ✅ Updated for Azure Trusted Signing
**Timeline:** 1-2 weeks from Azure setup to signed releases
**Maintenance:** Continuous (no annual renewal needed)
**Result:** Professional, trusted, cloud-signed application distribution
