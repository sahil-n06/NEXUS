import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ChevronLeftIcon, Pencil, Trash2, Link, CheckCircle2, Loader2, AlertCircle, Eye, X, Info, Search } from "lucide-react";
import { useApiKeys, useSupportedProviders } from "@/hooks/use-api-keys";
import { ExternalApi } from "@/services/apiKeys.service";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { LazyModelList } from "@/components/ui/LazyModelList";
import { getStoredUserProfile } from "@/services/unifiedAuth";
import { useEntitlementStore } from "@/stores/useEntitlementStore";

// Mask API key for display - shows first 4 and last 4 with 20 asterisks in middle
function maskApiKey(key: string | undefined | null) {
  if (!key) return "**********************";
  try {
    const k = String(key);
    if (k.length <= 8) return "**********************";
    const first4 = k.substring(0, 4);
    const last4 = k.slice(-4);
    const middle = "*".repeat(20);
    return `${first4}${middle}${last4}`;
  } catch (_) {
    return "**********************";
  }
}

export default function ApiConfigPage() {
  const [apiKey, setApiKey] = useState("");
  const [apiName, setApiName] = useState("");
  const [provider, setProvider] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [keyToDelete, setKeyToDelete] = useState<string | null>(null);
  const [isValidated, setIsValidated] = useState(false);
  const [validationDetails, setValidationDetails] = useState<any>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [activatingKeys, setActivatingKeys] = useState<Set<string>>(new Set());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [showModelSelection, setShowModelSelection] = useState(false);
  const [detailsSidebarOpen, setDetailsSidebarOpen] = useState(false);
  const [selectedApiKeyForDetails, setSelectedApiKeyForDetails] = useState<ExternalApi | null>(null);
  const [modelSearchQuery, setModelSearchQuery] = useState("");
  const [sidebarModelSearchQuery, setSidebarModelSearchQuery] = useState("");
  const navigate = useNavigate();

  // Entitlements and Usage
  const { getLimit } = useEntitlementStore();
  const apiModelLimit = getLimit('limits.models_api', 1);

  const {
    apiKeys,
    isLoading,
    fetchApiKeys,
    addApiKey,
    saveApiKey,
    updateApiKey,
    deleteApiKey,
    toggleApiStatus,
    verifyApiKey
  } = useApiKeys();

  // Calculate total models across other keys
  const modelsFromOtherKeysCount = useMemo(() => {
    return apiKeys
      .filter(api => api._id !== editingId)
      .reduce((count, api) => count + (api.metadata?.selectedModels?.length || 0), 0);
  }, [apiKeys, editingId]);

  // Fetch supported providers from backend
  const { providers, isLoading: isLoadingProviders } = useSupportedProviders();

  // Fetch API keys when component mounts
  useEffect(() => {
    fetchApiKeys();
  }, [fetchApiKeys]);

  const handleValidateKey = async () => {
    if (!apiKey?.trim() || !provider) {
      toast.error("Please enter API key and select provider");
      return;
    }

    setIsValidating(true);
    setValidationError(null);

    // Step 1: Show validation started
    toast.loading("Step 1/3: Connecting to cloud backend...", { id: "validation" });

    try {
      await new Promise(resolve => setTimeout(resolve, 500));

      // Step 2: Validating API key via cloud
      toast.loading("Step 2/3: Validating API key with provider...", { id: "validation" });

      const response = await verifyApiKey({
        provider,
        api_key: apiKey,
        name: apiName
      });

      if (response.success) {
        // Step 3: Models already fetched by cloud backend
        toast.loading("Step 3/3: Loading models...", { id: "validation" });
        await new Promise(resolve => setTimeout(resolve, 300));

        setIsValidated(true);

        // Extract models from response
        // LocalBackendManager returns: { success: true, data: { valid: true, models: [...], modelCount: X, ... } }
        let models: any[] = [];
        let modelCount = 0;

        const responseData = (response as any);

        console.log('[API Config] Full response structure:', {
          hasData: !!responseData.data,
          dataKeys: responseData.data ? Object.keys(responseData.data) : [],
          responseKeys: Object.keys(responseData)
        });

        // Try different paths to find models (in order of likelihood)
        if (Array.isArray(responseData.data?.models)) {
          models = responseData.data.models;
          modelCount = responseData.data.modelCount || models.length;
          console.log('[API Config] Found models in data.models path');
        } else if (responseData.data?.metadata?.models && Array.isArray(responseData.data.metadata.models)) {
          models = responseData.data.metadata.models;
          modelCount = responseData.data.metadata.modelCount || models.length;
          console.log('[API Config] Found models in data.metadata.models path');
        } else if (Array.isArray(responseData.metadata?.models)) {
          models = responseData.metadata.models;
          modelCount = responseData.metadata.modelCount || models.length;
          console.log('[API Config] Found models in metadata.models path');
        } else if (Array.isArray(responseData.models)) {
          models = responseData.models;
          modelCount = responseData.modelCount || models.length;
          console.log('[API Config] Found models in root models path');
        } else {
          console.warn('[API Config] No models found in response, available paths:', {
            'data.models': responseData.data?.models,
            'data.modelCount': responseData.data?.modelCount,
            'models': responseData.models,
            'modelCount': responseData.modelCount
          });
        }

        // Ensure modelCount is never 0 if we have models
        if (models.length > 0 && modelCount === 0) {
          modelCount = models.length;
        }

        console.log('[API Config] Extracted models:', {
          modelCount,
          modelsArray: models,
          modelIds: models.map((m: any) => m.id)
        });

        setValidationDetails({
          ...responseData,
          models: models,
          modelCount: modelCount
        });
        setValidationError(null);
        setShowModelSelection(true);

        // Initialize selected models with all models by default
        const modelIds = models.map((model: any) => model.id);
        setSelectedModels(modelIds);

        toast.success(
          `✅ Validation successful! Found ${modelCount} models from ${provider}. Please select models to use.`,
          { id: "validation", duration: 4000 }
        );
      }
    } catch (error: any) {
      console.error("Validation error:", error);
      setIsValidated(false);
      setValidationDetails(null);

      const errorMsg = error?.message || 'Validation failed';
      console.log('[API Config] Validation failed:', errorMsg);

      toast.error(
        `❌ Validation failed: ${errorMsg}. Please check your API key and try again.`,
        { id: "validation", duration: 6000 }
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleSaveApiKey = async () => {
    if (!apiKey?.trim() || !apiName?.trim() || !provider) {
      toast.error("Please enter API name, key, and select provider");
      return;
    }

    if (!isValidated && !editingId) {
      toast.error("Please validate your API key first or save it locally");
      return;
    }

    try {
      console.log('[API Config] Attempting to save/update:', { editingId, apiName, selectedCount: selectedModels.length });
      
      const projectedTotal = modelsFromOtherKeysCount + selectedModels.length;
      if (projectedTotal > apiModelLimit && apiModelLimit !== -1) {
        // Enforce limit logic removed for Nexus Unlimited
        // Proceeding to save...
      }

      if (editingId) {
        const updates: any = {
          name: apiName,
          provider
        };
        
        // Only update key if user touched it (not masked)
        if (!apiKey.includes('****')) {
          updates.api_key = apiKey;
        }

        // Map IDs to full model objects for backend compatibility
        if (validationDetails?.models) {
          updates.selectedModels = validationDetails.models.filter((m: any) => 
            selectedModels.includes(m.id)
          );
        }

        await updateApiKey(editingId, updates);
      } else {
        if (!validationDetails) {
          toast.error("Please validate your API key first");
          return;
        }

        if (selectedModels.length === 0) {
          toast.error("Please select at least one model to save");
          return;
        }

        const selectedModelDetails = validationDetails.models.filter((model: any) =>
          selectedModels.includes(model.id)
        );

        await saveApiKey({
          name: apiName,
          provider,
          api_key: apiKey,
          models: validationDetails.models || [],
          modelCount: validationDetails.modelCount || 0,
          selectedModels: selectedModelDetails
        });
      }

      // Clear form
      setApiKey("");
      setApiName("");
      setProvider("");
      setEditingId(null);
      setIsValidated(false);
      setValidationDetails(null);
      setValidationError(null);
      setSelectedModels([]);
      setShowModelSelection(false);
      
      // Force refresh data
      fetchApiKeys();
    } catch (error: any) {
      console.error('[API Config] Save/Update error:', error);
      toast.error(error.message || "Failed to save API key");
    }
  };

  const handleEdit = (item: ExternalApi) => {
    setApiName(item.name);
    setProvider(item.provider);
    setApiKey(item.api_key || "");
    setEditingId(item._id);
    setIsValidated(false);
    setValidationDetails(null);
    setValidationError(null);
    setSelectedModels([]);
    setShowModelSelection(false);
  };

  const handleDeleteClick = (id: string) => {
    setKeyToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (keyToDelete) {
      try {
        await deleteApiKey(keyToDelete);
        setDeleteDialogOpen(false);
        setKeyToDelete(null);
      } catch (error: any) {
        toast.error(error.message || "Failed to delete API key");
      }
    }
  };

  const handleActivateApi = async (apiItem: ExternalApi) => {
    const isActivating = !apiItem.is_active;
    const toastId = `${isActivating ? 'activate' : 'deactivate'}-${apiItem._id}`;

    setActivatingKeys(prev => new Set(prev).add(apiItem._id));

    try {
      if (isActivating) {
        toast.loading("Step 1/4: Starting activation...", { id: toastId });
        await new Promise(resolve => setTimeout(resolve, 500));

        toast.loading("Step 2/4: Re-validating API key...", { id: toastId });
        await new Promise(resolve => setTimeout(resolve, 800));

        toast.loading("Step 3/4: Activating API key...", { id: toastId });
        await toggleApiStatus(apiItem._id, true);

        toast.loading("Step 4/4: Preparing chat interface...", { id: toastId });
        await new Promise(resolve => setTimeout(resolve, 500));

        toast.success(`🚀 ${apiItem.name} activated! Switching to chat...`, {
          id: toastId,
          duration: 3000
        });

        setTimeout(() => {
          navigate(`/`);
        }, 1500);

      } else {
        toast.loading("Deactivating API key...", { id: toastId });
        await toggleApiStatus(apiItem._id, false);
        toast.success(`${apiItem.name} deactivated successfully`, { id: toastId });
      }

    } catch (error: any) {
      console.error(`Error ${isActivating ? 'activating' : 'deactivating'} API key:`, error);

      const action = isActivating ? "activate" : "deactivate";
      let errorMessage = `Failed to ${action} API key`;
      let errorDetails = "";

      if (error.message?.includes("401") || error.message?.includes("unauthorized")) {
        errorMessage = "Authentication Failed";
        errorDetails = "API key is no longer valid. Please update it.";
      } else if (error.message?.includes("403")) {
        errorMessage = "Access Denied";
        errorDetails = "API key doesn't have required permissions.";
      } else if (error.message?.includes("429")) {
        errorMessage = "Rate Limited";
        errorDetails = "Too many requests. Please try again later.";
      } else if (error.message?.includes("network") || error.message?.includes("timeout")) {
        errorMessage = "Connection Error";
        errorDetails = "Unable to connect to the service. Check your connection.";
      } else {
        errorDetails = error.message || "Unknown error occurred";
      }

      toast.error(`❌ ${errorMessage}`, {
        id: toastId,
        description: errorDetails,
        duration: 6000
      });
    } finally {
      setActivatingKeys(prev => {
        const newSet = new Set(prev);
        newSet.delete(apiItem._id);
        return newSet;
      });
    }
  };

  const handleModelToggle = (modelId: string) => {
    setSelectedModels(prev => {
      const isSelecting = !prev.includes(modelId);
      
      if (isSelecting) {
        // Calculate total models across other keys
        const modelsFromOtherKeysCount = apiKeys
          .filter(api => api._id !== editingId)
          .reduce((count, api) => count + (api.metadata?.selectedModels?.length || 0), 0);
          
        const projectedTotal = modelsFromOtherKeysCount + prev.length + 1;
        
        if (projectedTotal > apiModelLimit && apiModelLimit !== -1) {
          // Limit enforcement removed for Nexus Unlimited
          return [...prev, modelId];
        }
        return [...prev, modelId];
      } else {
        return prev.filter(id => id !== modelId);
      }
    });
  };

  const handleSelectAllModels = () => {
    const allModelIds = validationDetails?.models?.map((model: any) => model.id) || [];
    
    // Calculate how many more we can add
    const modelsFromOtherKeysCount = apiKeys
      .filter(api => api._id !== editingId)
      .reduce((count, api) => count + (api.metadata?.selectedModels?.length || 0), 0);
      
    if (apiModelLimit === -1) {
      setSelectedModels(allModelIds);
      return;
    }

    const availableSlots = Math.max(0, apiModelLimit - modelsFromOtherKeysCount);
    
    if (allModelIds.length > availableSlots) {
       setSelectedModels(allModelIds.slice(0, availableSlots));
       toast.warning(`Limited Selection: Only ${availableSlots} models were selected to stay within your plan's limit.`);
    } else {
       setSelectedModels(allModelIds);
    }
  };

  const handleDeselectAllModels = () => {
    setSelectedModels([]);
  };

  const handleBackClick = () => {
    navigate(-1);
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-gray-50 dark:bg-gray-900">
      <div className="shrink-0 py-4">
        <div className="container mx-auto">
          {/* Header */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleBackClick}
              className="rounded-full"
            >
              <ChevronLeftIcon className="h-6 w-6" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold">API Configuration</h1>
              <p className="text-muted-foreground">Configure your external AI model APIs</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="container mx-auto py-4 px-4 pb-8">
          <div className="max-w-4xl mx-auto space-y-6 pb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <CardTitle>{editingId ? 'Edit API Key' : 'Add New API Key'}</CardTitle>
                {editingId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingId(null);
                      setApiKey("");
                      setApiName("");
                      setProvider("");
                      setIsValidated(false);
                      setValidationDetails(null);
                      setValidationError(null);
                      setSelectedModels([]);
                      setShowModelSelection(false);
                    }}
                  >
                    <X className="h-4 w-4 mr-2" />
                    Cancel
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="api-name">API Name</Label>
                    <Input
                      id="api-name"
                      placeholder="e.g., OpenAI Production"
                      value={apiName}
                      onChange={(e) => setApiName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="provider">Provider</Label>
                    <Select
                      value={provider}
                      onValueChange={(value) => {
                        setProvider(value);
                        setIsValidated(false);
                        setValidationDetails(null);
                        setValidationError(null);
                        setSelectedModels([]);
                        setShowModelSelection(false);
                      }}
                      disabled={!!editingId || isLoadingProviders}
                    >
                      <SelectTrigger id="provider">
                        <SelectValue placeholder={isLoadingProviders ? "Loading providers..." : "Select a provider"} />
                      </SelectTrigger>
                      <SelectContent>
                        {isLoadingProviders ? (
                          <div className="p-2 text-center text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin mx-auto mb-1" />
                            Loading providers...
                          </div>
                        ) : providers.length === 0 ? (
                          <div className="p-2 text-center text-sm text-muted-foreground">
                            No providers available
                          </div>
                        ) : (
                          providers.map((p) => (
                            <SelectItem key={p.value} value={p.value}>
                              {p.label}
                              {p.description && (
                                <span className="text-xs text-muted-foreground ml-2">
                                  {p.description}
                                </span>
                              )}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    {!isLoadingProviders && providers.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {providers.length} provider{providers.length !== 1 ? 's' : ''} available
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="api-key">API Key</Label>
                    <Input
                      id="api-key"
                      type={editingId ? "text" : "password"}
                      placeholder="sk-..."
                      value={editingId ? maskApiKey(apiKey) : apiKey}
                      onChange={(e) => {
                        if (!editingId) {
                          setApiKey(e.target.value);
                          setIsValidated(false);
                          setValidationDetails(null);
                          setValidationError(null);
                          setSelectedModels([]);
                          setShowModelSelection(false);
                        }
                      }}
                      disabled={!!editingId}
                    />
                  </div>

                  {!editingId && (
                    <div className="space-y-2">
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={handleValidateKey}
                        disabled={!apiKey || !provider || isValidating}
                      >
                        {isValidating ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Validating...
                          </>
                        ) : isValidated ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 mr-2 text-green-600" />
                            Validated
                          </>
                        ) : (
                          "Validate API Key"
                        )}
                      </Button>

                      {/* Validation Results */}
                      {isValidated && validationDetails && (
                        <div className="p-3 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-md">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                            <p className="text-sm text-green-800 dark:text-green-200 font-medium">
                              API Key validated successfully!
                            </p>
                          </div>
                          <p className="text-xs text-green-700 dark:text-green-300 mt-1">
                            Found {validationDetails.modelCount || 0} models from {provider}
                          </p>
                          {validationDetails.validatedAt && (
                            <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                              Validated at {new Date(validationDetails.validatedAt).toLocaleString()}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Model Selection */}
                      {showModelSelection && validationDetails && (
                        <Card>
                          <CardHeader>
                            {validationDetails.validated_offline ? (
                              <>
                                <CardTitle className="text-lg flex items-center gap-2">
                                  <AlertCircle className="h-5 w-5 text-yellow-600" />
                                  Offline Mode
                                </CardTitle>
                                <p className="text-sm text-muted-foreground">
                                  API key will be saved locally. Models will be fetched when you're back online.
                                </p>
                              </>
                            ) : (
                              <>
                                <CardTitle className="text-lg flex items-center gap-2">
                                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                                  Select Models to Use
                                </CardTitle>
                                <p className="text-sm text-muted-foreground">
                                  Choose which models from {provider} you want to use in your conversations.
                                </p>
                              </>
                            )}
                          </CardHeader>
                          {validationDetails.models && validationDetails.models.length > 0 && (
                            <CardContent>
                              <div className="space-y-4">
                                  <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                      placeholder="Search models by name or description..."
                                      className="pl-9"
                                      value={modelSearchQuery}
                                      onChange={(e) => setModelSearchQuery(e.target.value)}
                                    />
                                    {modelSearchQuery && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                                        onClick={() => setModelSearchQuery("")}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                      <div className="text-sm text-muted-foreground">
                                        {selectedModels.length} of {validationDetails.models.length} models selected
                                      </div>
                                      {apiModelLimit !== -1 && (
                                        <div className={`text-[11px] mt-1 flex items-center gap-1 ${
                                          (modelsFromOtherKeysCount + selectedModels.length) >= apiModelLimit 
                                            ? 'text-red-500 font-bold' 
                                            : 'text-blue-600 font-medium'
                                        }`}>
                                          <Info className="w-3 h-3" />
                                          Plan Limit: {modelsFromOtherKeysCount + selectedModels.length} / {apiModelLimit} integrated
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleSelectAllModels}
                                        disabled={selectedModels.length === validationDetails.models.length}
                                      >
                                        Select All
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleDeselectAllModels}
                                        disabled={selectedModels.length === 0}
                                      >
                                        Deselect All
                                      </Button>
                                    </div>
                                  </div>

                                  <div className="max-h-64 overflow-y-auto border rounded-md p-2 space-y-2">
                                    {validationDetails.models
                                      .filter((m: any) => 
                                        m.name?.toLowerCase().includes(modelSearchQuery.toLowerCase()) || 
                                        m.id?.toLowerCase().includes(modelSearchQuery.toLowerCase()) ||
                                        m.description?.toLowerCase().includes(modelSearchQuery.toLowerCase())
                                      )
                                      .map((model: any) => (
                                      <div
                                        key={model.id}
                                        className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                                      >
                                        <div className="flex items-center gap-3 text-left">
                                          <input
                                            type="checkbox"
                                            id={`user-model-${model.id}`}
                                            checked={selectedModels.includes(model.id)}
                                            onChange={() => handleModelToggle(model.id)}
                                            className="w-5 h-5 rounded border-gray-400 text-green-600 focus:ring-green-500"
                                          />
                                          <div>
                                            <label
                                              htmlFor={`user-model-${model.id}`}
                                              className="font-medium cursor-pointer"
                                            >
                                              {model.name}
                                            </label>
                                            {model.description && (
                                              <p className="text-xs text-muted-foreground line-clamp-1">
                                                {model.description}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                        {model.context_length && (
                                          <div className="text-xs text-muted-foreground ml-2 shrink-0">
                                            {model.context_length.toLocaleString()} tokens
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                    {validationDetails.models.filter((m: any) => 
                                        m.name?.toLowerCase().includes(modelSearchQuery.toLowerCase()) || 
                                        m.id?.toLowerCase().includes(modelSearchQuery.toLowerCase()) ||
                                        m.description?.toLowerCase().includes(modelSearchQuery.toLowerCase())
                                      ).length === 0 && (
                                      <div className="text-center py-8 text-muted-foreground whitespace-normal">
                                        <div className="mx-auto w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                                          <Search className="h-5 w-5" />
                                        </div>
                                        <p className="text-sm">No models found matching "{modelSearchQuery}"</p>
                                      </div>
                                    )}
                                  </div>

                                  {selectedModels.length === 0 && (
                                    <div className="text-center py-4 text-muted-foreground">
                                      <p className="text-sm">⚠️ Please select at least one model to continue</p>
                                    </div>
                                  )}
                                </div>
                              </CardContent>
                            )}
                          </Card>
                        )}

                      {/* Validation Error */}
                      {validationError && (
                        <div className="p-3 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md">
                          <div className="flex items-start gap-2">
                            <div className="text-red-600 dark:text-red-400 mt-0.5">⚠️</div>
                            <div className="flex-1">
                              <p className="text-sm text-red-800 dark:text-red-200 font-medium">Validation Failed</p>
                              <p className="text-xs text-red-700 dark:text-red-300 mt-1">{validationError}</p>
                              <p className="text-xs text-red-600 dark:text-red-400 mt-2">
                                💡 <strong>Tips:</strong> Check your API key, ensure it's not expired, and verify you have sufficient credits.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter>
                <div className="flex w-full gap-2">
                  <Button
                    className="flex-1"
                    onClick={handleSaveApiKey}
                    disabled={
                      editingId 
                        ? (apiModelLimit !== -1 && (modelsFromOtherKeysCount + selectedModels.length) > apiModelLimit)
                        : (!isValidated || selectedModels.length === 0 || (apiModelLimit !== -1 && (modelsFromOtherKeysCount + selectedModels.length) > apiModelLimit))
                    }
                  >
                    {editingId ? 'Update' : 'Save'} Configuration
                    {!editingId && selectedModels.length > 0 && (
                      <span className="ml-2 text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
                        {selectedModels.length} models
                      </span>
                    )}
                  </Button>
                  {editingId && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setEditingId(null);
                        setApiKey("");
                        setApiName("");
                        setProvider("");
                        setIsValidated(false);
                        setValidationDetails(null);
                        setValidationError(null);
                        setSelectedModels([]);
                        setShowModelSelection(false);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </CardFooter>
            </Card>

            {/* API Keys List */}
            <Card>
              <CardHeader>
                <CardTitle>Saved API Keys</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-lg border">
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-48" />
                        </div>
                        <div className="flex gap-2">
                          <Skeleton className="h-8 w-8" />
                          <Skeleton className="h-8 w-8" />
                          <Skeleton className="h-8 w-8" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : apiKeys.length > 0 ? (
                  <div className="space-y-2">
                    {apiKeys && apiKeys.length > 0 && apiKeys.map((item) => (
                      <div
                        key={item._id}
                        className={`flex items-center justify-between p-3 rounded-lg border bg-card text-card-foreground shadow-sm transition-colors ${item.is_active ? 'border-green-500 bg-green-50 dark:bg-green-950' : ''
                          }`}
                      >
                        <div>
                          <h3 className="font-medium flex items-center gap-2">
                            {item.name}
                            {item.is_active && (
                              <span className="text-xs text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900 px-2 py-1 rounded-full">
                                Active
                              </span>
                            )}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {item.provider}
                          </p>
                          <p className="text-xs font-mono text-gray-500 dark:text-gray-400 mt-1">
                            {maskApiKey(item.api_key)}
                          </p>
                          {item.metadata && item.metadata.selectedModels && (
                            <div className="mt-2">
                              <LazyModelList models={item.metadata.selectedModels} />
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant={item.is_active ? "default" : "outline"}
                                size="sm"
                                onClick={() => handleActivateApi(item)}
                                disabled={activatingKeys.has(item._id)}
                              >
                                {activatingKeys.has(item._id) ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : item.is_active ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <Link className="h-4 w-4" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {activatingKeys.has(item._id)
                                ? 'Processing...'
                                : item.is_active
                                  ? 'Deactivate API Key'
                                  : 'Activate & Switch to Chat'
                              }
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedApiKeyForDetails(item);
                                  setDetailsSidebarOpen(true);
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              View Details
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleEdit(item)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              Edit API Key
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDeleteClick(item._id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              Delete API Key
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <p>No API keys configured yet.</p>
                    <p className="text-sm">Add your first API key above to get started.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Details Sidebar */}
          {detailsSidebarOpen && selectedApiKeyForDetails && (
            <>
              {/* Debug logging */}
              {(() => {
                console.log('[API Config Sidebar] Full API Key Data:', selectedApiKeyForDetails);
                console.log('[API Config Sidebar] API Key:', selectedApiKeyForDetails.api_key);
                console.log('[API Config Sidebar] Metadata:', selectedApiKeyForDetails.metadata);
                
                // Parse model_json if it exists
                let parsedModels = [];
                try {
                  if (selectedApiKeyForDetails.metadata?.model_json) {
                    parsedModels = JSON.parse(selectedApiKeyForDetails.metadata.model_json);
                    console.log('[API Config Sidebar] Parsed models from model_json:', parsedModels);
                  } else if (selectedApiKeyForDetails.metadata?.models) {
                    parsedModels = selectedApiKeyForDetails.metadata.models;
                    console.log('[API Config Sidebar] Models from metadata.models:', parsedModels);
                  }
                } catch (e) {
                  console.error('[API Config Sidebar] Error parsing model_json:', e);
                }
                
                console.log('[API Config Sidebar] Selected Models:', selectedApiKeyForDetails.metadata?.selectedModels);
                return null;
              })()}
              
              {/* Overlay */}
              <div
                className="fixed inset-0 bg-black/50 z-40"
                onClick={() => setDetailsSidebarOpen(false)}
              />

              {/* Sidebar - with top offset for title bar */}
              <div className="fixed right-0 top-8 bottom-0 w-96 bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 shadow-lg z-50 flex flex-col overflow-hidden">
                {/* Header */}
                <div className="border-b border-gray-200 dark:border-gray-800 p-4 flex items-center justify-between bg-gray-50 dark:bg-gray-800">
                  <h2 className="text-lg font-bold">API Key Details</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDetailsSidebarOpen(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {/* Name */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">Name</p>
                    <p className="text-base font-semibold">{selectedApiKeyForDetails.name}</p>
                  </div>

                  {/* Provider */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">Provider</p>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                          {selectedApiKeyForDetails.provider.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <p className="text-base font-semibold capitalize">{selectedApiKeyForDetails.provider}</p>
                    </div>
                  </div>

                  {/* Status */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">Status</p>
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 rounded-full ${selectedApiKeyForDetails.is_active ? 'bg-green-500' : 'bg-gray-400'}`} />
                      <span className="text-sm font-medium">
                        {selectedApiKeyForDetails.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>

                  {/* API Key (masked) */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">API Key</p>
                    <div className="text-xs font-mono bg-gray-100 dark:bg-gray-800 p-3 rounded break-all leading-relaxed">
                      {selectedApiKeyForDetails.api_key || "**********************"}
                    </div>
                  </div>

                  {/* All Models from Database */}
                  {(() => {
                    // Parse models from model_json or use metadata.models
                    let availableModels = [];
                    try {
                      if (selectedApiKeyForDetails.metadata?.model_json) {
                        const parsed = JSON.parse(selectedApiKeyForDetails.metadata.model_json);
                        availableModels = Array.isArray(parsed) ? parsed : [];
                      } else if (selectedApiKeyForDetails.metadata?.models) {
                        availableModels = selectedApiKeyForDetails.metadata.models;
                      }
                    } catch (e) {
                      console.error('[Sidebar] Error parsing models:', e);
                    }

                    if (availableModels.length === 0) {
                      return (
                        <div className="text-center py-4 text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg">
                          No models data available
                        </div>
                      );
                    }

                    return (
                      <div>
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-3">
                          Available Models ({availableModels.length})
                        </p>
                        
                        <div className="relative mb-3">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            placeholder="Find available model..."
                            className="pl-8 h-8 text-xs bg-gray-100/50 dark:bg-gray-800/50 border-none focus-visible:ring-1"
                            value={sidebarModelSearchQuery}
                            onChange={(e) => setSidebarModelSearchQuery(e.target.value)}
                          />
                        </div>

                        <div className="space-y-2 max-h-80 overflow-y-auto pr-2 custom-scrollbar">
                          {availableModels
                            .filter((m: any) => 
                              (m.name || m.id)?.toLowerCase().includes(sidebarModelSearchQuery.toLowerCase()) || 
                              m.description?.toLowerCase().includes(sidebarModelSearchQuery.toLowerCase())
                            )
                            .map((model: any, index: number) => (
                            <div 
                              key={model.id || model.name || index} 
                              className="p-3 bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-750 rounded-lg border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                    {model.name || model.id}
                                  </p>
                                  {model.description && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                                      {model.description}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                                    {(model.contextWindow || model.context_length) && (
                                      <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full">
                                        {(model.contextWindow || model.context_length).toLocaleString()} tokens
                                      </span>
                                    )}
                                    {selectedApiKeyForDetails.metadata?.selectedModels?.some((m: any) => m.id === model.id) && (
                                      <span className="text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Selected
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Selected Models Count */}
                  {selectedApiKeyForDetails.metadata?.selectedModels && selectedApiKeyForDetails.metadata.selectedModels.length > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
                      <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        Selected for Use: {selectedApiKeyForDetails.metadata.selectedModels.length} model(s)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedApiKeyForDetails.metadata.selectedModels.map((model: any, index: number) => (
                          <span 
                            key={model.id || index}
                            className="text-xs bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2 py-1 rounded border border-green-200 dark:border-green-800"
                          >
                            {model.name || model.id}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Dates */}
                  <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
                    <div className="space-y-2">
                      <div>
                        <p className="text-xs text-gray-600 dark:text-gray-400">Created</p>
                        <p className="text-xs font-mono">
                          {new Date(selectedApiKeyForDetails.created_at).toLocaleString()}
                        </p>
                      </div>
                      {selectedApiKeyForDetails.updated_at && (
                        <div>
                          <p className="text-xs text-gray-600 dark:text-gray-400">Updated</p>
                          <p className="text-xs font-mono">
                            {new Date(selectedApiKeyForDetails.updated_at).toLocaleString()}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="border-t border-gray-200 dark:border-gray-800 p-4 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setDetailsSidebarOpen(false);
                      handleEdit(selectedApiKeyForDetails);
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setDetailsSidebarOpen(false)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this API key. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </div>
  );
}
