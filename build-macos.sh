#!/bin/bash

# Complete build script for macOS
# This script builds the entire Nexus application for macOS distribution

set -e  # Exit on error

echo ""
echo "========================================"
echo "Nexus - macOS Build Script"
echo "========================================"
echo ""

# Check if on macOS
if [[ "$OSTYPE" != "darwin"* ]]; then
    echo "Error: This script must be run on macOS"
    exit 1
fi

# Check for required tools
if ! command -v npm &> /dev/null; then
    echo "Error: npm is not installed"
    exit 1
fi

# Step 1: Build Frontend
echo "[1/4] Building frontend assets..."
cd nexus-frontend

npm run build
if [ $? -ne 0 ]; then
    echo "Error: Frontend build failed"
    exit 1
fi

echo "✓ Frontend build completed"

# Step 2: Navigate to backend
echo ""
echo "[2/4] Preparing backend..."
cd ../nexus-electron

# Step 3: Compile TypeScript
echo "[3/4] Compiling TypeScript..."
npm run compile
if [ $? -ne 0 ]; then
    echo "Error: TypeScript compilation failed"
    exit 1
fi

echo "✓ Backend compilation completed"

# Step 4: Build Electron Application
echo ""
echo "[4/4] Creating macOS installer..."
npm run build
if [ $? -ne 0 ]; then
    echo "Error: Electron build failed"
    exit 1
fi

echo ""
echo "========================================"
echo "Build Completed Successfully!"
echo "========================================"
echo ""
echo "Installers created in: nexus-electron/build/"
echo ""
echo "Files created:"
echo "- NexusApp-1.0.0-x64.dmg (Intel Mac)"
echo "- NexusApp-1.0.0-arm64.dmg (Apple Silicon)"
echo "- NexusApp-1.0.0-x64.zip (Intel Mac - Zip)"
echo "- NexusApp-1.0.0-arm64.zip (Apple Silicon - Zip)"
echo ""
echo "Next steps:"
echo "1. Test the DMG on both Intel and Apple Silicon Macs"
echo "2. Verify all features work correctly"
echo "3. Code sign and notarize (if distributing)"
echo "4. Upload to release platform"
echo "5. Share download link with users"
echo ""
