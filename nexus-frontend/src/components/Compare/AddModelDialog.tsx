import React, { useState, useEffect } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useQuery } from '@tanstack/react-query';
import { getCategorizedModelsForUser } from '@/services/categorizedModels';
import {
  getOllamaModels,
  checkOllamaAvailability,
} from '@/services/ollamaChat.service';
import { Button } from '@/components/ui/button';
import { useCompareStore, CompareModel } from '@/stores/useCompareStore';
import { useToast } from '@/hooks/use-toast';
import { Search, Loader2, Bot, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface AddModelDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const AddModelDialog: React.FC<AddModelDialogProps> = ({ 
  open, 
  onOpenChange 
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [internalOpen, setInternalOpen] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<Array<{ name: string; size: number }>>([]);
  const [apiModels, setApiModels] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { addModel, selectedModels } = useCompareStore();
  const { toast } = useToast();

  // Load models when dropdown opens
  useEffect(() => {
    if (internalOpen && (ollamaModels.length === 0 && apiModels.length === 0)) {
      loadAllModels();
    }
  }, [internalOpen]);

  const loadAllModels = async () => {
    setIsLoading(true);
    try {
      // Load Ollama models
      console.log('[AddModelDialog] 🔍 Loading Ollama models...');
      const available = await checkOllamaAvailability();
      if (available) {
        const models = await getOllamaModels();
        setOllamaModels(models);
        console.log('[AddModelDialog] ✅ Loaded Ollama models:', models.length);
      }

      // Load API models
      console.log('[AddModelDialog] 🔍 Loading API models...');
      try {
        const categorizedResult = await getCategorizedModelsForUser();
        const apiModelsData = categorizedResult.data?.availableApi || [];
        setApiModels(apiModelsData);
        console.log('[AddModelDialog] ✅ Loaded API models:', apiModelsData.length);
      } catch (apiError) {
        console.warn('[AddModelDialog] ⚠️ Failed to load API models:', apiError);
        setApiModels([]);
      }
    } catch (error) {
      console.error('[AddModelDialog] ❌ Failed to load models:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Get all unique models, excluding already selected ones
  const allModels = [
    ...ollamaModels.map(m => ({
      _id: m.name,
      name: m.name,
      display_name: m.name,
      category: 'Local',
      provider: 'Ollama',
      size: `${(m.size / (1024 * 1024 * 1024)).toFixed(1)} GB`,
      performance_tier: 'balanced',
    })),
    ...apiModels,
  ];

  const availableModels = allModels.filter(model => 
    !selectedModels.some(m => m.id === model._id) &&
    model.category !== 'Local' && // ✅ Filter out Ollama/Local models
    model.provider !== 'Ollama'     // ✅ Double check to exclude Ollama
  );

  // Group models by category
  const groupedModels = availableModels.reduce((acc: any, model: any) => {
    const category = model.category || 'Other';
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(model);
    return acc;
  }, {});

  // Filter grouped models based on search
  const filteredGroups = Object.entries(groupedModels).reduce((acc: any, [category, models]: any) => {
    const query = searchQuery.toLowerCase();
    const filtered = models.filter((model: any) =>
      model.name.toLowerCase().includes(query) ||
      model.display_name.toLowerCase().includes(query) ||
      model.provider?.toLowerCase().includes(query)
    );
    if (filtered.length > 0) {
      acc[category] = filtered;
    }
    return acc;
  }, {});

  const handleSelectModel = (model: any) => {
    console.log('🟢 [AddModelDialog] Model selected:', {
      modelId: model._id,
      modelName: model.display_name,
      provider: model.provider,
      currentSelectedCount: selectedModels.length
    });

    const compareModel: CompareModel = {
      id: model._id,
      name: model.name,
      display_name: model.display_name,
      category: model.category,
      provider: model.provider,
      performance_tier: model.performance_tier,
      size: model.size,
    };

    const result = addModel(compareModel);
    
    console.log('🟢 [AddModelDialog] Model add result:', {
      success: result.success,
      message: result.message,
      selectedModelsAfter: selectedModels.length + (result.success ? 1 : 0)
    });
    
    if (result.success) {
      toast({
        title: "Model Added",
        description: `${model.display_name} added to comparison`,
      });
      setInternalOpen(false);
      setSearchQuery(''); // Reset search
    } else {
      toast({
        title: "Cannot Add Model",
        description: result.message,
        variant: "destructive",
      });
    }
  };

  return (
    <Popover open={internalOpen} onOpenChange={setInternalOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="rounded-full px-3 py-1.5 h-auto hover:bg-primary hover:text-primary-foreground transition-all"
          disabled={selectedModels.length >= useCompareStore.getState().limit}
          title={selectedModels.length >= useCompareStore.getState().limit ? `Limit reached (${useCompareStore.getState().limit} models)` : 'Add model to compare'}
        >
          <Plus className="h-4 w-4 mr-1" />
          <span className="text-sm">Add Model</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-0" align="start">
        <div className="flex flex-col space-y-2 p-4">
          {/* Header */}
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-sm">Select Model</h3>
            <Badge variant="secondary" className="text-xs">
              {selectedModels.length}/{useCompareStore.getState().limit}
            </Badge>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-3 w-3 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search models..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
          </div>

          {/* Models List */}
          <div className="flex-1 max-h-96 overflow-y-auto space-y-3">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                <span className="ml-2 text-xs text-muted-foreground">Loading models...</span>
              </div>
            ) : Object.keys(filteredGroups).length === 0 ? (
              <div className="text-center py-8 text-muted-foreground space-y-2">
                <p className="text-xs font-semibold">No API Models Available</p>
                <p className="text-xs">To compare models, please add API keys in settings.</p>
                <p className="text-xs text-foreground/60">Supported providers: Google Gemini, OpenAI, Claude, etc.</p>
              </div>
            ) : (
              Object.entries(filteredGroups).map(([category, models]: any) => (
                <div key={category}>
                  {/* Category Header */}
                  <div className="flex items-center gap-1.5 px-2 py-1">
                    {category === 'Local' && <Bot className="w-3.5 h-3.5 text-muted-foreground" />}
                    {category !== 'Local' && <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />}
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase">
                      {category}
                    </h4>
                  </div>
                  
                  {/* Models in Category */}
                  <div className="space-y-1">
                    {models.map((model: any) => (
                      <button
                        key={model._id}
                        onClick={() => handleSelectModel(model)}
                        className={cn(
                          "w-full text-left px-3 py-2 rounded-md transition-colors text-sm",
                          "hover:bg-accent hover:text-accent-foreground",
                          "flex items-center justify-between group"
                        )}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium truncate">
                              {model.display_name}
                            </span>
                            {model.performance_tier && (
                              <Badge 
                                variant="outline" 
                                className={cn(
                                  "text-xs",
                                  model.performance_tier === 'fast' && "bg-emerald-50 text-emerald-700 border-emerald-300",
                                  model.performance_tier === 'balanced' && "bg-indigo-50 text-indigo-700 border-indigo-300",
                                  model.performance_tier === 'powerful' && "bg-rose-50 text-rose-700 border-rose-300"
                                )}
                              >
                                {model.performance_tier}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {model.provider} {model.size ? `• ${model.size}` : ''}
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity ml-2 flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
