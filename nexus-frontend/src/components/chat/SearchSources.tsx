import React, { useState, useMemo } from 'react';
import {
  Search, Globe, ChevronDown, ChevronUp, ExternalLink,
  CheckCircle2, RotateCw, AlertCircle, Clock, Shield,
  Sparkles, Filter, Hash
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

interface SearchSource {
  title: string;
  url: string;
  snippet?: string;
  source?: string;
  rank?: number;
}

interface SearchStatus {
  text: string;
  status: 'searching' | 'complete' | 'error' | 'warning';
  progress?: number;
}

interface SearchSourcesProps {
  status?: SearchStatus;
  context?: {
    searchResults: string;
    searchQuery: string;
    resultCount: number;
    timestamp: string;
  };
  className?: string;
}

export const SearchSources: React.FC<SearchSourcesProps> = ({ status, context, className }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedSource, setSelectedSource] = useState<number | null>(null);

  // If no status and no context, don't show anything
  if (!status && !context) return null;

  // Parse search results into structured data
  const parsedSources = useMemo(() => {
    if (!context?.searchResults) return [];

    const lines = context.searchResults.split('\n');
    const sources: SearchSource[] = [];
    let currentSource: Partial<SearchSource> = {};

    lines.forEach((line, index) => {
      // 🕵️ Improved matching for source headers: [1] Title OR 1. Title
      // Added support for indented indices
      const sourceMatch = line.match(/^\s*(?:\[(\d+)\]|(\d+)\.)\s*(.+)/);
      const urlMatch = line.match(/URL:\s*(https?:\/\/\S+)/i);

      // Support both "Summary:" and "Content:" for the snippet
      const summaryMatch = line.match(/(?:Summary|Content):\s*(.+)/i);

      if (sourceMatch) {
        // Save previous source if exists and has useful info
        if (currentSource.title && (currentSource.url || currentSource.snippet || currentSource.rank)) {
          sources.push(currentSource as SearchSource);
        }

        // Group 1: [n], Group 2: n., Group 3: Title
        const rank = parseInt(sourceMatch[1] || sourceMatch[2]);
        const title = sourceMatch[3].trim();

        // Skip generic headers that don't look like actual titles
        if (title.toLowerCase() === 'search result' && !urlMatch) {
          currentSource = {};
          return;
        }

        currentSource = {
          rank,
          title
        };
      } else if (urlMatch && currentSource.title) {
        currentSource.url = urlMatch[1];
      } else if (summaryMatch && currentSource.title) {
        const snippet = summaryMatch[1].trim();
        // Don't overwrite if we already have a snippet (prefer Summary over Content if both exist)
        if (!currentSource.snippet || line.toLowerCase().includes('summary:')) {
          currentSource.snippet = snippet;
        }
      } else if (line.trim().startsWith('Source:') && currentSource.title) {
        currentSource.source = line.replace('Source:', '').trim();
      }
    });

    // Add the last source
    if (currentSource.title) {
      sources.push(currentSource as SearchSource);
    }

    return sources;
  }, [context?.searchResults]);

  // Calculate time ago
  const timeAgo = useMemo(() => {
    if (!context?.timestamp) return '';
    try {
      const date = new Date(context.timestamp);
      return formatDistanceToNow(date, { addSuffix: true });
    } catch {
      return '';
    }
  }, [context?.timestamp]);

  // Render status indicator (Thinking/Searching)
  if (status && status.status === 'searching') {
    return (
      <div className={cn("mb-4 overflow-hidden border border-blue-100 dark:border-blue-900 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20", className)}>
        <div className="p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center">
                  <Search className="w-4 h-4 text-white" />
                </div>
                <div className="absolute -top-1 -right-1 w-4 h-4 bg-blue-100 dark:bg-blue-900 rounded-full border-2 border-white dark:border-gray-900 flex items-center justify-center">
                  <Sparkles className="w-2 h-2 text-blue-500" />
                </div>
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                    Searching the web...
                  </span>
                  {status.progress && (
                    <span className="text-xs text-blue-500 dark:text-blue-400">
                      {status.progress}%
                    </span>
                  )}
                </div>
                <div className="text-xs text-blue-600/70 dark:text-blue-400/70">
                  {status.text || 'Finding the best sources for you'}
                </div>
              </div>
            </div>
            <RotateCw className="w-4 h-4 text-blue-500 animate-spin" />
          </div>

          {/* Progress bar */}
          <div className="mt-3">
            <div className="h-1.5 bg-blue-100 dark:bg-blue-900/50 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-300"
                style={{ width: `${status.progress || 30}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-blue-500 dark:text-blue-400 mt-1">
              <span>Initializing</span>
              <span>Fetching sources</span>
              <span>Analyzing</span>
              <span>Complete</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render error status
  if (status && status.status === 'error') {
    return (
      <div className={cn("mb-4 overflow-hidden border border-red-200 dark:border-red-900 rounded-xl bg-red-50/50 dark:bg-red-950/20", className)}>
        <div className="p-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
              <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-red-700 dark:text-red-300">
                Search failed
              </div>
              <div className="text-xs text-red-600/70 dark:text-red-400/70">
                {status.text || 'Unable to fetch web results'}
              </div>
            </div>
            <button className="text-xs text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 px-2 py-1 rounded border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors">
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render runtime warning status
  if (status && status.status === 'warning') {
    return (
      <div className={cn("mb-4 overflow-hidden border border-amber-200 dark:border-amber-900 rounded-xl bg-amber-50/50 dark:bg-amber-950/20", className)}>
        <div className="p-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                Runtime warning
              </div>
              <div className="text-xs text-amber-700/80 dark:text-amber-400/80">
                {status.text || 'This model may run slowly on current hardware, but execution will continue.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render search results summary/sources
  if (!context || !context.searchResults) return null;

  const hasResults = context.resultCount > 0;
  const hasStructuredResults = parsedSources.length > 0;

  return (
    <div className={cn("mb-4 overflow-hidden border border-gray-200 dark:border-gray-800 rounded-xl bg-white dark:bg-gray-900/50 shadow-sm hover:shadow-md transition-shadow duration-200", className)}>
      {/* Header */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="cursor-pointer p-3 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="relative flex-shrink-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center shadow-sm">
                <Globe className="w-4 h-4 text-white" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-100 dark:bg-green-900 rounded-full border-2 border-white dark:border-gray-900 flex items-center justify-center">
                <CheckCircle2 className="w-2.5 h-2.5 text-green-500" />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                  {context.searchQuery}
                </span>
                {hasResults && (
                  <span className="text-xs font-medium bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800 whitespace-nowrap">
                    {parsedSources.length || context.resultCount} sources found
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{timeAgo}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  <span>Verified results</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-3">
            <ChevronDown className={cn(
              "w-4 h-4 text-gray-400 transition-transform duration-200",
              isExpanded && "transform rotate-180"
            )} />
          </div>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="border-t border-gray-100 dark:border-gray-800 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="p-3">
            {/* Source List */}
            {hasStructuredResults ? (
              <div className="space-y-3">
                {parsedSources.slice(0, 5).map((source, index) => (
                  <div
                    key={index}
                    className={cn(
                      "p-3 rounded-lg border transition-all duration-200 cursor-pointer hover:shadow-sm",
                      selectedSource === index
                        ? "border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/20"
                        : "border-gray-100 dark:border-gray-800 hover:border-gray-200 dark:hover:border-gray-700"
                    )}
                    onClick={() => setSelectedSource(selectedSource === index ? null : index)}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0">
                        <div className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-900/30 dark:to-indigo-900/30 flex items-center justify-center">
                          <Hash className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2">
                            {source.title}
                          </h4>
                          <a href={source?.url} target='_blank'>
                            <ExternalLink className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 flex-shrink-0" />
                          </a>
                        </div>

                        <div className="mb-2">
                          <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {source.url?.replace(/^https?:\/\//, '')}
                          </div>
                          {source.source && (
                            <div className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">
                              Source: {source.source}
                            </div>
                          )}
                        </div>

                        {selectedSource === index && source.snippet && (
                          <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                              {source.snippet}
                            </p>
                          </div>
                        )}

                        {source.snippet && selectedSource !== index && (
                          <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">
                            {source.snippet}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                  <Filter className="w-4 h-4 text-gray-400" />
                  <div className="text-sm text-gray-600 dark:text-gray-300">
                    Showing raw search results
                  </div>
                </div>

                <div className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed font-mono whitespace-pre-wrap max-h-60 overflow-y-auto p-3 rounded border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                  {context.searchResults}
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-[10px] text-green-600 dark:text-green-400 uppercase tracking-wider font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Verified Sources</span>
                  </div>
                  <div className="text-[10px] text-gray-400 dark:text-gray-500">
                    • Web search via MCP
                  </div>
                </div>

                {/* <div className="flex items-center gap-3">
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      // Handle refresh/search again
                    }}
                    className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 px-2 py-1 rounded border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center gap-1"
                  >
                    <RotateCw className="w-3 h-3" />
                    Search again
                  </button>
                </div> */}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Collapsed Preview */}
      {!isExpanded && hasStructuredResults && (
        <div className="px-3 pb-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
            {parsedSources.slice(0, 4).map((source, index) => (
              <div
                key={index}
                className="flex-shrink-0 text-xs px-3 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/30 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded(true);
                  setSelectedSource(index);
                }}
              >
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                  <span className="truncate max-w-[120px]">{source.title}</span>
                </div>
              </div>
            ))}
            {parsedSources.length > 4 && (
              <div className="flex-shrink-0 text-xs px-3 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                +{parsedSources.length - 4} more
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
