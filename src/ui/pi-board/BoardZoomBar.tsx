import s from './pi-board.module.css';
export function BoardZoomBar({
  zoom,
  set,
  fit,
}: {
  zoom: number;
  set: (n: number) => void;
  fit: () => void;
}) {
  const levels = [0.5, 0.75, 1, 1.25];
  return (
    <div className={s.zoom}>
      <button
        aria-label="Zoom out"
        disabled={zoom <= 0.5}
        onClick={() => set(levels.filter((z) => z < zoom).at(-1) ?? 0.5)}
      >
        −
      </button>
      <button onClick={() => set(1)}>{Math.round(100 * zoom)}%</button>
      <button
        aria-label="Zoom in"
        disabled={zoom >= 1.25}
        onClick={() => set(levels.find((z) => z > zoom) ?? 1.25)}
      >
        +
      </button>
      <button onClick={fit}>Fit</button>
    </div>
  );
}
