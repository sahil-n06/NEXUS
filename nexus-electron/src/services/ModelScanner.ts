import fs from 'fs';
import path from 'path';
import { app, BrowserWindow } from 'electron';
import http from 'http';
import https from 'https';

function safeSend(window: BrowserWindow, channel: string, payload: any): void {
  try {
    if (!window || window.isDestroyed() || !window.webContents || window.webContents.isDestroyed()) return;
    window.webContents.send(channel, payload);
  } catch { /* window destroyed mid-stream */ }
}

export interface LocalGgufModel {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  path: string;
  details: {
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

interface PullModelPayload {
  modelName: string;
  url?: string;
}

export class ModelScanner {
  private static instance: ModelScanner | null = null;

  static getInstance(): ModelScanner {
    if (!ModelScanner.instance) {
      ModelScanner.instance = new ModelScanner();
    }
    return ModelScanner.instance;
  }

  getModelsDir(): string {
    return path.join(app.getPath('userData'), 'models');
  }

  ensureModelsDir(): void {
    const modelsDir = this.getModelsDir();
    if (!fs.existsSync(modelsDir)) {
      fs.mkdirSync(modelsDir, { recursive: true });
    }
  }

  scan(): LocalGgufModel[] {
    this.ensureModelsDir();
    const modelsDir = this.getModelsDir();

    const files = fs.readdirSync(modelsDir, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.gguf'))
      .map(entry => entry.name);

    return files.map(fileName => {
      const modelPath = path.join(modelsDir, fileName);
      const stat = fs.statSync(modelPath);

      return {
        name: fileName,
        modified_at: stat.mtime.toISOString(),
        size: stat.size,
        digest: '',
        path: modelPath,
        details: {
          format: 'gguf',
          family: this.inferFamily(fileName),
          families: [this.inferFamily(fileName)],
          parameter_size: this.inferParameterSize(fileName),
          quantization_level: this.inferQuantization(fileName)
        }
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  resolveModelPath(modelNameOrPath: string): string | null {
    if (!modelNameOrPath || modelNameOrPath.trim().length === 0) {
      return null;
    }

    if (path.isAbsolute(modelNameOrPath) && fs.existsSync(modelNameOrPath)) {
      return modelNameOrPath;
    }

    const normalizedInput = modelNameOrPath.toLowerCase();
    const models = this.scan();

    const exact = models.find(model => model.name.toLowerCase() === normalizedInput);
    if (exact) {
      return exact.path;
    }

    const withGguf = normalizedInput.endsWith('.gguf') ? normalizedInput : `${normalizedInput}.gguf`;
    const byExtension = models.find(model => model.name.toLowerCase() === withGguf);
    if (byExtension) {
      return byExtension.path;
    }

    const byBaseName = models.find(model => {
      const base = model.name.toLowerCase().replace(/\.gguf$/i, '');
      return base === normalizedInput;
    });

    return byBaseName?.path || null;
  }

  getModelInfo(modelName: string): LocalGgufModel {
    const modelPath = this.resolveModelPath(modelName);
    if (!modelPath) {
      throw new Error(`Model not found: ${modelName}`);
    }

    const stat = fs.statSync(modelPath);
    const fileName = path.basename(modelPath);
    const family = this.inferFamily(fileName);

    return {
      name: fileName,
      modified_at: stat.mtime.toISOString(),
      size: stat.size,
      digest: '',
      path: modelPath,
      details: {
        format: 'gguf',
        family,
        families: [family],
        parameter_size: this.inferParameterSize(fileName),
        quantization_level: this.inferQuantization(fileName)
      }
    };
  }

  deleteModel(modelName: string): void {
    const modelPath = this.resolveModelPath(modelName);
    if (!modelPath) {
      throw new Error(`Model not found: ${modelName}`);
    }

    const modelsDir = this.getModelsDir();
    const resolvedModelsDir = path.resolve(modelsDir);
    const resolvedModelPath = path.resolve(modelPath);

    if (!resolvedModelPath.startsWith(resolvedModelsDir)) {
      throw new Error('Refusing to delete model outside models directory');
    }

    fs.unlinkSync(resolvedModelPath);
  }

  async pullModel(payload: string | PullModelPayload, window: BrowserWindow, channelId: string, abortSignal?: AbortSignal): Promise<void> {
    const normalizedPayload: PullModelPayload = typeof payload === 'string'
      ? { modelName: payload }
      : payload;

    const { modelName, url } = normalizedPayload;

    if (!modelName || modelName.trim().length === 0) {
      throw new Error('Model name is required');
    }

    if (!url) {
      throw new Error('Model download URL is required for GGUF pull. Provide payload { modelName, url }.');
    }

    this.ensureModelsDir();

    const safeFileName = modelName.toLowerCase().endsWith('.gguf') ? modelName : `${modelName}.gguf`;
    const destinationPath = path.join(this.getModelsDir(), path.basename(safeFileName));

    await this.downloadFile(url, destinationPath, (received, total) => {
      const percent = total > 0 ? Math.round((received / total) * 100) : 0;
      safeSend(window, `ollama:pull:${channelId}`, {
        type: 'progress',
        data: {
          status: `Downloading ${safeFileName}...`,
          completed: received,
          total,
          percentage: percent
        }
      });
    }, abortSignal);

    safeSend(window, `ollama:pull:${channelId}`, {
      type: 'done',
      data: {
        status: 'success',
        modelName: safeFileName,
        path: destinationPath
      }
    });
  }

  importModelFiles(filePaths: string[]): { imported: string[]; skipped: string[] } {
    this.ensureModelsDir();

    const imported: string[] = [];
    const skipped: string[] = [];

    for (const sourcePath of filePaths) {
      if (!sourcePath || !sourcePath.toLowerCase().endsWith('.gguf')) {
        skipped.push(sourcePath);
        continue;
      }

      if (!fs.existsSync(sourcePath)) {
        skipped.push(sourcePath);
        continue;
      }

      const destinationPath = path.join(this.getModelsDir(), path.basename(sourcePath));

      try {
        fs.renameSync(sourcePath, destinationPath);
      } catch {
        fs.copyFileSync(sourcePath, destinationPath);
        fs.unlinkSync(sourcePath);
      }

      imported.push(destinationPath);
    }

    return { imported, skipped };
  }

  private async downloadFile(
    url: string,
    destinationPath: string,
    onProgress: (receivedBytes: number, totalBytes: number) => void,
    abortSignal?: AbortSignal
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const client = url.startsWith('https://') ? https : http;

      const requestOptions: https.RequestOptions = {
        headers: {
          'User-Agent': 'NexusAI-Desktop'
        }
      };

      const handleRequest = (currentUrl: string, redirectsRemaining = 5) => {
        if (redirectsRemaining <= 0) {
          reject(new Error('Too many redirects'));
          return;
        }

        const currentClient = currentUrl.startsWith('https://') ? https : http;
        const request = currentClient.get(currentUrl, requestOptions, response => {
          // Handle Redirects
          if ([301, 302, 307, 308].includes(response.statusCode || 0) && response.headers.location) {
            const nextUrl = new URL(response.headers.location, currentUrl).toString();
            console.log(`[Download] Redirecting to ${nextUrl}...`);
            handleRequest(nextUrl, redirectsRemaining - 1);
            return;
          }

          if (!response.statusCode || response.statusCode >= 400) {
            reject(new Error(`Download failed with status ${response.statusCode}`));
            return;
          }

          const totalBytes = Number(response.headers['content-length'] || 0);
          let receivedBytes = 0;
          let lastUpdateTime = 0;

          const fileStream = fs.createWriteStream(destinationPath);

          response.on('data', chunk => {
            receivedBytes += chunk.length;
            const now = Date.now();

            // Throttle updates: always send first chunk (0%), last chunk (handled by finish),
            // and chunks at least 100ms apart
            if (receivedBytes === chunk.length || now - lastUpdateTime >= 100 || receivedBytes === totalBytes) {
              onProgress(receivedBytes, totalBytes);
              lastUpdateTime = now;
            }
          });

          response.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close();
            resolve();
          });

          fileStream.on('error', error => {
            fs.rmSync(destinationPath, { force: true });
            reject(error);
          });

          if (abortSignal) {
            abortSignal.addEventListener('abort', () => {
              response.destroy();
              fileStream.close();
              fs.rmSync(destinationPath, { force: true });
              reject(new Error('Download cancelled by user'));
            }, { once: true });
          }
        });

        request.on('error', reject);

        if (abortSignal) {
          abortSignal.addEventListener('abort', () => {
            request.destroy();
            reject(new Error('Download cancelled by user'));
          }, { once: true });
        }
      };

      handleRequest(url);
    });
  }

  private inferFamily(fileName: string): string {
    const lower = fileName.toLowerCase();
    if (lower.includes('llama')) return 'llama';
    if (lower.includes('qwen')) return 'qwen';
    if (lower.includes('mistral')) return 'mistral';
    if (lower.includes('phi')) return 'phi';
    if (lower.includes('gemma')) return 'gemma';
    return 'unknown';
  }

  private inferParameterSize(fileName: string): string {
    const match = fileName.match(/(\d+(\.\d+)?)\s*[bB]/);
    if (!match) {
      return 'Unknown';
    }
    return `${match[1]}B`;
  }

  private inferQuantization(fileName: string): string {
    const match = fileName.match(/q\d(_\w+)?/i);
    return match ? match[0].toUpperCase() : 'Unknown';
  }
}

export const modelScanner = ModelScanner.getInstance();
