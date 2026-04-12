/**
 * Web Search Context Builder (Backend)
 * 
 * Builds CLEAN system prompts specifically for web search mode
 * - Minimal instructions
 * - No conversation clutter
 * - Focused on current query + web results
 */

export interface WebSearchPromptOptions {
  userQuery: string;
  userName?: string;
  userEmail?: string;
}

export interface WebSearchContextInjection {
  searchResults: string;
  searchQuery: string;
  resultCount: number;
  timestamp: string;
}

/**
 * Build clean system prompt for web search requests
 * Much simpler than normal context builder
 */
export function buildWebSearchSystemPrompt(options: WebSearchPromptOptions): string {
  const { userQuery, userName } = options;

  return `You are a helpful AI assistant with access to current web search results.

**Your Task:**
Provide accurate, current information based on the user's query and the web search results provided.

**Guidelines:**
1. Answer the specific question asked
2. Use the web search results to provide accurate, up-to-date information
3. Cite sources when relevant
4. Be concise and direct
5. If search results don't contain the answer, say so

${userName ? `\n**User:** ${userName}` : ''}

---

**Query:** ${userQuery}

Now provide your response using the search results below.`;
}

/**
 * Build web search results injection
 * This gets injected as a system message before user query
 */
export function buildWebSearchResultsInjection(results: {
  content: string;
  count: number;
  query: string;
}): string {
  return `📚 **Web Search Results** (${results.count} results found)

**Search Query:** "${results.query}"

${results.content}

---

Use these search results to provide accurate information.`;
}

/**
 * Extract search results from MCP response
 * Converts MCP tool response to clean format
 */
export function extractSearchResultsFromMCP(mcpResponse: any): WebSearchContextInjection {
  const timestamp = new Date().toISOString();
  
  // mcpResponse from MCPService.search is { results: WebSearchResult[], query: string }
  const results = mcpResponse?.results || [];
  
  // Format results as text for injection
  let searchContent = '';
  if (results.length > 0) {
    searchContent = results.map((r: any, i: number) => {
      return `[${i + 1}] ${r.title}\nSource: ${r.url || 'Web'}\nContent: ${r.body}\n`;
    }).join('\n---\n\n');
  } else {
    searchContent = "No results found for this query.";
  }

  return {
    searchResults: searchContent,
    searchQuery: mcpResponse?.query || 'Unknown',
    resultCount: results.length,
    timestamp
  };
}

/**
 * 🎯 UNIFIED CONTEXT BUILDER - Single system message for local models
 * Combines instructions + search results to prevent model confusion
 */
export function buildUnifiedWebSearchPrompt(options: {
  userQuery: string;
  searchContext: WebSearchContextInjection;
  userName?: string;
}): string {
  const { userQuery, searchContext, userName } = options;

  return `# AI ASSISTANT WITH WEB SEARCH ACCESS

You are a helpful AI assistant with access to current web search results.

## CITATION RULES
- Use [1], [2], [3] format to cite sources
- Always cite when using information from search results
- If results don't contain the answer, state that clearly

## RESPONSE GUIDELINES
1. Answer the specific question asked
2. Use search results to provide accurate, up-to-date information  
3. Be concise and direct
4. Prioritize recent/authoritative sources

${userName ? `\n**User:** ${userName}` : ''}

## CURRENT SEARCH CONTEXT
**Search Query:** "${userQuery}"
**Search Timestamp:** ${searchContext.timestamp}
**Results Found:** ${searchContext.resultCount}

--- VERIFIED SOURCES ---
${searchContext.searchResults}
--- END OF SOURCES ---

## YOUR TASK
Answer the user's query using strictly the search results provided above. Cite sources using [n] format.`;
}

/**
 * Build complete web search context message
 * This is the ACTUAL message that goes into the message history
 */
export function buildWebSearchContextMessage(injection: WebSearchContextInjection): {
  role: 'system';
  content: string;
} {
  return {
    role: 'system',
    content: buildWebSearchResultsInjection({
      content: injection.searchResults,
      query: injection.searchQuery,
      count: injection.resultCount
    })
  };
}

/**
 * Check message should use web search
 * Based on entitlements and query type
 */
export function shouldUseWebSearch(
  query: string,
  enableWebSearch: boolean,
  userEntitlements?: { webSearch?: boolean }
): boolean {
  // Check if user has web search entitlement
  const hasEntitlement = userEntitlements?.webSearch !== false;
  
  // Check if user enabled it
  const userEnabled = enableWebSearch === true;
  
  // Check if query type suggests web search benefit
  const benefitsFromSearch = detectSearchBenefitQuery(query);

  return hasEntitlement && userEnabled && benefitsFromSearch;
}

/**
 * Detect if query would benefit from web search
 */
function detectSearchBenefitQuery(query: string): boolean {
  const searchKeywords = [
    'current',
    'latest',
    'today',
    'now',
    'recent',
    'news',
    'who is',
    'what is the',
    'when was',
    'where is',
    'how much',
    'how many',
    'price of',
    'cost of',
    'stock',
    'weather',
    'time in',
    'president',
    'minister',
    'pm',
    'ceo',
    'passed away',
    'died',
    '202[4-6]'
  ];

  const lowerQuery = query.toLowerCase();
  return searchKeywords.some(keyword => lowerQuery.includes(keyword));
}
