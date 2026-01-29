import { useEffect, useState } from 'react';
import { request, Tools } from 'librechat-data-provider';
import MCPAppContainer from './MCPAppContainer';
import type { TAttachment } from 'librechat-data-provider';

interface MCPAppInlineProps {
  attachment: TAttachment;
  toolOutput?: string;
}

export default function MCPAppInline({ attachment, toolOutput }: MCPAppInlineProps) {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mcpAppData = attachment[Tools.mcp_app] as
    | {
        resourceUri: string;
        serverName: string;
      }
    | undefined;

  const resourceUri = mcpAppData?.resourceUri ?? '';
  const serverName = mcpAppData?.serverName ?? '';

  useEffect(() => {
    if (!resourceUri || !serverName) {
      setLoading(false);
      setError('Missing MCP App resource URI or server name.');
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const result = await request.post('/api/mcp/resources/read', {
          serverName,
          resourceUri,
        });
        if (cancelled) {
          return;
        }
        if (result?.text) {
          setHtml(result.text);
        } else if (result?.blob) {
          // base64-encoded HTML
          setHtml(atob(result.blob));
        } else {
          setError('Empty resource response from MCP server.');
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setError(`Failed to fetch MCP App resource: ${message}`);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resourceUri, serverName]);

  // Convert tool output string to a structured result for the bridge
  const toolResult = toolOutput
    ? { content: [{ type: 'text', text: toolOutput }] }
    : undefined;

  if (loading) {
    return (
      <div className="my-2 flex items-center gap-2 text-sm text-text-secondary">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        Loading MCP App...
      </div>
    );
  }

  if (error) {
    return (
      <div className="my-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-900/20 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (!html) {
    return null;
  }

  return (
    <MCPAppContainer
      resourceHtml={html}
      resourceUri={resourceUri}
      serverName={serverName}
      toolResult={toolResult}
    />
  );
}
