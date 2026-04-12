/**
 * ========================================
 * API KEY VALIDATOR SERVICE
 * ========================================
 * 
 * Validates API keys for different providers
 * Fetches available models for each provider
 * 
 * Supported Providers:
 * - OpenAI
 * - Groq
 * - Perplexity
 * - Gemini
 * - Custom OpenAI-compatible endpoints
 */

import ConfigManager from './ConfigManager';

interface ValidationResult {
  valid: boolean;
  provider: string;
  models?: ModelInfo[];
  error?: string;
}

interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
  created?: number;
}

class ApiKeyValidator {
  private static instance: ApiKeyValidator;
  private configManager: ConfigManager;

  private constructor() {
    this.configManager = ConfigManager.getInstance();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): ApiKeyValidator {
    if (!ApiKeyValidator.instance) {
      ApiKeyValidator.instance = new ApiKeyValidator();
    }
    return ApiKeyValidator.instance;
  }

  /**
   * Validate API key and fetch available models
   */
  async validateAndFetchModels(
    provider: string,
    apiKey: string,
    customBaseUrl?: string
  ): Promise<ValidationResult> {
    try {
      console.log(`[ApiKeyValidator] Validating ${provider} API key...`);

      switch (provider.toLowerCase()) {
        case 'openai':
          return await this.validateOpenAI(apiKey);
        
        case 'groq':
          return await this.validateGroq(apiKey);
        
        case 'perplexity':
          return await this.validatePerplexity(apiKey);
        
        case 'gemini':
          return await this.validateGemini(apiKey);
        
        case 'custom':
          if (!customBaseUrl) {
            return {
              valid: false,
              provider: 'custom',
              error: 'Custom base URL is required'
            };
          }
          return await this.validateCustom(apiKey, customBaseUrl);
        
        default:
          return {
            valid: false,
            provider,
            error: `Unsupported provider: ${provider}`
          };
      }
    } catch (error: any) {
      console.error(`[ApiKeyValidator] Validation failed for ${provider}:`, error);
      return {
        valid: false,
        provider,
        error: error.message || 'Unknown error'
      };
    }
  }

  /**
   * Validate OpenAI API key
   */
  private async validateOpenAI(apiKey: string): Promise<ValidationResult> {
    try {
      const baseUrl = 'https://api.openai.com/v1';
      const response = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        return {
          valid: false,
          provider: 'openai',
          error: errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`
        };
      }

      const data: any = await response.json();
      const models = this.parseOpenAIModels(data.data || []);

      console.log(`[ApiKeyValidator] OpenAI validated successfully. Found ${models.length} models.`);
      
      return {
        valid: true,
        provider: 'openai',
        models
      };
    } catch (error: any) {
      return {
        valid: false,
        provider: 'openai',
        error: error.message || 'Network error'
      };
    }
  }

  /**
   * Validate Groq API key
   */
  private async validateGroq(apiKey: string): Promise<ValidationResult> {
    try {
      const baseUrl = 'https://api.groq.com/openai/v1';
      const response = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        return {
          valid: false,
          provider: 'groq',
          error: errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`
        };
      }

      const data: any = await response.json();
      const models = this.parseOpenAIModels(data.data || []);

      console.log(`[ApiKeyValidator] Groq validated successfully. Found ${models.length} models.`);
      
      return {
        valid: true,
        provider: 'groq',
        models
      };
    } catch (error: any) {
      return {
        valid: false,
        provider: 'groq',
        error: error.message || 'Network error'
      };
    }
  }

  /**
   * Validate Perplexity API key
   */
  private async validatePerplexity(apiKey: string): Promise<ValidationResult> {
    try {
      // Perplexity uses chat completions endpoint for validation
      const baseUrl = 'https://api.perplexity.ai';
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.1-sonar-small-128k-online',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1
        })
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        return {
          valid: false,
          provider: 'perplexity',
          error: errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`
        };
      }

      // Perplexity available models (as of 2024)
      const models: ModelInfo[] = [
        { id: 'llama-3.1-sonar-small-128k-online', name: 'Llama 3.1 Sonar Small (Online)', context_length: 128000 },
        { id: 'llama-3.1-sonar-large-128k-online', name: 'Llama 3.1 Sonar Large (Online)', context_length: 128000 },
        { id: 'llama-3.1-sonar-huge-128k-online', name: 'Llama 3.1 Sonar Huge (Online)', context_length: 128000 },
        { id: 'llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct', context_length: 128000 },
        { id: 'llama-3.1-70b-instruct', name: 'Llama 3.1 70B Instruct', context_length: 128000 }
      ];

      console.log(`[ApiKeyValidator] Perplexity validated successfully.`);
      
      return {
        valid: true,
        provider: 'perplexity',
        models
      };
    } catch (error: any) {
      return {
        valid: false,
        provider: 'perplexity',
        error: error.message || 'Network error'
      };
    }
  }

  /**
   * Validate Gemini API key
   */
  private async validateGemini(apiKey: string): Promise<ValidationResult> {
    try {
      const baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
      const response = await fetch(`${baseUrl}/models?key=${apiKey}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        return {
          valid: false,
          provider: 'gemini',
          error: errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`
        };
      }

      const data: any = await response.json();
      const models = this.parseGeminiModels(data.models || []);

      console.log(`[ApiKeyValidator] Gemini validated successfully. Found ${models.length} models.`);
      
      return {
        valid: true,
        provider: 'gemini',
        models
      };
    } catch (error: any) {
      return {
        valid: false,
        provider: 'gemini',
        error: error.message || 'Network error'
      };
    }
  }

  /**
   * Validate Custom OpenAI-compatible endpoint
   */
  private async validateCustom(apiKey: string, baseUrl: string): Promise<ValidationResult> {
    try {
      // Remove trailing slash
      baseUrl = baseUrl.replace(/\/$/, '');

      const response = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        return {
          valid: false,
          provider: 'custom',
          error: errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`
        };
      }

      const data: any = await response.json();
      const models = this.parseOpenAIModels(data.data || data.models || []);

      console.log(`[ApiKeyValidator] Custom endpoint validated successfully. Found ${models.length} models.`);
      
      return {
        valid: true,
        provider: 'custom',
        models
      };
    } catch (error: any) {
      return {
        valid: false,
        provider: 'custom',
        error: error.message || 'Network error'
      };
    }
  }

  /**
   * Parse OpenAI-format models
   */
  private parseOpenAIModels(rawModels: any[]): ModelInfo[] {
    return rawModels
      .filter(m => m.id && !m.id.includes('whisper') && !m.id.includes('dall-e') && !m.id.includes('tts'))
      .map(m => ({
        id: m.id,
        name: m.id.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
        description: m.description || undefined,
        context_length: m.context_length || undefined,
        created: m.created || undefined
      }));
  }

  /**
   * Parse Gemini-format models
   */
  private parseGeminiModels(rawModels: any[]): ModelInfo[] {
    return rawModels
      .filter(m => m.name && m.supportedGenerationMethods?.includes('generateContent'))
      .map(m => {
        // Extract model ID from name (e.g., "models/gemini-pro" -> "gemini-pro")
        const id = m.name.split('/').pop() || m.name;
        
        return {
          id,
          name: m.displayName || id,
          description: m.description || undefined,
          context_length: m.inputTokenLimit || undefined
        };
      });
  }

  /**
   * Test API connection (simple ping)
   */
  async testConnection(provider: string, apiKey: string, baseUrl?: string): Promise<boolean> {
    try {
      const result = await this.validateAndFetchModels(provider, apiKey, baseUrl);
      return result.valid;
    } catch {
      return false;
    }
  }
}

export default ApiKeyValidator;
export type { ValidationResult, ModelInfo };
