import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import MCPAppContainer from './MCPAppContainer';
import { useDragPosition } from './useDragPosition';

type ViewMode = 'inline' | 'expanded' | 'detached';

const DETACHED_DEFAULT_WIDTH = 700;
const DETACHED_DEFAULT_HEIGHT = 500;

interface MCPAppChromeProps {
  resourceHtml: string;
  resourceUri: string;
  serverName: string;
  toolResult?: unknown;
}

export default function MCPAppChrome({
  resourceHtml,
  resourceUri,
  serverName,
  toolResult,
}: MCPAppChromeProps) {
  const [mode, setMode] = useState<ViewMode>('inline');
  const [detachedSize, setDetachedSize] = useState({
    width: DETACHED_DEFAULT_WIDTH,
    height: DETACHED_DEFAULT_HEIGHT,
  });
  const { position, handleMouseDown } = useDragPosition({
    x: Math.max(0, (window.innerWidth - DETACHED_DEFAULT_WIDTH) / 2),
    y: Math.max(0, (window.innerHeight - DETACHED_DEFAULT_HEIGHT) / 2),
  });

  const toggleExpand = useCallback(() => {
    setMode((prev) => (prev === 'expanded' ? 'inline' : 'expanded'));
  }, []);

  const toggleDetach = useCallback(() => {
    setMode((prev) => (prev === 'detached' ? 'inline' : 'detached'));
  }, []);

  const close = useCallback(() => {
    setMode('inline');
  }, []);

  const detachedRef = useRef<HTMLDivElement>(null);

  // Track user resizes of the detached panel via ResizeObserver
  useEffect(() => {
    if (mode !== 'detached') {
      return;
    }
    const el = detachedRef.current;
    if (!el) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setDetachedSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode]);

  const label = serverName || 'MCP App';

  // Chrome header bar — shared across all modes
  const header = (
    <div
      className="flex items-center justify-between border-b border-border-medium bg-surface-secondary px-3 py-1.5"
      onMouseDown={mode === 'detached' ? handleMouseDown : undefined}
      style={mode === 'detached' ? { cursor: 'grab' } : undefined}
    >
      <span className="select-none truncate text-xs font-medium text-text-secondary">{label}</span>
      <div className="flex items-center gap-1">
        {/* Expand / collapse */}
        <button
          type="button"
          onClick={toggleExpand}
          className="rounded p-1 text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
          title={mode === 'expanded' ? 'Collapse' : 'Expand'}
        >
          {mode === 'expanded' ? (
            <CollapseIcon />
          ) : (
            <ExpandIcon />
          )}
        </button>
        {/* Detach / reattach */}
        <button
          type="button"
          onClick={toggleDetach}
          className="rounded p-1 text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
          title={mode === 'detached' ? 'Reattach' : 'Pop out'}
        >
          {mode === 'detached' ? (
            <AttachIcon />
          ) : (
            <DetachIcon />
          )}
        </button>
        {/* Close (only in expanded/detached) */}
        {mode !== 'inline' && (
          <button
            type="button"
            onClick={close}
            className="rounded p-1 text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
            title="Close"
          >
            <CloseIcon />
          </button>
        )}
      </div>
    </div>
  );

  const container = (
    <MCPAppContainer
      resourceHtml={resourceHtml}
      resourceUri={resourceUri}
      serverName={serverName}
      toolResult={toolResult}
      heightOverride={mode !== 'inline' ? '100%' : undefined}
    />
  );

  // --- Inline mode ---
  if (mode === 'inline') {
    return (
      <div className="my-2 w-full overflow-hidden rounded-lg border border-border-medium">
        {header}
        {container}
      </div>
    );
  }

  // --- Expanded mode (modal overlay) ---
  if (mode === 'expanded') {
    return createPortal(
      <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/50">
        <div className="flex h-[90vh] w-[90vw] flex-col overflow-hidden rounded-xl border border-border-medium bg-surface-primary shadow-2xl">
          {header}
          <div className="flex-1 overflow-hidden">
            {container}
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // --- Detached mode (floating, draggable, resizable) ---
  return createPortal(
    <div
      ref={detachedRef}
      className="fixed z-[998] flex flex-col overflow-hidden rounded-xl border border-border-medium bg-surface-primary shadow-2xl"
      style={{
        left: position.x,
        top: position.y,
        width: detachedSize.width,
        height: detachedSize.height,
        resize: 'both',
        minWidth: 320,
        minHeight: 240,
      }}
    >
      {header}
      <div className="flex-1 overflow-hidden">
        {container}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Icons (14x14 SVG) ---------- */

function ExpandIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function CollapseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function DetachIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function AttachIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
