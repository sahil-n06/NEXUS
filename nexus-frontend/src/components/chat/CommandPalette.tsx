import { useEffect, useRef } from "react";
import { Check, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CommandPaletteItem {
  _id: string;
  title: string;
  prompt: string;
  shorthand?: string;
}

interface CommandPaletteProps {
  items: CommandPaletteItem[];
  selectedIndex: number;
  onSelect: (item: CommandPaletteItem) => void;
  position: { top: number; left: number; width?: number };
  query: string;
}

export function CommandPalette({
  items,
  selectedIndex,
  onSelect,
  position,
  query,
}: CommandPaletteProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    console.log('🎨 [CommandPalette] Rendering with:', {
      items: items.length,
      position,
      query,
      selectedIndex
    });
  }, [items, position, query, selectedIndex]);

  // Scroll selected item into view
  useEffect(() => {
    if (selectedItemRef.current && containerRef.current) {
      const container = containerRef.current;
      const item = selectedItemRef.current;
      const containerRect = container.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();

      if (itemRect.top < containerRect.top) {
        container.scrollTop -= containerRect.top - itemRect.top;
      } else if (itemRect.bottom > containerRect.bottom) {
        container.scrollTop += itemRect.bottom - containerRect.bottom;
      }
    }
  }, [selectedIndex]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      data-command-palette
      ref={containerRef}
      style={{
        position: 'fixed',
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: `${Math.max(384, position.width || 384)}px`,
        maxHeight: '384px',
        backgroundColor: 'hsl(var(--card))',
        border: '1px solid hsl(var(--border))',
        borderRadius: '8px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.05)',
        zIndex: 9999,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{
        borderBottom: '1px solid hsl(var(--border))',
        padding: '8px 12px',
        backgroundColor: 'hsl(var(--muted))',
      }}>
        <p style={{
          fontSize: '12px',
          fontWeight: '600',
          color: 'hsl(var(--muted-foreground))',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          margin: 0,
        }}>
          <Zap size={12} />
          SAVED PROMPTS
        </p>
      </div>

      <div style={{
        overflowY: 'auto',
        maxHeight: '320px',
        padding: '4px',
        backgroundColor: 'hsl(var(--background))',
        flex: 1,
      }}>
        {items.map((item, index) => {
          const isSelected = index === selectedIndex;

          return (
            <div
              key={item._id}
              ref={isSelected ? selectedItemRef : null}
              onClick={() => onSelect(item)}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '10px',
                borderRadius: '6px',
                cursor: 'pointer',
                backgroundColor: isSelected ? 'hsl(var(--primary) / 0.1)' : 'transparent',
                border: isSelected ? '1px solid hsl(var(--primary))' : 'none',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.backgroundColor = 'hsl(var(--muted))';
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  {item.shorthand && (
                    <span style={{
                      fontSize: '11px',
                      fontFamily: 'monospace',
                      fontWeight: 'bold',
                      color: 'hsl(var(--primary))',
                      backgroundColor: 'hsl(var(--primary) / 0.1)',
                      padding: '2px 8px',
                      borderRadius: '4px',
                    }}>
                      /{item.shorthand}
                    </span>
                  )}
                  <span style={{
                    fontSize: '14px',
                    fontWeight: '500',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    color: 'hsl(var(--foreground))',
                  }}>
                    {item.title}
                  </span>
                </div>
                <p style={{
                  fontSize: '12px',
                  color: 'hsl(var(--muted-foreground))',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 1,
                  WebkitBoxOrient: 'vertical',
                  margin: 0,
                }}>
                  {item.prompt}
                </p>
              </div>
              {isSelected && (
                <Check size={16} color="hsl(var(--primary))" style={{ flexShrink: 0, marginTop: '2px' }} />
              )}
            </div>
          );
        })}
      </div>

      <div style={{
        borderTop: '1px solid hsl(var(--border))',
        padding: '8px 12px',
        backgroundColor: 'hsl(var(--muted))',
        fontSize: '12px',
        color: 'hsl(var(--muted-foreground))',
      }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <span>↑↓</span>
          <span>⏎ Select</span>
          <span>Esc Cancel</span>
        </div>
      </div>
    </div>
  );
}
