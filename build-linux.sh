#!/bin/bash

# Complete build script for Linux
# This script builds the entire Nexus application for Linux distribution

set -e  # Exit on error

echo ""
echo "========================================"
echo "Nexus - Linux Build Script"
echo "========================================"
echo ""

# Check for required tools
if ! command -v npm &> /dev/null; then
    echo "Error: npm is not installed"
    exit 1
fi

if ! command -v fakeroot &> /dev/null; then
    echo "Warning: fakeroot not found, installing..."
    if command -v apt-get &> /dev/null; then
        sudo apt-get install -y fakeroot
    elif command -v dnf &> /dev/null; then
        sudo dnf install -y fakeroot
    fi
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
echo "[4/4] Creating Linux packages..."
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
echo "- NexusApp-1.0.0.AppImage (Universal)"
echo "- nexus-app-1.0.0.deb (Debian/Ubuntu)"
echo ""
echo "Installation instructions:"
echo ""
echo "AppImage (Any Linux distro - Recommended):"
echo "  chmod +x NexusApp-1.0.0.AppImage"
echo "  ./NexusApp-1.0.0.AppImage"
echo ""
echo "Debian/Ubuntu:"
echo "  sudo dpkg -i nexus-app-1.0.0.deb"
echo ""
echo "Next steps:"
echo "1. Test each package format on the respective distro"
echo "2. Verify all features work correctly"
echo "3. Upload to release platform"
echo "4. Share download link with users"
echo ""
