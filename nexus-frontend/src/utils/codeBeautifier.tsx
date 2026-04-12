import React from 'react';
import { Copy, Check } from 'lucide-react';

/**
 * Code Block Component with Copy Button
 * Displays code with language indicator and one-click copy
 */
export const CodeBlock: React.FC<{
  code: string;
  language: string;
}> = ({ code, language }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-4 rounded-lg bg-slate-900 dark:bg-slate-950 border border-slate-700 overflow-hidden">
      {/* Header with language and copy button */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-800 dark:bg-slate-900 border-b border-slate-700">
        <span className="text-xs font-mono text-slate-400 uppercase tracking-wide">
          {language || 'Code'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-2 px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded transition-colors"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check size={14} /> Copied
            </>
          ) : (
            <>
              <Copy size={14} /> Copy
            </>
          )}
        </button>
      </div>

      {/* Code content with proper formatting */}
      <pre className="p-4 overflow-x-auto text-sm">
        <code className="text-slate-100 font-mono whitespace-pre break-words">
          {code}
        </code>
      </pre>
    </div>
  );
};

/**
 * Beautify response text by formatting code blocks
 * Extracts code blocks and renders them with proper styling
 * Returns JSX nodes ready for display
 */
export const beautifyContent = (text: string): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  
  // Match code blocks: ```language code```
  const codeBlockRegex = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  const codeBlockMatches: Array<{ start: number; end: number; language: string; code: string }> = [];

  // Find all code blocks
  while ((match = codeBlockRegex.exec(text)) !== null) {
    codeBlockMatches.push({
      start: match.index,
      end: match.index + match[0].length,
      language: match[1] || 'plaintext',
      code: match[2]
    });
  }

  // If no code blocks, return formatted text
  if (codeBlockMatches.length === 0) {
    return [
      <p key="text-default" className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
        {text}
      </p>
    ];
  }

  // Process matches and interleave with text
  codeBlockMatches.forEach((block, idx) => {
    // Add text before code block
    if (lastIndex < block.start) {
      const textBefore = text.slice(lastIndex, block.start).trim();
      if (textBefore) {
        parts.push(
          <p key={`text-${idx}`} className="text-sm leading-relaxed mb-3 text-foreground whitespace-pre-wrap">
            {textBefore}
          </p>
        );
      }
    }

    // Add code block
    parts.push(
      <CodeBlock
        key={`code-${idx}`}
        code={block.code.trim()}
        language={block.language}
      />
    );

    lastIndex = block.end;
  });

  // Add remaining text after last code block
  if (lastIndex < text.length) {
    const textAfter = text.slice(lastIndex).trim();
    if (textAfter) {
      parts.push(
        <p key="text-end" className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
          {textAfter}
        </p>
      );
    }
  }

  return parts;
};

/**
 * Beautify only specific content with code blocks
 * Used for single responses without interleaving text
 */
export const beautifyCodeBlock = (text: string): { hasCode: boolean; content: React.ReactNode[] } => {
  const codeBlockRegex = /```([\w+-]*)\n?([\s\S]*?)```/g;
  const hasCode = codeBlockRegex.test(text);
  
  if (hasCode) {
    return {
      hasCode: true,
      content: beautifyContent(text)
    };
  }

  return {
    hasCode: false,
    content: [
      <p key="text" className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
        {text}
      </p>
    ]
  };
};
