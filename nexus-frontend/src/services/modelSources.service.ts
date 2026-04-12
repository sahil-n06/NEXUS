import { getUserCategorizedModels, type AvailableModel } from "@/services/models";

export interface EngineDetectionResult {
  activeRuntimeId: "llama-cpp" | "ollama";
  local: {
    installed: boolean;
    available: boolean;
    modelsCount: number;
    modelsDir: string;
  };
  ollama: {
    installed: boolean;
    running: boolean;
    available: boolean;
    version: string | null;
  };
}

export interface UnifiedModelSources {
  engineLocalDownloaded: AvailableModel[];
  engineCloud: AvailableModel[];
  localDownloaded: AvailableModel[];
  localCloud: AvailableModel[];
  apiCloud: Array<{ id: string; name: string; provider: string; active: boolean }>;
}

export async function detectModelEngines(): Promise<EngineDetectionResult> {
  if (!(window as any).electronAPI?.ollama?.detectSources) {
    throw new Error("Source detection is available only in desktop mode");
  }

  const result = await (window as any).electronAPI.ollama.detectSources();
  if (!result?.success) {
    throw new Error(result?.error || "Failed to detect sources");
  }

  return {
    activeRuntimeId: result.activeRuntimeId,
    local: {
      installed: true,
      available: !!result.local?.available,
      modelsCount: Number(result.local?.modelsCount || 0),
      modelsDir: result.local?.modelsDir || ""
    },
    ollama: {
      installed: !!result.ollama?.installed,
      running: !!result.ollama?.running,
      available: !!result.ollama?.available,
      version: result.ollama?.version || null
    }
  };
}

export async function getUnifiedModelSources(userId: string): Promise<UnifiedModelSources> {
  const categorized = await getUserCategorizedModels(userId);

  const downloaded = categorized?.data?.downloaded || [];
  const availableToDownload = categorized?.data?.availableToDownload || [];
  const availableGlobal = categorized?.data?.availableGlobal || [];

  const localDownloaded = downloaded.filter(m => !!m.gguf_url || (m.provider || '').toLowerCase().includes('huggingface'));
  const engineLocalDownloaded = downloaded.filter(m => !localDownloaded.includes(m));

  const localCloud = availableToDownload.filter(m => !!m.gguf_url || (m.provider || '').toLowerCase().includes('huggingface'));
  const engineCloud = availableToDownload.filter(m => !localCloud.includes(m));

  const apiCloudModels = availableGlobal.filter(m => !!m.provider && !['ollama', 'huggingface', 'local', 'llama-cpp'].includes((m.provider || '').toLowerCase()));
  const catalogApiCloud = apiCloudModels.map(m => ({
    id: m._id,
    name: m.display_name || m.name,
    provider: m.provider || 'api',
    active: m.is_active !== false
  }));

  let connectedApiProviders: Array<{ id: string; name: string; provider: string; active: boolean }> = [];
  if ((window as any).electronAPI?.externalApi?.list) {
    try {
      const apiListResult = await (window as any).electronAPI.externalApi.list(userId);
      if (apiListResult?.success && Array.isArray(apiListResult.data)) {
        connectedApiProviders = apiListResult.data
          .filter((entry: any) => entry?.is_active !== false)
          .map((entry: any) => ({
            id: String(entry._id || entry.id || entry.provider || entry.name),
            name: String(entry.name || entry.provider || 'API Provider'),
            provider: String(entry.provider || 'api'),
            active: true
          }));
      }
    } catch (error) {
      console.warn('[modelSources] Failed to fetch connected API providers:', error);
    }
  }

  const apiCloud = [...catalogApiCloud, ...connectedApiProviders]
    .filter((item, index, arr) => arr.findIndex(x => x.id === item.id && x.provider === item.provider) === index);

  return {
    engineLocalDownloaded,
    engineCloud,
    localDownloaded,
    localCloud,
    apiCloud
  };
}
