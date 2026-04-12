export type ModelSource = 'gguf' | 'ollama' | 'api' | 'unknown';

const API_MODEL_PREFIX = /^api_([^_]+)_(.+)$/;

export function getModelSource(modelId: string | null | undefined): ModelSource {
  const normalizedModelId = String(modelId || '').trim();

  if (!normalizedModelId) {
    return 'unknown';
  }

  if (normalizedModelId.startsWith('llama-cpp_') || normalizedModelId.toLowerCase().endsWith('.gguf')) {
    return 'gguf';
  }

  if (normalizedModelId.startsWith('ollama_')) {
    return 'ollama';
  }

  if (normalizedModelId.startsWith('api_')) {
    return 'api';
  }

  return 'api';
}

export function stripModelSourcePrefix(modelId: string | null | undefined): string {
  const normalizedModelId = String(modelId || '').trim();

  if (!normalizedModelId) {
    return '';
  }

  if (normalizedModelId.startsWith('llama-cpp_')) {
    return normalizedModelId.slice('llama-cpp_'.length);
  }

  if (normalizedModelId.startsWith('ollama_')) {
    return normalizedModelId.slice('ollama_'.length);
  }

  const apiMatch = normalizedModelId.match(API_MODEL_PREFIX);
  if (apiMatch) {
    return apiMatch[2];
  }

  return normalizedModelId;
}

export function extractApiProviderFromModelId(modelId: string | null | undefined): string {
  const apiMatch = String(modelId || '').match(API_MODEL_PREFIX);
  return apiMatch ? apiMatch[1] : '';
}

export function extractApiModelNameFromModelId(modelId: string | null | undefined): string {
  const apiMatch = String(modelId || '').match(API_MODEL_PREFIX);
  return apiMatch ? apiMatch[2] : stripModelSourcePrefix(modelId);
}

export function isApiModel(modelId: string | null | undefined): boolean {
  return getModelSource(modelId) === 'api';
}

export function isOllamaModel(modelId: string | null | undefined): boolean {
  return getModelSource(modelId) === 'ollama';
}

export function isGgufModel(modelId: string | null | undefined): boolean {
  return getModelSource(modelId) === 'gguf';
}

export function getModelSourceLabel(source: ModelSource): string {
  switch (source) {
    case 'gguf':
      return 'GGUF';
    case 'ollama':
      return 'Ollama';
    case 'api':
      return 'API';
    default:
      return 'Unknown';
  }
}