import { Atom, Brain, Cloud, Database, Gem, Wind } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getModelSource, getModelSourceLabel, ModelSource, stripModelSourcePrefix } from '@/services/modelRouting.service';

export function modelIcon(modelName: string) {
  const source = getModelSource(modelName);
  const normalizedName = stripModelSourcePrefix(modelName).toLowerCase();

  if (source === 'api') {
    return <Cloud className="h-4 w-4" />;
  }

  if (source === 'gguf' && normalizedName.endsWith('.gguf')) {
    return <Database className="h-4 w-4" />;
  }

  if (normalizedName.includes('gemma')) {
    return <Gem className="h-4 w-4" />;
  }

  if (normalizedName.includes('phi')) {
    return <Atom className="h-4 w-4" />;
  }

  if (normalizedName.includes('llama')) {
    return <Brain className="h-4 w-4" />;
  }

  return <Wind className="h-4 w-4" />;
}

type ModelSourceBadgeProps = {
  modelId?: string;
  source?: ModelSource;
  className?: string;
};

export function ModelSourceBadge({ modelId, source, className }: ModelSourceBadgeProps) {
  const resolvedSource = source || getModelSource(modelId);
  const label = getModelSourceLabel(resolvedSource);

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        resolvedSource === 'gguf' && 'border-emerald-200 bg-emerald-50 text-emerald-700',
        resolvedSource === 'ollama' && 'border-sky-200 bg-sky-50 text-sky-700',
        resolvedSource === 'api' && 'border-amber-200 bg-amber-50 text-amber-700',
        resolvedSource === 'unknown' && 'border-slate-200 bg-slate-50 text-slate-600',
        className
      )}
    >
      {label}
    </span>
  );
}