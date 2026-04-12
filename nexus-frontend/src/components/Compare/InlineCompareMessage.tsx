import React, { useState, useMemo, useRef, useEffect } from 'react';
import AssistantSkeleton from '@/components/chat/AssistantSkeleton';
import { beautifyContent, CodeBlock } from '@/utils/codeBeautifier';
import ReactMarkdown from 'react-markdown';

interface ModelResponse {
  model: string;
  model_display?: string;
  response: string;
  error?: string; // ✅ Include error field
  status?: 'success' | 'error'; // ✅ Status field
  latency?: number;
  tokens?: {
    prompt: number;
    completion: number;
    total: number;
  };
}

// ✅ Model metadata from database
interface ModelMetadataInfo {
  display_name: string;
  id: string;
  name: string;
  provider: string;
  latency?: number;
  tokens?: {
    prompt: number;
    completion: number;
    total: number;
  };
}

interface InlineCompareMessageProps {
  messageId: string;
  jsonContent: string; // JSON string containing array of ModelResponse
  modelMetadata?: string; // ✅ JSON string of elaborated model metadata array
  isStreaming?: boolean; // ✅ Currently streaming/generating
  isSkeleton?: boolean; // ✅ Show skeleton state
  onActiveTabChange?: (modelName: string) => void; // Callback to update parent's model name badge
  onError?: (error: string) => void;
}

/**
 * InlineCompareMessage
 * Renders tabs for compare mode responses WITHIN the conversation
 * Shows each model's response in a tab view with skeleton loaders for pending responses
 */
export const InlineCompareMessage: React.FC<InlineCompareMessageProps> = ({
  messageId,
  jsonContent,
  modelMetadata,
  isStreaming,
  isSkeleton,
  onActiveTabChange,
  onError,
}) => {
  const [activeTab, setActiveTab] = useState<string>('0');

  // 🔍 DEBUG: Log component props on mount and update
  console.log('🟪 [InlineCompareMessage] RENDER:', {
    messageId,
    jsonContentLength: jsonContent?.length || 0,
    jsonContent: jsonContent?.substring(0, 100) || 'empty',
    hasModelMetadata: !!modelMetadata,
    modelMetadata: modelMetadata?.substring(0, 100) || 'empty',
    isStreaming,
    isSkeleton
  });

  // ✅ Parse model metadata from database
  let modelMetadataArray: ModelMetadataInfo[] = [];
  if (modelMetadata) {
    try {
      modelMetadataArray = JSON.parse(modelMetadata);
      if (!Array.isArray(modelMetadataArray)) {
        modelMetadataArray = [];
      }
      console.log('✅ [InlineCompareMessage] Parsed model metadata:', {
        messageId,
        count: modelMetadataArray.length,
        models: modelMetadataArray.map(m => m.display_name)
      });
    } catch (error) {
      console.warn('⚠️ [InlineCompareMessage] Failed to parse model metadata:', {
        messageId,
        error: (error as Error).message
      });
      // Continue without metadata if parsing fails
    }
  }

  // Parse the JSON content
  let responses: ModelResponse[] = [];
  try {
    if (jsonContent && jsonContent.trim()) {
      responses = JSON.parse(jsonContent);
      if (!Array.isArray(responses)) {
        throw new Error('Expected array of responses');
      }
    }
  } catch (error) {
    console.error('❌ [InlineCompareMessage] Failed to parse JSON:', {
      messageId,
      error: (error as Error).message,
      contentLength: jsonContent?.length || 0
    });
    onError?.((error as Error).message);
  }

  // ✅ CRITICAL: If no responses yet but we have metadata, create skeleton tabs immediately
  if (responses.length === 0 && modelMetadataArray.length > 0) {
    console.log('📋 [InlineCompareMessage] Creating skeleton tabs from metadata:', {
      messageId,
      modelCount: modelMetadataArray.length,
      models: modelMetadataArray.map(m => m.display_name),
      isStreaming,
      isSkeleton
    });
    responses = modelMetadataArray.map(m => ({
      model: m.name,
      model_display: m.display_name,
      response: '', // Empty - will be streamed or filled with full response
      latency: m.latency,
      tokens: m.tokens
    }));
    console.log('✅ [InlineCompareMessage] Skeleton responses created:', responses.length);
  }

  // ✅ Return early if truly no data and no metadata (shouldn't happen)
  if (responses.length === 0) {
    console.warn('⚠️ [InlineCompareMessage] No responses and no metadata:', { 
      messageId,
      hadJsonContent: !!jsonContent,
      hadModelMetadata: !!modelMetadata 
    });
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-yellow-700 text-sm">
        Waiting for compare responses...
      </div>
    );
  }

  // ✅ Helper function to match response with metadata
  const getEnrichedModelInfo = (response: ModelResponse, index: number) => {
    // Try to find matching metadata by model name or display name
    const matchedMetadata = modelMetadataArray.find(m => 
      m.name === response.model || 
      m.display_name === response.model_display ||
      m.id === response.model
    );

    return {
      displayName: matchedMetadata?.display_name || response.model_display || response.model,
      provider: matchedMetadata?.provider,
      modelId: matchedMetadata?.id,
      latency: response.latency || matchedMetadata?.latency,
      tokens: response.tokens || matchedMetadata?.tokens
    };
  };

  // Get the model name for the currently active tab
  const activeResponse = responses[parseInt(activeTab)];
  const enrichedInfo = getEnrichedModelInfo(activeResponse, parseInt(activeTab));
  const activeModelName = enrichedInfo.displayName;

  // ✅ Track previous model name to avoid infinite loops
  const previousModelNameRef = useRef<string>('');

  // Notify parent ONLY when active tab changes (not on every render)
  useEffect(() => {
    if (previousModelNameRef.current !== activeModelName) {
      console.log('📌 [InlineCompareMessage] Active model changed:', {
        messageId,
        activeTab,
        modelName: activeModelName
      });
      onActiveTabChange?.(activeModelName);
      previousModelNameRef.current = activeModelName;
    }
  }, [activeTab, activeModelName, messageId, onActiveTabChange]);

  // Determine which responses are pending (no content yet)
  // ✅ Don't show skeleton if model has error - show error instead
  const pendingIndices = useMemo(() => {
    return responses
      .map((r, idx) => {
        // If model has error, don't mark as pending
        if (r.status === 'error' || r.error) {
          return null;
        }
        // Mark as pending if no response content yet
        return (!r.response || r.response.trim().length === 0) ? idx : null;
      })
      .filter((idx) => idx !== null) as number[];
  }, [responses]);

  return (
    <div className="w-full">
      {/* ✅ CUSTOM TAB DESIGN - Professional merge effect */}
      <div className="w-full">
        {/* Tab Headers - Horizontally aligned */}
        <div className="flex border-b border-border/40 bg-muted/20">
          {responses.map((response, index) => {
            const isPending = pendingIndices.includes(index);
            const enriched = getEnrichedModelInfo(response, index);
            const isActive = activeTab === String(index);
            const hasError = response.status === 'error';

            return (
              <button
                key={index}
                onClick={() => setActiveTab(String(index))}
                className={`
                  flex-1 px-4 py-3 text-sm font-medium transition-all duration-200
                  relative border-b-2 border-r border-transparent
                  
                  ${isActive
                    ? `
                      border-b-primary border-r-transparent
                      bg-background text-foreground
                      shadow-[0_1px_0_0_var(--color-background)]
                    `
                    : `
                      border-b-muted border-r-border/40
                      bg-muted/40 text-muted-foreground
                      hover:bg-muted/60 hover:text-foreground
                    `
                  }
                  
                  ${hasError ? 'border-red-300/50' : ''}
                `}
                title={enriched.displayName}
              >
                <div className="flex items-center justify-center gap-2">
                  <span className="truncate">{enriched.displayName}</span>
                  {/* Error indicator */}
                  {hasError && (
                    <span className="inline-block w-2 h-2 rounded-full bg-red-500" title="Error" />
                  )}
                  {/* Loading indicator for pending responses */}
                  {isPending && !hasError && (
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Tab Content Container - Merges with active tab */}
        <div className="bg-background border border-t-0 border-border/40 rounded-b-lg overflow-hidden">
          {responses.map((response, index) => {
            const isPending = pendingIndices.includes(index);
            const isActive = activeTab === String(index);
            const enriched = getEnrichedModelInfo(response, index);

            if (!isActive) return null;

            return (
              <div key={index} className="p-4">
                {isPending ? (
                  /* ✅ Skeleton loader while response is pending */
                  <div className="space-y-3">
                    <AssistantSkeleton />
                    <div className="text-xs text-muted-foreground text-center animate-pulse">
                      Waiting for {enriched.displayName} response...
                    </div>
                  </div>
                ) : response.status === 'error' ? (
                  /* ✅ ERROR STATE - Model failed */
                  <div className="bg-red-50/50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-3">
                    <div className="flex items-start gap-2">
                      <span className="text-lg mt-0.5 flex-shrink-0">❌</span>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-red-700 dark:text-red-400 text-sm mb-1">
                          {enriched.displayName} Error
                        </h4>
                        <p className="text-xs text-red-600 dark:text-red-300 whitespace-pre-wrap break-words">
                          {response.error || 'Unknown error occurred'}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* ✅ SUCCESS STATE - Response received with ReactMarkdown beautification */
                  <>
                    {/* Response Text with Full Markdown Parsing & Code Beautification */}
                    <div className="prose prose-sm dark:prose-invert w-full max-w-full prose-pre:bg-transparent prose-pre:border-0 prose-pre:p-0 prose-code:text-primary prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-strong:text-foreground prose-strong:font-semibold prose-em:text-foreground prose-headings:text-foreground prose-a:text-primary prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-primary prose-blockquote:text-muted-foreground prose-ul:list-disc prose-ol:list-decimal prose-li:marker:text-muted-foreground prose-img:max-w-full prose-img:h-auto prose-table:max-w-full">
                      <ReactMarkdown
                        components={{
                          // Custom paragraph styling
                          p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
                          
                          // Headings with proper hierarchy
                          h1: ({ children }) => <h1 className="text-lg font-bold mb-3 mt-4 text-foreground">{children}</h1>,
                          h2: ({ children }) => <h2 className="text-base font-bold mb-2 mt-3 text-foreground">{children}</h2>,
                          h3: ({ children }) => <h3 className="text-sm font-bold mb-2 mt-2 text-foreground">{children}</h3>,
                          h4: ({ children }) => <h4 className="text-sm font-semibold mb-2 mt-2 text-foreground">{children}</h4>,
                          h5: ({ children }) => <h5 className="text-xs font-semibold mb-1 mt-1 text-foreground">{children}</h5>,
                          h6: ({ children }) => <h6 className="text-xs font-semibold mb-1 mt-1 text-muted-foreground">{children}</h6>,
                          
                          // Lists
                          ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1 text-foreground">{children}</ul>,
                          ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1 text-foreground">{children}</ol>,
                          li: ({ children }) => <li className="text-sm ml-2">{children}</li>,
                          
                          // Blockquotes
                          blockquote: ({ children }) => (
                            <blockquote className="border-l-4 border-primary pl-3 py-1 my-2 italic text-muted-foreground text-sm">
                              {children}
                            </blockquote>
                          ),
                          
                          // Links
                          a: ({ href, children }) => (
                            <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline hover:no-underline">
                              {children}
                            </a>
                          ),
                          
                          // Inline code
                          code: ({ inline, children }: { inline?: boolean; children?: React.ReactNode }) =>
                            inline ? (
                              <code className="bg-muted text-primary px-1.5 py-0.5 rounded text-xs font-mono">{children}</code>
                            ) : null, // Block code handled by pre component
                          
                          // Code blocks with custom beautification
                          pre: ({ children }) => {
                            // Extract code and language from the children
                            const codeElement = React.Children.toArray(children).find(
                              child => React.isValidElement(child) && child.type === 'code'
                            ) as React.ReactElement | undefined;
                            
                            if (codeElement) {
                              const code = codeElement.props.children;
                              const className = codeElement.props.className || '';
                              const language = className.replace(/language-/, '') || '';
                              
                              return (
                                <CodeBlock
                                  code={typeof code === 'string' ? code.trim() : String(code).trim()}
                                  language={language}
                                />
                              );
                            }
                            
                            return <pre className="text-sm overflow-auto">{children}</pre>;
                          },
                          
                          // Horizontal rule
                          hr: () => <hr className="my-3 border-border/40" />,
                          
                          // Tables
                          table: ({ children }) => (
                            <table className="min-w-full border border-border/40 my-2 text-sm">
                              {children}
                            </table>
                          ),
                          thead: ({ children }) => (
                            <thead className="bg-muted/50 border-b border-border/40">
                              {children}
                            </thead>
                          ),
                          tbody: ({ children }) => <tbody>{children}</tbody>,
                          tr: ({ children }) => <tr className="border-b border-border/40">{children}</tr>,
                          td: ({ children }) => <td className="px-3 py-1 text-xs">{children}</td>,
                          th: ({ children }) => <th className="px-3 py-1 text-xs font-semibold text-left">{children}</th>,
                        }}
                      >
                        {response.response}
                      </ReactMarkdown>
                    </div>

                    {/* ✅ Metadata Footer with enriched data */}
                    {(enriched.latency || enriched.tokens || enriched.provider) && (
                      <div className="mt-4 pt-3 border-t border-border/30 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                        {enriched.provider && (
                          <span className="flex items-center gap-1">
                            <span>🔗</span>
                            <span className="capitalize font-medium">{enriched.provider}</span>
                          </span>
                        )}
                        {enriched.latency && (
                          <span className="flex items-center gap-1">
                            <span>⏱️</span>
                            <span>{enriched.latency}ms</span>
                          </span>
                        )}
                        {enriched.tokens && (
                          <span className="flex items-center gap-1">
                            <span>📊</span>
                            <span>{enriched.tokens.prompt}p + {enriched.tokens.completion}c = {enriched.tokens.total}t</span>
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
