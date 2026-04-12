/**
 * MCP Lifecycle Manager
 * Automatically spawns/manages duckduckgo-mcp-server subprocess in production
 *
 * DEV MODE:
 *   - User manually runs: duckduckgo-mcp-server
 *   - This manager is bypassed (hasPortFlag = false)
 *
 * PROD MODE:
 *   - App auto-spawns Python subprocess
 *   - Subprocess killed on app exit
 *   - Same Python code = identical behavior
 */

import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import { app } from 'electron';
import { ENV_CONFIG } from '../config/environment';
import { mcpRuntimeManager } from './MCPRuntimeManager';
import log from 'electron-log';

export class MCPLifecycleManager {
  private mcpProcess: ChildProcess | null = null;
  private mcpPort = 3333;
  private mcpUrl = `http://localhost:${this.mcpPort}`;
  private maxRetries = 5;
  private isManuallyDisabled = false;
  private isDev = ENV_CONFIG.IS_DEV;

  constructor() {
    log.info(`[MCP] ✅ MCPLifecycleManager initialized (Mode: ${this.isDev ? 'DEV' : 'PROD'})`);
  }

  /**
   * Get MCP server executable path and arguments
   * Returns [executablePath, args]
   * Priority: User-installed runtime > Dev runtime > Bundled runtime
   */
  private getMcpCommand(): [string, string[]] {
    const candidates: string[] = [];
    const isWindows = process.platform === 'win32';

    // ============================================================================
    // PRIORITY 1: User-installed runtime (from MCPRuntimeManager)
    // ============================================================================
    // This is the HIGHEST priority - if user installed runtime, always use it
    const userRuntimeRoot = path.join(app.getPath('userData'), 'runtime', 'mcp-env');
    
    if (isWindows) {
      candidates.push(path.join(userRuntimeRoot, 'Scripts', 'python.exe'));
    } else {
      candidates.push(path.join(userRuntimeRoot, 'bin', 'python3'));
      candidates.push(path.join(userRuntimeRoot, 'bin', 'python'));
    }

    log.info(`[MCP] User runtime candidates: ${candidates.join(', ')}`);

    // ============================================================================
    // PRIORITY 2: Dev runtime (lower priority)
    // ============================================================================
    if (this.isDev) {
      const devRoots = [
        path.resolve(process.cwd(), '..', 'mcp-env'),
        path.resolve(process.cwd(), 'mcp-env'),
      ];

      for (const root of devRoots) {
        if (isWindows) {
          candidates.push(path.join(root, 'python.exe'));
          candidates.push(path.join(root, 'Scripts', 'python.exe'));
        } else {
          candidates.push(path.join(root, 'bin', 'python3'));
          candidates.push(path.join(root, 'bin', 'python'));
        }
      }
    }

    // ============================================================================
    // PRIORITY 3: Bundled runtime (fallback)
    // ============================================================================
    const bundledRoot = path.join(process.resourcesPath, 'python-runtime');
    candidates.push(
      isWindows
        ? path.join(bundledRoot, 'python.exe')
        : path.join(bundledRoot, 'bin', 'python3'),
      isWindows
        ? path.join(bundledRoot, 'python.exe')
        : path.join(bundledRoot, 'bin', 'python')
    );

    const unpackedRoot = path.join(process.resourcesPath, 'app.asar.unpacked', 'python-runtime');
    candidates.push(
      isWindows
        ? path.join(unpackedRoot, 'python.exe')
        : path.join(unpackedRoot, 'bin', 'python3'),
      isWindows
        ? path.join(unpackedRoot, 'python.exe')
        : path.join(unpackedRoot, 'bin', 'python')
    );

    // ============================================================================
    // Resolve first existing candidate
    // ============================================================================
    const resolved = candidates.find((candidate) => {
      const exists = fs.existsSync(candidate);
      if (exists) {
        log.info(`[MCP] ✅ Found Python at: ${candidate}`);
      }
      return exists;
    });

    if (resolved) {
      log.info(`[MCP] ✅ Resolved Python runtime: ${resolved}`);
      return [resolved, ['-m', 'duckduckgo_mcp_server.server']];
    }

    // ============================================================================
    // All candidates failed - log detailed failure info
    // ============================================================================
    log.error('[MCP] ❌ Python runtime not found. Checked:', {
      userRuntime: userRuntimeRoot,
      isDev: this.isDev,
      resourcesPath: process.resourcesPath,
      allCandidates: candidates
    });

    // Return first candidate anyway (will fail on spawn, but provides better error)
    return [candidates[0], ['-m', 'duckduckgo_mcp_server.server']];
  }

  /**
   * Start MCP server subprocess
   */
  async start(): Promise<boolean> {
    log.info('[MCP] 🚀 start() called');
    if (this.isManuallyDisabled) {
      log.warn('[MCP] ⚠️ MCP disabled by user');
      return false;
    }

    if (this.mcpProcess) {
      log.info('[MCP] ℹ️ MCP server already running');
      return await this.isHealthy();
    }

    // ============================================================================
    // RUNTIME INSTALLATION CHECK
    // ============================================================================
    // Ensure MCP runtime is installed before trying to start server
    if (!mcpRuntimeManager.isRuntimeInstalled()) {
      log.warn('[MCP] ⚠️ MCP runtime not installed. Attempting installation...');
      
      const installed = await mcpRuntimeManager.ensureRuntime();
      
      if (!installed) {
        log.error('[MCP] ❌ Failed to install/ensure MCP runtime');
        return false;
      }
      
      log.info('[MCP] ✅ MCP runtime installed successfully');
    } else {
      log.info('[MCP] ✅ MCP runtime already present');
    }

    // Check if server already running
    if (await this.isHealthy()) {
      log.info('[MCP] ✅ MCP server already running (healthy)');
      return true;
    }

    try {
      const [mcpExePath, mcpArgs] = this.getMcpCommand();

      // ========================================================================
      // VALIDATION: Ensure Python executable exists before spawning
      // ========================================================================
      if (!fs.existsSync(mcpExePath)) {
        log.error(`[MCP] ❌ Python executable NOT FOUND: ${mcpExePath}`);
        log.error(`[MCP] User runtime base: ${path.join(app.getPath('userData'), 'runtime')}`);
        
        // List what EXISTS in the runtime directory for debugging
        const runtimeDir = path.join(app.getPath('userData'), 'runtime');
        if (fs.existsSync(runtimeDir)) {
          try {
            const contents = fs.readdirSync(runtimeDir);
            log.error(`[MCP] Runtime directory contents: ${contents.join(', ')}`);
          } catch (e) {
            log.error(`[MCP] Could not read runtime directory`);
          }
        } else {
          log.error(`[MCP] Runtime directory does not exist: ${runtimeDir}`);
        }
        
        return false;
      }

      log.info(`[MCP] ✅ Python executable verified: ${mcpExePath}`);
      log.info(`[MCP] 🚀 Spawning MCP server: ${mcpExePath} ${mcpArgs.join(' ')}`);

      this.mcpProcess = spawn(mcpExePath, mcpArgs, {
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: false,
        shell: false,
        cwd: path.dirname(mcpExePath),
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1'
        }
      });

      // Log subprocess output
      this.mcpProcess.stdout?.on('data', (data) => {
        log.info(`[MCP STDOUT] ${data.toString().trim()}`);
      });

      this.mcpProcess.stderr?.on('data', (data) => {
        log.warn(`[MCP STDERR] ${data.toString().trim()}`);
      });

      this.mcpProcess.on('error', (error) => {
        log.error(`[MCP] ❌ Subprocess error: ${error.message}`);
        this.mcpProcess = null;
      });

      this.mcpProcess.on('exit', (code) => {
        log.info(`[MCP] 🛑 Subprocess exited with code: ${code}`);
        this.mcpProcess = null;
      });

      // ✅ CRITICAL: Pass subprocess to MCPService for JSON-RPC communication
      const { mcpService } = await import('./MCPService');
      await mcpService.setMCPProcess(this.mcpProcess);
      log.info('[MCP] ✅ MCPService connected to subprocess');

      return true;
    } catch (error) {
      log.error(`[MCP] ❌ Failed to spawn MCP server: ${error instanceof Error ? error.message : error}`);
      this.mcpProcess = null;
      return false;
    }
  }

  /**
   * Search via DuckDuckGo MCP
   */
  async search(query: string): Promise<any> {
    if (this.isManuallyDisabled) {
      throw new Error('Web search is disabled in settings');
    }

    if (!this.mcpProcess) {
      log.info(`[MCP] 🚀 Starting MCP for search: "${query}"`);
      const started = await this.start();
      if (!started) {
        throw new Error('Failed to start MCP web search service');
      }
    }

    const { mcpService } = await import('./MCPService');
    return await mcpService.search({
      query,
      maxResults: 5
    });
  }

  /**
   * Check if MCP process is running (not for HTTP health check)
   */
  async isHealthy(): Promise<boolean> {
    // For subprocess-based MCP, just check if process exists and hasn't exited
    if (!this.mcpProcess) {
      return false;
    }
    // Process.exitCode will be null if process is still running
    return this.mcpProcess.exitCode === null && this.mcpProcess.killed === false;
  }

  /**
   * Stop MCP server (kill subprocess)
   * Called: On app exit
   */
  async stop(): Promise<void> {
    if (!this.mcpProcess) {
      log.info('[MCP] ℹ️ MCP server not running');
      return;
    }

    try {
      log.info('🛑 Stopping MCP server subprocess...');

      // Kill process
      this.mcpProcess.kill();

      await new Promise((resolve) => setTimeout(resolve, 500));

      this.mcpProcess = null;
      log.info('✅ MCP server stopped');
    } catch (error) {
      log.error(
        '⚠️ Error stopping MCP:',
        error instanceof Error ? error.message : error
      );
      this.mcpProcess = null;
    }
  }

  /**
   * User disables web search
   */
  setDisabled(disabled: boolean): void {
    this.isManuallyDisabled = disabled;
    if (disabled && this.mcpProcess) {
      this.stop();
    }
  }

  isDisabled(): boolean {
    return this.isManuallyDisabled;
  }

  /**
   * Restart MCP server
   */
  async restart(): Promise<boolean> {
    await this.stop();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return await this.start();
  }
}

export const mcpLifecycleManager = new MCPLifecycleManager();
