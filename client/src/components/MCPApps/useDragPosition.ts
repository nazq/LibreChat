import { useCallback, useRef, useState } from 'react';

interface Position {
  x: number;
  y: number;
}

/**
 * Lightweight hook for dragging an element by a handle.
 * Returns position state and a `handleMouseDown` to attach to the drag handle.
 */
export function useDragPosition(initial: Position = { x: 100, y: 100 }) {
  const [position, setPosition] = useState<Position>(initial);
  const dragging = useRef(false);
  const offset = useRef<Position>({ x: 0, y: 0 });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Only left button
      if (e.button !== 0) {
        return;
      }
      e.preventDefault();
      dragging.current = true;
      offset.current = {
        x: e.clientX - position.x,
        y: e.clientY - position.y,
      };

      const onMouseMove = (ev: MouseEvent) => {
        if (!dragging.current) {
          return;
        }
        setPosition({
          x: ev.clientX - offset.current.x,
          y: ev.clientY - offset.current.y,
        });
      };

      const onMouseUp = () => {
        dragging.current = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [position],
  );

  return { position, handleMouseDown, setPosition };
}
