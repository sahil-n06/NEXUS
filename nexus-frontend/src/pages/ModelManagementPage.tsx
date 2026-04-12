import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useApp } from "@/hooks/useApp";
import { detectModelEngines, getUnifiedModelSources, type UnifiedModelSources, type EngineDetectionResult } from "@/services/modelSources.service";
import { pullModelWithProgress, type AvailableModel } from "@/services/models";
import { CheckCircle2, Download, FolderOpen, Server, Cloud, ArrowLeft } from "lucide-react";

const emptySources: UnifiedModelSources = {
  engineLocalDownloaded: [],
  engineCloud: [],
  localDownloaded: [],
  localCloud: [],
  apiCloud: []
};

const ModelManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useApp();

  const [loading, setLoading] = useState(true);
  const [engineMode, setEngineMode] = useState<"engine" | "none">("none");
  const [engines, setEngines] = useState<EngineDetectionResult | null>(null);
  const [sources, setSources] = useState<UnifiedModelSources>(emptySources);
  const [downloadingModel, setDownloadingModel] = useState<string | null>(null);

  const recommendedModel: AvailableModel | null = useMemo(() => {
    return sources.localCloud[0] || sources.engineCloud[0] || null;
  }, [sources]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const [engineInfo, groupedSources] = await Promise.all([
          detectModelEngines(),
          getUnifiedModelSources(user.id)
        ]);

        if (cancelled) return;
        setEngines(engineInfo);
        setSources(groupedSources);
      } catch (error) {
        console.error("[ModelManagement] load failed:", error);
        if (!cancelled) {
          toast({
            title: "Unable to load model sources",
            description: error instanceof Error ? error.message : "Please try again.",
            variant: "destructive"
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, toast]);

  const handleDownloadRecommended = async () => {
    if (!recommendedModel) return;

    setDownloadingModel(recommendedModel.name);
    try {
      await pullModelWithProgress(
        recommendedModel.name,
        {
          onError: (error) => {
            throw new Error(error.error || "Model download failed");
          },
          onComplete: () => {
            toast({
              title: "Model downloaded",
              description: `${recommendedModel.display_name || recommendedModel.name} is ready to use.`
            });
          }
        },
        recommendedModel.gguf_url
      );
    } catch (error) {
      toast({
        title: "Download failed",
        description: error instanceof Error ? error.message : "Unable to download model",
        variant: "destructive"
      });
    } finally {
      setDownloadingModel(null);
    }
  };

  const handleImportGguf = async () => {
    try {
      if (!(window as any).electronAPI?.ollama?.importGgufFiles) {
        throw new Error("GGUF import available only in desktop app");
      }

      const result = await (window as any).electronAPI.ollama.importGgufFiles();
      if (result?.success && result.importedCount > 0) {
        toast({
          title: "Import complete",
          description: `${result.importedCount} GGUF model(s) imported successfully.`
        });
        window.location.reload();
      }
    } catch (error) {
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : "Unable to import files",
        variant: "destructive"
      });
    }
  };

  const handleContinue = () => {
    localStorage.setItem("nexus.setup.dismissed", "true");
    navigate("/chat");
  };

  return (
    <div className="min-h-screen bg-background px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Model Management</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Choose how Nexus should source and run your models.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/chat")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Chat
          </Button>
        </div>

        {loading ? (
          <Card>
            <CardContent className="py-10 text-sm text-muted-foreground">Detecting engines and model sources...</CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Server className="h-4 w-4" /> Engine (Ollama)</CardTitle>
                  <CardDescription>External model engine status</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>Installed: <strong>{engines?.ollama.installed ? "Yes" : "No"}</strong></p>
                  <p>Running: <strong>{engines?.ollama.running ? "Yes" : "No"}</strong></p>
                  <p>Version: <strong>{engines?.ollama.version || "N/A"}</strong></p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><FolderOpen className="h-4 w-4" /> Local (GGUF)</CardTitle>
                  <CardDescription>node-llama-cpp managed local models</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>Detected models: <strong>{engines?.local.modelsCount || 0}</strong></p>
                  <p>Runtime: <strong>{engines?.activeRuntimeId || "unknown"}</strong></p>
                  {engines?.local.available && <Badge variant="secondary">Ready</Badge>}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Cloud className="h-4 w-4" /> API Models</CardTitle>
                  <CardDescription>Cloud provider model connections</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>Active providers: <strong>{sources.apiCloud.length}</strong></p>
                  <p>Cloud models: <strong>{sources.apiCloud.length}</strong></p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Model Source Preference</CardTitle>
                <CardDescription>Tell us whether you already have a model engine configured.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button
                  variant={engineMode === "engine" ? "default" : "outline"}
                  onClick={() => setEngineMode("engine")}
                >
                  I have model engine
                </Button>
                <Button
                  variant={engineMode === "none" ? "default" : "outline"}
                  onClick={() => setEngineMode("none")}
                >
                  I do not have model engine
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recommended Actions</CardTitle>
                <CardDescription>Start with one path, then continue to chat.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Button
                  onClick={handleDownloadRecommended}
                  disabled={!recommendedModel || !!downloadingModel}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {downloadingModel ? "Downloading..." : `Download Recommended${recommendedModel ? `: ${recommendedModel.display_name || recommendedModel.name}` : ""}`}
                </Button>
                <Button variant="outline" onClick={handleImportGguf}>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Import GGUF
                </Button>
                <Button variant="outline" onClick={() => navigate("/api-config")}>
                  Configure API Models
                </Button>
                <Button variant="secondary" onClick={handleContinue}>
                  <CheckCircle2 className="mr-2 h-4 w-4" /> Continue to Chat
                </Button>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
};

export default ModelManagementPage;
