const { notarize } = require('@electron/notarize');
const codesignEnv = require('./codesignEnv');

exports.default = async function notarizing(context) {
    const { electronPlatformName, appOutDir } = context;

    // Only notarize on macOS
    if (electronPlatformName !== 'darwin') return;

    const appName = context.packager.appInfo.productFilename;

    // Load credentials from codesignEnv.js directly (must be in .gitignore)
    const APPLEID = codesignEnv.APPLEID;
    const APPLEIDPASS = codesignEnv.APPLEIDPASS;
    const APPLE_TEAM_ID = codesignEnv.APPLE_TEAM_ID;
    const BUNDLE_ID = codesignEnv.BUNDLE_ID;

    // Check for required credentials
    if (!APPLEID || !APPLEIDPASS) {
        console.warn("⚠️  Skipping Mac notarization: APPLEID or APPLEIDPASS not set in codesignEnv.js");
        return;
    }

    console.log("🔐 Notarizing macOS app (this may take 5-15 minutes)...");
    console.log(`   Bundle ID: ${BUNDLE_ID}`);
    console.log(`   Team ID: ${APPLE_TEAM_ID}`);
    console.log(`   Apple ID: ${APPLEID}`);

    try {
        await notarize({
            appBundleId: BUNDLE_ID,
            appPath: `${appOutDir}/${appName}.app`,
            appleId: APPLEID,
            appleIdPassword: APPLEIDPASS,
            teamId: APPLE_TEAM_ID,
            // Use default Apple timestamp server (automatically applied by Apple)
            signingOptions: {
                "deep": true,
                "force": true,
                "strict": true,
                "options": ["runtime"]
            }
        });
        console.log("✅ Notarization completed successfully!");
        console.log("✅ App is now ready for distribution!");
    } catch (error) {
        console.error("❌ Notarization failed:", error.message || error);
        throw error; // Fail the build on notarization error
    }
};
