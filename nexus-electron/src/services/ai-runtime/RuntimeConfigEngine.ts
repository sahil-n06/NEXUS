import { SystemInfo } from './SystemScanner';

export interface LlamaConfig {
  threads: number;
  gpuLayers: number;
  contextSize: number;
  batchSize?: number;
}

export type RuntimeRiskLevel = 'low' | 'medium' | 'high';

export interface RuntimeConfigDecision {
  canRun: true;
  risk: RuntimeRiskLevel;
  warning: boolean;
  warningMessage?: string;
  config: LlamaConfig;
}

export class RuntimeConfigEngine {
  /**
   * Generates optimal GGUF inference settings based on detected system hardware
   * This is part of the 'Self-optimizing AI Runtime' strategy.
   * 
   * @param system Detected system information
   * @param modelSizeBytes Size of the model in bytes
  * @returns Optimized non-blocking runtime decision and config for LlamaModel
   */
  generate(system: SystemInfo, modelSizeBytes: number): RuntimeConfigDecision {
    // 1. Threads detection: Use optimal core count (usually 50% for background apps, min 2)
    // Most Llama processes are most efficient with physical cores, not logical threads.
    const threads = Math.max(2, Math.floor(system.cpuCores * 0.5));

    // 2. RAM Safety Calculation
    // Minimum free RAM threshold: We want at least 400MB to remain if possible. 
    // Usually we try to keep things within modelSize + 1.1x margin for buffers.
    const freeRamGb = system.freeRAM / (1024 ** 3);
    const totalRamGb = system.totalRAM / (1024 ** 3);

    // Dynamic Context Size allocation
    let contextSize: number;
    if (freeRamGb < 4) {
      contextSize = 512;  // Extreme low RAM: tiny context
    } else if (freeRamGb < 8) {
      contextSize = 1024; // Medium-low RAM
    } else if (freeRamGb < 16) {
      contextSize = 2048; // Standard RAM
    } else {
      contextSize = 4096; // High RAM
    }

    // 3. GPU Layers allocation
    // We start conservative (offloading some layers to speed up if GPU exists)
    // 35 is a safe default for 7B-class models on 4-6GB VRAM.
    let gpuLayers = 0;
    if (system.gpuAvailable) {
      // If we have VRAM info, we can make it more dynamic
      if (system.gpuMemory && system.gpuMemory > 0) {
        const vramGb = system.gpuMemory / (1024 ** 3);
        if (vramGb >= 12) gpuLayers = 99; // Offload 100% (99 is safe max)
        else if (vramGb >= 8) gpuLayers = 64; 
        else if (vramGb >= 4) gpuLayers = 32;
        else gpuLayers = 16;
      } else {
        gpuLayers = 35; // Default guess if VRAM size detection failed but GPU exists
      }
    }

    // 4. Risk assessment (non-blocking)
    // Model size alone is not a perfect predictor due to mmap, lazy loading and swap.
    // We classify risk and warn, but never hard-block the run.
    const estimatedUsage = modelSizeBytes * 1.05; // 5% budget for runtime
    const usageRatio = estimatedUsage / Math.max(system.freeRAM, 1);

    let risk: RuntimeRiskLevel = 'low';
    let warning = false;
    let warningMessage: string | undefined;

    if (usageRatio >= 1.1) {
      risk = 'high';
      warning = true;
      warningMessage =
        `This model is likely heavy for current free RAM (~${(estimatedUsage / 1e9).toFixed(1)}GB need vs ${(system.freeRAM / 1e9).toFixed(1)}GB free). ` +
        `The app will still try to run it, but it may be slow or unstable.`;
    } else if (usageRatio >= 0.85) {
      risk = 'medium';
      warning = true;
      warningMessage =
        `This model is near your current RAM limit (~${(estimatedUsage / 1e9).toFixed(1)}GB need vs ${(system.freeRAM / 1e9).toFixed(1)}GB free). ` +
        `Expect slower responses.`;
    }

    return {
      canRun: true,
      risk,
      warning,
      warningMessage,
      config: { threads, gpuLayers, contextSize }
    };
  }
}
