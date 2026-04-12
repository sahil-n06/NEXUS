import { useState, useRef, useCallback, useEffect } from "react";
import * as smartChat from "@/services/smartChat.service";
import { streamGenerate } from "@/services/ollama";
import {
  sendMessageToApiModel,
  isApiModel,
  extractProviderFromModelId,
  type ChatCompletionPayload
} from "@/services/apiChat.service";
import { 
  getModelSource, 
  stripModelSourcePrefix 
} from "@/services/modelRouting.service";
import { useProfile } from "@/hooks/useProfile";
import { useApp } from "@/hooks/useApp";
import type { UserProfile } from "@/hooks/useProfile";
import { useCompareStore } from "@/stores/useCompareStore";
import { useConversationStore } from "@/stores/useConversationStore";
import { useMessageStore } from "@/stores/useMessageStore";
import telemetryService from "@/services/telemetry";

// ========================================
// USER MEMORY SYSTEM — Persistent AI Context
// ========================================

/**
 * Full user memory document stored in SQLite.
 * Grows richer with every conversation, survives model switches.
 */
interface UserMemory {
  // Human-readable summary auto-generated from patterns
  summary: string;
  // Tech stack & domain expertise (frequency-weighted)
  skills: Record<string, number>; // skill -> mention_count
  // Active projects & goals (newest first)
  recent_goals: string[];
  // Domain areas (backend, ML, mobile, etc.)
  domains: string[];
  // Detected communication style
  style: 'terse' | 'detailed' | 'exploratory' | 'unknown';
  // Language preference detected from code snippets / questions
  primary_language: string;
  // Tracked question patterns (what does user ask about most)
  question_themes: string[];
  // Raw conversation count
  conversation_count: number;
  last_updated: string;
}

/** Canonical skill vocabulary (normalises aliases) */
const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript', ts: 'typescript', 'node.js': 'nodejs', 'node': 'nodejs',
  'react.js': 'react', 'vue.js': 'vue', 'next.js': 'nextjs', 'nuxt.js': 'nuxtjs',
  py: 'python', 'ml': 'machine learning', 'dl': 'deep learning',
  k8s: 'kubernetes', 'kube': 'kubernetes', pg: 'postgresql', 'psql': 'postgresql',
  'mongo': 'mongodb', 'gql': 'graphql', tf: 'tensorflow', 'pt': 'pytorch',
};

/** Skill patterns with category weights */
const SKILL_PATTERNS: { pattern: RegExp; skills: string[]; weight: number }[] = [
  // Languages
  { pattern: /\b(javascript|typescript|python|java|kotlin|swift|rust|go|golang|c\+\+|csharp|ruby|php|dart|scala|elixir)\b/gi, skills: [], weight: 2 },
  // Frontend
  { pattern: /\b(react|vue|angular|svelte|nextjs|nuxtjs|remix|vite|webpack|tailwind|tailwindcss)\b/gi, skills: [], weight: 1.5 },
  // Backend
  { pattern: /\b(nodejs|express|fastapi|django|flask|rails|springboot|nestjs|hono|fastify|laravel)\b/gi, skills: [], weight: 1.5 },
  // Databases
  { pattern: /\b(postgresql|mysql|sqlite|mongodb|redis|dynamodb|supabase|firebase|prisma|drizzle|typeorm)\b/gi, skills: [], weight: 1.5 },
  // Cloud / DevOps
  { pattern: /\b(docker|kubernetes|aws|gcp|azure|terraform|ci\/cd|github actions|vercel|netlify)\b/gi, skills: [], weight: 1 },
  // AI / ML
  { pattern: /\b(pytorch|tensorflow|llm|transformers|langchain|openai|huggingface|ollama|llama|mistral|gemini|gpt|rag|embeddings|fine.?tuning)\b/gi, skills: [], weight: 2 },
  // Mobile
  { pattern: /\b(react native|flutter|swiftui|jetpack compose|expo|ios|android)\b/gi, skills: [], weight: 1.5 },
  // Testing
  { pattern: /\b(jest|vitest|playwright|cypress|testing library|pytest|junit)\b/gi, skills: [], weight: 1 },
  // Architecture
  { pattern: /\b(microservices|monorepo|serverless|rest api|graphql|websocket|grpc|event.?driven|ddd|clean architecture)\b/gi, skills: [], weight: 1 },
];

/** Goal extraction patterns (descending specificity) */
const GOAL_PATTERNS: RegExp[] = [
  /(?:i(?:'m| am) (?:working on|building|creating|developing|making))\s+(?:an?\s+)?(.{8,90}?)(?:\.|,|\?|$)/gi,
  /(?:i want to|i need to|i(?:'d| would) like to|trying to|need help (?:with|building|creating))\s+(.{8,90}?)(?:\.|,|\?|$)/gi,
  /(?:build|create|develop|make|implement|write)\s+(?:an?\s+)?(.{5,70}?)(?:\s+(?:app|system|tool|website|api|service|feature|component|function))/gi,
  /(?:the project is|my project|our project|working on a project)\s+(?:to|for|about|that)?\s*(.{8,80}?)(?:\.|,|$)/gi,
];

/** Domain classifier */
const DOMAIN_KEYWORDS: Record<string, RegExp> = {
  'web development':    /\b(frontend|backend|fullstack|react|vue|angular|html|css|web app)\b/gi,
  'mobile':             /\b(ios|android|flutter|react native|swiftui|mobile app)\b/gi,
  'machine learning':   /\b(ml|ai|llm|model|neural|pytorch|tensorflow|training|inference|dataset)\b/gi,
  'devops':             /\b(docker|kubernetes|ci\/cd|pipeline|deploy|infrastructure|terraform|helm)\b/gi,
  'data engineering':   /\b(etl|pipeline|spark|kafka|airflow|dbt|warehouse|pandas|polars)\b/gi,
  'security':           /\b(security|auth|jwt|oauth|encryption|penetration|vulnerability|zero.?trust)\b/gi,
  'game development':   /\b(unity|unreal|game|shader|physics|rendering|godot)\b/gi,
  'systems programming':/\b(rust|c\+\+|memory|threading|concurrency|low.?level|kernel|embedded)\b/gi,
};

/** Communication style detection */
function detectStyle(message: string): 'terse' | 'detailed' | 'exploratory' | 'unknown' {
  const wordCount = message.trim().split(/\s+/).length;
  const hasQuestions = (message.match(/\?/g) || []).length > 2;
  const hasCodeBlocks = /```/.test(message);

  if (wordCount < 15) return 'terse';
  if (hasCodeBlocks || wordCount > 80) return 'detailed';
  if (hasQuestions) return 'exploratory';
  return 'unknown';
}

/** Detect primary programming language from message */
function detectPrimaryLanguage(message: string): string {
  const lang_scores: Record<string, number> = {};
  const langs = ['python', 'javascript', 'typescript', 'java', 'rust', 'go', 'swift', 'kotlin', 'ruby', 'php'];

  for (const lang of langs) {
    const matches = message.match(new RegExp(`\\b${lang}\\b`, 'gi'));
    if (matches) lang_scores[lang] = (lang_scores[lang] || 0) + matches.length;
  }

  const top = Object.entries(lang_scores).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : '';
}

/** Detect high-level question themes */
function detectQuestionThemes(message: string): string[] {
  const themes: string[] = [];

  if (/\b(how do i|how to|how does|what is the best way)\b/gi.test(message)) themes.push('how-to');
  if (/\b(fix|bug|error|issue|not working|broken|exception|crash)\b/gi.test(message)) themes.push('debugging');
  if (/\b(why|explain|understand|what is|what does|concept)\b/gi.test(message)) themes.push('conceptual');
  if (/\b(review|better|improve|optimize|refactor|feedback|suggestion)\b/gi.test(message)) themes.push('code-review');
  if (/\b(generate|write|create|code|implement|function|class|component)\b/gi.test(message)) themes.push('code-generation');
  if (/\b(compare|difference|vs|versus|which|choose|should i use)\b/gi.test(message)) themes.push('comparison');
  if (/\b(architecture|design|structure|pattern|best practice|approach)\b/gi.test(message)) themes.push('architecture');

  return themes;
}

/**
 * Extracts all memory-relevant signals from a single user message.
 * High-fidelity extraction via regex pattern library.
 */
function extractMemoryInsights(userMessage: string): Partial<UserMemory> & { topics: string[] } {
  const skills: Record<string, number> = {};
  const topics: string[] = [];

  // Extract skills with frequency weighting
  for (const { pattern, weight } of SKILL_PATTERNS) {
    const p = new RegExp(pattern.source, pattern.flags);
    let m;
    while ((m = p.exec(userMessage)) !== null) {
      const raw = m[0].toLowerCase().trim();
      const canonical = SKILL_ALIASES[raw] ?? raw;
      skills[canonical] = (skills[canonical] || 0) + weight;
      topics.push(canonical);
    }
  }

  // Extract goals
  const recent_goals: string[] = [];
  for (const pattern of GOAL_PATTERNS) {
    const p = new RegExp(pattern.source, pattern.flags);
    let m;
    while ((m = p.exec(userMessage)) !== null) {
      const goal = m[1]?.trim();
      if (goal && goal.length >= 8 && goal.length <= 120) {
        recent_goals.push(goal.charAt(0).toUpperCase() + goal.slice(1));
      }
    }
  }

  // Extract domains
  const domains: string[] = [];
  for (const [domain, pattern] of Object.entries(DOMAIN_KEYWORDS)) {
    if (pattern.test(userMessage)) domains.push(domain);
  }

  // Communication meta-signals
  const style = detectStyle(userMessage);
  const primary_language = detectPrimaryLanguage(userMessage);
  const question_themes = detectQuestionThemes(userMessage);

  return {
    skills,
    topics: [...new Set(topics)],
    recent_goals: [...new Set(recent_goals)],
    domains: [...new Set(domains)],
    style: style === 'unknown' ? undefined : style,
    primary_language: primary_language || undefined,
    question_themes: [...new Set(question_themes)],
  } as any;
}

/**
 * Auto-generate a concise, human-readable summary from the memory document.
 * Called after enough data has accumulated.
 */
function generateMemorySummary(memory: UserMemory): string {
  const parts: string[] = [];

  // Determine top skills (top 5 by score)
  const topSkills = Object.entries(memory.skills)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([s]) => s);

  if (topSkills.length > 0) {
    parts.push(`Works with ${topSkills.join(', ')}`);
  }

  if (memory.domains.length > 0) {
    parts.push(`focused on ${memory.domains.slice(0, 3).join(' and ')}`);
  }

  if (memory.primary_language) {
    parts.push(`primary language: ${memory.primary_language}`);
  }

  if (memory.style && memory.style !== 'unknown') {
    const styleDesc: Record<string, string> = {
      terse: 'prefers concise answers',
      detailed: 'prefers detailed explanations',
      exploratory: 'likes to explore concepts',
    };
    parts.push(styleDesc[memory.style] || '');
  }

  return parts.filter(Boolean).join('; ');
}

/**
 * Build a rich, model-optimised system prompt addendum from user memory.
 * Structured so even smaller models (7B) can parse and use it correctly.
 */
function buildUserMemoryPrompt(memory: UserMemory | null): string {
  if (!memory) return '';

  const topSkills = Object.entries(memory.skills || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([s]) => s);

  const hasAnyData =
    topSkills.length > 0 ||
    (memory.recent_goals?.length ?? 0) > 0 ||
    (memory.domains?.length ?? 0) > 0;

  if (!hasAnyData) return '';

  const lines: string[] = [
    '',
    '════════════════ PERSISTENT USER CONTEXT ════════════════',
    'The following is what I know about this user from past conversations.',
    'Use this to personalise responses, skip over-explaining known concepts,',
    'and reference their ongoing work naturally.',
    '',
  ];

  if (memory.summary) {
    lines.push(`USER PROFILE: ${memory.summary}`);
    lines.push('');
  }

  if (topSkills.length > 0) {
    lines.push(`KNOWN SKILLS: ${topSkills.join(', ')}`);
  }

  if (memory.primary_language) {
    lines.push(`PRIMARY LANGUAGE: ${memory.primary_language}`);
  }

  if (memory.domains?.length > 0) {
    lines.push(`DOMAINS: ${memory.domains.slice(0, 4).join(', ')}`);
  }

  if (memory.recent_goals?.length > 0) {
    lines.push('');
    lines.push('ACTIVE PROJECTS / GOALS:');
    memory.recent_goals.slice(0, 4).forEach((g, i) => {
      lines.push(`  ${i + 1}. ${g}`);
    });
  }

  if (memory.question_themes?.length > 0) {
    lines.push('');
    lines.push(`ASKS MOSTLY ABOUT: ${memory.question_themes.slice(0, 4).join(', ')}`);
  }

  if (memory.style && memory.style !== 'unknown') {
    const guidance: Record<string, string> = {
      terse: 'Keep answers short and direct. Skip preamble.',
      detailed: 'Provide thorough explanations with examples.',
      exploratory: 'Engage with curiosity. Offer alternative perspectives.',
    };
    const hint = guidance[memory.style];
    if (hint) {
      lines.push('');
      lines.push(`RESPONSE STYLE HINT: ${hint}`);
    }
  }

  if ((memory.conversation_count ?? 0) > 0) {
    lines.push('');
    lines.push(`(Context built from ${memory.conversation_count} conversations)`);
  }

  lines.push('═════════════════════════════════════════════════════');

  return '\n' + lines.join('\n');
}

// ========================================
// CONTEXT WINDOW HELPER FUNCTIONS
// ========================================

/**
 * Get context window size based on model type and profile settings
 * Smart mode: API=4, Local (Ollama/GGUF)=4
 * Custom mode: User-defined values
 */
function getContextWindowSize(
  selectedModel: string,
  profile: UserProfile | null
): number {
  // ✅ Check if model is GGUF (llama-cpp)
  const isGguf = getModelSource(selectedModel) === 'gguf';

  if (!profile?.preferences?.contextWindow) {
    // Safe defaults if profile not loaded
    return 3;
  }

  const contextWindow = profile.preferences.contextWindow;
  const isApi = isApiModel(selectedModel);

  // If "smart" mode, use provider defaults
  if (contextWindow.mode === 'smart') {
    return isApi ? contextWindow.apiContextWindow.messagesSize : contextWindow.ollamaContextWindow.messagesSize;
  }

  // If "custom" mode, use user's settings
  return isApi
    ? contextWindow.apiContextWindow.messagesSize
    : contextWindow.ollamaContextWindow.messagesSize;
}

/**
 * Filter only valid messages for context
 * Exclude: status='error', empty content, compare-mode messages
 * Include: status='done', both user and assistant messages with content
 */
function filterValidMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter(
    (msg) =>
      msg.status === 'done' &&
      (msg.role === 'user' || msg.role === 'assistant') &&
      !msg.is_comparing &&  // Exclude compare-mode responses
      msg.content &&
      msg.content.trim().length > 0
  );
}

/**
 * Get last N context messages from thread
 * Returns formatted messages ready for API/Ollama
 * Includes both user and assistant messages for proper conversation context.
 * contextWindowSize refers to the number of conversation TURNS (user+assistant pairs).
 * Excludes the current user message (will be appended after).
 */
function getContextMessages(
  threads: ChatThread[],
  activeThreadId: string,
  contextWindowSize: number
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const thread = threads.find((t) => t.id === activeThreadId);
  if (!thread) return [];

  // Filter valid messages (both user and assistant)
  const validMessages = filterValidMessages(thread.messages);

  // Take last N*2 messages to cover contextWindowSize turns (each turn = user + assistant)
  const maxMessages = contextWindowSize * 2;
  const contextMessages = validMessages
    .slice(-maxMessages)
    .map((msg) => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    }));

  return contextMessages;
}

// Structured error interface matching backend OllamaError
interface StructuredError {
  message: string;
  code?: string;
  userMessage?: string;
  suggestions?: string[];
}

export type ChatMessage = {
  id: string; // local or backend message id
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isSkeleton?: boolean; // true while assistant placeholder skeleton is shown
  isStreaming?: boolean; // true while receiving stream tokens
  status?: "streaming" | "finalizing" | "done" | "error"; // backend/runtime status for assistant
  error?: string; // error message if status=error
  saved?: boolean; // user saved as prompt
  feedback?: "up" | "down"; // like/dislike
  modelName?: string; // model name that generated this message
  is_comparing?: number; // compare mode flag (1 for comparing, 0 for normal)
  modelMetadata?: string; // metadata for compare mode models
};

export interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: Date;
  model?: string;
}

export type ChatStatus =
  | "idle"
  | "sending-user"
  | "creating-conversation" // backend conversation creation in progress (first message)
  | "streaming-assistant"
  | "finalizing" // wrapping up persistence
  | "done"
  | "error";

interface UseChatMessagingArgs {
  selectedModel: string; // Using backend model names directly
  setThreads: React.Dispatch<React.SetStateAction<ChatThread[]>>;
  setActiveThreadId: (id: string) => void;
  toast: (opts: {
    title: string;
    description?: string;
    variant?: string;
  }) => void;
}

export function useChatMessaging({
  selectedModel,
  setThreads,
  setActiveThreadId,
  toast,
}: UseChatMessagingArgs) {
  // Get user profile for context window settings
  const { profile } = useProfile();
  const { user } = useApp();

  // User memory: persists user context across model switches
  const userMemoryRef = useRef<UserMemory | null>(null);
  const memoryLoadedRef = useRef(false);

  // Load user memory once on mount (fire-and-forget)
  useEffect(() => {
    if (memoryLoadedRef.current) return;
    memoryLoadedRef.current = true;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.profile?.getUserMemory) return;

    electronAPI.profile.getUserMemory()
      .then((result: any) => {
        if (result?.success && result.data) {
          userMemoryRef.current = result.data;
        }
      })
      .catch(() => {
        // Silently fail - memory is optional enhancement
      });
  }, []);

  // Get current user ID
  const getCurrentUserId = useCallback(() => {
    return user?.id || 'desktop-user';
  }, [user]);

  // 🔴 DEBUG: Log profile whenever it changes (COMMENTED - noisy)
  // useEffect(() => {
  //   console.log('\n\n');
  //   console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
  //   console.log('🔴 PROFILE LOADED IN useChatMessaging');
  //   console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
  //   console.log('Profile available:', !!profile);
  //   console.log('Profile data:', profile);
  //   if (profile) {
  //     console.log('Preferences:', profile.preferences);
  //     console.log('Context Window Settings:', profile.preferences?.contextWindow);
  //     console.log('Mode:', profile.preferences?.contextWindow?.mode);
  //     console.log('Ollama size:', profile.preferences?.contextWindow?.ollamaContextWindow?.messagesSize);
  //     console.log('API size:', profile.preferences?.contextWindow?.apiContextWindow?.messagesSize);
  //   }
  //   console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴\n\n');
  // }, [profile]);

  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const abortRef = useRef<AbortController | null>(null);
  const messageCounterRef = useRef<number>(0);
  const assistantMessageIdRef = useRef<string | null>(null);
  const errorHandledRef = useRef(false);

  // Generate unique ID with counter to avoid duplicates
  const generateMessageId = (prefix: string): string => {
    messageCounterRef.current += 1;
    return `${prefix}-${Date.now()}-${messageCounterRef.current}`;
  };

  // Helper to format error messages with suggestions
  const formatErrorMessage = (error: any): { title: string; description: string } => {
    // Check if it's a structured error from backend
    if (error.userMessage && error.suggestions) {
      const suggestions = Array.isArray(error.suggestions)
        ? error.suggestions.slice(0, 3).join(' • ')
        : '';
      return {
        title: getErrorTitle(error.code),
        description: suggestions ? `${error.userMessage}\n\nSuggestions: ${suggestions}` : error.userMessage
      };
    }

    // Fallback for regular errors
    return {
      title: "Error",
      description: String(error?.message || error || "An unexpected error occurred")
    };
  };

  // Get user-friendly error titles based on error codes
  const getErrorTitle = (code?: string): string => {
    switch (code) {
      case 'MODEL_NOT_FOUND': return 'Model Not Available';
      case 'CONNECTION_FAILED': return 'Connection Error';
      case 'SERVER_OFFLINE': return 'Service Unavailable';
      case 'EMPTY_PROMPT': return 'Empty Message';
      case 'PROMPT_TOO_LONG': return 'Message Too Long';
      case 'MISSING_MODEL_ID': return 'No Model Selected';
      default: return 'Error';
    }
  };

  // Backend ID detector - supports both MongoDB ObjectId and UUID formats
  const isBackendId = (id: string | null | undefined) => {
    if (!id) return false;
    // MongoDB ObjectId: 24 hex characters
    const isMongoId = /^[a-f\d]{24}$/i.test(id);
    // UUID format: 8-4-4-4-12 hex characters with dashes
    const isUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id);
    return isMongoId || isUuid;
  };

  const sendMessage = useCallback(
    async (
      text: string,
      activeThreadId: string | null,
      threads: ChatThread[],
      displayText?: string,
      attachedFiles?: any[],
      enableWebSearch?: boolean
    ): Promise<void> => {
      errorHandledRef.current = false;
      console.log('🔥 [useChatMessaging] sendMessage called:', {
        text: text?.substring(0, 50) + '...',
        displayText: displayText?.substring(0, 50) + '...',
        activeThreadId,
        isStreaming,
        enableWebSearch,
        timestamp: new Date().toISOString()
      });

      if (!text.trim() || isStreaming) {
        // console.log('🔥 [useChatMessaging] sendMessage skipped - empty text or streaming');
        return;
      }

      setStatus("sending-user");
      setIsStreaming(true);

      // Ensure a local thread exists; don't create backend conversation yet.
      let workingThreadId = activeThreadId;
      if (!workingThreadId) {
        workingThreadId = `local-${Date.now()}`;
        setThreads((prev) => [
          {
            id: workingThreadId!,
            title: text.slice(0, 50) || "New Chat",
            messages: [],
            updatedAt: new Date(),
            model: selectedModel,
          },
          ...prev,
        ]);
        setActiveThreadId(workingThreadId);
      }

      // Append user message locally (use displayText for clean UI, but send full text to backend)
      const userMessage: ChatMessage = {
        id: generateMessageId('user'),
        role: "user",
        content: displayText || text, // Show clean message in UI
        timestamp: new Date(),
        ...(attachedFiles && attachedFiles.length > 0 ? { attachedFiles } : {}), // Add files metadata for UI
      };

      console.log('🔥 [useChatMessaging] Creating user message locally:', {
        messageId: userMessage.id,
        content: userMessage.content?.substring(0, 50) + '...',
        threadId: workingThreadId,
        timestamp: new Date().toISOString()
      });
      setThreads((prev) =>
        prev.map((t) =>
          t.id === workingThreadId
            ? { ...t, messages: [...t.messages, userMessage] }
            : t
        )
      );

      // ✅ DEBUG: User message added to local threads
      console.log('🟡 [useChatMessaging] USER MESSAGE ADDED TO LOCAL THREADS:', {
        threadId: workingThreadId,
        messageId: userMessage.id,
        contentLength: userMessage.content?.length,
        attachedFilesCount: attachedFiles?.length || 0
      });

      const backendModelId = selectedModel; // selectedModel is already backend model name
      const assistantId = generateMessageId('assistant');
      assistantMessageIdRef.current = assistantId;

      // ✅ CRITICAL FIX: Check if compare mode BEFORE creating placeholder
      const selectedModelsForCheck = useCompareStore.getState().selectedModels;
      const isCompareModeForPlaceholder = selectedModelsForCheck && selectedModelsForCheck.length >= 2;

      console.log('🟡 [useChatMessaging] Placeholder creation check:', {
        selectedModels: selectedModelsForCheck.length,
        modelsArray: selectedModelsForCheck.map(m => ({ id: m.id, display_name: m.display_name })),
        isCompareModeForPlaceholder,
        timestamp: new Date().toISOString()
      });

      // Insert placeholder assistant skeleton message
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "", // will be filled as tokens arrive
        timestamp: new Date(),
        isSkeleton: true,
        isStreaming: true,
        status: "streaming",
        modelName: isCompareModeForPlaceholder ? undefined : selectedModel,
        // ✅ Add compare mode metadata for immediate tab creation
        is_comparing: isCompareModeForPlaceholder ? 1 : 0,
        modelMetadata: isCompareModeForPlaceholder
          ? JSON.stringify(
            selectedModelsForCheck.map(m => ({
              display_name: m.display_name,
              id: m.id,
              name: m.name,
              provider: m.provider
            }))
          )
          : undefined
      };

      console.log('🟡 [useChatMessaging] Created assistant placeholder:', {
        id: assistantId,
        isCompareModeForPlaceholder,
        is_comparing: assistantPlaceholder.is_comparing,
        hasModelMetadata: !!assistantPlaceholder.modelMetadata,
        isSkeleton: assistantPlaceholder.isSkeleton,
        isStreaming: assistantPlaceholder.isStreaming
      });

      setThreads((prev) =>
        prev.map((t) =>
          t.id === workingThreadId
            ? { ...t, messages: [...t.messages, assistantPlaceholder] }
            : t
        )
      );

      // 🔥 Sync Zustand store with initial local state (User + Placeholder)
      try {
        const store = useMessageStore.getState();

        // 1. Add/Update User Message in Store
        const userStoreMsg = {
          _id: userMessage.id,
          id: userMessage.id,
          conversation_id: workingThreadId,
          user_id: getCurrentUserId(),
          sender: "user" as const,
          text: userMessage.content,
          created_at: userMessage.timestamp.toISOString(),
          updated_at: userMessage.timestamp.toISOString(),
          attachedFiles: attachedFiles ? JSON.stringify(attachedFiles) : undefined
        };
        store.addOrUpdateMessage(workingThreadId, userStoreMsg as any);

        // 2. Add/Update Assistant Placeholder in Store
        const assistantStoreMsg = {
          _id: assistantPlaceholder.id,
          id: assistantPlaceholder.id,
          conversation_id: workingThreadId,
          user_id: getCurrentUserId(),
          sender: "assistant" as const,
          text: "",
          isSkeleton: true,
          isStreaming: true,
          status: "streaming" as const,
          modelName: assistantPlaceholder.modelName,
          is_comparing: assistantPlaceholder.is_comparing,
          modelMetadata: assistantPlaceholder.modelMetadata,
          created_at: assistantPlaceholder.timestamp.toISOString(),
          updated_at: assistantPlaceholder.timestamp.toISOString()
        };
        store.addOrUpdateMessage(workingThreadId, assistantStoreMsg as any);

        console.log('🔥 [useChatMessaging] ✅ Initial messages synced to Zustand store');
      } catch (storeError) {
        console.error('🔥 [useChatMessaging] ❌ Failed to sync initial messages to Zustand:', storeError);
      }

      // Create backend conversation after user message appended (lazy) if needed
      let backendConversationId: string | null = null;
      if (
        !isBackendId(workingThreadId) ||
        workingThreadId.startsWith("local-")
      ) {
        try {
          setStatus("creating-conversation");
          console.log('🔥 [useChatMessaging] Creating new conversation from text:', text.slice(0, 50));
          if (process.env.NODE_ENV !== "production") {
            console.debug(
              "[chat] creating conversation because id invalid or local",
              workingThreadId
            );
          }
          const conv = await smartChat.createConversation(text.slice(0, 50));
          backendConversationId = conv._id ? String(conv._id) : null;
          console.log('🔥 [useChatMessaging] ✅ Conversation created:', {
            backendConversationId,
            convId: conv._id,
            title: conv.title
          });
          const title = String(conv.title || text.slice(0, 50) || "New Chat");

          // ✅ FIX: Update Zustand store directly instead of setThreads wrapper
          // Remove temp conversation and add real one with extracted title
          const conversationStore = useConversationStore.getState();
          const updatedConversations = conversationStore.conversations
            .filter((c) => c.id !== workingThreadId) // Remove temp
            .filter((c) => c.id !== backendConversationId); // Remove any duplicate

          const realConversation = {
            _id: backendConversationId,
            id: backendConversationId,
            title: title, // ✅ Use extracted title, not "New Chat"
            user_id: user?.id || 'desktop-user',
            updated_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
            model: undefined,
            messages_count: 0
          };

          useConversationStore.setState({
            conversations: [realConversation, ...updatedConversations],
            activeConversationId: backendConversationId
          });

          // ✅ Verify store was updated
          setTimeout(() => {
            const verifyStore = useConversationStore.getState();
            console.log('🔥 [useChatMessaging] ✅ STORE UPDATE VERIFIED:', {
              conversationsInStore: verifyStore.conversations.length,
              realConvInStore: verifyStore.conversations.find(c => c.id === backendConversationId),
              activeId: verifyStore.activeConversationId
            });
          }, 100);

          console.log('🔥 [useChatMessaging] ✅ Zustand store updated with real conversation:', {
            id: backendConversationId,
            title: title,
            activeConversationId: backendConversationId
          });

          // ✅ Update working thread ID to use real conversation ID
          const previousThreadId = workingThreadId;
          workingThreadId = backendConversationId;

          // Migrate locally staged messages (user + assistant placeholder)
          // from temporary local thread ID to real backend conversation ID.
          if (previousThreadId && previousThreadId !== backendConversationId) {
            useMessageStore.setState((state) => {
              const localMessages = state.messagesByConversation[previousThreadId] || [];
              const backendMessages = state.messagesByConversation[backendConversationId] || [];

              if (localMessages.length === 0) {
                return state;
              }

              const migrated = localMessages.map((m) => ({
                ...m,
                conversation_id: backendConversationId,
              }));

              const merged = [...backendMessages];
              for (const msg of migrated) {
                if (!merged.some((existing) => existing.id === msg.id)) {
                  merged.push(msg as any);
                }
              }

              const nextByConversation = {
                ...state.messagesByConversation,
                [backendConversationId]: merged,
              };
              delete nextByConversation[previousThreadId];

              return {
                ...state,
                messagesByConversation: nextByConversation,
              };
            });

            console.log('🔥 [useChatMessaging] ✅ Migrated local thread messages to backend conversation:', {
              from: previousThreadId,
              to: backendConversationId,
            });
          }

          console.log('🔥 [useChatMessaging] Updated workingThreadId to:', workingThreadId);
          
          // 📊 Track first chat event (new conversation created)
          await telemetryService.trackPhase('first_chat', {
            conversationId: backendConversationId,
            model: selectedModel,
            messageLength: text.length,
            hasAttachments: attachedFiles && attachedFiles.length > 0
          }).catch(err => console.error('[Telemetry] Failed to track first_chat:', err));
        } catch (err) {
          const errorInfo = formatErrorMessage(err);
          toast({
            title: errorInfo.title,
            description: errorInfo.description,
            variant: "destructive",
          });
          setIsStreaming(false);
          setStatus("error");
          return;
        }
      } else {
        // Use existing backend conversation ID
        backendConversationId = workingThreadId;
        console.log('🔥 [useChatMessaging] Using existing conversation:', {
          backendConversationId,
          threadId: workingThreadId
        });
      }

      // Validate we have a valid backend conversation ID
      console.log('🔥 [useChatMessaging] Before validation:', {
        backendConversationId,
        isNull: backendConversationId === null,
        isUndefined: backendConversationId === undefined,
        isString: typeof backendConversationId === 'string',
        startsWithLocal: backendConversationId?.startsWith('local-'),
        isUndefinedString: backendConversationId === 'undefined'
      });

      if (!backendConversationId || backendConversationId.startsWith('local-') || backendConversationId === 'undefined') {
        const errorMsg = 'Failed to create or get conversation ID';
        console.error('🔥 [useChatMessaging] ❌', errorMsg, { backendConversationId });
        toast({
          title: "Error",
          description: errorMsg,
          variant: "destructive",
        });
        setIsStreaming(false);
        setStatus("error");
        return;
      }

      // ✅ SAVE USER MESSAGE BASED ON MODEL TYPE
      const source = getModelSource(selectedModel);
      const isApiModel = source === 'api';

      if (isApiModel) {
        // API Models: Need explicit save (no backend IPC handler)
        console.log('🔥 [useChatMessaging] Saving user message for API model to database');
        try {
          // Fire-and-forget save for user message to avoid blocking the API call
          (async () => {
            try {
              await smartChat.postMessage(
                backendConversationId,
                text,
                selectedModel,
                attachedFiles,
                undefined
              );
              console.log('🔥 [useChatMessaging] ✅ User message saved for API model');
            } catch (saveError) {
              console.error('🔥 [useChatMessaging] ❌ Failed to save user message:', saveError);
            }
          })();
        } catch (err) {
          console.error('🔥 [useChatMessaging] ❌ Critical error triggered in save-user-message block:', err);
        }
      } else {
        // Ollama/GGUF Models: Backend IPC handler (ollama.handlers.ts:universalModelEngineChatHandler)
        // already saved the user message. We do NOT save it again here to avoid duplication.
        console.log('🔥 [useChatMessaging] User message already saved by backend IPC handler (fire-and-forget skipped)');
      }

      // Continue with API call immediately (don't wait for DB save)
      try {
        // ========================================
        // COMPARE MODE CHECK (FIRST PRIORITY)
        // ========================================
        const selectedModels = useCompareStore.getState().selectedModels;
        const isCompareModeActive = selectedModels && selectedModels.length >= 2;

        console.log('🟡 [useChatMessaging] SEND MESSAGE - Compare mode check:', {
          selectedModelsCount: selectedModels?.length,
          selectedModelsList: selectedModels?.map(m => ({ id: m.id, name: m.name, display_name: m.display_name })),
          isCompareModeActive,
          messageText: text.substring(0, 50),
          timestamp: new Date().toISOString()
        });

        if (isCompareModeActive) {
          // ===== COMPARE MODE FLOW =====
          console.log('\n\n');
          console.log('🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵');
          console.log('🔵 COMPARE MODE FLOW STARTED');
          console.log('🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵');
          console.log('Selected Models:', selectedModels.map(m => ({
            id: m.id,
            name: m.name,
            display_name: m.display_name,
            provider: m.provider
          })));
          console.log('Total Models:', selectedModels.length);
          console.log('\n');

          setStatus("streaming-assistant");

          // Import compare service and API key service dynamically
          const { sendCompareMessage, formatCompareResponsesForDb } = await import("@/services/compareChat.service");
          const { fetchApiKeyForProvider } = await import("@/services/apiChat.service");

          // Fetch API keys for each model with caching to avoid duplicate calls for same provider
          console.log('🔵 Fetching API keys for selected models...');
          const apiKeyCache = new Map<string, string>();

          const modelsWithKeys = await Promise.all(
            selectedModels.map(async (model) => {
              const provider = model.provider || '';

              // Check cache first - avoid duplicate API key calls for same provider
              if (apiKeyCache.has(provider)) {
                console.log(`🔵 [Cache HIT] Using cached API key for provider: ${provider}`);
                return {
                  id: model.id,
                  name: model.name,
                  display_name: model.display_name,
                  provider: provider,
                  apiKey: apiKeyCache.get(provider)!
                };
              }

              // ✅ CRITICAL FIX: Pass getCurrentUserId() to fetchApiKeyForProvider
              const userId = getCurrentUserId();
              console.log(`🔵 Fetching API key for provider: ${provider}, userId: ${userId}`);
              const keyResult = await fetchApiKeyForProvider(provider, userId);

              if (!keyResult.success || !keyResult.apiKey) {
                console.error(`Failed to fetch API key for ${provider}:`, keyResult.error);
                throw new Error(`Missing API key for ${model.display_name} (${provider})`);
              }

              // Cache the API key for this provider
              apiKeyCache.set(provider, keyResult.apiKey);
              console.log(`🔵 [Cache SET] Cached API key for provider: ${provider}`);

              return {
                id: model.id,
                name: model.name,
                display_name: model.display_name,
                provider: provider,
                apiKey: keyResult.apiKey
              };
            })
          );

          console.log('🔵 API keys fetched successfully for', modelsWithKeys.length, 'models');

          // Build messages array for compare request
          const contextWindowSize = getContextWindowSize(selectedModel, profile);
          const contextMessages = getContextMessages(threads, workingThreadId, contextWindowSize);

          const messagesForCompare = [
            ...contextMessages,
            { role: "user" as const, content: text }
          ];

          console.log('🔵 Sending compare request with:', {
            messages: messagesForCompare.length,
            models: modelsWithKeys.length,
            contextStrategy: 'conversation_history'
          });

          // Send compare request
          const compareResult = await sendCompareMessage(
            messagesForCompare,
            modelsWithKeys,
            'conversation_history'
          );

          // Show toast with error if any models failed
          if (compareResult.error) {
            toast({
              title: 'Compare Request Failed',
              description: compareResult.error,
              variant: 'destructive'
            });
          }

          if (!compareResult.success || !compareResult.responses || compareResult.responses.length === 0) {
            throw new Error(compareResult.error || 'All models failed to respond');
          }

          console.log('✅ [useChatMessaging] Compare responses received:', {
            successCount: compareResult.responses.length,
            hasError: !!compareResult.error
          });

          // Format responses for database
          const { textJson, modelJson } = formatCompareResponsesForDb(compareResult.responses);

          console.log('🔵 Formatted for database:', {
            textJsonLength: textJson.length,
            modelJsonLength: modelJson.length,
            models: JSON.parse(modelJson)
          });

          // Update UI with formatted responses
          setStatus("finalizing");
          setThreads((prev) =>
            prev.map((t) =>
              t.id === workingThreadId
                ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === assistantId
                      ? {
                        ...m,
                        content: textJson,
                        isSkeleton: false,
                        isStreaming: false,
                        status: "done",
                      }
                      : m
                  ),
                  updatedAt: new Date(),
                }
                : t
            )
          );

          // ===== CRITICAL: Direct Zustand store update =====
          {
            const store = useMessageStore.getState();
            const compareMessage = {
              _id: assistantId,
              id: assistantId,
              conversation_id: workingThreadId,
              user_id: getCurrentUserId(),
              sender: 'assistant' as const,
              text: textJson,
              is_comparing: 1,
              status: 'done' as const,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              isSkeleton: false,
              isStreaming: false,
            };
            store.addOrUpdateMessage(workingThreadId, compareMessage);
          }

          // Save to database with is_comparing=1
          (async () => {
            try {
              console.log('🔵 Saving compare response to database...', {
                conversationId: backendConversationId,
                textLength: textJson.length,
                modelJson,
                isComparing: true
              });
              await smartChat.postAssistantMessage(
                backendConversationId,
                textJson,
                modelJson,
                true  // ✅ is_comparing = 1
              );
              console.log('🔵 ✅ Compare response saved with is_comparing=1');
            } catch (error) {
              console.error('🔵 ❌ Failed to save compare response:', error);
            }
          })();

          setStatus("done");
          console.log('🔵🔵🔵 COMPARE MODE FLOW COMPLETE 🔵🔵🔵\n\n');
          return; // Exit early, skip normal flow
        }

        // ========================================
        // NORMAL FLOW (Single Model)
        // ========================================

        // Check if this is an API model, GGUF, or Ollama model
        const source = getModelSource(selectedModel);
        const usingApiModel = source === 'api';
        const usingGgufModel = source === 'gguf';
        const provider = usingApiModel ? extractProviderFromModelId(selectedModel) : null;

        console.log('🔥 [useChatMessaging] Processing message:', {
          usingApiModel,
          usingGgufModel,
          source,
          provider,
          selectedModel,
          isGemma: selectedModel === "Choose Model"
        });

        if (usingApiModel) {
          // ===== API MODEL FLOW (NEW ARCHITECTURE) =====
          // console.log('\n\n');
          // console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
          // console.log('🟢 API MODEL FLOW STARTED');
          // console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
          // console.log('Provider:', provider);
          // console.log('Model:', selectedModel);
          // console.log('\n');

          setStatus("streaming-assistant");

          // ✅ STEP 1: Get context window size from profile
          const contextWindowSize = getContextWindowSize(selectedModel, profile);
          // console.log('🔵 STEP 1 - Context Window Size:', contextWindowSize);
          // console.log('Profile available:', !!profile);
          // console.log('Profile preferences:', profile?.preferences);
          // console.log('Context mode:', profile?.preferences?.contextWindow?.mode);
          // console.log('\n');

          // ✅ STEP 2: Fetch previous valid messages (includes both user and assistant)
          const contextMessages = getContextMessages(
            threads,
            workingThreadId,
            contextWindowSize
          );
          // console.log('🔵 STEP 2 - Context Messages Fetched:', contextMessages.length);
          // console.log('All threads count:', threads.length);
          // console.log('Active thread ID:', workingThreadId);
          // console.log('Context messages:', contextMessages);
          // console.log('\n');

          // ✅ STEP 3: Build message array WITH CONTEXT AND SYSTEM PROMPT
          const messagesForApi: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];

          // Add system prompt if enabled (FIRST position)
          if (profile?.preferences?.systemPrompt?.enabled && profile.preferences.systemPrompt.content) {
            const memoryPrompt = buildUserMemoryPrompt(userMemoryRef.current);
            messagesForApi.push({
              role: "system",
              content: profile.preferences.systemPrompt.content + memoryPrompt
            });
            console.log('🔵 STEP 3a - System Prompt Added');
            console.log('System prompt enabled:', true);
            console.log('System prompt length:', profile.preferences.systemPrompt.content.length, 'chars');
            console.log('\n');
          }

          // Add context messages
          messagesForApi.push(...contextMessages);

          // Add current user message (LAST position)
          messagesForApi.push({
            role: "user" as const,
            content: text
          });

          // console.log('🔵 STEP 3b - Final Messages Array Built');
          // console.log('Total messages in array:', messagesForApi.length);
          // console.log('System prompt:', profile?.preferences?.systemPrompt?.enabled ? 'YES' : 'NO');
          // console.log('Context messages:', contextMessages.length);
          // console.log('Current user message:', 1);
          // console.log('\n');

          // console.log('📌 [useChatMessaging] Context Window Applied:', {
          //   contextWindowSize,
          //   mode: profile?.preferences?.contextWindow?.mode,
          //   isApi: true,
          //   previousMessagesCount: contextMessages.length,
          //   totalMessagesForApi: messagesForApi.length,
          //   messagesPreview: messagesForApi.map((m) => ({
          //     role: m.role,
          //     contentLength: m.content.length,
          //     preview: m.content.substring(0, 50)
          //   }))
          // });

          // ✅ FINAL PAYLOAD LOGGING - DETAILED (COMMENTED - verbose)
          // console.log('\n\n');
          // console.log('═══════════════════════════════════════════════════════');
          // console.log('🚀 [useChatMessaging] FINAL API PAYLOAD - BEFORE SENDING');
          // console.log('═══════════════════════════════════════════════════════');
          // console.log('📊 Summary:', {
          //   model: selectedModel,
          //   provider: provider,
          //   totalMessages: messagesForApi.length,
          //   contextWindowSize: contextWindowSize,
          //   mode: profile?.preferences?.contextWindow?.mode || 'unknown'
          // });

          // console.log('📋 Messages Array:');
          // messagesForApi.forEach((msg, idx) => {
          //   console.log(`\n   [${idx + 1}] ${msg.role.toUpperCase()}`);
          //   console.log(`   Length: ${msg.content.length} chars`);
          //   console.log(`   Content:\n${msg.content}\n`);

          //   // Check if message contains name-like keywords
          //   const nameKeywords = ['name is', 'my name', 'called', 'I am', "I'm"];
          //   const hasNameInfo = nameKeywords.some(keyword => 
          //     msg.content.toLowerCase().includes(keyword.toLowerCase())
          //   );
          //   if (hasNameInfo) {
          //     console.log(`   🔍 DETECTED: This message likely contains NAME information!`);
          //   }
          // });

          // console.log('═══════════════════════════════════════════════════════\n');

          // Send to API model with structured payload
          const apiResult = await sendMessageToApiModel(
            selectedModel,
            messagesForApi,
            "conversation_history",
            undefined,
            undefined,
            getCurrentUserId()
          );

          console.log('🔥 [useChatMessaging] API response received:', {
            success: apiResult.success,
            hasMessage: !!apiResult.message,
            error: apiResult.error,
            fullResponse: JSON.stringify(apiResult)
          });

          if (!apiResult.success) {
            const errorMsg = apiResult.error || 'API call failed (no error message)';
            console.error('🔥 [useChatMessaging] API call failed:', {
              error: errorMsg,
              response: apiResult
            });
            throw new Error(errorMsg);
          }

          console.log('🔥 [useChatMessaging] Response is successful, extracting content...');
          setStatus("finalizing");
          const assistantText = apiResult.message?.content || "";

          console.log('🔥 [useChatMessaging] Extracted assistant text:', {
            length: assistantText.length,
            preview: assistantText.substring(0, 100),
            hasContent: !!assistantText
          });

          if (!assistantText) {
            console.error('🔥 [useChatMessaging] ❌ Empty assistant response:', {
              message: apiResult.message,
              response: apiResult
            });
            throw new Error('Received empty response from API');
          }

          // ✅ CRITICAL: UPDATE UI IMMEDIATELY - RIGHT AFTER RESPONSE RECEIVED
          console.log('🔥 [useChatMessaging] ✅ API RESPONSE RECEIVED, UPDATING UI IMMEDIATELY');

          // ===== STEP 1: Update threads via setThreads (UI re-render) =====
          setThreads((prev) => {
            console.log('🔥 [useChatMessaging] Step 1: setThreads executing');

            return prev.map((t) => {
              if (t.id === workingThreadId) {
                let updatedMessages: ChatMessage[] = [];
                let found = false;

                // Update existing messages
                for (const m of t.messages) {
                  if (m.id === assistantId) {
                    console.log('🔥 [useChatMessaging] Found placeholder, updating with content');
                    updatedMessages.push({
                      ...m,
                      content: assistantText,
                      isSkeleton: false,
                      isStreaming: false,
                      status: "done",
                      modelName: selectedModel,
                    });
                    found = true;
                  } else {
                    updatedMessages.push(m);
                  }
                }

                // If placeholder not found, add new message
                if (!found) {
                  console.log('🟡 [useChatMessaging] Placeholder not found, adding new message');
                  updatedMessages.push({
                    id: assistantId,
                    role: "assistant",
                    content: assistantText,
                    timestamp: new Date(),
                    isSkeleton: false,
                    isStreaming: false,
                    status: "done",
                    modelName: selectedModel,
                  });
                }

                return {
                  ...t,
                  messages: updatedMessages,
                  updatedAt: new Date(),
                };
              }
              return t;
            });
          });

          console.log('🔥 [useChatMessaging] Step 1 Complete: setThreads callback invoked');

          // ===== STEP 2: CRITICAL - Directly update Zustand store =====
          // This is ESSENTIAL because setThreadsWrapper may have dependencies issues
          // We must ensure store is updated immediately without relying on callbacks
          {
            const store = useMessageStore.getState();
            const { messagesByConversation } = store;
            const existingMessages = messagesByConversation[workingThreadId] || [];

            const assistantMessage = {
              _id: assistantId,
              id: assistantId,
              conversation_id: workingThreadId,
              user_id: getCurrentUserId(),
              sender: 'assistant' as const,
              text: assistantText,
              model_name: selectedModel,
              status: 'done' as const,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              isSkeleton: false,
              isStreaming: false,
            };

            console.log('🔥 [useChatMessaging] Step 2: Direct Zustand store update');

            // Find and update existing message OR add new
            const messageIndex = existingMessages.findIndex(m => m.id === assistantId);
            let updatedMessages: typeof existingMessages;

            if (messageIndex !== -1) {
              // Message found - update it
              updatedMessages = [
                ...existingMessages.slice(0, messageIndex),
                { ...existingMessages[messageIndex], ...assistantMessage },
                ...existingMessages.slice(messageIndex + 1),
              ];
              console.log('🔥 [useChatMessaging] Updated existing message in store');
            } else {
              // Message not found - add it (shouldn't happen but safety check)
              updatedMessages = [...existingMessages, assistantMessage];
              console.log('🟡 [useChatMessaging] Message not in store, adding new');
            }

            // Update store
            store.addOrUpdateMessage(workingThreadId, assistantMessage);

            console.log('🔥 [useChatMessaging] Step 2 Complete: Zustand store updated');
          }

          setStatus("done");
          console.log('🔥 [useChatMessaging] ✅ UI AND STORE UPDATE COMPLETE - Message visible now');

          // ✅ Save assistant message to database (in background, don't block UI)
          // Fire and forget - don't wait for this to complete
          (async () => {
            try {
              console.log('🔥 [useChatMessaging] Saving API response to database (background):', {
                conversationId: workingThreadId,
                messageContent: assistantText.substring(0, 100),
                contentLength: assistantText.length,
                model: selectedModel
              });

              // Use postAssistantMessage for API model responses
              await smartChat.postAssistantMessage(
                workingThreadId,
                assistantText,
                selectedModel
              );

              console.log('🔥 [useChatMessaging] ✅ API response saved to database');
            } catch (error) {
              console.error('🔥 [useChatMessaging] ❌ Failed to save API response:', error);
            }
          })(); // End of async fire-and-forget

        } else if (usingGgufModel || selectedModel === "Gemma" || source === 'ollama') {
          // ===== OLLAMA / GGUF STREAMING FLOW =====
          const isGguf = usingGgufModel;
          const isOllama = source === 'ollama';
          console.log('\n\n');
          console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
          if (isGguf) console.log('🟢 GGUF (NODE-LLAMA-CPP) FLOW STARTED');
          else if (isOllama) console.log('🔵 OLLAMA (UNIFIED ENGINE) FLOW STARTED');
          else console.log('🟡 OLLAMA MODEL FLOW STARTED');
          console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
          console.log('Model:', selectedModel);
          console.log('\n');

          setStatus("streaming-assistant");
          abortRef.current?.abort();
          abortRef.current = new AbortController();

          // Helper to clean incoming chunks (remove stray nulls etc.)
          const cleanChunk = (raw: string) =>
            raw.replace(/\u0000|\r/g, "").replace(/\s+$/g, " ");

          // Context window size logic
          const contextWindowSize = getContextWindowSize(selectedModel, profile);
          console.log(`🔵 STEP 1 - Context Window Size (${isGguf ? 'GGUF' : (isOllama ? 'OLLAMA' : 'Legacy')})`);
          console.log('  - Requested window size:', contextWindowSize);
          console.log('  - Profile available:', !!profile);
          console.log('  - Context mode:', profile?.preferences?.contextWindow?.mode);
          console.log('\n');

          // ✅ STEP 2: Fetch previous valid messages (limited by context window)
          const contextMessages = getContextMessages(
            threads,
            workingThreadId,
            contextWindowSize
          );
          console.log('🔵 STEP 2 - Context Messages Fetched (AFTER LIMITING):');
          console.log('  - Count:', contextMessages.length);
          console.log('  - Expected max:', contextWindowSize);
          console.log('  - Status:', contextMessages.length <= contextWindowSize ? '✅ CORRECT' : '❌ OVER LIMIT');
          if (contextMessages.length > 0) {
            console.log('  - Last message:', contextMessages[contextMessages.length - 1].content?.substring(0, 50));
          }
          console.log('\n');

          // Build context for GGUF/Ollama
          let contextContent: any = text;
          if (isGguf) {
            // 🧠 GGUF ENHANCED CONTEXT (AS PER REQUEST)
            const systemPrompt = profile?.preferences?.systemPrompt?.content || "You are a helpful AI assistant.";
            const personalInfo = `User: ${profile?.name || 'User'} (${profile?.email || 'No email'})`;
            const memoryPrompt = buildUserMemoryPrompt(userMemoryRef.current);

            // Build Unified System Message
            const unifiedSystem = [
              "Intent: AI Assistant",
              "Task: Context Builder & Message Responder",
              personalInfo,
              `Web Search: ${enableWebSearch ? 'Enabled' : 'Disabled'}`,
              `System Rules: ${systemPrompt}${memoryPrompt}`,
              `User Query: ${text}`
            ].join('\n');

            // Construct Final Array: [System, Prev1, Prev2, Current]
            contextContent = [
              { role: 'system', content: unifiedSystem },
              ...contextMessages, // Takes last 2 as per new window size
              { role: 'user', content: text }
            ];
          } else if (isOllama) {
            // 🎯 OLLAMA UNIFIED FORMAT: Array of messages
            const messages = [];

            // Add system prompt with user memory if enabled
            const systemPrompt = profile?.preferences?.systemPrompt?.enabled && profile.preferences.systemPrompt.content
              ? profile.preferences.systemPrompt.content
              : "You are a helpful AI assistant.";
            const memoryPrompt = buildUserMemoryPrompt(userMemoryRef.current);

            messages.push({ role: 'system', content: systemPrompt + memoryPrompt });

            // Add context messages
            messages.push(...contextMessages);

            // Add current user message
            messages.push({ role: 'user', content: text });

            contextContent = messages;
          } else if (contextMessages.length > 0) {
            // Legacy Ollama expects string
            const contextString = contextMessages
              .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
              .join('\n\n');
            contextContent = `${contextString}\n\nUser: ${text}`;
          }

          console.log(`🔵 STEP 3 - ${isGguf ? 'GGUF Messages' : (isOllama ? 'Ollama Messages' : 'Ollama Prompt')} Built`);
          console.log('Total content length/count:', (isGguf || isOllama) ? (contextContent as any[]).length : (contextContent as string).length);
          console.log('Context messages used:', contextMessages.length);
          console.log('\n');

          console.log(`📌 [useChatMessaging] ${isGguf ? 'GGUF' : 'Ollama'} Context Window Applied:`, {
            contextWindowSize,
            mode: profile?.preferences?.contextWindow?.mode,
            isGguf,
            isOllama,
            previousMessagesCount: contextMessages.length,
            preview: (isGguf || isOllama) ? (contextContent as any[]).slice(-1)[0].content.substring(0, 100) : (contextContent as string).substring(0, 100)
          });

          // Context payload logging
          console.log('\n\n');
          console.log('═══════════════════════════════════════════════════════');
          console.log(`🚀 [useChatMessaging] FINAL ${isGguf ? 'GGUF' : (isOllama ? 'OLLAMA' : 'LEGACY OLLAMA')} PAYLOAD - BEFORE SENDING`);
          console.log('═══════════════════════════════════════════════════════');
          console.log('📊 Summary:', {
            model: selectedModel,
            isGguf,
            isOllama,
            contextWindowSize,
            mode: profile?.preferences?.contextWindow?.mode || 'unknown',
            messagesUsed: contextMessages.length
          });

          console.log('📝 Complete Content:');
          console.log('─────────────────────────────────────────────────────');
          console.log((isGguf || isOllama) ? JSON.stringify(contextContent, null, 2) : contextContent);
          console.log('─────────────────────────────────────────────────────\n');

          // Use the correct conversation ID - if we have backend ID, use it, otherwise use working ID
          const streamConversationId =
            backendConversationId ||
            (isBackendId(workingThreadId) ? workingThreadId : undefined);

          if (process.env.NODE_ENV !== "production") {
            console.debug(
              "[chat] Streaming with conversationId:",
              streamConversationId,
              "workingThreadId:",
              workingThreadId
            );
          }

          console.log('🔵 BEFORE STREAMING - Listener Setup Check:');
          console.log('  - channelId:', undefined); // Will be created by IPC
          console.log('  - Expecting to listen on: ollama:stream:[channelId]');
          console.log('  - Message count being sent:', (isGguf || isOllama) ? (contextContent as any[]).length : 'prompt-based');
          console.log('\n');

          await streamGenerate(
            {
              // Pass the constructed messages or prompt
              prompt: (!isGguf && !isOllama) ? contextContent as string : undefined,
              messages: (isGguf || isOllama) ? contextContent as any[] : undefined,
              modelId: backendModelId,
              modelName: selectedModel,
              conversationId: streamConversationId,
              signal: abortRef.current.signal,
              enableWebSearch: enableWebSearch,
            },
            {
              onChunk: (chunk) => {
                const cleaned = cleanChunk(chunk);
                const activeAssistantId = assistantMessageIdRef.current || assistantId;
                setThreads((prev) =>
                  prev.map((t) =>
                    t.id === workingThreadId
                      ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === activeAssistantId || m.id === assistantId
                            ? {
                              ...m,
                              content: m.content + cleaned,
                              isSkeleton: false, // first real token arrives -> remove skeleton
                              isStreaming: true,
                              status: "streaming",
                            }
                            : m
                        ),
                      }
                      : t
                  )
                );

                // 🔥 Sync streaming chunk to Zustand store immediately
                try {
                  const store = useMessageStore.getState();
                  const existing = store.messagesByConversation[workingThreadId] || [];
                  const messageIndex = existing.findIndex(
                    (m) => m.id === activeAssistantId || m.id === assistantId
                  );

                  if (messageIndex !== -1) {
                    const currentText = existing[messageIndex].text || "";
                    const updated = {
                      ...existing[messageIndex],
                      text: currentText + cleaned,
                      isSkeleton: false,
                      isStreaming: true,
                      status: "streaming" as const,
                      updated_at: new Date().toISOString(),
                    };
                    store.addOrUpdateMessage(workingThreadId, updated);
                  }
                } catch (err) {
                  console.error('🔥 [useChatMessaging] Streaming chunk store sync failed:', err);
                }
              },
              onMessageId: (backendMessageId) => {
                const previousId = assistantMessageIdRef.current || assistantId;
                assistantMessageIdRef.current = backendMessageId;

                // First, reconcile in Zustand store so setThreadsWrapper sees backend id as existing.
                useMessageStore.setState((state) => {
                  const existing = state.messagesByConversation[workingThreadId] || [];
                  const existingIndex = existing.findIndex((m) => m.id === previousId);
                  if (existingIndex === -1) {
                    return state;
                  }

                  const replaced = {
                    ...existing[existingIndex],
                    id: backendMessageId,
                    _id: backendMessageId,
                    updated_at: new Date().toISOString(),
                  };

                  return {
                    ...state,
                    messagesByConversation: {
                      ...state.messagesByConversation,
                      [workingThreadId]: [
                        ...existing.slice(0, existingIndex),
                        replaced,
                        ...existing.slice(existingIndex + 1),
                      ],
                    },
                  };
                });

                // Replace temporary assistantId with backend id for persistence mapping in thread state
                setThreads((prev) =>
                  prev.map((t) =>
                    t.id === workingThreadId
                      ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === previousId || m.id === assistantId
                            ? { ...m, id: backendMessageId }
                            : m
                        ),
                      }
                      : t
                  )
                );
              },
              onError: (err) => {
                if (errorHandledRef.current) {
                  console.log('🔥 [useChatMessaging] Error already handled, skipping duplicate onError');
                  return;
                }
                errorHandledRef.current = true;

                const errorInfo = formatErrorMessage(err);
                const errorContent = `❌ **${errorInfo.title}**\n\n${errorInfo.description}`;
                const activeAssistantId = assistantMessageIdRef.current || assistantId;
                
                toast({
                  title: errorInfo.title,
                  description: errorInfo.description,
                  variant: "destructive",
                });
                setStatus("error");
                setIsStreaming(false); // Stop streaming immediately

                // Update Local UI Thread state
                setThreads((prev) =>
                  prev.map((t) =>
                    t.id === workingThreadId
                      ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === activeAssistantId || m.id === assistantId
                            ? {
                              ...m,
                              isStreaming: false,
                              status: "error",
                              content: errorContent,
                              isSkeleton: false,
                              error: errorInfo.description,
                            }
                            : m
                        ),
                      }
                      : t
                  )
                );

                // 🔥 CRITICAL FIX: Update Zustand store but DO NOT call smartChat.postAssistantMessage again
                // for GGUF/Ollama because the IPC handleStreamError already saves it to DB!
                try {
                  const store = useMessageStore.getState();
                  const existingMessages = store.messagesByConversation[workingThreadId] || [];
                  const existingMessageIndex = existingMessages.findIndex(
                    (m) => m.id === activeAssistantId || m.id === assistantId
                  );
                  
                  if (existingMessageIndex !== -1) {
                    // Update existing message - preserve all properties
                    const updatedMessage = {
                      ...existingMessages[existingMessageIndex],
                      text: errorContent,
                      status: "error" as const,
                      isStreaming: false,
                      isSkeleton: false,
                      error: errorInfo.description,
                      updated_at: new Date().toISOString(),
                    };
                    store.addOrUpdateMessage(workingThreadId, updatedMessage);
                    console.log('🔥 [useChatMessaging] ✅ Zustand store updated with Ollama error (preserved properties)');
                  } else {
                    // Create new error message if doesn't exist
                    const errorMsg = {
                      _id: activeAssistantId,
                      id: activeAssistantId,
                      conversation_id: workingThreadId,
                      user_id: getCurrentUserId(),
                      sender: "assistant" as const,
                      text: errorContent,
                      status: "error" as const,
                      error: errorInfo.description,
                      created_at: new Date().toISOString(),
                      updated_at: new Date().toISOString(),
                      isSkeleton: false,
                      isStreaming: false,
                    };
                    store.addOrUpdateMessage(workingThreadId, errorMsg);
                    console.log('🔥 [useChatMessaging] ✅ Zustand store created new Ollama error message');
                  }
                } catch (storeError) {
                  console.error('🔥 [useChatMessaging] ❌ Failed to update Zustand store (Ollama):', storeError);
                }
              },
              onClose: (final) => {
                setStatus("finalizing");
                const finalText = final?.text; // refined full text from backend if provided
                const backendMessageId = final?.messageId;
                const backendModelName = final?.modelName;
                const activeAssistantId = assistantMessageIdRef.current || assistantId;
                setThreads((prev) =>
                  prev.map((t) =>
                    t.id === workingThreadId
                      ? {
                        ...t,
                        messages: t.messages.map((m) => {
                          const isTarget =
                            m.id === assistantId ||
                            m.id === activeAssistantId ||
                            (backendMessageId && m.id === backendMessageId);
                          if (!isTarget) return m;
                          return {
                            ...m,
                            id: backendMessageId || m.id,
                            content: finalText && finalText.length > m.content.length ? finalText : m.content,
                            isStreaming: false,
                            status: "done",
                            isSkeleton: false,
                            modelName: backendModelName || m.modelName,
                          };
                        }),
                        updatedAt: new Date(),
                      }
                      : t
                  )
                );

                // 🔥 Finalize message in Zustand store after streaming completes
                try {
                  const store = useMessageStore.getState();
                  const finalMessage = {
                    _id: backendMessageId || activeAssistantId,
                    id: backendMessageId || activeAssistantId,
                    conversation_id: workingThreadId,
                    user_id: getCurrentUserId(),
                    sender: "assistant" as const,
                    text: finalText || "",
                    status: "done" as const,
                    model_name: backendModelName || selectedModel,
                    isSkeleton: false,
                    isStreaming: false,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  };
                  store.addOrUpdateMessage(workingThreadId, finalMessage);
                  console.log('🔥 [useChatMessaging] ✅ Final stream message synced to Zustand store');
                } catch (err) {
                  console.error('🔥 [useChatMessaging] Final store sync failed:', err);
                }
              },
            }
          );
        } else {
          // Non-streaming path (Ollama)
          console.log('🔥 [useChatMessaging] Using Ollama non-streaming flow');
          setStatus("finalizing");
          if (workingThreadId) {
            const respUnknown = await smartChat.postMessage(
              workingThreadId,
              text,
              backendModelId
            );
            const resp = respUnknown as any;
            const assistantText = resp?.assistant?.text || "";
            setThreads((prev) =>
              prev.map((t) =>
                t.id === workingThreadId
                  ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === assistantId
                        ? {
                          ...m,
                          content: assistantText,
                          isSkeleton: false,
                          isStreaming: false,
                          status: "done",
                        }
                        : m
                    ),
                    updatedAt: new Date(),
                  }
                  : t
              )
            );
          }
        }
        setStatus("done");

        // ✅ Update user memory in background (fire-and-forget)
        // Extract rich insights from this conversation turn and persist them
        ;(async () => {
          try {
            const electronAPI = (window as any).electronAPI;
            if (!electronAPI?.profile?.updateUserMemory) return;

            const insights = extractMemoryInsights(text);
            const hasSignal =
              Object.keys(insights.skills || {}).length > 0 ||
              (insights.recent_goals?.length ?? 0) > 0 ||
              (insights.domains?.length ?? 0) > 0;

            if (hasSignal) {
              const result = await electronAPI.profile.updateUserMemory(insights);
              if (result?.success) {
                // Refresh in-memory cache with latest persisted memory
                const fresh = await electronAPI.profile.getUserMemory();
                if (fresh?.success && fresh.data) {
                  userMemoryRef.current = fresh.data;
                }
              }
            }
          } catch {
            // Silently ignore — memory is a non-critical enhancement
          }
        })();

      } catch (err: any) {
        if (errorHandledRef.current) {
          console.log('🔥 [useChatMessaging] Error already handled in callback, skipping catch block');
          return;
        }
        errorHandledRef.current = true;

        console.error('🔥 [useChatMessaging] Error in message flow:', err);
        const errorInfo = formatErrorMessage(err);
        toast({
          title: errorInfo.title,
          description: errorInfo.description,
          variant: "destructive",
        });
        setStatus("error");

        // ✅ INSTANTLY UPDATE UI WITH ERROR
        // This finds the streaming message and replaces it with the error details
        if (workingThreadId && assistantId) {
          const errorContent = `❌ **${errorInfo.title}**\n\n**Error:** ${errorInfo.description}`;
          
          // 1. Update React local state
          setThreads((prev) =>
            prev.map((t) =>
              t.id === workingThreadId
                ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === assistantId
                      ? {
                        ...m,
                        isStreaming: false,
                        status: "error",
                        content: errorContent,
                        isSkeleton: false,
                        error: errorInfo.description,
                      }
                      : m
                  ),
                }
                : t
            )
          );

          // 2. 🔥 CRITICAL FIX: Preserve existing message properties while updating error state
          try {
            const store = useMessageStore.getState();
            const existingMessages = store.messagesByConversation[workingThreadId] || [];
            const existingMessageIndex = existingMessages.findIndex(m => m.id === assistantId);
            
            if (existingMessageIndex !== -1) {
              // Update existing message - preserve all properties
              const updatedMessage = {
                ...existingMessages[existingMessageIndex],
                text: errorContent,
                status: "error" as const,
                isStreaming: false,
                isSkeleton: false,
                error: errorInfo.description,
                updated_at: new Date().toISOString(),
              };
              store.addOrUpdateMessage(workingThreadId, updatedMessage);
              console.log('🔥 [useChatMessaging] ✅ Zustand store updated with error (preserved properties)');
            } else {
              // Create new error message if doesn't exist
              const errorMsg = {
                _id: assistantId,
                id: assistantId,
                conversation_id: workingThreadId,
                user_id: getCurrentUserId(),
                sender: "assistant" as const,
                text: errorContent,
                status: "error" as const,
                error: errorInfo.description,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                isSkeleton: false,
                isStreaming: false,
              };
              store.addOrUpdateMessage(workingThreadId, errorMsg);
              console.log('🔥 [useChatMessaging] ✅ Zustand store created new error message');
            }
          } catch (storeError) {
            console.error('🔥 [useChatMessaging] ❌ Failed to update Zustand store:', storeError);
          }
        }

      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming, selectedModel, setThreads, setActiveThreadId, toast]
  );

  const abort = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      setIsStreaming(false);
      setStatus("idle");
    }
  }, []);

  return { sendMessage, isStreaming, status, abort };
}
