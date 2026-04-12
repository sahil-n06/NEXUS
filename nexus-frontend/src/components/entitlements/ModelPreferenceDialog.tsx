import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Loader2, Server, Globe, ShieldCheck, AlertCircle, RotateCcw } from 'lucide-react';
import { useEntitlement } from '@/hooks/useEntitlement';
import { api } from '@/lib/api';
import onboardingService from '@/services/onboarding';
import { cn } from '@/lib/utils';

interface ModelPreferenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ModelItem {
  id: string;
  name: string;
  provider: string;
  category?: string;
  is_active?: boolean;
}

export const ModelPreferenceDialog: React.FC<ModelPreferenceDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { getLimit, isLoading: isEntitlementLoading } = useEntitlement();

  const [localModels, setLocalModels] = useState<ModelItem[]>([]);
  const [apiModels, setApiModels] = useState<ModelItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Limits from Entitlements
  const localLimit = getLimit('limits.models_local', 0);
  const apiLimit = getLimit('limits.models_api', 0);

  const localUsed = localModels.length;
  const isExceeded = localLimit !== -1 && localLimit > 0 && localUsed > localLimit;

  const handleResetQuota = async () => {
    try {
      setLoading(true);
      const sessionResult = await (window as any).electronAPI.session.get();
      if (sessionResult.success && sessionResult.data?.user?.id) {
        await (window as any).electronAPI.ollama.setPreferredModels(sessionResult.data.user.id, []);
        // Close and reload to trigger the mandatory selection dialog if applicable
        onOpenChange(false);
        window.location.reload();
      }
    } catch (err) {
      console.error('Failed to reset model quota:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchModels = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Fetch Local Models (Directly from Ollama status for accuracy)
      const status = await onboardingService.checkOllama();
      const mappedLocal = (status.models || []).map(m => ({
        id: m.model || m.name,
        name: m.name,
        provider: 'Ollama',
        category: m.details?.family || 'Local',
        is_active: true
      }));
      setLocalModels(mappedLocal);

      // 2. Fetch API Models
      const apis = await api.models.getApiModels();
      const apiModelsData = Array.isArray(apis) ? apis : (apis.models || []);
      setApiModels(apiModelsData);

    } catch (err: any) {
      console.error('Failed to fetch models:', err);
      setError('Failed to load model configurations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchModels();
    }
  }, [open]);

  // Calculations
  const apiUsed = apiModels.length;

  const localUsagePercent = localLimit > 0 ? (localUsed / localLimit) * 100 : 0;
  const apiUsagePercent = apiLimit > 0 ? (apiUsed / apiLimit) * 100 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Model Configuration & Quotas</DialogTitle>
          <DialogDescription>
            Manage your available models against your plan limits.
          </DialogDescription>
        </DialogHeader>

        {loading || isEntitlementLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="flex h-40 items-center justify-center flex-col gap-2 text-destructive">
            <AlertCircle className="h-8 w-8" />
            <p>{error}</p>
            <Button variant="outline" onClick={fetchModels}>Retry</Button>
          </div>
        ) : (
          <ScrollArea className="flex-1 min-h-0 pr-4 -mr-4 overflow-auto">
            <div className="space-y-8 py-4 px-1">
              {/* Local Models Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Server className="h-5 w-5 text-blue-500" />
                    <div>
                      <h3 className="font-semibold text-foreground">Local Models</h3>
                      <p className="text-xs text-muted-foreground">Running locally via Ollama</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className={`text-sm font-medium ${isExceeded ? 'text-destructive' : 'text-foreground'}`}>
                        {localUsed} / {localLimit}
                      </span>
                      <p className="text-xs text-muted-foreground">Active / Limit</p>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleResetQuota}
                      disabled={!isExceeded || loading}
                      className={cn(
                        "h-8 text-xs flex gap-1.5 border-dashed",
                        isExceeded
                          ? "border-destructive text-destructive hover:bg-destructive/10"
                          : "opacity-50 grayscale pointer-events-none"
                      )}
                    >
                      <RotateCcw className={cn("h-3 w-3", loading && "animate-spin")} />
                      Reset Quota
                    </Button>
                  </div>
                </div>

                <Progress value={Math.min(localUsagePercent, 100)} className={isExceeded ? "bg-destructive/20" : ""} />

                <div className="grid grid-cols-1 gap-2 mt-2">
                  {localModels.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic py-2">No local models installed.</p>
                  ) : (
                    localModels.map((model) => (
                      <div key={model.id || model.name} className="flex items-center justify-between p-2 rounded-md border bg-card/50">
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{model.name}</span>
                          <span className="text-xs text-muted-foreground">{model.category || 'General'} • {model.provider || 'Ollama'}</span>
                        </div>
                        <Badge variant="secondary" className="text-xs">Installed</Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* API Models Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="h-5 w-5 text-green-500" />
                    <div>
                      <h3 className="font-semibold text-foreground">API Models</h3>
                      <p className="text-xs text-muted-foreground">Cloud-hosted API models</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-medium ${apiUsed > apiLimit ? 'text-destructive' : 'text-foreground'}`}>
                      {apiUsed} / {apiLimit}
                    </span>
                    <p className="text-xs text-muted-foreground">Active / Limit</p>
                  </div>
                </div>

                <Progress value={Math.min(apiUsagePercent, 100)} className={apiUsed > apiLimit ? "bg-destructive/20" : ""} />

                <div className="grid grid-cols-1 gap-2 mt-2">
                  {apiModels.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic py-2">No API models configured.</p>
                  ) : (
                    apiModels.map((model) => (
                      <div key={model.id || model.name} className="flex items-center justify-between p-2 rounded-md border bg-card/50">
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{model.name}</span>
                          <span className="text-xs text-muted-foreground">{model.category || 'General'} • {model.provider}</span>
                        </div>
                        <Badge variant="outline" className="text-xs flex gap-1 items-center">
                          <ShieldCheck className="h-3 w-3" />
                          Authorized
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </ScrollArea>
        )}

        <DialogFooter className="mt-4">
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
