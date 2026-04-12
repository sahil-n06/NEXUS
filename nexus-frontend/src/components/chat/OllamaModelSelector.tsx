/**
 * ========================================
 * OLLAMA MODEL SELECTOR COMPONENT
 * ========================================
 * 
 * Dropdown to select from downloaded Ollama models
 * Shows current model in composer input area
 */

import { useState, useEffect } from 'react';
import { Check, ChevronDown, Download, Trash2, RefreshCw, Bot } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  getOllamaModels,
  getSelectedOllamaModel,
  setSelectedOllamaModel,
  checkOllamaAvailability,
  pullOllamaModel,
  deleteOllamaModel,
} from '@/services/ollamaChat.service';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface OllamaModelSelectorProps {
  value: string;
  onValueChange: (model: string) => void;
  className?: string;
  compact?: boolean; // Show compact version in input area
}

export function OllamaModelSelector({
  value,
  onValueChange,
  className,
  compact = false,
}: OllamaModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<Array<{ name: string; size: number }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [pullModelName, setPullModelName] = useState('');
  const { toast } = useToast();

  // Load models on mount
  useEffect(() => {
    loadModels();
    checkAvailability();
  }, []);

  const checkAvailability = async () => {
    const available = await checkOllamaAvailability();
    setIsAvailable(available);
    
    if (!available) {
      toast({
        title: 'Ollama Not Running',
        description: 'Please start Ollama to use local models',
        variant: 'destructive',
      });
    }
  };

  const loadModels = async () => {
    setIsLoading(true);
    try {
      const fetchedModels = await getOllamaModels();
      setModels(fetchedModels);
      
      console.log('[OllamaModelSelector] 📋 Loaded models:', fetchedModels.map(m => m.name));
      console.log('[OllamaModelSelector] Current value prop:', value);
      
      // If no model selected and models available, select first one
      if (!value && fetchedModels.length > 0) {
        const firstModel = fetchedModels[0].name;
        console.log('[OllamaModelSelector] No model selected, using first:', firstModel);
        onValueChange(firstModel);
      }
    } catch (error) {
      console.error('Failed to load Ollama models:', error);
      toast({
        title: 'Failed to Load Models',
        description: 'Could not fetch Ollama models',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectModel = (modelName: string) => {
    console.log('[OllamaModelSelector] ✅ Model selected:', modelName);
    onValueChange(modelName);
    setOpen(false);
    
    toast({
      title: 'Model Selected',
      description: `Now using ${modelName}`,
    });
  };

  const handlePullModel = async () => {
    if (!pullModelName.trim()) {
      toast({
        title: 'Invalid Model Name',
        description: 'Please enter a valid model name (e.g., llama3.2, mistral)',
        variant: 'destructive',
      });
      return;
    }

    setIsPulling(true);
    
    try {
      const result = await pullOllamaModel(pullModelName, (progress) => {
        console.log('Pull progress:', progress);
        // You can show progress toast here
      });

      if (result.success) {
        toast({
          title: 'Model Downloaded',
          description: `${pullModelName} has been downloaded successfully`,
        });
        setPullModelName('');
        await loadModels();
      } else {
        toast({
          title: 'Download Failed',
          description: result.error || 'Failed to download model',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Download Error',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setIsPulling(false);
    }
  };

  const handleDeleteModel = async (modelName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!confirm(`Delete ${modelName}? This cannot be undone.`)) {
      return;
    }

    try {
      const result = await deleteOllamaModel(modelName);
      
      if (result.success) {
        toast({
          title: 'Model Deleted',
          description: `${modelName} has been removed`,
        });
        
        // If deleted model was selected, clear selection
        if (value === modelName) {
          onValueChange('');
        }
        
        await loadModels();
      } else {
        toast({
          title: 'Delete Failed',
          description: result.error || 'Failed to delete model',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Delete Error',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  const formatSize = (bytes: number): string => {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  // Compact version for input area
  if (compact) {
    return (
      <div className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
        <Bot className="w-3.5 h-3.5" />
        <span className="font-medium">{value || 'No model'}</span>
      </div>
    );
  }

  // Full selector
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
            disabled={!isAvailable}
          >
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4" />
              <span className="truncate">
                {value || 'Select Ollama model...'}
              </span>
            </div>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[400px] p-0" align="start">
          <div className="p-3 border-b">
            <p className="text-sm font-medium mb-2">Downloaded [Ollama] Models</p>
            <ScrollArea className="max-h-[300px]">
              {isLoading ? (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  Loading models...
                </div>
              ) : models.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-sm text-muted-foreground mb-2">No models found</p>
                  <p className="text-xs text-muted-foreground">
                    Download a model from the section below
                  </p>
                </div>
              ) : (
                <div className="space-y-1 p-2">
                  {models.map((model) => (
                    <div
                      key={model.name}
                      className={cn(
                        'flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-accent transition-colors',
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
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{model.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {formatSize(model.size)}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 hover:bg-destructive/10 hover:text-destructive"
                        onClick={(e) => handleDeleteModel(model.name, e)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Download new model section */}
          <div className="border-t p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Download Model</p>
            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="e.g., llama3.2, mistral"
                value={pullModelName}
                onChange={(e) => setPullModelName(e.target.value)}
                className="flex-1 text-sm"
                disabled={isPulling}
                onKeyDown={(e) => e.key === 'Enter' && handlePullModel()}
              />
              <Button
                size="sm"
                onClick={handlePullModel}
                disabled={isPulling || !pullModelName.trim()}
              >
                {isPulling ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Popular: llama3.2, llama3.1, mistral, phi3, gemma2
            </p>
          </div>
        </PopoverContent>
      </Popover>

      {!isAvailable && (
        <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
          <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
          <span>Ollama is not running. Please start Ollama to use local models.</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2"
            onClick={checkAvailability}
          >
            <RefreshCw className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}

export default OllamaModelSelector;
