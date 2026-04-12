/**
 * ========================================
 * UNIFIED MODEL SELECTOR COMPONENT
 * ========================================
 * 
 * Combines Ollama pulled models + GGUF models + API fetched models
 * Isolated paths for each runtime
 */

import { useState, useEffect, useMemo } from 'react';
import { Check, ChevronDown, Bot, Cloud, ExternalLink, Eye, X, Info, Zap, Database, Download, Search, Filter } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  getOllamaModels,
  checkOllamaAvailability,
  getLlamaCppModels,
  checkLlamaCppAvailability,
} from '@/services/ollamaChat.service';
import { getCategorizedModelsForUser } from '@/services/categorizedModels';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import DownloadModelDialog from '@/components/chat/DownloadModelDialog';
import { ModelSourceBadge } from '@/components/chat/modelPresentation';
import { stripModelSourcePrefix } from '@/services/modelRouting.service';
import { useSystemInfo } from '@/hooks/useSystemInfo';

interface UnifiedModelSelectorProps {
  value: string;
  onValueChange: (model: string) => void;
  className?: string;
  disabled?: boolean;
}

export function UnifiedModelSelector({
  value,
  onValueChange,
  className,
  disabled = false,
}: UnifiedModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const [ggufModels, setGgufModels] = useState<any[]>([]);
  const [ollamaModels, setOllamaModels] = useState<any[]>([]);
  const [apiModels, setApiModels] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedModelDetails, setSelectedModelDetails] = useState<any>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'gguf' | 'ollama' | 'api'>('all');
  const { toast } = useToast();
  const { info: systemInfo } = useSystemInfo();

  // Traffic light helpers for GGUF tags
  const getModelPerformanceTag = (modelSizeInBytes: number) => {
    if (!systemInfo) return { label: 'GGUF', color: 'bg-muted' };

    // Fallback constants if systemInfo is incomplete
    const totalRAMgb = (systemInfo.totalRAM || 8 * 1024 ** 3) / (1024 ** 3);
    const freeRAMgb = (systemInfo.freeRAM || 4 * 1024 ** 3) / (1024 ** 3);
    const modelSizeGB = modelSizeInBytes / (1024 ** 3);

    // Logic: 
    // If model > total RAM -> ❌
    // If model > free RAM * 0.9 -> 🐢
    // If model < free RAM * 0.3 -> ⚡
    // Else -> 🧠

    let score = modelSizeGB / (freeRAMgb + 0.1); // Avoid div by zero
    if (systemInfo.gpuAvailable) score *= 0.7; // Better GPU boost (30% reduction in perceived load)

    if (modelSizeGB > totalRAMgb * 0.9) return { label: '❌ NOT RECOMMENDED', color: 'bg-red-500/10 text-red-500' };
    if (score < 0.35) return { label: '⚡ FAST', color: 'bg-emerald-500/10 text-emerald-500' };
    if (score < 0.7) return { label: '🧠 BALANCED', color: 'bg-blue-500/10 text-blue-500' };

    return { label: '🐢 HEAVY', color: 'bg-amber-500/10 text-amber-500' };
  };

  // Poll for models while download dialog is open
  useEffect(() => {
    let interval: any;
    if (downloadDialogOpen) {
      interval = setInterval(loadAllModels, 5000); // Poll every 5 seconds
    }
    return () => clearInterval(interval);
  }, [downloadDialogOpen]);

  // Load both Ollama and API models
  useEffect(() => {
    loadAllModels();
  }, []);

  const loadAllModels = async () => {
    setIsLoading(true);
    try {
      // Load GGUF Models (LlamaCpp)
      console.log('[UnifiedModelSelector] 🔍 Loading LlamaCpp GGUF models...');
      const ggufAvailable = await checkLlamaCppAvailability();
      if (ggufAvailable) {
        let ggufModelsData = await getLlamaCppModels();

        // Guard: GGUF files should not be duplicate-filtered
        ggufModelsData = ggufModelsData.filter((m: any) => !String(m?.name || '').toLowerCase().endsWith('.gguf.gguf'));

        // 🛡️ Filter by preferred models from database
        try {
          const session = await (window as any).electronAPI.session.get();
          if (session.success && session.data) {
            const userId = session.data.user.id;
            const prefResponse = await (window as any).electronAPI.ollama.getPreferredModels(userId, 'llama-cpp');

            if (prefResponse.success && prefResponse.data && prefResponse.data.length > 0) {
              const preferredNames = prefResponse.data.map((p: any) => p.model_name);
              console.log('[UnifiedModelSelector] ⭐ User has preferred GGUF models:', preferredNames);

              const filtered = ggufModelsData.filter((m: any) => preferredNames.includes(m.name));
              if (filtered.length > 0) {
                ggufModelsData = filtered;
                console.log('[UnifiedModelSelector] ✅ Filtered GGUF models count:', ggufModelsData.length);
              }
            }
          }
        } catch (prefErr) {
          console.error('[UnifiedModelSelector] ❌ Failed to fetch GGUF preferences:', prefErr);
        }

        setGgufModels(ggufModelsData);
        console.log('[UnifiedModelSelector] ✅ Final LlamaCpp GGUF models:', ggufModelsData.length);

        // Auto-select first GGUF model if none selected and strictly needed
        const isPlaceholder = !value || value === '' || value === 'Choose Model' || value === 'select-model';
        if (isPlaceholder && ggufModelsData.length > 0) {
          console.log('[UnifiedModelSelector] 🎯 Auto-selecting first GGUF model:', ggufModelsData[0].name);
          onValueChange(ggufModelsData[0].name);
        }
      } else {
        setGgufModels([]);
      }

      // Load Ollama Models
      console.log('[UnifiedModelSelector] 🔍 Loading Ollama models...');
      const ollamaAvailable = await checkOllamaAvailability();
      if (ollamaAvailable) {
        let ollamaModelsData = await getOllamaModels();

        // Guard: Filter out GGUF files from Ollama (shouldn't be there)
        ollamaModelsData = ollamaModelsData.filter((m: any) => !String(m?.name || '').toLowerCase().endsWith('.gguf'));

        // 🛡️ Filter by preferred models from database
        try {
          const session = await (window as any).electronAPI.session.get();
          if (session.success && session.data) {
            const userId = session.data.user.id;
            const prefResponse = await (window as any).electronAPI.ollama.getPreferredModels(userId, 'ollama');

            if (prefResponse.success && prefResponse.data && prefResponse.data.length > 0) {
              const preferredNames = prefResponse.data.map((p: any) => p.model_name);
              console.log('[UnifiedModelSelector] ⭐ User has preferred Ollama models:', preferredNames);

              const filtered = ollamaModelsData.filter((m: any) => preferredNames.includes(m.name));
              if (filtered.length > 0) {
                ollamaModelsData = filtered;
                console.log('[UnifiedModelSelector] ✅ Filtered Ollama models count:', ollamaModelsData.length);
              }
            }
          }
        } catch (prefErr) {
          console.error('[UnifiedModelSelector] ❌ Failed to fetch Ollama preferences:', prefErr);
        }

        setOllamaModels(ollamaModelsData);
        console.log('[UnifiedModelSelector] ✅ Final Ollama models:', ollamaModelsData.length);

        // Auto-select first Ollama model if no GGUF selected, Ollama has models, and value is still placeholder
        const isPlaceholderNow = !value || value === '' || value === 'Choose Model' || value === 'select-model';
        if (isPlaceholderNow && ggufModels.length === 0 && ollamaModelsData.length > 0) {
          console.log('[UnifiedModelSelector] 🎯 Auto-selecting first Ollama model:', ollamaModelsData[0].name);
          onValueChange(ollamaModelsData[0].name);
        }
      } else {
        setOllamaModels([]);
      }

      // Load API models
      console.log('[UnifiedModelSelector] 🔍 Loading API models...');
      try {
        const categorizedResult = await getCategorizedModelsForUser();
        const apiModelsData = categorizedResult.data?.availableApi || [];

        // Format API models to ensure they have consistent properties
        const formattedApiModels = apiModelsData.map((m: any) => ({
          ...m,
          name: m.external_source?.model_id ? `api_${m.external_source.provider}_${m.external_source.model_id}` : m.name,
          display_name: m.display_name || m.name,
          provider: m.external_source?.provider || m.provider || 'API'
        }));

        setApiModels(formattedApiModels);
        console.log('[UnifiedModelSelector] ✅ Final API models:', formattedApiModels.length);
      } catch (apiError) {
        console.warn('[UnifiedModelSelector] ⚠️ Failed to load API models:', apiError);
        setApiModels([]);
      }

      console.log('[UnifiedModelSelector] ✅ All models loaded successfully');
    } catch (error) {
      console.error('[UnifiedModelSelector] ❌ Failed to load models:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectModel = (modelName: string) => {
    onValueChange(modelName);
    setOpen(false);
    setSearchQuery(''); // Reset search on select
  };

  const filteredGgufModels = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'gguf') return [];
    return ggufModels.filter(m => 
      (m.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.display_name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [ggufModels, searchQuery, activeFilter]);

  const filteredOllamaModels = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'ollama') return [];
    return ollamaModels.filter(m => 
      (m.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [ollamaModels, searchQuery, activeFilter]);

  const filteredApiModels = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'api') return [];
    return apiModels.filter(m => 
      (m.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.display_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.provider || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [apiModels, searchQuery, activeFilter]);

  const handleViewModelDetails = (e: React.MouseEvent, model: any) => {
    e.stopPropagation();
    console.log('[UnifiedModelSelector] 🔍 Viewing model details:', model);
    setSelectedModelDetails(model);
    setSidebarOpen(true);
    setOpen(false); // Close the selector popover
  };

  const handleRefreshModels = async () => {
    console.log('🔄 Refreshing models after browser close...');
    await loadAllModels();
    toast({
      title: 'Models Refreshed',
      description: 'Model list has been updated',
    });
  };

  const formatSize = (bytes: number): string => {
    if (typeof bytes !== 'number' || Number.isNaN(bytes)) {
      return String(bytes || 'Unknown');
    }
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  // Calculate smart height: always use full space, scroll when needed
  const getScrollHeight = (): string => {
    const totalVisible = filteredGgufModels.length + filteredOllamaModels.length + filteredApiModels.length;

    if (totalVisible === 0) {
      return '250px'; // Empty state with search input
    }

    // Calculate actual content height
    let contentHeight = 110; // Base height for search input and filter chips

    // Ollama section
    if (filteredOllamaModels.length > 0) {
      contentHeight += 40; // header
      contentHeight += filteredOllamaModels.length * 52; // each item
      contentHeight += 12; // padding
    }

    // GGUF section
    if (filteredGgufModels.length > 0) {
      contentHeight += 40; // header
      contentHeight += filteredGgufModels.length * 52; // each item
      contentHeight += 12; // padding
    }

    // API section  
    if (filteredApiModels.length > 0) {
      contentHeight += 40; // header
      contentHeight += filteredApiModels.length * 52; // each item
      contentHeight += 12; // padding
    }

    // Browse button section
    contentHeight += 56; // button + padding

    // Cap at 500px for scrolling, otherwise show all content
    const maxHeight = 500;
    const finalHeight = Math.min(contentHeight, maxHeight);

    // console.log('[UnifiedModelSelector] 📏 Auto-height config:', {
    //   totalModels,
    //   contentHeight,
    //   finalHeight,
    //   scrollEnabled: contentHeight > maxHeight
    // });

    return `${finalHeight}px`;
  };

  // Open Ollama models browser with Electron API, fallback to external browser if not available
  const handleBrowseModels = async () => {
    console.log('🌐 Opening Ollama models browser...');
    try {
      // Try embedded BrowserWindow first (requires app restart after recent build)
      if ((window as any).electronAPI?.browser?.openWindow) {
        const result = await (window as any).electronAPI.browser.openWindow('https://ollama.com/search', {
          width: 1200,
          height: 800,
          title: 'Ollama Models Library'
        });

        if (result.success) {
          console.log('✅ Ollama models browser opened successfully');
          toast({
            title: '🔍 Models Browser Opened',
            description: 'Browse and find model names to download via CLI.',
          });
        } else {
          throw new Error('Failed to open models browser');
        }
      } else {
        // Fallback to external browser
        console.log('🔄 Using external browser fallback...');
        window.open('https://ollama.com/search', 'ollama-browser', 'width=1200,height=800,menubar=yes,toolbar=yes,location=yes');
        toast({
          title: '🌐 External Browser Opened',
          description: 'Browse models on Ollama website. Restart app for embedded browser.',
        });
      }
    } catch (error: any) {
      console.error('❌ Failed to open models browser:', error);

      // Check if it's the "No handler registered" error
      if (error.message.includes('No handler registered')) {
        console.log('🔄 Handler not found, using external browser fallback...');
        window.open('https://ollama.com/search', 'ollama-browser', 'width=1200,height=800,menubar=yes,toolbar=yes,location=yes');
        toast({
          title: '🔄 Using External Browser',
          description: 'Please restart the app to enable embedded browser. Opening in external browser for now.',
          variant: 'default',
        });
      } else {
        toast({
          title: 'Browser Error',
          description: error.message || 'Failed to open models browser',
          variant: 'destructive',
        });
      }
    }
  };


  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn('justify-between', className)}
            size="sm"
            disabled={disabled}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Bot className="w-4 h-4" />
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm">
                  {value ? stripModelSourcePrefix(value) : 'Select model...'}
                </span>
                {value ? <ModelSourceBadge modelId={value} className="shrink-0" /> : null}
              </div>
            </div>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[450px] p-0" align="start">
          <div className="p-3 border-b space-y-3 bg-muted/20">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search models by name or provider..."
                className="pl-9 h-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setSearchQuery('')}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
            <div className="flex gap-2 items-center overflow-x-auto no-scrollbar pb-0.5">
              <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <button
                onClick={() => setActiveFilter('all')}
                className={cn(
                  "text-[10px] font-bold px-2 py-1 rounded-full border transition-all shrink-0",
                  activeFilter === 'all' 
                    ? "bg-primary text-primary-foreground border-primary" 
                    : "bg-background text-muted-foreground border-border hover:border-muted-foreground"
                )}
              >
                ALL
              </button>
              <button
                onClick={() => setActiveFilter('ollama')}
                className={cn(
                  "text-[10px] font-bold px-2 py-1 rounded-full border transition-all shrink-0 uppercase",
                  activeFilter === 'ollama'
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-background text-muted-foreground border-border hover:border-blue-400"
                )}
              >
                Ollama
                {ollamaModels.length > 0 && <span className="ml-1 opacity-70">({ollamaModels.length})</span>}
              </button>
              <button
                onClick={() => setActiveFilter('gguf')}
                className={cn(
                  "text-[10px] font-bold px-2 py-1 rounded-full border transition-all shrink-0 uppercase",
                  activeFilter === 'gguf'
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-background text-muted-foreground border-border hover:border-emerald-400"
                )}
              >
                GGUF
                {ggufModels.length > 0 && <span className="ml-1 opacity-70">({ggufModels.length})</span>}
              </button>
              <button
                onClick={() => setActiveFilter('api')}
                className={cn(
                  "text-[10px] font-bold px-2 py-1 rounded-full border transition-all shrink-0 uppercase",
                  activeFilter === 'api'
                    ? "bg-blue-500 text-white border-blue-500"
                    : "bg-background text-muted-foreground border-border hover:border-blue-300"
                )}
              >
                API/Cloud
                {apiModels.length > 0 && <span className="ml-1 opacity-70">({apiModels.length})</span>}
              </button>
            </div>
          </div>
          <ScrollArea style={{ height: getScrollHeight() }} className="w-full">
            {/* Local GGUF Models Section */}
            {filteredGgufModels.length > 0 && (
              <div className="p-3 border-b">
                <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" />
                  Local GGUF Models ({filteredGgufModels.length})
                </p>
                <div className="space-y-1">
                  {filteredGgufModels.map((model: any) => {
                    const modelId = model._id || model.name;
                    const modelName = model.name;
                    const displayName = stripModelSourcePrefix(model.display_name || model.name);
                    const sizeText = typeof model.size === 'string' ? model.size : formatSize(model.size);

                    return (
                      <div
                        key={modelId}
                        className={cn(
                          'flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-accent transition-colors group',
                          value === modelName && 'bg-accent'
                        )}
                        onClick={() => handleSelectModel(modelName)}
                      >
                        <div className="flex items-center gap-2 flex-1">
                          <Check
                            className={cn(
                              'h-4 w-4',
                              value === modelName ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-medium text-sm truncate">{displayName}</span>
                              {(() => {
                                const tag = getModelPerformanceTag(model.size);
                                return (
                                  <span className={cn("text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 border border-white/5", tag.color)}>
                                    {tag.label}
                                  </span>
                                );
                              })()}
                            </div>
                            <span className="text-xs text-muted-foreground truncate">{sizeText}</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                          onClick={(e) => handleViewModelDetails(e, model)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Ollama Models Section */}
            {filteredOllamaModels.length > 0 && (
              <div className="p-3 border-b">
                <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5" />
                  Ollama Models ({filteredOllamaModels.length})
                </p>
                <div className="space-y-1">
                  {filteredOllamaModels.map((model) => (
                    <div
                      key={model.name}
                      className={cn(
                        'flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-accent transition-colors group',
                        value === model.name && 'bg-accent'
                      )}
                      onClick={() => handleSelectModel(model.name)}
                    >
                      <div className="flex items-center gap-2 flex-1">
                        <Check
                          className={cn(
                            'h-4 w-4',
                            value === model.name ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-sm truncate">{stripModelSourcePrefix(model.name)}</span>
                            <ModelSourceBadge source="ollama" className="shrink-0" />
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {formatSize(model.size)}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={(e) => handleViewModelDetails(e, model)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* API Models Section */}
            {filteredApiModels.length > 0 && (
              <div className="p-3 border-t">
                <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-blue-500" />
                  API Models ({filteredApiModels.length})
                </p>
                <div className="space-y-1">
                  {filteredApiModels.map((model: any) => {
                    const modelId = model.name; // Use the formatted api_provider_id
                    const displayName = model.display_name || stripModelSourcePrefix(modelId);
                    const provider = model.provider || 'External API';

                    // Truncate description for clean UI
                    let description = model.description || '';
                    if (description.length > 50) description = description.slice(0, 47) + '...';

                    return (
                      <div
                        key={modelId}
                        className={cn(
                          'flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-accent transition-colors group',
                          value === modelId && 'bg-accent'
                        )}
                        onClick={() => handleSelectModel(modelId)}
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <Check
                            className={cn(
                              'h-4 w-4 shrink-0',
                              value === modelId ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-medium text-sm truncate">{displayName}</span>
                              <span className="text-[10px] bg-blue-100/50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 px-1.5 py-0.5 rounded-full uppercase font-bold shrink-0">
                                {provider}
                              </span>
                            </div>
                            {description && (
                              <span className="text-[11px] text-muted-foreground truncate">
                                {description}
                              </span>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                          onClick={(e) => handleViewModelDetails(e, model)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Empty State */}
            {isLoading && (
              <div className="p-4 text-center text-sm text-muted-foreground">
                Loading models...
              </div>
            )}
            {!isLoading && filteredGgufModels.length === 0 && filteredOllamaModels.length === 0 && filteredApiModels.length === 0 && (
              <div className="p-12 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Search className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-foreground">No models found</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {searchQuery 
                    ? `Try searching for something else or change filter`
                    : 'Add API keys in Settings or start Model Engine'}
                </p>
                {searchQuery && (
                   <Button 
                    variant="link" 
                    size="sm" 
                    className="mt-2 text-xs"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilter('all');
                    }}
                   >
                    Clear all filters
                   </Button>
                )}
              </div>
            )}

            {/* Download Model Button */}
            <div className="border-t p-3">
              <Button
                onClick={() => {
                  setDownloadDialogOpen(true);
                  setOpen(false);
                }}
                // onClick={() => {
                //   handleBrowseModels();
                // }}
                variant="outline"
                className="w-full text-sm gap-2"
                size="sm"
              >
                <Download className="w-4 h-4" />
                Download Model
                <ExternalLink className="w-3 h-3 ml-auto" />
              </Button>
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>

      {/* Model Download Dialog */}
      <DownloadModelDialog
        open={downloadDialogOpen}
        onOpenChange={setDownloadDialogOpen}
        onSuccess={loadAllModels}
      />

      {/* Model Details Sidebar */}
      {sidebarOpen && selectedModelDetails && (
        <>
          <div
            className="fixed inset-0 bg-black/20 dark:bg-black/40 z-[50] transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="fixed right-0 top-0 bottom-0 w-80 bg-background border-l border-border shadow-2xl z-[50] flex flex-col animate-in slide-in-from-right duration-300">
            <div className="p-4 border-b flex items-center justify-between bg-muted/30">
              <h3 className="font-bold flex items-center gap-2 truncate">
                {selectedModelDetails.modified_at ? <Bot className="w-4 h-4" /> : <Cloud className="w-4 h-4 text-blue-500" />}
                Model Details
              </h3>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSidebarOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <ScrollArea className="flex-1 p-6">
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-2 tracking-wider">Model Identity</h4>
                  <div className="p-3 bg-muted/40 rounded-lg space-y-2 border">
                    <p className="text-sm font-bold break-all">{stripModelSourcePrefix(selectedModelDetails.name || selectedModelDetails.id)}</p>
                    {selectedModelDetails.provider && (
                      <p className="text-xs px-2 py-0.5 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded-full inline-block">
                        {selectedModelDetails.provider}
                      </p>
                    )}
                  </div>
                </div>

                {selectedModelDetails.details && (
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-2 tracking-wider">Technical Details</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <DetailBox title="Format" value={selectedModelDetails.details.format} icon={<Database className="w-3 h-3" />} />
                      <DetailBox title="Family" value={selectedModelDetails.details.family} icon={<Zap className="w-3 h-3" />} />
                      <DetailBox title="Params" value={selectedModelDetails.details.parameter_size} />
                      <DetailBox title="Quant" value={selectedModelDetails.details.quantization_level} />
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-2 tracking-wider">Storage & Timing</h4>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center text-sm border-b pb-2">
                      <span className="text-muted-foreground flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Size</span>
                      <span className="font-mono">{formatSize(selectedModelDetails.size)}</span>
                    </div>
                    {selectedModelDetails.modified_at && (
                      <div className="flex justify-between items-center text-sm border-b pb-2">
                        <span className="text-muted-foreground">Modified</span>
                        <span className="text-xs">{new Date(selectedModelDetails.modified_at).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>
                </div>

                {selectedModelDetails.description && (
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-2 tracking-wider">Description</h4>
                    <p className="text-sm bg-muted/20 p-3 rounded-lg border leading-relaxed">
                      {selectedModelDetails.description}
                    </p>
                  </div>
                )}
              </div>
            </ScrollArea>

            <div className="p-4 border-t bg-muted/30">
              <Button
                className="w-full"
                onClick={() => {
                  handleSelectModel(selectedModelDetails.name || selectedModelDetails.id || selectedModelDetails._id);
                  setSidebarOpen(false);
                }}
              >
                Use This Model
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function DetailBox({ title, value, icon }: { title: string; value: string; icon?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="p-2 border rounded bg-background hover:border-primary/50 transition-colors">
      <p className="text-[10px] text-muted-foreground uppercase mb-0.5 flex items-center gap-1">
        {icon} {title}
      </p>
      <p className="text-xs font-bold truncate">{value}</p>
    </div>
  );
}

export default UnifiedModelSelector;