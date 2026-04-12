import { BrowserWindow, app } from 'electron';
import { ModelScanner } from '../ModelScanner';
import { SystemScanner, SystemInfo } from './SystemScanner';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';

export interface CompatibilityResult {
  canRun: boolean;
  score: 'optimal' | 'marginal' | 'unsupported';
  message: string;
  requiredRamGb: number;
  availableRamGb: number;
  warnings: string[];
}

export interface DownloadTask {
  id: string;
  modelName: string;
  url?: string;
  provider: 'ollama' | 'gguf';
  status: 'pending' | 'downloading' | 'verifying' | 'completed' | 'failed';
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  error?: string;
}

export class UnifiedDownloadManager {
  private static instance: UnifiedDownloadManager | null = null;
  private readonly scanner: SystemScanner;
  private readonly modelScanner: ModelScanner;
  private activeDownloads: Map<string, DownloadTask> = new Map();
  private abortControllers: Map<string, AbortController> = new Map();
  private ollamaProcesses: Map<string, any> = new Map();

  private constructor() {
    this.scanner = new SystemScanner();
    this.modelScanner = ModelScanner.getInstance();
  }

  static getInstance(): UnifiedDownloadManager {
    if (!UnifiedDownloadManager.instance) {
      UnifiedDownloadManager.instance = new UnifiedDownloadManager();
    }
    return UnifiedDownloadManager.instance;
  }

  /**
   * Check if a model is compatible with the system before downloading
   * @param modelSizeGb The size of the model in GB
   */
  async checkCompatibility(modelSizeGb: number): Promise<CompatibilityResult> {
    const sysInfo = await this.scanner.scan();
    const availableRamGb = sysInfo.totalRAM / (1024 ** 3);
    const freeRamGb = sysInfo.freeRAM / (1024 ** 3);
    
    // Rule of thumb: Model size + 1-2GB overhead for context/KV cache
    const requiredRamGb = modelSizeGb + 1.5;
    const warnings: string[] = [];

    let score: CompatibilityResult['score'] = 'optimal';
    let canRun = true;

    if (requiredRamGb > availableRamGb) {
      score = 'unsupported';
      canRun = false;
    } else if (requiredRamGb > freeRamGb) {
      score = 'marginal';
      warnings.push('High RAM usage detected. Consider closing other applications.');
    }

    if (sysInfo.freeDisk < (modelSizeGb * 1.2 * (1024 ** 3))) {
       warnings.push('Low disk space. Download might fail.');
    }

    return {
      canRun,
      score,
      requiredRamGb: Math.round(requiredRamGb * 10) / 10,
      availableRamGb: Math.round(availableRamGb * 10) / 10,
      message: canRun 
        ? (score === 'optimal' ? 'Full performance expected.' : 'Might be slow due to RAM pressure.')
        : 'Your system does not have enough RAM to run this model effectively.',
      warnings
    };
  }

  /**
   * Unified pull method that routes to Ollama or GGUF downloader
   */
  async pullModel(
    payload: { modelName: string; url?: string; provider?: 'ollama' | 'gguf' },
    window: BrowserWindow,
    channelId: string
  ): Promise<void> {
    const provider = payload.provider || (payload.url ? 'gguf' : 'ollama');

    if (provider === 'gguf') {
      if (!payload.url) throw new Error('URL is required for GGUF download');
      
      const controller = new AbortController();
      this.abortControllers.set(channelId, controller);
      
      try {
        await this.modelScanner.pullModel(payload as any, window, channelId, controller.signal);
      } finally {
        this.abortControllers.delete(channelId);
      }
    } else {
      // Import dynamically to avoid circular dependency
      const { runtimeManager } = await import('./RuntimeManager');
      return runtimeManager.pullModel(payload.modelName, window, channelId, this.ollamaProcesses);
    }
  }

  /**
   * Cancel an active download
   */
  async cancelDownload(channelId: string): Promise<void> {
    console.log(`[UnifiedDownloadManager] Cancelling download for channel: ${channelId}`);
    
    // GGUF cancellation
    const controller = this.abortControllers.get(channelId);
    if (controller) {
      controller.abort();
      this.abortControllers.delete(channelId);
    }

    // Ollama cancellation
    const process = this.ollamaProcesses.get(channelId);
    if (process) {
      if (process.platform === 'win32') {
        exec(`taskkill /pid ${process.pid} /T /F`);
      } else {
        process.kill();
      }
      this.ollamaProcesses.delete(channelId);
    }
  }

  /**
   * Import an existing GGUF file from disk
   */
  async importGguf(sourcePath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      if (!fs.existsSync(sourcePath)) throw new Error('Source file not found');
      if (!sourcePath.toLowerCase().endsWith('.gguf')) throw new Error('Invalid file format. Only .gguf supported.');

      const modelsDir = this.modelScanner.getModelsDir();
      this.modelScanner.ensureModelsDir();
      
      const fileName = path.basename(sourcePath);
      const destPath = path.join(modelsDir, fileName);

      // Copy instead of rename to avoid cross-device link errors, then delete source
      fs.copyFileSync(sourcePath, destPath);
      // Optional: fs.unlinkSync(sourcePath); // Usually better to let user delete it if they want

      return { success: true, path: destPath };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}

export const unifiedDownloadManager = UnifiedDownloadManager.getInstance();
