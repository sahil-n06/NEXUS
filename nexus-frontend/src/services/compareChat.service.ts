/**
 * Compare Chat Service
 * Handles compare mode requests to cloud backend
 * Sends messages to multiple models simultaneously and collects responses
 */

import * as smartChat from './smartChat.service';

// Detect if running in Electron
const isElectronEnv = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

export interface CompareModel {
  provider: string;
  model: string;
  apiKey: string;
  displayName?: string;
}

export interface CompareMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ComparePayload {
  requestId: string;
  mode: 'compare';
  stream: true; // ✅ IMPORTANT: Server implements SSE streaming
  messages: CompareMessage[];
  contextStrategy: 'minimal' | 'conversation_history' | 'recent_context' | 'summarize';
  models: CompareModel[];
}

export interface ModelResponseEvent {
  requestId: string;
  modelId: string;
  provider: string;
  response: {
    provider: string;
    model: string;
    message: {
      role: 'assistant';
      content: string;
    };
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
    finishReason: string;
  };
  latency: number;
}

export interface CompareResponse {
  requestId: string;
  totalModels: number;
  completedModels: number;
}

export interface ParsedModelResponse {
  model: string;
  provider: string;
  model_display: string;
  response: string;
  latency: number;
  tokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  error?: string;
  status?: 'success' | 'error';
}

/**
 * Send compare request to cloud backend
 * Collects responses from multiple models
 */
export async function sendCompareMessage(
  messages: CompareMessage[],
  models: Array<{ id: string; name: string; display_name: string; provider: string; apiKey: string }>,
  contextStrategy: 'minimal' | 'conversation_history' | 'recent_context' | 'summarize' = 'minimal'
): Promise<{
  success: boolean;
  responses?: ParsedModelResponse[];
  error?: string;
}> {
  try {
    const requestId = `compare-${Date.now()}`;
    
    console.log('\n\n🔥🔥🔥 [compareChat] MODELS RECEIVED 🔥🔥🔥');
    console.log('Raw models data:', JSON.stringify(models, null, 2));
    
    // Format models for API - extract actual model IDs
    const formattedModels: CompareModel[] = models.map(m => {
      // Extract actual model ID from the id field
      // For API models: id format is "provider_modelId" (e.g., "google_gemini-2.5-flash", "perplexity_sonar")
      let modelId = m.name;
      let extractedProvider = '';
      
      console.log(`\n📍 Processing model: ${m.name}`);
      console.log(`   id field: "${m.id}"`);
      console.log(`   includes underscore: ${m.id?.includes('_')}`);
      
      // Try to extract from id field if it contains provider prefix
      if (m.id && m.id.includes('_')) {
        const parts = m.id.split('_');
        extractedProvider = parts[0]; // Provider is before underscore
        modelId = parts.slice(1).join('_'); // Get everything after first underscore
        console.log(`   extracted provider: "${extractedProvider}"`);
        console.log(`   extracted modelId: "${modelId}"`);
      } else {
        console.log(`   ⚠️ Could not extract from id - using name as fallback`);
      }
      
      const finalModel = {
        provider: m.provider,
        model: modelId,
        apiKey: m.apiKey,
        displayName: m.display_name
      };
      
      console.log(`   final: ${m.provider}/${finalModel.model}`);
      
      return finalModel;
    });
    
    console.log('\n✅ [compareChat] Formatted models for backend:');
    console.log(JSON.stringify(formattedModels, null, 2));
    console.log('🔥🔥🔥 END 🔥🔥🔥\n\n');

    console.log('🔄 [compareChat] Sending compare request:', {
      requestId,
      messageCount: messages.length,
      modelCount: formattedModels.length,
      models: formattedModels.map(m => `${m.provider}/${m.model}`),
      timestamp: new Date().toISOString()
    });

    // Build payload
    const payload: ComparePayload = {
      requestId,
      mode: 'compare',
      stream: true, // ✅ IMPORTANT: Backend implements SSE streaming, must be true
      messages,
      contextStrategy,
      models: formattedModels
    };

    console.log('📤 [compareChat] Payload:', JSON.stringify(payload, null, 2));

    let response: any;
    
    console.log('\n📤 [compareChat] PAYLOAD BEING SENT:');
    console.log('Models in payload:');
    payload.models.forEach((m: any, i: number) => {
      console.log(`  [${i}] ${m.provider}/${m.model}`);
    });
    
    if (isElectronEnv()) {
      // ✅ Use smartChat.sendCompareRequest which handles auth token
      console.log('[compareChat] 💻 Using Electron IPC for compare request (with auth token)');
      response = await smartChat.sendCompareRequest(payload);
    } else {
      // Use HTTP fetch for web version
      console.log('[compareChat] 🌐 Using HTTP fetch for compare request');
      const API_BASE = (import.meta as any).env?.VITE_API_URL as string || '';
      const apiUrl = `${API_BASE}/api/chat/compare`;
      console.log('[compareChat] 📍 API URL:', apiUrl);
      
      const httpResponse = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        },
        body: JSON.stringify(payload),
      });
      
      if (!httpResponse.ok) {
        const errorData = await httpResponse.json().catch(() => ({}));
        throw new Error(
          errorData.error || 
          `Compare request failed: ${httpResponse.status} ${httpResponse.statusText}`
        );
      }
      
      response = await httpResponse.json();
    }

    console.log('📥 [compareChat] Response received:', response);

    if (!response?.success) {
      throw new Error(response?.error || 'Compare request failed');
    }

    // ✅ IPC response already has parsed responses from SSE parser in LocalBackendManager
    // Response format: { success: true, responses: [...], errors: [...] }
    // responses are already in ParsedModelResponse format - NO need to re-parse!
    
    const modelResponses = response.responses || [];
    const errors = response.errors || [];
    
    console.log('✅ [compareChat] Responses from backend (already parsed):', {
      successCount: modelResponses.length,
      errorCount: errors.length,
      models: modelResponses.map((r: any) => r.model || r.model_display),
      timestamp: new Date().toISOString()
    });

    // ✅ Parse error objects/strings and convert to ParsedModelResponse objects
    // Error format from backend can be:
    // 1. Object: { model: 'gemini-2.5-pro', provider: 'google', error: 'error message' }
    // 2. String: "provider/model: error message"
    const errorResponses: ParsedModelResponse[] = errors
      .map((err: any) => {
        console.log('🔴 [compareChat] Parsing error:', err);
        
        let modelName: string;
        let provider: string;
        let errorMsg: string;
        
        // Check if error is an object or string
        if (typeof err === 'object' && err !== null) {
          // Handle object format: { model, provider, error }
          modelName = err.model;
          provider = err.provider;
          errorMsg = err.error;
          console.log('🔍 [compareChat] Parsed error object:', { provider, modelName, errorMsg });
        } else if (typeof err === 'string') {
          // Handle string format: "provider/model: error message"
          const match = err.match(/^([^\/]+)\/([^:]+):\s*(.+)$/);
          if (!match) {
            console.warn('⚠️ [compareChat] Could not parse error string format:', err);
            return null;
          }
          [, provider, modelName, errorMsg] = match;
          console.log('🔍 [compareChat] Parsed error string:', { provider, modelName, errorMsg });
        } else {
          console.warn('⚠️ [compareChat] Unknown error format:', err);
          return null;
        }
        
        // Find matching model from original request for display name
        const originalModel = models.find(m => 
          m.name === modelName || 
          m.id.includes(modelName) ||
          modelName.includes(m.name)
        );
        
        console.log('🎯 [compareChat] Matched original model:', originalModel);
        
        const errorResponse: ParsedModelResponse = {
          model: modelName,
          provider: provider,
          model_display: originalModel?.display_name || modelName,
          response: "",
          error: errorMsg?.trim() || "Unknown error",
          status: "error" as const,
          latency: 0,
          tokens: { prompt: 0, completion: 0, total: 0 }
        };
        
        console.log('✅ [compareChat] Created error response:', errorResponse);
        return errorResponse;
      })
      .filter(Boolean) as ParsedModelResponse[];

    // ✅ Merge successful responses with error responses
    const allResponses = [...modelResponses, ...errorResponses];

    console.log('📊 [compareChat] All responses (including errors):', {
      successCount: modelResponses.length,
      errorCount: errorResponses.length,
      totalCount: allResponses.length,
      models: allResponses.map(r => `${r.model} (${r.status || 'success'})`),
      timestamp: new Date().toISOString()
    });

    return {
      success: allResponses.length > 0,
      responses: allResponses
    };
  } catch (error: any) {
    console.error('❌ [compareChat] Error sending compare message:', error);
    return {
      success: false,
      error: error.message || 'Failed to send compare message'
    };
  }
}

/**
 * Parse compare responses from cloud backend
 * Converts raw response objects into standardized format
 */
export function parseCompareResponses(
  data: any,
  models: Array<{ id: string; name: string; display_name: string; provider: string }>
): ParsedModelResponse[] {
  try {
    const responses: ParsedModelResponse[] = [];

    // Handle array of model responses
    if (Array.isArray(data.model_response)) {
      data.model_response.forEach((modelResp: ModelResponseEvent) => {
        const model = models.find(m => m.provider === modelResp.provider);
        
        responses.push({
          model: modelResp.modelId,
          provider: modelResp.provider,
          model_display: model?.display_name || modelResp.modelId,
          response: modelResp.response.message.content,
          latency: modelResp.latency,
          tokens: {
            prompt: modelResp.response.usage.promptTokens,
            completion: modelResp.response.usage.completionTokens,
            total: modelResp.response.usage.totalTokens
          }
        });
      });
    }
    // Handle single model response object
    else if (data.model_response && typeof data.model_response === 'object') {
      const modelResp = data.model_response;
      const model = models.find(m => m.provider === modelResp.provider);
      
      responses.push({
        model: modelResp.modelId,
        provider: modelResp.provider,
        model_display: model?.display_name || modelResp.modelId,
        response: modelResp.response.message.content,
        latency: modelResp.latency,
        tokens: {
          prompt: modelResp.response.usage.promptTokens,
          completion: modelResp.response.usage.completionTokens,
          total: modelResp.response.usage.totalTokens
        }
      });
    }

    return responses;
  } catch (error) {
    console.error('❌ [compareChat] Error parsing responses:', error);
    return [];
  }
}

/**
 * Format compare responses for database storage
 * Handles both successful responses AND errors
 * Returns JSON string suitable for messages.text and messages.model fields
 */
export function formatCompareResponsesForDb(
  responses: ParsedModelResponse[]
): { textJson: string; modelJson: string } {
  // ✅ Format for text field - includes both responses and errors
  const textData = responses.map(r => ({
    model: r.model,
    model_display: r.model_display,
    response: r.response || '', // Empty if error
    error: r.error || undefined, // ✅ Include error if present
    status: r.error ? 'error' : 'success', // ✅ Add status field
    latency: r.latency,
    tokens: r.tokens
  }));

  // ✅ Format for model field (model metadata)
  const modelData = responses.map(r => ({
    id: `${r.provider}_${r.model}`,
    name: r.model,
    display_name: r.model_display,
    provider: r.provider,
    tokens: r.tokens,
    latency: r.latency,
    error: r.error || undefined // ✅ Include error metadata
  }));

  const textJson = JSON.stringify(textData);
  const modelJson = JSON.stringify(modelData);

  // DEBUG: Log the exact format being saved
  console.log('📊 [compareChat] formatCompareResponsesForDb Output:', {
    responseCount: responses.length,
    successCount: responses.filter(r => !r.error).length,
    errorCount: responses.filter(r => r.error).length,
    textJsonPreview: textJson.substring(0, 200),
    modelJsonPreview: modelJson.substring(0, 200),
    parsedText: textData,
    parsedModels: modelData
  });

  return {
    textJson,
    modelJson
  };
}

/**
 * Validate compare request has all required data
 */
export function validateCompareRequest(
  messages: CompareMessage[],
  models: any[]
): { valid: boolean; error?: string } {
  if (!messages || messages.length === 0) {
    return { valid: false, error: 'No messages provided' };
  }

  if (!models || models.length < 2) {
    return { valid: false, error: 'At least 2 models required for comparison' };
  }

  if (models.length > 5) {
    return { valid: false, error: 'Maximum 5 models allowed for comparison' };
  }

  // Validate each model has required fields
  for (const model of models) {
    if (!model.provider || !model.name || !model.apiKey) {
      return { valid: false, error: `Model missing required fields: ${JSON.stringify(model)}` };
    }
  }

  return { valid: true };
}
