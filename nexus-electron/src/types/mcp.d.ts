/**
 * MCP (Model Context Protocol) Type Definitions
 * Defines interfaces for web search functionality
 */

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

export interface WebSearchResult {
  title: string;
  url: string;
  body: string;
  source: string;
}

export interface MCPSearchRequest {
  query: string;
  maxResults?: number;
  timeframe?: 'day' | 'week' | 'month' | 'year';
}

export interface MCPSearchResponse {
  results: WebSearchResult[];
  query: string;
  timestamp: number;
  cached: boolean;
}
