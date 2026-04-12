import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { 
    Download, 
    Terminal, 
    Activity, 
    ListTree, 
    RotateCcw, 
    ChevronUp, 
    ChevronDown, 
    Sparkles, 
    Globe, 
    Layers, 
    Zap, 
    ExternalLink, 
    Loader2, 
    Info,
    Link as LinkIcon,
    Database,
    Cpu,
    Check,
    Play,
    CheckCircle2,
    Search,
    Filter
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Log {
    message: string;
    type: 'cmd' | 'info' | 'error' | 'success' | 'sys';
    timestamp: string;
}

interface DownloadModelDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

interface RecommendedModel {
    _id: string;
    name: string;
    description: string;
    size: string;
    ram: string;
    tag: string;
    provider: 'ollama' | 'gguf';
    downloadUrl?: string;
    ollamaName?: string;
    category?: string;
    isActive: boolean;
    order: number;
}

interface UIModel {
    id: string;
    name: string;
    description: string;
    size: string;
    ram: string;
    tag: string;
    provider: 'ollama' | 'gguf';
    downloadUrl?: string;
    ollamaName?: string;
    icon: React.ReactNode;
}

// Map a tag to an icon
const getIconForTag = (tag: string): React.ReactNode => {
    const tagLower = (tag || '').toLowerCase();
    if (tagLower.includes('versatile') || tagLower.includes('balanced')) return <Zap className="w-4 h-4 text-amber-500" />;
    if (tagLower.includes('mobile') || tagLower.includes('lightweight')) return <Globe className="w-4 h-4 text-blue-500" />;
    if (tagLower.includes('powerful') || tagLower.includes('efficient')) return <Layers className="w-4 h-4 text-emerald-500" />;
    if (tagLower.includes('coding') || tagLower.includes('code')) return <Terminal className="w-4 h-4 text-slate-400" />;
    if (tagLower.includes('vision') || tagLower.includes('multimodal')) return <Sparkles className="w-4 h-4 text-purple-500" />;
    return <Activity className="w-4 h-4 text-cyan-500" />;
};

const convertApiModelToUI = (apiModel: RecommendedModel): UIModel => ({
    id: apiModel.name,
    name: apiModel.name,
    description: apiModel.description,
    size: `${apiModel.size}`,
    ram: `${apiModel.ram}`,
    tag: apiModel.tag,
    provider: apiModel.provider,
    downloadUrl: apiModel.downloadUrl,
    ollamaName: apiModel.ollamaName,
    icon: getIconForTag(apiModel.tag)
});

const DownloadModelDialog: React.FC<DownloadModelDialogProps> = ({ open, onOpenChange, onSuccess }) => {
    const [modelName, setModelName] = useState('');
    const [downloadUrl, setDownloadUrl] = useState('');
    const [selectedProvider, setSelectedProvider] = useState<'ollama' | 'gguf'>('gguf');
    const [isOllamaEnabled, setIsOllamaEnabled] = useState(false);
    const [compatibility, setCompatibility] = useState<any>(null);
    const [isPulling, setIsPulling] = useState(false);
    const [showAllModels, setShowAllModels] = useState(false);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState('');
    const [currentChannelId, setCurrentChannelId] = useState<string | null>(null);
    const [logs, setLogs] = useState<Log[]>([]);
    const [recommendedModels, setRecommendedModels] = useState<UIModel[]>([]);
    const [isLoadingModels, setIsLoadingModels] = useState(false);
    
    // Search & Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [providerFilter, setProviderFilter] = useState<'all' | 'ollama' | 'gguf'>('all');

    const scrollRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    const addLog = (message: string, type: Log['type'] = 'info') => {
        const newLog: Log = {
            message,
            type,
            timestamp: new Date().toLocaleTimeString(),
        };
        setLogs(prev => [...prev, newLog]);
    };

    const checkOllamaStatus = async () => {
        try {
            const available = await (window as any).electronAPI?.ollama?.checkAvailability?.();
            setIsOllamaEnabled(!!available);
            return !!available;
        } catch (error) {
            setIsOllamaEnabled(false);
            return false;
        }
    };

    const checkCompatibility = async (sizeStr: string) => {
        try {
            const sizeGb = parseFloat(sizeStr.replace(/[^\d.]/g, '')) || 4;
            const result = await (window as any).electronAPI?.system?.checkCompatibility?.(sizeGb);
            if (result?.success) {
                setCompatibility(result.data);
            }
        } catch (error) {
            console.error('Failed to check compatibility:', error);
        }
    };

    const handleImportLocal = async () => {
        try {
            addLog('Opening file picker for GGUF import...', 'sys');
            const result = await (window as any).electronAPI?.system?.importLocalGguf?.();
            if (result?.success) {
                addLog(`✅ Successfully imported: ${result.path}`, 'success');
                toast({ title: 'Import Successful', description: 'Model has been added to your local library.' });
                onSuccess?.();
            } else if (result?.error !== 'Cancelled') {
                addLog(`❌ Import failed: ${result.error}`, 'error');
            }
        } catch (error: any) {
            addLog(`❌ Import error: ${error.message}`, 'error');
        }
    };

    const handleDownload = async (customPayload?: any) => {
        const payload = customPayload || {
            modelName: modelName.trim(),
            url: selectedProvider === 'gguf' ? downloadUrl.trim() : undefined,
            provider: selectedProvider,
            ollamaName: selectedProvider === 'ollama' ? (modelName.trim()) : undefined
        };

        if (!payload.modelName) return;

        setIsPulling(true);
        setProgress(0);
        setStatus('Initializing pull request...');
        
        addLog(`Starting ${payload.provider} download for: ${payload.modelName}`, 'info');

        try {
            const result = await (window as any).electronAPI?.system?.pullModel?.(payload);
            
            if (result?.success && result.channelId) {
                setCurrentChannelId(result.channelId);
                const cleanup = (window as any).electronAPI?.system?.onDownloadProgress?.(result.channelId, (event: any) => {
                    if (event.type === 'progress' && event.data) {
                        const data = event.data;
                        if (data.status) setStatus(data.status);
                        if (data.percentage !== undefined) setProgress(data.percentage);
                        if (data.status) addLog(data.status, data.isError ? 'error' : 'info');
                    }
                    if (event.type === 'done') {
                        addLog(`\n✅ Download Complete!`, 'success');
                        setProgress(100);
                        setIsPulling(false);
                        setCurrentChannelId(null);
                        onSuccess?.();
                        cleanup();
                    }
                    if (event.type === 'error') {
                        addLog(`\n❌ Error: ${event.error}`, 'error');
                        setIsPulling(false);
                        setCurrentChannelId(null);
                        cleanup();
                    }
                });
            } else {
                throw new Error(result?.error || 'Failed to start pull process');
            }
        } catch (error: any) {
            addLog(`Critical Failure: ${error.message}`, 'error');
            setIsPulling(false);
            setCurrentChannelId(null);
        }
    };

    const handleCancelDownload = async () => {
        if (!currentChannelId) return;
        
        try {
            addLog('Requesting download cancellation...', 'sys');
            const result = await (window as any).electronAPI?.system?.cancelDownload?.(currentChannelId);
            if (result?.success) {
                addLog('⚠️ Manifestation Terminated by User', 'error');
                setIsPulling(false);
                setCurrentChannelId(null);
                setProgress(0);
                setStatus('Cancelled');
            }
        } catch (error: any) {
            addLog(`Cancellation failed: ${error.message}`, 'error');
        }
    };

    const fetchRecommendedModels = async () => {
        setIsLoadingModels(true);
        try {
            const result = await (window as any).electronAPI?.models?.getRecommended?.();
            if (result?.success && result?.data && Array.isArray(result.data)) {
                const uiModels = result.data
                    .filter((model: RecommendedModel) => model.isActive)
                    .sort((a: RecommendedModel, b: RecommendedModel) => a.order - b.order)
                    .map(convertApiModelToUI);
                setRecommendedModels(uiModels);
            }
        } catch (error: any) {
            console.error('Failed to fetch recommendations:', error);
        } finally {
            setIsLoadingModels(false);
        }
    };

    useEffect(() => {
        if (open) {
            fetchRecommendedModels();
            checkOllamaStatus();
            addLog('System Initialization: Model Discovery Interface Ready', 'sys');
        }
    }, [open]);

    useEffect(() => {
        if (scrollRef.current) {
            const scrollContainer = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
            if (scrollContainer) scrollContainer.scrollTop = scrollContainer.scrollHeight;
        }
    }, [logs, isPulling, progress]);

    // Enhanced Filtering Logic
    const filteredModels = useMemo(() => {
        return recommendedModels.filter(m => {
            // Filter out Ollama if disabled
            if (m.provider === 'ollama' && !isOllamaEnabled) return false;
            
            // Provider tab filter
            if (providerFilter !== 'all' && m.provider !== providerFilter) return false;

            // Search query
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                return m.name.toLowerCase().includes(q) || 
                       m.description.toLowerCase().includes(q) || 
                       m.tag.toLowerCase().includes(q);
            }
            return true;
        });
    }, [recommendedModels, isOllamaEnabled, providerFilter, searchQuery]);

    const handleBrowseExternal = () => {
        const url = selectedProvider === 'ollama' ? 'https://ollama.com/library' : 'https://huggingface.co/models?pipeline_tag=text-generation&library=gguf';
        (window as any).electronAPI?.browser?.openWindow?.(url);
    };

    return (
        <Dialog open={open} onOpenChange={(val) => !isPulling && onOpenChange(val)}>
            <DialogContent className="sm:max-w-[1000px] w-[95vw] h-[95vh] flex flex-col p-0 overflow-hidden bg-background border-border shadow-2xl mt-8">
                <DialogHeader className="p-6 pb-4 border-b shrink-0">
                    <div className="flex justify-between items-start">
                        <div>
                            <DialogTitle className="flex items-center gap-2 text-2xl font-bold text-foreground">
                                <Download className="w-6 h-6 text-primary" />
                                Nexus Model Discovery
                            </DialogTitle>
                            <DialogDescription className="text-[12px] font-medium text-muted-foreground mt-1">
                                High-performance local manifestations for Nexus (GGUF) and Ollama engines.
                            </DialogDescription>
                        </div>
                        <div className="flex gap-2">
                             <div className={cn("p-2 rounded-lg border transition-all flex items-center gap-2", isOllamaEnabled ? "bg-emerald-500/5 border-emerald-200" : "bg-slate-50 border-slate-200")}>
                                <div className={cn("w-1.5 h-1.5 rounded-full", isOllamaEnabled ? "bg-emerald-500" : "bg-slate-300")} />
                                <span className={cn("text-[9px] font-black tracking-widest", isOllamaEnabled ? "text-emerald-600" : "text-slate-400")}>OLLAMA: {isOllamaEnabled ? "ONLINE" : "OFFLINE"}</span>
                            </div>
                            <div className="p-2 rounded-lg border bg-blue-500/5 border-blue-200 flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                <span className="text-[9px] font-black tracking-widest text-blue-600">NEXUS: PRIMARY</span>
                            </div>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex-1 flex flex-col min-h-0">
                    <ScrollArea className="flex-1 px-6">
                        <div className="py-6 flex flex-col gap-6">
                            
                            {/* Discovery Header & Filter Toolbar */}
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-amber-500" />
                                        <h4 className="text-xs font-black uppercase tracking-[0.2em]">Manifest Archive</h4>
                                    </div>
                                    <Tabs value={providerFilter} onValueChange={(v: any) => setProviderFilter(v)} className="w-auto">
                                        <TabsList className="h-8 p-1 bg-muted/50 rounded-lg">
                                            <TabsTrigger value="all" className="text-[9px] font-black px-3 h-6">ALL</TabsTrigger>
                                            <TabsTrigger value="gguf" className="text-[9px] font-black px-3 h-6">GGUF</TabsTrigger>
                                            <TabsTrigger value="ollama" className="text-[9px] font-black px-3 h-6" disabled={!isOllamaEnabled}>OLLAMA</TabsTrigger>
                                        </TabsList>
                                    </Tabs>
                                </div>
                                
                                <div className="flex gap-3">
                                    <div className="relative flex-1">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                        <Input 
                                            placeholder="Search by model name, description or tag..." 
                                            className="pl-10 h-10 text-xs bg-muted/20 border-border focus:bg-background transition-all"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                    <Button variant="outline" size="sm" className="h-10 px-4 gap-2 text-[10px] font-black">
                                        <Filter className="w-3.5 h-3.5" />
                                        SORT
                                    </Button>
                                </div>
                            </div>

                            {/* Discovery Table */}
                            <div className="border rounded-2xl overflow-hidden bg-background shadow-sm border-border">
                                <div className="overflow-hidden">
                                    <table className="w-full text-left border-collapse">
                                        <thead className="bg-muted/30 border-b">
                                            <tr>
                                                <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Atom</th>
                                                <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest text-muted-foreground text-center">Resources</th>
                                                <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest text-muted-foreground text-right border-l">Provision</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/40">
                                            {filteredModels.slice(0, showAllModels ? undefined : 6).map((model) => (
                                                <tr key={model.id} className={cn("group transition-colors", modelName === model.id ? "bg-primary/5" : "hover:bg-muted/10")}>
                                                    <td className="px-5 py-4">
                                                        <div className="flex flex-col gap-1.5">
                                                            <div className="flex items-center gap-2.5">
                                                                <div className="shrink-0 w-8 h-8 rounded-lg bg-muted flex items-center justify-center border border-border/50 transition-transform group-hover:scale-110">{model.icon}</div>
                                                                <div className="flex flex-col gap-0.5">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="font-black text-sm tracking-tight">{model.name}</span>
                                                                        <span className={cn(
                                                                            "text-[7px] font-black px-1.5 py-0.5 rounded border whitespace-nowrap tracking-wider",
                                                                            model.provider === 'ollama' ? "bg-slate-900 text-slate-100 border-slate-700" : "bg-blue-600 text-white border-blue-400"
                                                                        )}>
                                                                            {model.provider}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-[10px] text-muted-foreground line-clamp-1 italic font-medium opacity-60">{model.description}</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <div className="flex justify-center gap-2">
                                                            <div className="flex flex-col items-center gap-1 min-w-[50px] p-2 rounded-lg bg-muted/30 border border-border/20">
                                                                <Database className="w-3 h-3 text-muted-foreground" />
                                                                <span className="text-[8px] font-black uppercase">{model.size}</span>
                                                            </div>
                                                            <div className="flex flex-col items-center gap-1 min-w-[50px] p-2 rounded-lg bg-muted/30 border border-border/20">
                                                                <Cpu className="w-3 h-3 text-muted-foreground" />
                                                                <span className="text-[8px] font-black uppercase">{model.ram}</span>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4 text-right border-l">
                                                        <Button
                                                            variant={modelName === model.id ? "default" : "outline"}
                                                            size="sm"
                                                            disabled={isPulling}
                                                            onClick={() => { 
                                                                setModelName(model.id);
                                                                setSelectedProvider(model.provider);
                                                                setDownloadUrl(model.downloadUrl || '');
                                                                checkCompatibility(model.size);
                                                            }}
                                                            className={cn("h-9 text-[10px] font-black px-5 transition-all rounded-xl shadow-sm border-border", modelName === model.id ? "bg-primary text-white scale-105" : "hover:border-primary/50 hover:bg-primary/5")}
                                                        >
                                                            {modelName === model.id ? <Check className="w-3.5 h-3.5 mr-1.5" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
                                                            {modelName === model.id ? "READY" : "DEPLOY"}
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))}
                                            {filteredModels.length === 0 && !isLoadingModels && (
                                                <tr>
                                                    <td colSpan={3} className="px-5 py-12 text-center text-xs text-muted-foreground font-medium italic">
                                                        No manifests match your current frequency. Try a different search pattern.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                {filteredModels.length > 6 && (
                                    <Button variant="ghost" size="sm" className="w-full h-11 text-[9px] font-black text-muted-foreground hover:text-foreground tracking-[0.3em] border-t rounded-none bg-muted/5 transition-all" onClick={() => setShowAllModels(!showAllModels)}>
                                        {showAllModels ? "REDUCE CLUSTER" : `EXTEND ARCHIVE (${filteredModels.length - 6} MANIFESTS)`}
                                    </Button>
                                )}
                            </div>

                            {/* Manifest Deployment Form */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <div className="md:col-span-3 p-6 border rounded-2xl bg-muted/10 border-border flex flex-col gap-5 relative overflow-hidden">
                                    <div className="absolute top-0 right-0 p-4 opacity-5">
                                        <Layers className="w-24 h-24" />
                                    </div>
                                    <div className="flex items-center justify-between relative z-10">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-primary/10">
                                                <Terminal className="w-4 h-4 text-primary" />
                                            </div>
                                            <h4 className="text-xs font-black uppercase tracking-[0.2em]">Manual Deployment</h4>
                                        </div>
                                        <div className="flex gap-1.5 p-1 bg-background border rounded-xl overflow-hidden shadow-inner">
                                            {(['gguf', 'ollama'] as const).map(p => (
                                                <button 
                                                    key={p} 
                                                    onClick={() => setSelectedProvider(p)} 
                                                    className={cn(
                                                        "px-4 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all", 
                                                        selectedProvider === p ? "bg-primary text-white shadow-lg" : "text-muted-foreground hover:bg-muted"
                                                    )}
                                                    disabled={p === 'ollama' && !isOllamaEnabled}
                                                >
                                                    {p}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    
                                    <div className="flex gap-3 relative z-10">
                                        <div className="flex-1">
                                            <Input 
                                                placeholder={selectedProvider === 'ollama' ? "Provider tag (e.g. dolphin-mistral)" : "Label (e.g. My Llama 8B)"} 
                                                className="h-12 text-xs font-mono bg-background border-border rounded-xl focus:ring-primary/20" 
                                                value={modelName} 
                                                onChange={(e) => setModelName(e.target.value)} 
                                                disabled={isPulling}
                                            />
                                        </div>
                                        {selectedProvider === 'gguf' && (
                                            <div className="flex-[1.5]">
                                                <Input 
                                                    placeholder="GGUF Vector Path (URL)..." 
                                                    className="h-12 text-[10px] font-mono bg-background border-border rounded-xl focus:ring-primary/20" 
                                                    value={downloadUrl} 
                                                    onChange={(e) => setDownloadUrl(e.target.value)} 
                                                    disabled={isPulling}
                                                />
                                            </div>
                                        )}
                                        <Button 
                                            onClick={() => isPulling ? handleCancelDownload() : handleDownload()} 
                                            disabled={!isPulling && (!modelName.trim() || (selectedProvider === 'gguf' && !downloadUrl.trim()))} 
                                            className={cn(
                                                "h-12 px-8 font-black text-xs shrink-0 rounded-xl shadow-lg transition-all",
                                                isPulling 
                                                    ? "bg-red-500 hover:bg-red-600 text-white shadow-red-500/20" 
                                                    : "bg-primary hover:bg-primary/90 text-white shadow-primary/20"
                                            )}
                                        >
                                            {isPulling ? (
                                                <>
                                                    <RotateCcw className="w-4 h-4 mr-2 animate-spin-reverse" />
                                                    TERMINATE
                                                </>
                                            ) : (
                                                <>
                                                    <Download className="w-4 h-4 mr-2" />
                                                    INITIATE
                                                </>
                                            )}
                                        </Button>
                                    </div>

                                    {/* Enhanced Browse Option if Provider Detected */}
                                    <div className="flex items-center gap-2 mt-1">
                                        <Info className="w-3.5 h-3.5 text-muted-foreground" />
                                        <p className="text-[10px] text-muted-foreground font-medium">
                                            Can't find what you're looking for? 
                                            <button onClick={handleBrowseExternal} className="ml-1.5 text-primary hover:underline font-bold">
                                                Browse official {selectedProvider} library
                                                <ExternalLink className="w-2.5 h-2.5 inline ml-1" />
                                            </button>
                                        </p>
                                    </div>
                                </div>
                                
                                <div className="p-6 border rounded-2xl bg-muted/10 border-border flex flex-col gap-4 justify-center items-stretch">
                                    <QuickActionBtn icon={<Database className="w-4 h-4 text-blue-500" />} label="IMPORT GGUF" onClick={handleImportLocal} />
                                    <QuickActionBtn icon={<ListTree className="w-4 h-4 text-emerald-500" />} label="SYNC LOCAL" onClick={async () => {
                                        addLog('Pulse checking local library...', 'cmd');
                                        const res = await (window as any).electronAPI.ollama.listModels();
                                        if (res.success && res.models?.length > 0) {
                                            res.models.forEach((m:any) => addLog(`${m.name} detected [${(m.size/1e9).toFixed(1)}GB]`, 'info'));
                                        } else {
                                            addLog('No external signatures found in current engine.', 'sys');
                                        }
                                    }} />
                                    <QuickActionBtn icon={<RotateCcw className="w-4 h-4 text-zinc-400" />} label="FLUSH LOGS" onClick={() => setLogs([])} />
                                </div>
                            </div>

                        </div>
                        
                        {/* Terminal UI - Moved inside ScrollArea but at the end to stay at the bottom of the content flow */}
                        <div className="pb-10">
                            <div className="flex flex-col bg-[#050505] rounded-2xl border border-zinc-800/80 overflow-hidden font-mono shadow-2xl">
                                <div className="bg-[#0f0f0f] px-5 py-3 border-b border-zinc-800/50 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex gap-1.5">
                                            <div className="w-2 h-2 rounded-full bg-red-500/20" />
                                            <div className="w-2 h-2 rounded-full bg-amber-500/20" />
                                            <div className="w-2 h-2 rounded-full bg-emerald-500/20" />
                                        </div>
                                        <span className="text-[9px] uppercase font-black tracking-[0.2em] text-zinc-500">Manifest Runtime Terminal</span>
                                    </div>
                                    {isPulling && (
                                        <div className="flex items-center gap-3 bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
                                            <Loader2 className="w-3 h-3 text-primary animate-spin" />
                                            <span className="text-[8px] font-black text-primary tracking-widest">{status.toUpperCase()}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="h-[250px] overflow-auto scrollbar-hide" ref={scrollRef}>
                                    <div className="p-5 space-y-1.5 text-[11px] font-medium tracking-tight">
                                        {logs.length === 0 ? (
                                            <div className="text-zinc-700 italic opacity-50 select-none">Waiting for system call...</div>
                                        ) : (
                                            logs.map((log, i) => (
                                                <div key={i} className={cn("flex gap-3 animate-in fade-in slide-in-from-left-2 duration-300", 
                                                    log.type === 'cmd' ? "text-primary" : 
                                                    log.type === 'error' ? "text-red-400" : 
                                                    log.type === 'success' ? "text-emerald-400" : 
                                                    log.type === 'sys' ? "text-blue-400" : "text-zinc-400"
                                                )}>
                                                    <span className="opacity-10 shrink-0 select-none text-[9px]">{log.timestamp}</span>
                                                    <span className="opacity-30 select-none font-bold">{log.type === 'cmd' ? '>' : '::'}</span>
                                                    <span className="whitespace-pre-wrap">{log.message}</span>
                                                </div>
                                            ))
                                        )}
                                        {isPulling && (
                                            <div className="mt-5 p-5 bg-zinc-900/40 rounded-xl border border-zinc-800/50 backdrop-blur-sm border-dashed">
                                                <div className="flex justify-between items-center mb-3">
                                                    <span className="text-[9px] font-black uppercase text-zinc-500 flex items-center gap-2">
                                                        <Activity className="w-3 h-3 text-primary" />
                                                        Data Manifestation in progress
                                                    </span>
                                                    <span className="text-[10px] font-black text-primary">{progress}%</span>
                                                </div>
                                                <Progress value={progress} className="h-1.5 bg-zinc-800" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </ScrollArea>
                </div>

                <DialogFooter className="p-4 border-t bg-muted/10 shrink-0">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isPulling} className="font-black text-[10px] tracking-[0.2em] h-10 px-10 hover:bg-primary/5 transition-all">TERMINATE INTERFACE</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

function QuickActionBtn({ icon, label, onClick, disabled }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
    return (
        <Button variant="outline" size="sm" className="h-11 gap-3 text-[9px] font-black px-5 bg-background border-border hover:border-primary/50 hover:bg-primary/5 transition-all rounded-xl shadow-sm border-dashed active:scale-95" onClick={onClick} disabled={disabled}>
            {icon}
            <span className="tracking-widest">{label}</span>
        </Button>
    );
}

export default DownloadModelDialog;
