import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from 'librechat-data-provider';
import { MCPAppBridge } from './MCPAppBridge';

const LOAD_TIMEOUT_MS = 15_000;
const MIN_HEIGHT = 200;
const MAX_HEIGHT = 800;

interface MCPAppContainerProps {
  resourceHtml: string;
  resourceUri: string;
  serverName: string;
  toolResult?: unknown;
  /** Override height (e.g. '100%' for expanded/detached modes). */
  heightOverride?: string;
}

export default function MCPAppContainer({
  resourceHtml,
  resourceUri,
  serverName,
  toolResult,
  heightOverride,
}: MCPAppContainerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<MCPAppBridge | null>(null);
  const loadedRef = useRef(false);
  const [height, setHeight] = useState(MIN_HEIGHT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleToolCall = useCallback(
    async (toolName: string, args: Record<string, unknown>) => {
      const result = await request.post('/api/mcp/app-tool-call', {
        serverName,
        toolName,
        arguments: args,
      });
      return result;
    },
    [serverName],
  );

  const handleOpenLink = useCallback((url: string) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      // Invalid URL — silently ignore
    }
  }, []);

  const handleSizeChanged = useCallback((_width: number, newHeight: number) => {
    setHeight(Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, newHeight)));
  }, []);

  // Set up bridge when iframe loads
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) {
      return;
    }

    const onLoad = () => {
      loadedRef.current = true;
      setLoading(false);

      bridgeRef.current = new MCPAppBridge({
        iframe,
        serverName,
        onToolCall: handleToolCall,
        onOpenLink: handleOpenLink,
        onSizeChanged: handleSizeChanged,
      });
    };

    iframe.addEventListener('load', onLoad);

    // Loading timeout — use ref to avoid stale closure over `loading` state
    const timeout = setTimeout(() => {
      if (!loadedRef.current) {
        setLoading(false);
        setError('MCP App took too long to load.');
      }
    }, LOAD_TIMEOUT_MS);

    return () => {
      iframe.removeEventListener('load', onLoad);
      clearTimeout(timeout);
      bridgeRef.current?.destroy();
      bridgeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resourceUri]);

  // Push tool result into bridge when it arrives
  useEffect(() => {
    if (toolResult != null && bridgeRef.current) {
      bridgeRef.current.pushToolResult(resourceUri, toolResult);
    }
  }, [toolResult, resourceUri]);

  if (error) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-900/20 dark:text-red-300">
        {error}
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-primary">
          <div className="text-sm text-text-secondary">Loading MCP App...</div>
        </div>
      )}
      <iframe
        ref={iframeRef}
        srcDoc={resourceHtml}
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        style={{ width: '100%', height: heightOverride ?? `${height}px`, border: 'none' }}
        title={`MCP App: ${serverName}`}
      />
    </div>
  );
}
