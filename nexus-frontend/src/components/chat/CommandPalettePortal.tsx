import { useEffect, useRef } from "react";
import { Check, Zap } from "lucide-react";
import { createPortal } from "react-dom";

export interface CommandPaletteItem {
  _id: string;
  title: string;
  prompt: string;
  shorthand?: string;
}

interface CommandPalettePortalProps {
  items: CommandPaletteItem[];
  selectedIndex: number;
  onSelect: (item: CommandPaletteItem) => void;
  position: { top: number; left: number; width?: number };
}

export function CommandPalettePortal({
  items,
  selectedIndex,
  onSelect,
  position,
}: CommandPalettePortalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedItemRef.current && containerRef.current) {
      selectedItemRef.current.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth'
      });
    }
  }, [selectedIndex]);

  if (items.length === 0) {
    return null;
  }

  const paletteContent = (
    <div
      data-command-palette
      ref={containerRef}
      className="fixed bg-background border-2 border-primary rounded-lg shadow-2xl z-[999999] flex flex-col overflow-hidden"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: `${Math.max(300, position.width || 400)}px`,
        maxHeight: '400px',
      }}
    >
      {/* Header */}
      <div className="border-b border-border px-4 py-3 bg-muted/50">
        <p className="text-sm font-semibold text-foreground flex items-center gap-2 m-0">
          <Zap size={14} className="text-primary" />
          SAVED PROMPTS ({items.length})
        </p>
      </div>

      {/* Items List */}
      <div 
        className="overflow-y-auto flex-1 p-2 bg-background"
        style={{ maxHeight: '320px' }}
      >
        {items.map((item, index) => {
          const isSelected = index === selectedIndex;

          return (
            <div
              key={item._id}
              ref={isSelected ? selectedItemRef : null}
              onClick={() => onSelect(item)}
              className={`
                flex items-start gap-2.5 p-3 rounded-md cursor-pointer mb-1
                transition-all duration-150 border
                ${isSelected 
                  ? 'bg-primary/10 border-primary shadow-sm' 
                  : 'bg-background border-border hover:bg-muted/50'
                }
              `}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                  {item.shorthand && (
                    <span className="text-xs font-mono font-bold text-primary-foreground bg-primary px-2.5 py-1 rounded">
                      /{item.shorthand}
                    </span>
                  )}
                  <span className="text-sm font-medium text-foreground truncate flex-1">
                    {item.title}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed m-0">
                  {item.prompt}
                </p>
              </div>
              {isSelected && (
                <Check size={18} className="text-primary flex-shrink-0 mt-1" />
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-4 py-2.5 bg-muted/50">
        <div className="flex justify-between items-center gap-3 text-xs text-muted-foreground">
          <div className="flex gap-3 flex-wrap">
            <span>↑↓ Navigate</span>
            <span>⏎ Select</span>
            <span>Esc Close</span>
          </div>
          <div className="font-semibold text-primary">
            {items.length} {items.length === 1 ? 'prompt' : 'prompts'}
          </div>
        </div>
      </div>
    </div>
  );

  // Render to document.body using React Portal
  return createPortal(paletteContent, document.body);
}
