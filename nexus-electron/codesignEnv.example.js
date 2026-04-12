/**
 * macOS Code Signing Credentials - TEMPLATE
 * 
 * Copy this file to codesignEnv.js and fill in your actual values
 * codesignEnv.js will NOT be committed (it's in .gitignore)
 * 
 * Usage:
 * 1. Copy this file: cp codesignEnv.example.js codesignEnv.js
 * 2. Edit codesignEnv.js with your actual Apple Developer credentials
 * 3. Run: npm run build:mac
 */

module.exports = {
  // Apple Developer ID Certificate (exact name from Keychain)
  // Find it with: security find-identity -v -p codesigning
  CERTIFICATE_NAME: "Developer ID Application: Your Name / Company (TEAM_ID)",
  CERTIFICATE_HASH: "YOUR_CERT_HASH_HERE",
  
  // Apple Team ID (10 alphanumeric characters)
  // Get from: https://developer.apple.com/account/
  APPLE_TEAM_ID: "XXXXXXXXXX",
  
  // Apple ID (email associated with developer account)
  APPLEID: "your-email@example.com",
  
  // Apple ID App-Specific Password (for 2FA accounts)
  // Generate from: https://appleid.apple.com/account/manage
  // Required even without 2FA for notarization
  APPLEIDPASS: "xxxx-xxxx-xxxx-xxxx",
  
  // Bundle ID (must match your app)
  BUNDLE_ID: "com.nexusai.desktop",
};

/**
 * Configuration:
 * 
 * 1. CERTIFICATE_NAME:
 *    - Open Keychain Access
 *    - Search for "Developer ID Application"
 *    - Copy the exact name including the team ID in parentheses
 *    - Must be a Developer ID Application certificate (not Developer ID Installer)
 * 
 * 2. APPLE_TEAM_ID:
 *    - Login to https://developer.apple.com/account/
 *    - Go to Membership
 *    - Copy the Team ID (e.g., M87N76SDDB)
 * 
 * 3. APPLEID:
 *    - Your Apple ID email address
 *    - Must be part of Apple Developer Program
 * 
 * 4. APPLEIDPASS:
 *    - Generate App-Specific Password at: https://appleid.apple.com/account/manage
 *    - Not your actual Apple ID password
 *    - Format: xxxx-xxxx-xxxx-xxxx (16 characters with hyphens)
 *    - Click "App-Specific Passwords"
 *    - Select "macOS" and "Electron Builder"
 *    - Apple will generate a unique password
 * 
 * Verification Commands:
 * 
 * # List all code signing identities
 * security find-identity -v -p codesigning
 * 
 * # Verify certificate expiration
 * security find-certificate -c "Developer ID Application" | grep not
 * 
 * # Test Keychain access
 * codesign -s "Developer ID Application: Your Company (TEAMID)" --deep /path/to/app.app
 */
