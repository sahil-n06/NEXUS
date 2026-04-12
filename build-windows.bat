@echo off
REM Complete build script for Windows
REM This script builds the entire Nexus application for Windows distribution

setlocal enabledelayedexpansion

echo.
echo ========================================
echo Nexus - Windows Build Script
echo ========================================
echo.

REM Check if running as Administrator
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo Warning: Running without Administrator privileges
    echo Some features may not work properly
    echo.
)

REM Step 1: Build Frontend
echo [1/4] Building frontend assets...
cd nexus-frontend
if errorlevel 1 (
    echo Error: Could not navigate to frontend directory
    exit /b 1
)

call npm run build
if errorlevel 1 (
    echo Error: Frontend build failed
    exit /b 1
)

echo ✓ Frontend build completed

REM Step 2: Navigate to backend
echo.
echo [2/4] Preparing backend...
cd ..\nexus-electron
if errorlevel 1 (
    echo Error: Could not navigate to backend directory
    exit /b 1
)

REM Step 3: Compile TypeScript
echo [3/4] Compiling TypeScript...
call npm run compile
if errorlevel 1 (
    echo Error: TypeScript compilation failed
    exit /b 1
)

echo ✓ Backend compilation completed

echo.
echo Select Architecture to Build:
echo 1. Build for x64 (Standard 64-bit Windows) - RECOMMENDED
echo 2. Build for ARM64 (Snapdragon/Apple Silicon VM)
echo 3. Build Both (x64 and ARM64)
echo.
set /p arch_choice="Enter choice (1-3): "

if "%arch_choice%"=="1" (
    echo [4/4] Creating Windows x64 installer...
    call npm run build:win:x64
) else if "%arch_choice%"=="2" (
    echo [4/4] Creating Windows ARM64 installer...
    call npm run build:win:arm64
) else (
    echo [4/4] Creating Universal Windows installer...
    call npm run build:win:universal
)

if errorlevel 1 (
    echo Error: Electron build failed
    exit /b 1
)

echo.
echo ========================================
echo Build Completed Successfully!
echo ========================================
echo.
echo Installers created in: nexus-electron\build\
echo.
echo Files created:
echo - NexusApp-Setup-1.0.0.exe (Installer)
echo - NexusApp-1.0.0.exe (Portable)
echo.
echo Next steps:
echo 1. Test the installers on a clean Windows machine
echo 2. Verify all features work correctly
echo 3. Upload to release platform
echo 4. Share download link with users
echo.
pause
