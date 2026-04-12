export interface MacWebSearchSetupResult {
  success: boolean;
  alreadyReady?: boolean;
  error?: string;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getPlatform = (): 'mac' | 'windows' | 'linux' | 'unknown' => {
  const p = typeof navigator !== 'undefined' ? navigator.platform.toLowerCase() : '';
  if (p.includes('mac')) return 'mac';
  if (p.includes('win')) return 'windows';
  if (p.includes('linux')) return 'linux';
  return 'unknown';
};

export async function ensurePlatformWebSearchReady(timeoutMs: number = 25000): Promise<MacWebSearchSetupResult> {
  const platform = getPlatform();

  // Keep windows/linux behavior unchanged; no special setup flow needed here.
  if (platform !== 'mac') {
    return { success: true, alreadyReady: true };
  }

  return ensureMacWebSearchReady(timeoutMs);
}

export async function ensureMacWebSearchReady(timeoutMs: number = 25000): Promise<MacWebSearchSetupResult> {
  const electronAPI = (window as any)?.electronAPI;
  const mcpApi = electronAPI?.mcp;

  if (!mcpApi) {
    return {
      success: false,
      error: 'MCP API unavailable in renderer context.'
    };
  }

  try {
    // First check if runtime is already installed
    console.log('[WebSearch] Checking MCP runtime status...');
    const runtimeCheck = await mcpApi.runtime.isInstalled();
    
    if (!runtimeCheck?.data?.installed) {
      console.log('[WebSearch] Runtime not installed, installing now...');
      const ensureResult = await mcpApi.runtime.ensure();
      
      if (!ensureResult?.success) {
        return {
          success: false,
          error: ensureResult?.error || 'Failed to install web search runtime'
        };
      }
    } else {
      console.log('[WebSearch] Runtime already installed');
    }

    // Validate runtime is functional
    const validateResult = await mcpApi.runtime.validate();
    if (!validateResult?.data?.valid) {
      console.log('[WebSearch] Runtime validation failed, attempting repair...');
      const repairResult = await mcpApi.runtime.repair();
      
      if (!repairResult?.success) {
        return {
          success: false,
          error: 'Runtime validation failed and repair unsuccessful'
        };
      }
    }

    // Now check if MCP service is healthy
    const initial = await mcpApi.isHealthy();
    if (initial?.success && initial?.data?.healthy) {
      return { success: true, alreadyReady: true };
    }

    // Start MCP service
    console.log('[WebSearch] Starting MCP service...');
    const restarted = await mcpApi.restart();
    
    if (!restarted?.success) {
      return {
        success: false,
        error: restarted?.error || 'Unable to start web search service'
      };
    }

    // Wait for health
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      await new Promise(r => setTimeout(r, 1200));
      const health = await mcpApi.isHealthy();
      if (health?.success && health?.data?.healthy) {
        console.log('[WebSearch] MCP service is healthy');
        return { success: true };
      }
    }

    return {
      success: false,
      error: 'Web search service startup timed out. Please try again.'
    };
  } catch (error: any) {
    console.error('[WebSearch] Setup error:', error);
    return {
      success: false,
      error: error?.message || 'Failed to initialize web search'
    };
  }
}
