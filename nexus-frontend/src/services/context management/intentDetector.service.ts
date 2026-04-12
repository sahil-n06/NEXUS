/**
 * ============================================
 * INTENT DETECTOR SERVICE
 * ============================================
 * 
 * Detects user's primary intent from message
 * Maps to appropriate context template
 * 
 * Intents: summarize, generate, explain, recall, transform, decide
 */

export enum Intent {
    SUMMARIZE = 'summarize',
    GENERATE = 'generate',
    EXPLAIN = 'explain',
    RECALL = 'recall',
    TRANSFORM = 'transform',
    DECIDE = 'decide',
    UNKNOWN = 'unknown'
}

export interface IntentResult {
    intent: Intent;
    confidence: number;
    keywords: string[];
    trigger: string;
}

/**
 * Intent Pattern Matching Rules
 */
const INTENT_PATTERNS: Record<Intent, { keywords: string[]; patterns: RegExp[] }> = {
    [Intent.SUMMARIZE]: {
        keywords: ['summarize', 'summary', 'recap', 'overview', 'eod', 'end of day', 'daily', 'quick summary'],
        patterns: [
            /summarize|summary|recap|overview/i,
            /eod|end\s+of\s+day/i,
            /daily\s+(?:summary|update|report)/i,
            /what\s+(?:did|have)\s+(?:i|we)\s+(?:do|accomplish)/i,
        ]
    },

    [Intent.GENERATE]: {
        keywords: ['generate', 'create', 'write', 'draft', 'compose', 'make', 'build'],
        patterns: [
            /(?:generate|create|write|draft|compose)\s+(?:a\s+)?(?:email|report|summary|document|code|script|plan)/i,
            /help\s+(?:me\s+)?(?:write|draft|create)/i,
            /make\s+me\s+a/i,
            /create\s+(?:an?|the)\s+/i,
        ]
    },

    [Intent.EXPLAIN]: {
        keywords: ['explain', 'what is', 'how does', 'why', 'understand', 'clarify', 'break down'],
        patterns: [
            /(?:explain|clarify|break\s+down|help\s+me\s+understand)\s+/i,
            /what\s+(?:is|are|does|happen)/i,
            /how\s+(?:does|do|would|can)/i,
            /why\s+(?:is|did|do)/i,
            /help\s+me\s+understand/i,
        ],
    },

    [Intent.RECALL]: {
        keywords: ['remember', 'what did', 'did i say', 'mentioned', 'said', 'told', 'previous', 'earlier', 'before'],
        patterns: [
            /(?:remember|recall|what\s+(?:did|have)\s+i)\s+/i,
            /did\s+(?:i\s+)?(?:say|tell|mention)/i,
            /(?:what|when|where)\s+(?:did|have)\s+i/i,
            /(?:mentioned|told|said)\s+(?:before|earlier|previously)/i,
            /from\s+(?:earlier|before|previous)/i,
        ]
    },

    [Intent.TRANSFORM]: {
        keywords: ['rewrite', 'shorten', 'expand', 'simplify', 'convert', 'translate', 'change', 'refactor'],
        patterns: [
            /(?:rewrite|shorten|expand|simplify|convert|translate|refactor|rephrase)\s+/i,
            /make\s+it\s+(?:shorter|longer|simpler|more\s+complex)/i,
            /convert\s+(?:this|it|the)\s+(?:to|into)/i,
            /change\s+(?:this|it|the)/i,
        ]
    },

    [Intent.DECIDE]: {
        keywords: ['compare', 'which', 'better', 'pros and cons', 'decision', 'choose', 'recommend'],
        patterns: [
            /(?:compare|which\s+(?:is|one|option)|better|worse)/i,
            /pros\s+and\s+cons/i,
            /should\s+i\s+(?:choose|pick|use)/i,
            /(?:recommendation|advise|suggest)\s+/i,
            /what\'?s\s+(?:better|best)/i,
        ]
    },
    [Intent.UNKNOWN]: {
        keywords: [],
        patterns: []
    },
};

/**
 * Intent Detector Class
 */
class IntentDetector {

    /**
     * Detect intent from message
     */
    detect(message: string): IntentResult {
        let maxConfidence = 0;
        let detectedIntent = Intent.UNKNOWN;
        let triggeringKeyword = '';
        let matchedKeywords: string[] = [];

        // Test each intent
        for (const [intent, rules] of Object.entries(INTENT_PATTERNS)) {
            // Pattern matching
            for (const pattern of rules.patterns) {
                if (pattern.test(message)) {
                    const matchQuality = this.calculateMatchQuality(message, rules.keywords);

                    if (matchQuality > maxConfidence) {
                        maxConfidence = matchQuality;
                        detectedIntent = intent as Intent;
                        triggeringKeyword = rules.keywords[0];
                        matchedKeywords = rules.keywords.filter(kw =>
                            message.toLowerCase().includes(kw)
                        );
                    }
                }
            }
        }

        // Fallback: keyword matching if no pattern matched
        if (maxConfidence === 0) {
            for (const [intent, rules] of Object.entries(INTENT_PATTERNS)) {
                for (const keyword of rules.keywords) {
                    if (message.toLowerCase().includes(keyword)) {
                        const matchQuality = this.calculateMatchQuality(message, rules.keywords);
                        if (matchQuality > maxConfidence) {
                            maxConfidence = matchQuality;
                            detectedIntent = intent as Intent;
                            triggeringKeyword = keyword;
                            matchedKeywords = rules.keywords.filter(kw =>
                                message.toLowerCase().includes(kw)
                            );
                        }
                    }
                }
            }
        }

        return {
            intent: detectedIntent,
            confidence: Math.min(maxConfidence, 1),
            keywords: matchedKeywords,
            trigger: triggeringKeyword
        };
    }

    /**
     * Calculate match quality score
     */
    private calculateMatchQuality(message: string, keywords: string[]): number {
        const msgLower = message.toLowerCase();

        // Find how many keywords are in the message
        const matchCount = keywords.filter(kw => msgLower.includes(kw)).length;

        // Higher match count = higher confidence
        // But cap at 1.0
        return Math.min(0.5 + (matchCount * 0.2), 1.0);
    }

    /**
     * Get context for specific intent
     */
    getIntentContext(intent: Intent): string {
        const contexts: Record<Intent, string> = {
            [Intent.SUMMARIZE]: 'Summarization - Extract and present key points',
            [Intent.GENERATE]: 'Content Generation - Create new content',
            [Intent.EXPLAIN]: 'Explanation - Clarify concepts and ideas',
            [Intent.RECALL]: 'Recall - Reference previous conversation',
            [Intent.TRANSFORM]: 'Transformation - Modify existing content',
            [Intent.DECIDE]: 'Decision Support - Compare and recommend',
            [Intent.UNKNOWN]: 'General Assistance'
        };

        return contexts[intent];
    }
}

/**
 * Singleton instance
 */
const detector = new IntentDetector();

/**
 * Main detection function
 */
export function detectIntent(message: string): IntentResult {
    console.log('[IntentDetector] Analyzing message:', message.substring(0, 50) + '...');

    const result = detector.detect(message);

    console.log('[IntentDetector] ✅ Intent detected:', {
        intent: result.intent,
        confidence: (result.confidence * 100).toFixed(1) + '%',
        keywords: result.keywords,
        trigger: result.trigger
    });

    return result;
}

/**
 * Get readable intent description
 */
export function getIntentDescription(intent: Intent): string {
    return detector.getIntentContext(intent);
}

/**
 * Helper: Multi-intent detection (for complex messages)
 * Returns top 3 intents with confidence scores
 */
export function detectMultipleIntents(message: string): IntentResult[] {
    const results: IntentResult[] = [];

    // Detect primary intent
    const primary = detector.detect(message);
    results.push(primary);

    // For complex messages, try secondary intents
    // This is useful when a message has multiple requests
    const keywords = primary.keywords;
    if (keywords.length > 2) {
        // Message seems complex, offer alternatives
        for (const keyword of keywords) {
            const altMessage = message.replace(keyword, '');
            const secondary = detector.detect(altMessage);

            if (secondary.intent !== primary.intent && !results.some(r => r.intent === secondary.intent)) {
                results.push(secondary);
            }
        }
    }

    // Sort by confidence and return top 3
    return results
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 3);
}

/**
 * Intent validation helper
 */
export function isHighConfidenceIntent(result: IntentResult): boolean {
    return result.intent !== Intent.UNKNOWN && result.confidence >= 0.6;
}
