/**
 * Web Search Context Builder
 * 
 * Creates a CLEAN, MINIMAL system prompt for web search enabled requests
 * - No conversation history bloat
 * - Focus on current query + web context
 * - Optimized for real-time search results
 */

export interface WebSearchSystemPrompt {
  systemPrompt: string;
  context: {
    mode: 'web-search';
    enableWebSearch: true;
    timestamp: string;
    intent: 'real-time-query';
  };
}

/**
 * Build clean system prompt for web search mode
 * Minimal instructions + search context injection point
 */
export function buildWebSearchSystemPrompt(
  userQuery: string,
  userName?: string
): WebSearchSystemPrompt {
  const timestamp = new Date().toISOString();

  // CLEAN & MINIMAL - No conversation history, no bloat
  const systemPrompt = `You are a helpful AI assistant with real-time web search capabilities.

**Your Task:**
Provide accurate, current information based on the user's query and web search results.

**Instructions:**
1. Use the provided web search results to give accurate, up-to-date answers
2. Cite sources when relevant
3. Be concise and direct
4. Focus on answering the specific question asked

${userName ? `\n**User:** ${userName}` : ''}

**Query:** ${userQuery}

---

Now provide your response based on the search results and context provided.`;

  return {
    systemPrompt,
    context: {
      mode: 'web-search',
      enableWebSearch: true,
      timestamp,
      intent: 'real-time-query'
    }
  };
}

/**
 * Build web search injection prompt
 * Injected right before Ollama receives the message
 */
export function buildWebSearchInjectionPrompt(
  searchResults: string,
  searchQuery: string
): string {
  return `📚 **Current Web Search Results** (Dated: ${new Date().toISOString()}):

Search Query: "${searchQuery}"

${searchResults}

---

Use these search results to inform your response. Prioritize current information.`;
}

/**
 * Check if web search is beneficial for this query
 * Returns true if query seems to ask for current/factual information
 */
export function shouldEnableWebSearch(query: string): boolean {
  const currentInfoKeywords = [
    'current',
    'latest',
    'today',
    'now',
    'recent',
    'news',
    'who is',
    'what is',
    'when is',
    'where is',
    'how much',
    'how many',
    'price',
    'stock',
    'weather',
    'time',
    'date',
    'president',
    'minister',
    'pm',
    'ceo',
    'died',
    'passed away',
    '2024',
    '2025',
    '2026'
  ];

  const lowerQuery = query.toLowerCase();
  return currentInfoKeywords.some(keyword => lowerQuery.includes(keyword));
}

/**
 * Format web search results for injection into prompt
 */
export function formatSearchResultsForPrompt(results: any[]): string {
  if (!results || results.length === 0) {
    return 'No search results found.';
  }

  return results
    .map((result, index) => {
      const title = result.title || 'Untitled';
      const url = result.url || 'No URL';
      const snippet = result.snippet || result.content || 'No description';
      
      return `${index + 1}. **${title}**\n   URL: ${url}\n   Summary: ${snippet}`;
    })
    .join('\n\n');
}
