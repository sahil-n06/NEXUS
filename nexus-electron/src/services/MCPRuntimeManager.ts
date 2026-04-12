/**
 * MCPRuntimeManager
 * 
 * Manages the MCP (Model Context Protocol) runtime installation and lifecycle.
 * Responsible for:
 * - Detecting if runtime is already installed
 * - Installing runtime on first use
 * - Preventing reinstallation (idempotent)
 * - Tracking metadata for future upgrades
 * 
 * Runtime Location: ~/Library/Application Support/nexus-ai-app/runtime/mcp-env
 */

import { spawn, ChildProcess, execFileSync } from 'child_process';
import * as fs from 'fs';
import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'fs';
import * as path from 'path';
import { resolve } from 'path';
import { homedir } from 'os';
import { app } from 'electron';

interface MCPRuntimeMetadata {
  mcpInstalled: boolean;
  version: string;
  installedAt: string;
  pythonVersion?: string;
}

export class MCPRuntimeManager {
  private runtimeBaseDir: string;
  private runtimeDir: string;
  private metadataFile: string;
  private pythonBin: string;
  private pipBin: string;

  constructor() {
    // Use Electron's userData directory for consistency with MCPLifecycleManager
    // This resolves to: ~/Library/Application Support/{appName}/runtime/
    const userData = app.getPath('userData');
    this.runtimeBaseDir = resolve(userData, 'runtime');
    this.runtimeDir = resolve(this.runtimeBaseDir, 'mcp-env');
    this.metadataFile = resolve(this.runtimeBaseDir, 'metadata.json');
    this.pythonBin = resolve(this.runtimeDir, 'bin/python3');
    this.pipBin = resolve(this.runtimeDir, 'bin/pip');
    
    console.log(`[MCPRuntimeManager] Base dir: ${this.runtimeBaseDir}`);
    console.log(`[MCPRuntimeManager] Runtime dir: ${this.runtimeDir}`);
  }

  /**
   * Ensure MCP runtime exists and is ready
   * Returns true if runtime is operational
   * Returns false if installation failed
   */
  async ensureRuntime(): Promise<boolean> {
    console.log('🔍 Checking MCP runtime status...');

    try {
      // Check if already installed
      if (this.isRuntimeInstalled()) {
        console.log('✅ MCP runtime already installed');
        return true;
      }

      console.log('⚙️  MCP runtime not found. Installing...');
      await this.installRuntime();

      // Verify installation
      if (this.isRuntimeInstalled()) {
        console.log('✅ MCP runtime installed successfully');
        return true;
      } else {
        console.error('❌ Runtime installation verification failed');
        return false;
      }
    } catch (error) {
      console.error('❌ Error ensuring MCP runtime:', error);
      return false;
    }
  }

  /**
   * Check if runtime is already installed
   * Looks for: runtime/mcp-env/bin/python3
   */
  isRuntimeInstalled(): boolean {
    try {
      const pythonExists = existsSync(this.pythonBin);
      const pipExists = existsSync(this.pipBin);

      if (!pythonExists || !pipExists) {
        return false;
      }

      // Verify metadata exists
      const metadata = this.getMetadata();
      return metadata?.mcpInstalled === true;
    } catch (error) {
      console.error('Error checking runtime installation:', error);
      return false;
    }
  }

  /**
   * Install MCP runtime using setup script
   * Executes: bash setup-mac-python.sh [runtimeDir]
   * 
   * Script location priority:
   * 1. In resources (packaged app): /Contents/Resources/setup-mac-python.sh
   * 2. In source (dev): nexus-electron/setup-mac-python.sh
   */
  async installRuntime(): Promise<void> {
    return new Promise((promiseResolve, promiseReject) => {
      try {
        // ===========================================
        // ✅ FIXED PATH RESOLUTION
        // ===========================================
        let setupScript = '';

        // 1. Production path - Resources directory
        const resourcesSetupScript = path.join(process.resourcesPath, 'setup-mac-python.sh');
        
        // 2. Dev path - Project root
        const devSetupScript = path.join(__dirname, '../../setup-mac-python.sh');
        
        // 3. Alternative dev path - Current working directory
        const cwdSetupScript = path.join(process.cwd(), 'setup-mac-python.sh');

        console.log('[MCPRuntime] Checking paths:');
        console.log(`  - Resources: ${resourcesSetupScript} (exists: ${fs.existsSync(resourcesSetupScript)})`);
        console.log(`  - Dev: ${devSetupScript} (exists: ${fs.existsSync(devSetupScript)})`);
        console.log(`  - CWD: ${cwdSetupScript} (exists: ${fs.existsSync(cwdSetupScript)})`);

        if (fs.existsSync(resourcesSetupScript)) {
          setupScript = resourcesSetupScript;
          console.log(`📦 Using production setup script: ${setupScript}`);
        } else if (fs.existsSync(devSetupScript)) {
          setupScript = devSetupScript;
          console.log(`📦 Using dev setup script: ${setupScript}`);
        } else if (fs.existsSync(cwdSetupScript)) {
          setupScript = cwdSetupScript;
          console.log(`📦 Using CWD setup script: ${setupScript}`);
        } else {
          const error = `Setup script not found! Checked:\n  - ${resourcesSetupScript}\n  - ${devSetupScript}\n  - ${cwdSetupScript}`;
          console.error(`❌ ${error}`);
          promiseReject(new Error(error));
          return;
        }

        // Make sure script is executable
        try {
          fs.chmodSync(setupScript, 0o755); // rwxr-xr-x
        } catch (err) {
          console.warn('Could not chmod script:', err);
        }

        console.log(`🎯 Target runtime: ${this.runtimeDir}`);

        let stdoutLog = '';
        let stderrLog = '';

        const proc = spawn('bash', [setupScript, this.runtimeDir], {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, PATH: process.env.PATH }
        });

        // Capture output
        proc.stdout.on('data', (data: Buffer) => {
          const message = data.toString();
          stdoutLog += message;
          console.log('SETUP:', message.trim());
        });

        proc.stderr.on('data', (data: Buffer) => {
          const message = data.toString();
          stderrLog += message;
          console.error('SETUP_ERR:', message.trim());
        });

        proc.on('close', (code: number | null) => {
          if (code === 0) {
            console.log('✅ Setup script completed successfully');
            this.saveMetadata({
              mcpInstalled: true,
              version: '1.0',
              installedAt: new Date().toISOString(),
              pythonVersion: this.getPythonVersion()
            });
            promiseResolve();
          } else {
            console.error(`❌ Setup script exited with code: ${code}`);
            console.error('STDERR:', stderrLog);
            promiseReject(new Error(`Setup script failed with exit code ${code}`));
          }
        });

        proc.on('error', (err: Error) => {
          console.error('❌ Failed to spawn setup process:', err);
          promiseReject(err);
        });
      } catch (error) {
        console.error('❌ Error installing runtime:', error);
        promiseReject(error);
      }
    });
  }

  /**
   * Get Python version from installed runtime
   */
  private getPythonVersion(): string {
    try {
      const version = execFileSync(this.pythonBin, ['--version'], { encoding: 'utf-8' });
      return version.trim();
    } catch (error) {
      console.warn('Could not determine Python version:', error);
      return 'unknown';
    }
  }

  /**
   * Load metadata from metadata.json
   */
  private getMetadata(): MCPRuntimeMetadata | null {
    try {
      if (!existsSync(this.metadataFile)) {
        return null;
      }
      const content = readFileSync(this.metadataFile, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      console.warn('Error reading metadata:', error);
      return null;
    }
  }

  /**
   * Save metadata to track runtime state
   */
  private saveMetadata(metadata: MCPRuntimeMetadata): void {
    try {
      mkdirSync(this.runtimeBaseDir, { recursive: true });
      writeFileSync(this.metadataFile, JSON.stringify(metadata, null, 2));
      console.log('✅ Metadata saved');
    } catch (error) {
      console.error('Error saving metadata:', error);
    }
  }

  /**
   * Repair/reinstall runtime if corrupted
   * Use only if isRuntimeInstalled() returns false unexpectedly
   */
  async repairRuntime(): Promise<boolean> {
    console.log('🔧 Attempting to repair MCP runtime...');
    try {
      // Clear metadata to force reinstall
      if (existsSync(this.metadataFile)) {
        try {
          unlinkSync(this.metadataFile);
        } catch (e) {
          console.warn('Could not delete metadata file');
        }
      }

      // Reinstall
      await this.installRuntime();
      return this.isRuntimeInstalled();
    } catch (error) {
      console.error('❌ Runtime repair failed:', error);
      return false;
    }
  }

  /**
   * Validate runtime viability
   * Check if Python and pip are executable
   */
  async validateRuntime(): Promise<boolean> {
    try {
      // Test Python
      return new Promise((resolve) => {
        const proc = spawn(this.pythonBin, ['--version']);
        
        proc.on('close', (code: any) => {
          if (code === 0) {
            console.log('✅ Python validation passed');
            resolve(true);
          } else {
            console.error('Python validation failed with code:', code);
            resolve(false);
          }
        });

        proc.on('error', (error: any) => {
          console.error('Python validation error:', error);
          resolve(false);
        });
      });
    } catch (error) {
      console.error('Runtime validation error:', error);
      return false;
    }
  }

  /**
   * Get runtime paths for external processes
   */
  getRuntimePaths() {
    return {
      runtimeDir: this.runtimeDir,
      pythonBin: this.pythonBin,
      pipBin: this.pipBin,
      baseDir: this.runtimeBaseDir,
      metadataFile: this.metadataFile
    };
  }
}

// Export singleton instance
export const mcpRuntimeManager = new MCPRuntimeManager();
