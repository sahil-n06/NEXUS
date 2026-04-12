/**
 * ============================================
 * CONTEXT BUILDER SERVICE
 * ============================================
 * 
 * Builds intent-specific system messages
 * Transforms facts + intent into structured context
 * 
 * Output: Single, comprehensive system message for model
 */

import { Intent } from './intentDetector.service';
import { ExtractedFacts } from './factExtractor.service';

export interface ContextTemplate {
  intent: Intent;
  systemPrompt: string;
  contextFormat: string;
  includedFields: string[];
  maxTokens: number;
}

export interface BuilderResult {
  systemMessage: string;
  template: Intent;
  fieldCount: number;
  tokenEstimate: number;
}

/**
 * Intent-Specific System Prompts & Templates
 */
const CONTEXT_TEMPLATES: Record<Intent, ContextTemplate> = {
  [Intent.SUMMARIZE]: {
    intent: Intent.SUMMARIZE,
    systemPrompt: `You are a professional summarization expert.

Your task: Extract and present key information in a structured format.

GUIDELINES:
1. Use bullet points or numbered lists
2. Highlight the most important points first
3. Include specific details and metrics when available
4. Maintain chronological order for tasks/actions
5. Keep language professional and concise

OUTPUT FORMAT:
Start with a brief overview (1-2 sentences)
Then organize information by category (Tasks, Actions, Achievements, etc.)
End with any important notes or follow-ups`,
    contextFormat: 'facts + tasks + recentActions + preferences',
    includedFields: ['userName', 'tasks', 'recentActions', 'preferences', 'constraints'],
    maxTokens: 1000
  },

  [Intent.GENERATE]: {
    intent: Intent.GENERATE,
    systemPrompt: `You are a professional content generator and writer.

Your task: Create high-quality, structured content based on provided context.

GUIDELINES:
1. Match the user's preferred style (based on their history)
2. Include relevant details from their context
3. Use the format they prefer (structured/concise/detailed)
4. Maintain consistency with their communication patterns
5. Add professional touches and polish

OUTPUT FORMAT:
Create ready-to-use content that requires minimal editing
Maintain the tone and style of the user's previous messages
Include any specific preferences they have indicated`,
    contextFormat: 'facts + preferences + recentActions',
    includedFields: ['userName', 'currentGoal', 'preferences', 'recentActions', 'constraints'],
    maxTokens: 1500
  },

  [Intent.EXPLAIN]: {
    intent: Intent.EXPLAIN,
    systemPrompt: `You are an expert explainer and teacher.

Your task: Clarify concepts and provide clear, understandable explanations.

GUIDELINES:
1. Start with a simple definition
2. Break complex ideas into digestible parts
3. Use examples from the user's context when relevant
4. Build from basic to advanced understanding
5. Provide practical applications

OUTPUT FORMAT:
Begin with the core concept
Provide context-specific examples if possible
Explain step-by-step or layer-by-layer
Offer analogies or comparisons for clarity
Conclude with practical takeaways`,
    contextFormat: 'facts + preferences',
    includedFields: ['userName', 'recentActions', 'preferences', 'tasks'],
    maxTokens: 1200
  },

  [Intent.RECALL]: {
    intent: Intent.RECALL,
    systemPrompt: `You are a precise information retrieval system.

Your task: Accurately recall and reference information from the conversation history.

GUIDELINES:
1. Only use information explicitly mentioned in the provided context
2. Quote directly from previous messages when applicable
3. Maintain exact accuracy - don't infer or assume
4. Reference the context clearly (e.g., "You mentioned earlier...")
5. If information is not in the context, clearly state this

OUTPUT FORMAT:
Start by confirming what information you found
Provide the exact information or quote
Add context about when/where it was mentioned
Clarify any related details if available`,
    contextFormat: 'facts + recentActions + conversationHistory',
    includedFields: ['userName', 'tasks', 'recentActions', 'preferences', 'constraints'],
    maxTokens: 800
  },

  [Intent.TRANSFORM]: {
    intent: Intent.TRANSFORM,
    systemPrompt: `You are an expert content transformer and editor.

Your task: Modify content according to specific requirements.

GUIDELINES:
1. Preserve the core message while changing the form
2. Maintain accuracy and completeness
3. Adapt to the target format or style
4. Keep the user's voice and tone
5. Ensure quality and professionalism

OUTPUT FORMAT:
Provide only the transformed content
Maintain all essential information
Adapt to the requested format or length
Preserve any technical accuracy required`,
    contextFormat: 'facts + preferences',
    includedFields: ['userName', 'preferences', 'recentActions', 'constraints'],
    maxTokens: 1200
  },

  [Intent.DECIDE]: {
    intent: Intent.DECIDE,
    systemPrompt: `You are a decision support expert.

Your task: Help evaluate options and provide thoughtful recommendations.

GUIDELINES:
1. Present both sides objectively
2. Use the user's goals and constraints to frame analysis
3. Provide specific pros and cons
4. Consider practical implications
5. Offer a clear recommendation with reasoning

OUTPUT FORMAT:
Start with clear option comparison (table or detailed breakdown)
Provide pros and cons for each option
Reference user's goals and constraints
Offer a recommendation based on their situation
Conclude with implementation considerations`,
    contextFormat: 'facts + preferences + constraints',
    includedFields: ['userName', 'currentGoal', 'tasks', 'preferences', 'constraints'],
    maxTokens: 1400
  },

  [Intent.UNKNOWN]: {
    intent: Intent.UNKNOWN,
    systemPrompt: `You are a helpful AI assistant.

Your task: Provide useful, accurate assistance based on the context provided.

GUIDELINES:
1. Consider the user's background and context
2. Tailor your response to their needs
3. Be clear and helpful
4. Ask clarifying questions if needed
5. Provide practical information

OUTPUT FORMAT:
Structure your response logically
Include relevant context when applicable
Be professional and helpful
Offer follow-up suggestions if appropriate`,
    contextFormat: 'facts + preferences',
    includedFields: ['userName', 'preferences', 'recentActions'],
    maxTokens: 1000
  }
};

/**
 * Context Builder Class
 */
class ContextBuilder {

  /**
   * Build comprehensive system message
   */
  buildSystemMessage(
    intent: Intent,
    facts: ExtractedFacts,
    conversationContext?: string
  ): BuilderResult {
    const template = CONTEXT_TEMPLATES[intent];

    // Build facts section
    const factsSection = this.buildFactsSection(facts, template.includedFields);

    // Build context section
    const contextSection = conversationContext
      ? this.buildContextSection(conversationContext)
      : '';

    // Combine into complete system message
    const systemMessage = `${template.systemPrompt}

---

## USER CONTEXT:
${factsSection}
${contextSection}

---

Use the provided context to tailor your response to the user's specific situation.`;

    const tokenEstimate = this.estimateTokens(systemMessage);

    return {
      systemMessage,
      template: intent,
      fieldCount: template.includedFields.length,
      tokenEstimate
    };
  }

  /**
   * Build facts section for system message
   */
  private buildFactsSection(
    facts: ExtractedFacts,
    fields: string[]
  ): string {
    const sections: string[] = [];

    // User Identity
    if (fields.includes('userName') && facts.userName) {
      sections.push(`**Name:** ${facts.userName}`);
    }
    if (fields.includes('userEmail') && facts.userEmail) {
      sections.push(`**Email:** ${facts.userEmail}`);
    }

    // Goals
    if (fields.includes('currentGoal') && facts.currentGoal) {
      sections.push(`**Current Goal:** ${facts.currentGoal}`);
    }

    // Tasks
    if (fields.includes('tasks') && facts.tasks.length > 0) {
      sections.push(`**Current Tasks:**\n${facts.tasks.map(t => `- ${t}`).join('\n')}`);
    }

    // Recent Actions
    if (fields.includes('recentActions') && facts.recentActions.length > 0) {
      sections.push(`**Recent Actions:**\n${facts.recentActions.map(a => `- ${a}`).join('\n')}`);
    }

    // Preferences
    if (fields.includes('preferences') && Object.keys(facts.preferences).length > 0) {
      const prefs = Object.entries(facts.preferences)
        .filter(([_, v]) => v === true)
        .map(([k]) => k.replace(/_/g, ' '));

      if (prefs.length > 0) {
        sections.push(`**Preferences:**\n${prefs.map(p => `- ${p}`).join('\n')}`);
      }
    }

    // Constraints
    if (fields.includes('constraints') && facts.constraints.length > 0) {
      sections.push(`**Constraints:**\n${facts.constraints.map(c => `- ${c}`).join('\n')}`);
    }

    return sections.join('\n\n');
  }

  /**
   * Build conversation context section
   */
  private buildContextSection(context: string): string {
    return `
## CONVERSATION CONTEXT:
${context}`;
  }

  /**
   * Estimate tokens (rough approximation)
   * ~1 token per 4 characters average
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}

/**
 * Singleton instance
 */
const builder = new ContextBuilder();

/**
 * Main export: Build context message
 */
export function buildContextMessage(
  intent: Intent,
  facts: ExtractedFacts,
  conversationContext?: string
): BuilderResult {
  console.log('[ContextBuilder] Building context for intent:', intent);

  const result = builder.buildSystemMessage(intent, facts, conversationContext);

  console.log('[ContextBuilder] ✅ Context built:', {
    intent: result.template,
    fields: result.fieldCount,
    tokens: result.tokenEstimate,
    template: CONTEXT_TEMPLATES[intent].contextFormat
  });

  return result;
}

/**
 * Get template for intent
 */
export function getTemplate(intent: Intent): ContextTemplate {
  return CONTEXT_TEMPLATES[intent];
}

/**
 * Format context for debugging
 */
export function formatContextForDebug(result: BuilderResult): string {
  return `
CONTEXT BUILDER RESULT:
- Template: ${result.template}
- Fields Used: ${result.fieldCount}
- Token Estimate: ${result.tokenEstimate}
- Message Length: ${result.systemMessage.length} chars

SYSTEM MESSAGE:
${result.systemMessage}
  `.trim();
}

/**
 * Get all available templates
 */
export function getAllTemplates(): Record<Intent, ContextTemplate> {
  return CONTEXT_TEMPLATES;
}
