/**
 * ========================================
 * OLLAMA CHAT MESSAGING HOOK
 * ========================================
 * 
 * Enhanced useChatMessaging hook that uses Ollama IPC in Electron mode
 * Falls back to regular backend API in web mode
 */

import { useState, useRef, useCallback, useEffect } from "react";
import * as smartChat from "@/services/smartChat.service";
import { sendOllamaChat } from "@/services/ollamaChat.service";
import { isElectron } from "@/services/smartChat.service";
import { useProfile } from "@/hooks/useProfile";
import { useApp } from "@/hooks/useApp";
import { useMessageStore } from "@/stores/useMessageStore";
import { useConversationStore } from "@/stores/useConversationStore";
import type { ChatMessage, ChatThread, ChatStatus } from "./useChatMessaging";

// ✅ Context Management Pipeline Services
import { extractFactsFromMessages } from "@/services/context management/factExtractor.service";
import { detectIntent } from "@/services/context management/intentDetector.service";
import { buildContextMessage } from "@/services/context management/contextBuilder.service";

interface UseOllamaChatMessagingArgs {
  selectedModel: string;
  setThreads: React.Dispatch<React.SetStateAction<ChatThread[]>>;
  setActiveThreadId: (id: string) => void;
  toast: (opts: {
    title: string;
    description?: string;
    variant?: string;
  }) => void;
}

export function useOllamaChatMessaging({
  selectedModel,
  setThreads,
  setActiveThreadId,
  toast,
}: UseOllamaChatMessagingArgs) {
  // Get user profile for context window settings
  const { profile } = useProfile();
  const { user } = useApp();
  
  // 🔴 DEBUG: Log profile whenever it changes
  useEffect(() => {
    console.log('\n\n');
    console.log('🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠');
    console.log('🟠 PROFILE LOADED IN useOllamaChatMessaging');
    console.log('🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠');
    console.log('Profile available:', !!profile);
    console.log('Profile data:', profile);
    if (profile) {
      console.log('Preferences:', profile.preferences);
      console.log('Context Window Settings:', profile.preferences?.contextWindow);
      console.log('Mode:', profile.preferences?.contextWindow?.mode);
      console.log('Ollama size:', profile.preferences?.contextWindow?.ollamaContextWindow?.messagesSize);
    }
    console.log('🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠\n\n');
  }, [profile]);
  
  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const cleanupRef = useRef<(() => void) | null>(null);
  const messageCounterRef = useRef<number>(0);

  // Generate unique ID with counter to avoid duplicates
  const generateMessageId = (prefix: string): string => {
    messageCounterRef.current += 1;
    return `${prefix}-${Date.now()}-${messageCounterRef.current}`;
  };

  // Get user ID (desktop app - single user)
  const getCurrentUserId = (): string => {
    return user?.id || 'desktop-user';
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
      // console.log('\n\n');
      // console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
      // console.log('🔴 OLLAMA SEND MESSAGE CALLED');
      // console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
      // console.log('Text:', text.substring(0, 100));
      // console.log('Active Thread ID:', activeThreadId);
      // console.log('Threads count:', threads.length);
      // console.log('Profile available:', !!profile);
      // console.log('Selected Model:', selectedModel);
      // console.log('Timestamp:', new Date().toISOString());
      // console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴\n\n');
      
      if (!text.trim() || isStreaming) return;

      const isElectronMode = isElectron();
      const userId = getCurrentUserId();

      setStatus("sending-user");
      setIsStreaming(true);

      // Prepare messages first
      const userMessageId = generateMessageId('user');
      const userMessage: ChatMessage = {
        id: userMessageId,
        role: "user",
        content: displayText || text.split('\n\n--- Attached Files ---')[0] || text,
        timestamp: new Date(),
        ...(attachedFiles && attachedFiles.length > 0 ? { attachedFiles } : {}),
      };

      const assistantId = generateMessageId('assistant');
      // ✅ NOTE: Don't create assistant placeholder here - will be created in OPTIMISTIC UPDATE after backend conversation exists
      // This prevents duplicate assistant messages in the store

      // ✅ CRITICAL FIX: If no active thread, directly create backend conversation
      // This ensures UI updates immediately without requiring "New Chat" click
      let workingThreadId = activeThreadId;
      let backendConversationId: string | null = null;
      
      if (!workingThreadId) {
        console.log('[OllamaChat] 🚀 No active thread - Creating backend conversation directly...');
        
        try {
          setStatus("creating-conversation");
          
          // Directly create backend conversation (skip temporary local)
          const conv = await smartChat.createConversation(text.slice(0, 50));
          backendConversationId = String(conv.conversation_id || conv._id);
          const title = String(conv.title || text.slice(0, 50) || "New Chat");
          
          console.log('[OllamaChat] ✅ Backend conversation created directly:', backendConversationId);
          
          // ✅ IMPORTANT: Update Zustand conversation store IMMEDIATELY for UI sync
          useConversationStore.setState((state) => {
            // Check if conversation already exists to avoid duplicates
            const exists = state.conversations.some(c => c.id === backendConversationId);
            if (exists) {
              console.log('[OllamaChat] ⚠️ Conversation already exists in store, activating...');
              return {
                ...state,
                activeConversationId: backendConversationId
              };
            }
            
            // Add new conversation to top of list
            const newConversation = {
              _id: backendConversationId,
              id: backendConversationId,
              title: title,
              user_id: userId,
              updated_at: new Date().toISOString(),
              created_at: new Date().toISOString(),
              model: selectedModel,
              messages_count: 0
            };
            
            console.log('[OllamaChat] 📝 Adding new conversation to store:', newConversation);
            
            return {
              conversations: [newConversation, ...state.conversations],
              activeConversationId: backendConversationId
            };
          });
          
          // Set active thread and add to threads
          setActiveThreadId(backendConversationId);
          setThreads((prev) => [
            {
              id: backendConversationId!,
              title,
              messages: [userMessage], // ✅ Only user message initially
              updatedAt: new Date(),
              model: selectedModel,
            },
            ...prev,
          ]);
          
          workingThreadId = backendConversationId;
          
          console.log('[OllamaChat] 🎯 Direct backend conversation flow complete:', {
            conversationId: backendConversationId,
            title: title
          });
          
        } catch (err) {
          console.error('[OllamaChat] Failed to create direct backend conversation:', err);
          toast({
            title: "Error",
            description: err instanceof Error ? err.message : "Failed to create conversation",
            variant: "destructive",
          });
          setIsStreaming(false);
          setStatus("error");
          return;
        }
      } else {
        // Thread exists - append only user message
        setThreads((prev) =>
          prev.map((t) =>
            t.id === workingThreadId
              ? { ...t, messages: [...t.messages, userMessage] }
              : t
          )
        );
      }

      // Create backend conversation if needed (for local temporary threads)
      if (!backendConversationId && workingThreadId.startsWith("local-")) {
        try {
          setStatus("creating-conversation");
          const conv = await smartChat.createConversation(text.slice(0, 50));
          
          // Handle both MongoDB (_id) and SQLite (conversation_id) formats
          backendConversationId = String(conv.conversation_id || conv._id);
          const title = String(conv.title || text.slice(0, 50) || "New Chat");
          
          console.log('[OllamaChat] Created conversation:', backendConversationId);
          
          // ✅ CRITICAL: Use the messages we already created (userMessage)
          // Don't try to find them from 'threads' parameter as it's stale!
          // Don't include assistantPlaceholder here - it will be created in OPTIMISTIC UPDATE
          const capturedMessages = [userMessage];
          
          console.log('[OllamaChat] 📦 Captured messages to preserve:', {
            messageCount: capturedMessages.length,
            userMsg: {
              id: userMessage.id,
              role: userMessage.role,
              content: userMessage.content.substring(0, 30)
            }
          });
          
          // ✅ Update activeThreadId FIRST
          const oldThreadId = workingThreadId;
          workingThreadId = backendConversationId;
          setActiveThreadId(backendConversationId);
          
          console.log('[OllamaChat] 🔄 Updating thread ID:', {
            from: oldThreadId,
            to: backendConversationId,
            messagesBeingTransferred: capturedMessages.length
          });
          
          // ✅ CRITICAL: Update Zustand conversation store to replace temporary with real ID
          // This ensures the conversation list shows the real backend ID and activeConversationId matches
          useConversationStore.setState((state) => {
            const updatedConversations = state.conversations.map((conv) => {
              if (conv.id === oldThreadId || conv._id === oldThreadId) {
                // Replace temporary conversation with the real backend conversation
                return {
                  ...conv,
                  _id: backendConversationId,
                  id: backendConversationId,
                  title: title,
                  model: selectedModel
                };
              }
              return conv;
            });
            
            // Also update activeConversationId to point to the new real ID
            return {
              conversations: updatedConversations,
              activeConversationId: backendConversationId
            };
          });
          
          console.log('[OllamaChat] ✅ Updated Zustand conversation store:', {
            oldId: oldThreadId,
            newId: backendConversationId
          });
          
          // ✅ Update thread with backend ID - USE CAPTURED MESSAGES
          setThreads((prev) => {
            console.log('[OllamaChat] 📝 Before thread replacement:', {
              prevThreadsCount: prev.length,
              prevThreadIds: prev.map(t => t.id),
              oldThreadExists: prev.some(t => t.id === oldThreadId),
              capturedMessagesCount: capturedMessages.length
            });
            
            const newThreads = [
              {
                id: backendConversationId!,
                title,
                messages: capturedMessages, // ✅ Use messages we created earlier
                updatedAt: new Date(),
                model: selectedModel,
              },
              ...prev.filter((t) => t.id !== oldThreadId),
            ];
            
            console.log('[OllamaChat] 📝 After thread replacement:', {
              newThreadsCount: newThreads.length,
              newThreadIds: newThreads.map(t => t.id),
              newThreadMessages: newThreads[0].messages.length,
              newThreadMessageIds: newThreads[0].messages.map(m => m.id)
            });
            
            return newThreads;
          });
          
          console.log('[OllamaChat] ✅ Thread ID updated with', capturedMessages.length, 'messages');
        } catch (err) {
          console.error('[OllamaChat] Failed to create conversation:', err);
          toast({
            title: "Error",
            description: err instanceof Error ? err.message : "Failed to create conversation",
            variant: "destructive",
          });
          setIsStreaming(false);
          setStatus("error");
          return;
        }
      } else {
        backendConversationId = workingThreadId;
      }

      // ✅ STEP 0: Add messages to Zustand IMMEDIATELY (optimistic update)
      // This ensures messages appear instantly without waiting for DB
      if (backendConversationId) {
        console.log('[OllamaChat] 📌 OPTIMISTIC UPDATE: Adding messages to Zustand store immediately');
        const messageStore = useMessageStore.getState();
        
        // Get current messages or empty array
        const currentMessages = messageStore.messagesByConversation[backendConversationId] || [];
        
        // ✅ Check if user message already exists in store to avoid duplication
        const userMsgExists = currentMessages.some(m => 
          m.sender === 'user' && m.id === userMessageId
        );
        
        // Messages to add (skip user message if it already exists)
        const messagesToAdd = [];
        
        if (!userMsgExists) {
          // Create user message in store format if it doesn't exist
          const userMsgForStore: any = {
            _id: userMessageId,
            id: userMessageId,
            conversation_id: backendConversationId,
            user_id: userId,
            sender: 'user',
            text: displayText || text.split('\n\n--- Attached Files ---')[0] || text,
            model_name: selectedModel,
            status: 'done',
            created_at: new Date().toISOString(),
          };
          messagesToAdd.push(userMsgForStore);
        }
        
        // ✅ CREATE ASSISTANT PLACEHOLDER NOW (only once here, not earlier)
        const assistantMsgForStore: any = {
          _id: assistantId,
          id: assistantId,
          conversation_id: backendConversationId,
          user_id: userId,
          sender: 'assistant',
          text: '', // Will be filled by streaming
          model_name: selectedModel,
          status: 'streaming',
          created_at: new Date().toISOString(),
          isStreaming: true,
          isSkeleton: true,
        };
        messagesToAdd.push(assistantMsgForStore);
        
        // Update store with new messages
        useMessageStore.setState((state) => ({
          messagesByConversation: {
            ...state.messagesByConversation,
            [backendConversationId]: [...currentMessages, ...messagesToAdd],
          },
        }));
        
        console.log('[OllamaChat] ✅ Messages added to Zustand:', {
          userMsgExists,
          messagesToAdd: messagesToAdd.length,
          totalMessages: currentMessages.length + messagesToAdd.length
        });
      }

      // ✅ FIX #1: Save user message to database BEFORE adding to store
      // This ensures we save to DB, then add to store for UI
      if (isElectronMode && backendConversationId) {
        try {
          console.log('[OllamaChat] 💾 Saving user message to database immediately with files:', attachedFiles?.length || 0);
          // Save to database - don't await, save in background
          smartChat.postMessage(
            backendConversationId,
            displayText || text.split('\n\n--- Attached Files ---')[0] || text,
            selectedModel,
            attachedFiles
          ).catch(err => {
            console.error('[OllamaChat] Background save failed:', err);
          });
        } catch (err) {
          console.error('[OllamaChat] Failed to save message:', err);
        }
      }

      // Now send to Ollama via IPC in Electron mode
      // console.log('\n\n🔍🔍🔍 CHECK POINT BEFORE OLLAMA FLOW 🔍🔍🔍');
      // console.log('isElectronMode:', isElectronMode);
      // console.log('backendConversationId:', backendConversationId);
      // console.log('Will enter Ollama flow?', isElectronMode && backendConversationId);
      // console.log('🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍🔍\n\n');
      
      if (isElectronMode && backendConversationId) {
        try {
          // console.log('\n\n');
          // console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
          // console.log('🟡 OLLAMA MODEL FLOW STARTED (useOllamaChatMessaging)');
          // console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
          // console.log('Model:', selectedModel);
          // console.log('Conversation ID:', backendConversationId);
          // console.log('\n');
          
          setStatus("streaming-assistant");

          // ✅ STEP 1: Get context window size from profile
          const contextWindowSize = (() => {
            if (!profile?.preferences?.contextWindow) {
              console.log('🔵 STEP 1 - Using default context: 4 (no profile)');
              return 4; // Smart default
            }
            
            const mode = profile.preferences.contextWindow.mode;
            if (mode === 'smart') {
              console.log('🔵 STEP 1 - Smart mode: 4 messages');
              return 4; // Smart mode default for Ollama
            }
            
            const size = profile.preferences.contextWindow.ollamaContextWindow.messagesSize;
            console.log('🔵 STEP 1 - Custom mode:', size, 'messages');
            return size;
          })();
          
          console.log('Profile available:', !!profile);
          console.log('Context mode:', profile?.preferences?.contextWindow?.mode);
          console.log('Final context window size:', contextWindowSize);
          console.log('\n');

          // ✅ STEP 2: Prepare message history with context window limit
          const currentThread = threads.find((t) => t.id === workingThreadId);
          
          // Get all valid messages (user only)
          const allMessages = currentThread?.messages
            .filter((m) => 
              m.role === "user" &&
              m.status === 'done' &&
              m.content &&
              m.content.trim().length > 0
            )
            .map((m) => ({
              role: m.role,
              content: m.content,
            })) || [];
          
          console.log('🔵 STEP 2 - Messages filtered');
          console.log('Total valid messages in thread:', allMessages.length);
          console.log('Context window size:', contextWindowSize);
          console.log('\n');

          // ✅ STEP 3: Apply context window - get last N messages
          const messageHistory = allMessages.slice(-contextWindowSize);
          
          console.log('🔵 STEP 3 - Context window applied');
          console.log('Messages after context limit:', messageHistory.length);
          console.log('Messages being sent to Ollama:');
          messageHistory.forEach((msg, idx) => {
            console.log(`  [${idx + 1}] ${msg.role}: ${msg.content.substring(0, 50)}...`);
          });
          console.log('\n');

          // ===== NEW CONTEXT MANAGEMENT PIPELINE =====
          
          // ✅ STEP 4a: Extract Facts from all messages
          console.log('🟢🟢🟢 CONTEXT MANAGEMENT PIPELINE START 🟢🟢🟢');
          let extractedFacts = extractFactsFromMessages(messageHistory);
          
          // ✅ MERGE PROFILE DATA INTO EXTRACTED FACTS
          // Ensure user name and email from profile are always included
          if (profile?.name && !extractedFacts.userName) {
            extractedFacts.userName = profile.name;
          }
          if (profile?.email && !extractedFacts.userEmail) {
            extractedFacts.userEmail = profile.email;
          }
          
          // Also merge any preferences from profile
          if (profile?.preferences) {
            extractedFacts.preferences = {
              ...extractedFacts.preferences,
              ...profile.preferences
            };
          }
          
          console.log('🔵 STEP 4a - Facts Extracted from Messages + Profile Data');
          console.log('  - Confidence:', (extractedFacts.confidence * 100).toFixed(1) + '%');
          console.log('  - User Name:', extractedFacts.userName || '(not found)');
          console.log('  - User Email:', extractedFacts.userEmail || '(not found)');
          console.log('  - Tasks Found:', extractedFacts.tasks.length);
          console.log('  - Recent Actions:', extractedFacts.recentActions.length);
          console.log('  - Preferences Detected:', Object.keys(extractedFacts.preferences).length);
          console.log('  - Constraints:', extractedFacts.constraints.length);
          console.log('  - Source:', extractedFacts.source);
          if (extractedFacts.tasks.length > 0) {
            console.log('  - Task Examples:', extractedFacts.tasks.slice(0, 3).map(t => `"${t.substring(0, 50)}..."`).join(', '));
          }
          console.log('\n');

          // ✅ STEP 4b: Detect Intent from current user message
          const intentResult = detectIntent(text);
          console.log('🔵 STEP 4b - Intent Detected from User Message');
          console.log('  - Detected Intent:', intentResult.intent.toUpperCase());
          console.log('  - Confidence:', (intentResult.confidence * 100).toFixed(1) + '%');
          console.log('  - Matched Keywords:', intentResult.keywords.join(', ') || '(none)');
          console.log('  - Trigger Phrase:', intentResult.trigger || '(pattern-based)');
          console.log('\n');

          // ✅ STEP 4c: Build Structured System Message
          // Build comprehensive conversation context with USER PROMPTS ONLY
          let conversationContext = '';
          
          if (messageHistory.length > 0) {
            // Extract only USER prompts from message history (within context window)
            const userPrompts = messageHistory
              .filter(msg => msg.role === 'user')
              .map((msg, idx) => {
                const preview = msg.content.substring(0, 100).replace(/\n/g, ' ');
                return `${idx + 1}. ${preview}${msg.content.length > 100 ? '...' : ''}`;
              });
            
            if (userPrompts.length > 0) {
              conversationContext = `Previous User Messages (${userPrompts.length} total):
${userPrompts.join('\n')}

Current Query: "${text.substring(0, 120)}${text.length > 120 ? '...' : ''}"`;
            } else {
              conversationContext = `New conversation started.
Current Query: "${text.substring(0, 120)}${text.length > 120 ? '...' : ''}"`;
            }
          } else {
            conversationContext = `New conversation started.
Current Query: "${text.substring(0, 120)}${text.length > 120 ? '...' : ''}"`;
          }
          
          const contextResult = buildContextMessage(
            intentResult.intent,
            extractedFacts,
            conversationContext
          );
          console.log('🔵 STEP 4c - Structured Context Built');
          console.log('  - Template Used:', contextResult.template.toUpperCase());
          console.log('  - Token Estimate:', contextResult.tokenEstimate + ' tokens');
          console.log('  - Fields Included:', contextResult.fieldCount);
          console.log('  - System Message Length:', contextResult.systemMessage.length + ' chars');
          console.log('  - System Message Preview:');
          console.log('    ' + contextResult.systemMessage.substring(0, 200).replace(/\n/g, '\n    '));
          console.log('    ... [truncated]');
          console.log('\n');

          // ✅ STEP 4d: Create Final Message Array (COMPRESSED: System + User ONLY)
          const finalMessageHistory: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            {
              role: "system",
              content: contextResult.systemMessage
            },
            {
              role: "user",
              content: text
            }
          ];
          
          console.log('🔵 STEP 4d - Final Message Array Created (COMPRESSED)');
          console.log('  ✅ BEFORE: ' + (messageHistory.length + 1) + ' messages (context history + user message)');
          console.log('  ✅ AFTER: ' + finalMessageHistory.length + ' messages (system + user ONLY)');
          console.log('  ✅ Compression Ratio: ' + ((messageHistory.length + 1) / finalMessageHistory.length).toFixed(1) + 'x');
          console.log('  ✅ Token Reduction: ~' + (messageHistory.length * 100) + ' → ~' + contextResult.tokenEstimate + ' tokens');
          console.log('\n');
          console.log('🟢🟢🟢 CONTEXT MANAGEMENT PIPELINE COMPLETE 🟢🟢🟢');
          console.log('\n');
          
          console.log('[OllamaChat] ⚡ Sending message to Ollama with model:', {
            selectedModel,
            conversationId: backendConversationId,
            userId,
            model: selectedModel,  // Explicitly showing the model being sent
            modelType: typeof selectedModel,
            modelLength: selectedModel?.length,
            messageCount: finalMessageHistory.length
          });

          // Validate model before sending
          if (!selectedModel || selectedModel.trim().length === 0) {
            console.error('[OllamaChat] ❌ Invalid model: empty or undefined');
            toast({
              title: "Invalid Model",
              description: "Please select a valid Ollama model",
              variant: "destructive",
            });
            setIsStreaming(false);
            setStatus("error");
            return;
          }

          const result = await sendOllamaChat({
            conversationId: backendConversationId,
            userId,
            model: selectedModel,
            messages: finalMessageHistory,  // Use final history with system prompt
            temperature: 0.7,
            enableWebSearch: enableWebSearch || false,
            onStatus: (status) => {
              console.log('[OllamaChat] 🔍 Status update:', status);
              const messageStore = useMessageStore.getState();
              const normalizedStatus =
                status.status === 'searching' ||
                status.status === 'complete' ||
                status.status === 'error' ||
                status.status === 'warning'
                  ? status.status
                  : 'complete';
              messageStore.updateSearchStatus(assistantId, {
                text: status.content,
                status: normalizedStatus
              });
            },
            onSearch: (results) => {
              console.log('[OllamaChat] 📚 Search results received:', results);
              const messageStore = useMessageStore.getState();
              messageStore.updateSearchContext(assistantId, results);
            },
            onChunk: (content) => {
              // ✅ Use backendConversationId directly (not workingThreadId) to avoid closure issues
              const targetThreadId = backendConversationId;
              console.log('[OllamaChat] 📥 Chunk received:', {
                chunkLength: content.length,
                targetThreadId,
                assistantId,
                timestamp: new Date().toISOString()
              });
              
              // ✅ UPDATE ZUSTAND STORE DIRECTLY (Most reliable way)
              // This updates the message stream in real-time
              const messageStore = useMessageStore.getState();
              const currentMessages = messageStore.messagesByConversation[targetThreadId] || [];
              
              const updatedMessages = currentMessages.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      text: m.text + content,
                      isSkeleton: false,
                      isStreaming: true,
                      status: 'streaming' as const,
                    }
                  : m
              );
              
              useMessageStore.setState({
                messagesByConversation: {
                  ...messageStore.messagesByConversation,
                  [targetThreadId]: updatedMessages
                }
              });
              
              // Also update local setThreads for UI consistency
              setThreads((prev) => {
                const updated = prev.map((t) =>
                  t.id === targetThreadId
                    ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === assistantId
                            ? {
                                ...m,
                                content: m.content + content,
                                isSkeleton: false,
                                isStreaming: true,
                                status: "streaming" as const,
                              }
                            : m
                        ),
                      }
                    : t
                );
                
                return updated;
              });
            },
            onComplete: (data) => {
              // ✅ Use backendConversationId directly
              const targetThreadId = backendConversationId;
              console.log('[OllamaChat] ✅ Streaming complete for thread:', targetThreadId);
              
              // ✅ UPDATE BOTH LOCAL STATE AND ZUSTAND STORE
              setThreads((prev) =>
                prev.map((t) =>
                  t.id === targetThreadId
                    ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === assistantId
                            ? {
                                ...m,
                                isStreaming: false,
                                status: "done" as const,
                                isSkeleton: false,
                              }
                            : m
                        ),
                        updatedAt: new Date(),
                      }
                    : t
                )
              );
              
              // ✅ ALSO UPDATE ZUSTAND STORE
              const messageStore = useMessageStore.getState();
              const currentMessages = messageStore.messagesByConversation[targetThreadId] || [];
              
              useMessageStore.setState((state) => ({
                messagesByConversation: {
                  ...state.messagesByConversation,
                  [targetThreadId]: currentMessages.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          isStreaming: false,
                          status: 'done' as const,
                          isSkeleton: false,
                        }
                      : m
                  ),
                },
              }));
              
              // ✅ UPDATE CONVERSATION updated_at TO MOVE IT TO TOP OF SIDEBAR
              // This ensures the conversation appears at the top with most recent first
              useConversationStore.setState((state) => ({
                conversations: state.conversations.map((conv) => 
                  conv.id === targetThreadId
                    ? {
                        ...conv,
                        updated_at: new Date().toISOString()
                      }
                    : conv
                )
              }));
              
              console.log('[OllamaChat] ✅ Updated conversation timestamp for sorting:', targetThreadId);
              
              setStatus("done");
              setIsStreaming(false);
            },
            onError: (error) => {
              const targetThreadId = backendConversationId; // ✅ Use backendConversationId
              console.error('[OllamaChat] ❌ Streaming error for thread:', targetThreadId, error);
              
              toast({
                title: "Ollama Error",
                description: error,
                variant: "destructive",
              });
              setThreads((prev) =>
                prev.map((t) =>
                  t.id === targetThreadId
                    ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === assistantId
                            ? {
                                ...m,
                                isStreaming: false,
                                status: "error" as const,
                                error,
                              }
                            : m
                        ),
                      }
                    : t
                )
              );
              setStatus("error");
              setIsStreaming(false);
            },
          });

          if (!result.success) {
            throw new Error(result.error || "Failed to send message");
          }

          // Store cleanup function
          if (result.cleanup) {
            cleanupRef.current = result.cleanup;
          }
        } catch (err) {
          toast({
            title: "Error",
            description: err instanceof Error ? err.message : "Failed to send message",
            variant: "destructive",
          });
          setStatus("error");
          setIsStreaming(false);
        }
      } else {
        // Fallback to backend API for web mode
        toast({
          title: "Not Implemented",
          description: "Web mode chat not yet implemented. Use Electron app.",
          variant: "destructive",
        });
        setIsStreaming(false);
        setStatus("idle");
      }
    },
    [isStreaming, selectedModel, setThreads, setActiveThreadId, toast, profile]
  );

  const abort = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    setIsStreaming(false);
    setStatus("idle");
  }, []);

  return { sendMessage, isStreaming, status, abort };
}
