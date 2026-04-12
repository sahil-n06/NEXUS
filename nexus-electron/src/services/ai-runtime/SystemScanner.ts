import si from 'systeminformation';

export interface SystemInfo {
  cpuCores: number;
  cpuModel?: string;
  cpuBrand?: string;
  cpuUsage: number;      // percentage
  arch: string;
  totalRAM: number;      // bytes
  freeRAM: number;       // bytes
  ramUsage: number;      // percentage
  gpuAvailable: boolean;
  gpuMemory?: number;    // bytes (approximate)
  gpuModel?: string;
  freeDisk: number;      // bytes (where models are stored)
  platform: string;
}

/**
 * SystemScanner - High-performance hardware probing
 * Implements caching for expensive system calls to prevent initialization bottlenecks.
 */
export class SystemScanner {
  private static cache: SystemInfo | null = null;
  private static lastScanTime = 0;
  private static readonly CACHE_TTL = 300000; // 5 minutes for stable hardware info

  /**
   * Performs an eager scan and returns results.
   * If a valid cache exists, returns cached data to save 300-800ms of I/O.
   */
  async scan(force: boolean = false): Promise<SystemInfo> {
    const now = Date.now();
    if (!force && SystemScanner.cache && (now - SystemScanner.lastScanTime < SystemScanner.CACHE_TTL)) {
      // Return dynamic usage info updated with latest mem/load but reuse static CPU/GPU info
      return this.updateDynamicInfo(SystemScanner.cache);
    }

    console.log('[SystemScanner] 🔍 Probing hardware (Cache Miss/Force)...');
    
    // si.graphics() and si.cpu() are relatively expensive
    const [cpu, currentLoad, mem, graphics, fs] = await Promise.all([
      si.cpu(),
      si.currentLoad(),
      si.mem(),
      si.graphics(),
      si.fsSize()
    ]);
    
    const primaryDisk = fs[0];
    const gpu = graphics.controllers.length > 0 ? graphics.controllers[0] : null;

    const info: SystemInfo = {
      cpuCores: cpu.cores,
      cpuModel: cpu.model,
      cpuBrand: `${cpu.manufacturer} ${cpu.brand}`.trim(),
      cpuUsage: Math.round(currentLoad.currentLoad),
      arch: process.arch,
      totalRAM: mem.total,
      freeRAM: mem.available,
      ramUsage: Math.round(((mem.total - mem.available) / mem.total) * 100),
      gpuAvailable: !!gpu,
      gpuMemory: gpu?.vram || 0,
      gpuModel: gpu?.model || 'None',
      freeDisk: primaryDisk?.available || 0,
      platform: process.platform
    };

    SystemScanner.cache = info;
    SystemScanner.lastScanTime = now;
    return info;
  }

  /**
   * Quickly update dynamic fields (RAM/CPU usage) while keeping static info.
   */
  private async updateDynamicInfo(baseInfo: SystemInfo): Promise<SystemInfo> {
    try {
      const [currentLoad, mem] = await Promise.all([
        si.currentLoad(),
        si.mem()
      ]);

      return {
        ...baseInfo,
        cpuUsage: Math.round(currentLoad.currentLoad),
        freeRAM: mem.available,
        ramUsage: Math.round(((mem.total - mem.available) / mem.total) * 100)
      };
    } catch (error) {
      return baseInfo;
    }
  }

  static clearCache(): void {
    SystemScanner.cache = null;
    SystemScanner.lastScanTime = 0;
  }
}
