/**
 * ============================================
 * FACT EXTRACTOR SERVICE
 * ============================================
 * 
 * Extracts structured facts from raw chat messages
 * Uses rule-based approach (80% coverage) + optional AI refinement
 * 
 * Output: Clean, structured facts for context building
 */

export interface ExtractedFacts {
  // User Identity
  userName?: string;
  userEmail?: string;
  
  // Work/Tasks
  tasks: string[];
  recentActions: string[];
  currentGoal?: string;
  
  // Preferences & Context
  preferences: Record<string, any>;
  constraints: string[];
  
  // Metadata
  extractedAt: number;
  confidence: number; // 0-1, triggers AI refinement if < 0.8
  source: 'rules' | 'ai' | 'hybrid';
}

export interface Message {
  role: 'user' | 'assistant' | 'model';
  content: string;
  sender?: 'user' | 'model';
  timestamp?: number;
}

/**
 * RULE-BASED FACT EXTRACTION
 * 
 * Pattern matching for common user patterns
 * No API calls, instant processing
 */
class RuleBasedExtractor {
  
  /**
   * Extract user identity information
   */
  private extractIdentity(messages: Message[]): {
    userName?: string;
    userEmail?: string;
  } {
    const userMessages = messages
      .filter(m => m.role === 'user' || m.sender === 'user')
      .map(m => m.content.toLowerCase());
    
    const fullText = userMessages.join(' ');
    
    // Pattern: "my name is [X]" or "i'm [X]" or "call me [X]"
    const nameMatch = fullText.match(
      /(?:my name is|i'm|i am|call me)\s+([a-z\s]+?)(?:\.|,|and|$)/i
    );
    
    const userName = nameMatch?.[1]?.trim();
    
    // Pattern: "email is [X]" or "[X]@[X].com"
    const emailMatch = fullText.match(/([a-zA-Z0-9._%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const userEmail = emailMatch?.[1];
    
    return { userName, userEmail };
  }

  /**
   * Extract tasks and work items
   */
  private extractTasks(messages: Message[]): string[] {
    const userMessages = messages
      .filter(m => m.role === 'user' || m.sender === 'user')
      .map(m => m.content);
    
    const tasks: string[] = [];
    const fullText = userMessages.join('\n');
    
    // Pattern 1: "feat:" or "feature:"
    const featMatches = fullText.match(/feat[ure]*:\s*(.+?)(?:\n|$)/gi);
    if (featMatches) {
      tasks.push(
        ...featMatches.map(m => 
          m.replace(/feat[ure]*:\s*/i, '').trim()
        )
      );
    }
    
    // Pattern 2: "working on [X]" or "building [X]"
    const actionMatches = fullText.match(
      /(?:working on|building|implementing|created|fixed)\s+(.+?)(?:\.|,|and|$)/gi
    );
    if (actionMatches) {
      tasks.push(
        ...actionMatches.map(m => 
          m.replace(/(?:working on|building|implementing|created|fixed)\s+/i, '').trim()
        )
      );
    }
    
    // Pattern 3: "TODO:" or "TASK:"
    const todoMatches = fullText.match(/(?:todo|task):\s*(.+?)(?:\n|$)/gi);
    if (todoMatches) {
      tasks.push(
        ...todoMatches.map(m => 
          m.replace(/(?:todo|task):\s*/i, '').trim()
        )
      );
    }
    
    // De-duplicate
    return Array.from(new Set(tasks.filter(t => t.length > 0)));
  }

  /**
   * Extract recent actions/accomplishments
   */
  private extractRecentActions(messages: Message[]): string[] {
    const userMessages = messages
      .filter(m => m.role === 'user' || m.sender === 'user')
      .map(m => m.content);
    
    const actions: string[] = [];
    const fullText = userMessages.join('\n');
    
    // Pattern 1: Bullet points with dashes
    const bulletMatches = fullText.match(/^>\s*(.+?)$/gm);
    if (bulletMatches) {
      actions.push(
        ...bulletMatches.map(m => 
          m.replace(/^>\s*/, '').trim()
        )
      );
    }
    
    // Pattern 2: "completed [X]" or "finished [X]"
    const completedMatches = fullText.match(
      /(?:completed|finished|delivered|shipped|released)\s+(.+?)(?:\.|,|$)/gi
    );
    if (completedMatches) {
      actions.push(
        ...completedMatches.map(m => 
          m.replace(/(?:completed|finished|delivered|shipped|released)\s+/i, '').trim()
        )
      );
    }
    
    // Pattern 3: "fixed [X]" or "resolved [X]"
    const fixedMatches = fullText.match(
      /(?:fixed|resolved|patched|handled)\s+(.+?)(?:\.|,|$)/gi
    );
    if (fixedMatches) {
      actions.push(
        ...fixedMatches.map(m => 
          m.replace(/(?:fixed|resolved|patched|handled)\s+/i, '').trim()
        )
      );
    }
    
    return Array.from(new Set(actions.filter(a => a.length > 0)));
  }

  /**
   * Extract user preferences and patterns
   */
  private extractPreferences(messages: Message[]): Record<string, any> {
    const fullText = messages
      .filter(m => m.role === 'user' || m.sender === 'user')
      .map(m => m.content.toLowerCase())
      .join(' ');
    
    const preferences: Record<string, any> = {
      prefers_structured_output: /(?:point\s*wise|bullet|structured|organized)/i.test(fullText),
      prefers_code_examples: /(?:example|code|snippet|how to)/i.test(fullText),
      prefers_concise: /(?:brief|short|concise|summarize)/i.test(fullText),
      prefers_detailed: /(?:detailed|elaborate|full|complete|comprehensive)/i.test(fullText),
      uses_eod_format: /(?:eod|end of day|daily|summary)/i.test(fullText),
      needs_team_updates: /(?:team|teams|update|share)/i.test(fullText),
    };
    
    return preferences;
  }

  /**
   * Extract constraints and requirements
   */
  private extractConstraints(messages: Message[]): string[] {
    const fullText = messages
      .filter(m => m.role === 'user' || m.sender === 'user')
      .map(m => m.content)
      .join('\n');
    
    const constraints: string[] = [];
    
    // Pattern: "urgent" or "asap" or "by [DATE]"
    if (/(?:urgent|asap|immediately|ASAP)/i.test(fullText)) {
      constraints.push('urgent_priority');
    }
    
    // Pattern: "don't" or "avoid" or "never"
    const avoidMatches = fullText.match(/(?:don't|avoid|never|don't include)\s+(.+?)(?:\.|,|$)/gi);
    if (avoidMatches) {
      constraints.push(
        ...avoidMatches.map(m => 
          `avoid_${m.replace(/(?:don't|avoid|never|don't include)\s+/i, '').trim()}`
        )
      );
    }
    
    // Pattern: "only" or "just" (for limitations)
    if (/(?:only|just)\s+(?:need|want|use)/i.test(fullText)) {
      constraints.push('limited_scope');
    }
    
    return constraints;
  }

  /**
   * Calculate confidence score
   */
  private calculateConfidence(facts: Omit<ExtractedFacts, 'extractedAt' | 'confidence' | 'source'>): number {
    let score = 0;
    let maxScore = 0;
    
    // Identity (20 points)
    if (facts.userName) score += 20;
    maxScore += 20;
    
    // Tasks (30 points)
    score += Math.min(facts.tasks.length * 10, 30);
    maxScore += 30;
    
    // Recent Actions (20 points)
    score += Math.min(facts.recentActions.length * 10, 20);
    maxScore += 20;
    
    // Preferences (20 points)
    const prefCount = Object.values(facts.preferences).filter(v => v === true).length;
    score += Math.min(prefCount * 10, 20);
    maxScore += 20;
    
    // Constraints (10 points)
    score += Math.min(facts.constraints.length * 5, 10);
    maxScore += 10;
    
    return maxScore > 0 ? score / maxScore : 0;
  }

  /**
   * Main extraction method
   */
  extract(messages: Message[]): Omit<ExtractedFacts, 'source'> {
    const identity = this.extractIdentity(messages);
    const tasks = this.extractTasks(messages);
    const recentActions = this.extractRecentActions(messages);
    const preferences = this.extractPreferences(messages);
    const constraints = this.extractConstraints(messages);
    
    const facts = {
      ...identity,
      tasks,
      recentActions,
      preferences,
      constraints,
      extractedAt: Date.now(),
    };
    
    const confidence = this.calculateConfidence(facts);
    
    return { ...facts, confidence };
  }
}

/**
 * MAIN EXPORT
 */
const ruleExtractor = new RuleBasedExtractor();

/**
 * Extract facts from messages using rule-based approach
 * 
 * @param messages - Array of chat messages
 * @returns Extracted facts with confidence score
 */
export function extractFactsFromMessages(messages: Message[]): ExtractedFacts {
  console.log('[FactExtractor] Starting extraction from', messages.length, 'messages');
  
  const result = ruleExtractor.extract(messages);
  
  console.log('[FactExtractor] ✅ Extraction complete:', {
    userName: result.userName,
    taskCount: result.tasks.length,
    actionCount: result.recentActions.length,
    confidence: (result.confidence * 100).toFixed(1) + '%',
    source: 'rules'
  });
  
  return {
    ...result,
    source: 'rules'
  };
}

/**
 * Get only user messages for processing
 */
export function getUserMessages(messages: Message[]): Message[] {
  return messages.filter(m => m.role === 'user' || m.sender === 'user');
}

/**
 * Format extracted facts for logging/debugging
 */
export function formatFactsForDebug(facts: ExtractedFacts): string {
  return `
EXTRACTED FACTS:
- Name: ${facts.userName || 'Unknown'}
- Email: ${facts.userEmail || 'Unknown'}
- Tasks (${facts.tasks.length}): ${facts.tasks.join(', ') || 'None'}
- Actions (${facts.recentActions.length}): ${facts.recentActions.join(', ') || 'None'}
- Goal: ${facts.currentGoal || 'Not specified'}
- Confidence: ${(facts.confidence * 100).toFixed(1)}%
- Source: ${facts.source}
  `.trim();
}
