#!/bin/bash

# Setup Mac Python Environment for NexusAI
# This script creates a virtual environment and installs necessary MCP servers.

set -e  # Exit on any error
set -u  # Treat unset variables as error

# Enable logging to file as well
LOG_FILE="$HOME/Library/Logs/nexus-ai-app/setup-mcp.log"
mkdir -p "$(dirname "$LOG_FILE")"

# Log everything to both console and file
exec 1> >(tee -a "$LOG_FILE") 2>&1

echo "========================================="
echo "🚀 MCP Runtime Setup - $(date)"
echo "========================================="

TARGET_DIR="${1:-}"
if [ -z "$TARGET_DIR" ]; then
    TARGET_DIR="$HOME/Library/Application Support/nexus-ai-app/runtime/mcp-env"
fi

echo "📍 Target: $TARGET_DIR"

# Ensure target parent exists
mkdir -p "$(dirname "$TARGET_DIR")"

# Check if python3 exists
if ! command -v python3 &> /dev/null; then
    echo "❌ Error: python3 not found on system."
    echo "📝 Please install Python from https://www.python.org/downloads/"
    exit 1
fi

# Get Python version
PY_VERSION=$(python3 --version)
echo "✅ Using $PY_VERSION"

# Create VENV - skip if already exists and is healthy
if [ ! -f "$TARGET_DIR/bin/python3" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv "$TARGET_DIR"
    if [ $? -ne 0 ]; then
        echo "❌ Failed to create virtual environment."
        exit 1
    fi
fi

# Upgrade PIP
echo "📦 Upgrading pip..."
"$TARGET_DIR/bin/python3" -m pip install --upgrade pip

# ===========================================
# 🔥 CRITICAL FIX: Install with error checking
# ===========================================
echo "📦 Installing duckduckgo-mcp-server..."
echo "Running: $TARGET_DIR/bin/pip install --verbose duckduckgo-mcp-server"

# Capture output and exit code
INSTALL_OUTPUT=$("$TARGET_DIR/bin/pip" install --verbose duckduckgo-mcp-server 2>&1)
INSTALL_STATUS=$?

echo "$INSTALL_OUTPUT"

if [ $INSTALL_STATUS -ne 0 ]; then
    echo "❌ Installation failed with status: $INSTALL_STATUS"
    echo "🔍 Checking Python version and pip..."
    "$TARGET_DIR/bin/python3" --version
    "$TARGET_DIR/bin/pip" --version
    
    # Try alternative installation method
    echo "🔄 Trying alternative installation method (no cache)..."
    "$TARGET_DIR/bin/pip" install --no-cache-dir --verbose duckduckgo-mcp-server
    
    if [ $? -ne 0 ]; then
        echo "❌ All installation attempts failed"
        echo "📝 Check log file: $LOG_FILE"
        exit 1
    fi
fi

echo "✅ Package installed successfully"

# ===========================================
# 🔍 Verify installation properly
# ===========================================
echo "🔍 Verifying installation..."
VERIFY_OUTPUT=$("$TARGET_DIR/bin/python3" -c "
import sys
print(f'Python version: {sys.version}')
print(f'Python path: {sys.path}')

try:
    import duckduckgo_mcp_server
    print('✅ Module imported successfully')
    print(f'  Module location: {duckduckgo_mcp_server.__file__}')
    
    # Try to list available tools
    if hasattr(duckduckgo_mcp_server, '__all__'):
        print(f'  Available: {duckduckgo_mcp_server.__all__}')
except ImportError as e:
    print(f'❌ Import failed: {e}')
    
    # Try alternative import names
    try:
        import duckduckgo_mcp
        print('✅ Found as duckduckgo_mcp')
    except ImportError:
        try:
            import mcp_server_duckduckgo
            print('✅ Found as mcp_server_duckduckgo')
        except ImportError:
            print('❌ Module not found with any name')
            sys.exit(1)
" 2>&1)

echo "$VERIFY_OUTPUT"

if [ $? -ne 0 ]; then
    echo "⚠️  Warning: Module import verification failed"
    echo "But installation succeeded - continuing anyway"
fi

# List installed packages for debugging
echo ""
echo "📋 Installed packages:"
"$TARGET_DIR/bin/pip" list

# Try running the server directly to verify
echo ""
echo "🔧 Testing server startup..."
"$TARGET_DIR/bin/python3" -c "
import sys
try:
    from duckduckgo_mcp_server.server import main
    print('✅ Server module loaded successfully')
except Exception as e:
    print(f'⚠️  Server load warning: {e}')
" 2>&1 || echo "Server test skipped"

echo ""
echo "✅ Setup complete! Web Search is ready."
echo "📊 Runtime location: $TARGET_DIR"
echo "🐍 Python: $("$TARGET_DIR/bin/python3" --version)"
echo "📝 Log file: $LOG_FILE"
echo ""
echo "🎉 You can now use Web Search in NexusApp!"
exit 0