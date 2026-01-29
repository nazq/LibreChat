/**
 * MCPAppBridge — JSON-RPC 2.0 over postMessage for MCP App iframes.
 *
 * Handles the handshake (ui/initialize), proxies tool calls, and pushes
 * tool results into the iframe once it signals readiness.
 */

/* ---------- JSON-RPC types ---------- */

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: Record<string, unknown>;
}

/* ---------- Bridge config ---------- */

export interface MCPAppBridgeConfig {
  iframe: HTMLIFrameElement;
  serverName: string;
  onToolCall: (toolName: string, args: Record<string, unknown>) => Promise<unknown>;
  onOpenLink?: (url: string) => void;
  onLog?: (level: string, message: string) => void;
  onSizeChanged?: (width: number, height: number) => void;
}

/* ---------- Bridge ---------- */

export class MCPAppBridge {
  private iframe: HTMLIFrameElement;
  private config: MCPAppBridgeConfig;
  private messageHandler: (event: MessageEvent) => void;
  private initialized = false;
  private pendingResults: JsonRpcNotification[] = [];

  constructor(config: MCPAppBridgeConfig) {
    this.config = config;
    this.iframe = config.iframe;
    this.messageHandler = this.onMessage.bind(this);
    window.addEventListener('message', this.messageHandler);
  }

  /* ---------- Incoming ---------- */

  private onMessage(event: MessageEvent): void {
    // Only accept messages from the iframe
    if (event.source !== this.iframe.contentWindow) {
      return;
    }

    const data = event.data;
    if (!data || data.jsonrpc !== '2.0') {
      return;
    }

    if ('id' in data && 'method' in data) {
      // Request
      this.handleRequest(data as JsonRpcRequest);
    } else if (!('id' in data) && 'method' in data) {
      // Notification
      this.handleNotification(data as JsonRpcNotification);
    }
    // Responses from the iframe are not expected in this direction
  }

  private async handleRequest(request: JsonRpcRequest): Promise<void> {
    let response: JsonRpcResponse;

    try {
      switch (request.method) {
        case 'ui/initialize':
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: this.handleInitialize(),
          };
          break;

        case 'tools/call': {
          const params = request.params as
            | { name: string; arguments?: Record<string, unknown> }
            | undefined;
          if (!params?.name) {
            response = {
              jsonrpc: '2.0',
              id: request.id,
              error: { code: -32602, message: 'Missing tool name' },
            };
            break;
          }
          const result = await this.config.onToolCall(params.name, params.arguments ?? {});
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result,
          };
          break;
        }

        case 'ui/open-link': {
          const params = request.params as { url?: string } | undefined;
          if (params?.url) {
            this.config.onOpenLink?.(params.url);
          }
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {},
          };
          break;
        }

        default:
          response = {
            jsonrpc: '2.0',
            id: request.id,
            error: { code: -32601, message: `Method not found: ${request.method}` },
          };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      response = {
        jsonrpc: '2.0',
        id: request.id,
        error: { code: -32000, message },
      };
    }

    this.send(response);
  }

  private handleNotification(notification: JsonRpcNotification): void {
    switch (notification.method) {
      case 'notifications/message': {
        const params = notification.params as { level?: string; data?: string } | undefined;
        this.config.onLog?.(params?.level ?? 'info', params?.data ?? '');
        break;
      }
      case 'ui/notifications/size-changed': {
        const params = notification.params as
          | { width?: number; height?: number }
          | undefined;
        if (params?.width != null && params?.height != null) {
          this.config.onSizeChanged?.(params.width, params.height);
        }
        break;
      }
      default:
        // Unknown notifications are silently ignored
        break;
    }
  }

  /* ---------- Handshake ---------- */

  private handleInitialize(): Record<string, unknown> {
    this.initialized = true;

    // Flush any tool results that arrived before init
    for (const pending of this.pendingResults) {
      this.send(pending);
    }
    this.pendingResults = [];

    return {
      protocolVersion: '2026-01-26',
      hostInfo: {
        name: 'LibreChat',
        version: '1.0.0',
      },
      hostCapabilities: {
        tools: true,
        notifications: true,
      },
      hostContext: {
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        locale: navigator.language,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    };
  }

  /* ---------- Outgoing ---------- */

  /** Push a tool result into the iframe. Queued if iframe hasn't initialized yet. */
  pushToolResult(toolCallId: string, result: unknown): void {
    const notification: JsonRpcNotification = {
      jsonrpc: '2.0',
      method: 'ui/notifications/tool-result',
      params: {
        toolCallId,
        result,
      },
    };

    if (!this.initialized) {
      this.pendingResults.push(notification);
      return;
    }

    this.send(notification);
  }

  private send(message: JsonRpcResponse | JsonRpcNotification): void {
    this.iframe.contentWindow?.postMessage(message, '*');
  }

  /* ---------- Lifecycle ---------- */

  destroy(): void {
    window.removeEventListener('message', this.messageHandler);
    this.pendingResults = [];
  }
}
