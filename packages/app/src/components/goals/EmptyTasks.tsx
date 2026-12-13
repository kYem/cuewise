const SKETCH_ROWS = [
  { y: 4, lineWidth: 72, opacity: 0.9 },
  { y: 30, lineWidth: 56, opacity: 0.55 },
  { y: 56, lineWidth: 40, opacity: 0.3 },
] as const;

export function EmptyTasks({ note }: { note?: string }) {
  return (
    <div className="flex flex-col items-center py-5 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 112 76"
        className="w-28 h-[76px] mb-3 text-secondary"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
      >
        {SKETCH_ROWS.map(({ y, lineWidth, opacity }) => (
          <g key={y} opacity={opacity}>
            <circle cx={10} cy={y + 8} r={7} />
            <rect
              x={26}
              y={y + 5}
              width={lineWidth}
              height={6}
              rx={3}
              fill="currentColor"
              stroke="none"
              opacity={0.45}
            />
          </g>
        ))}
      </svg>
      <p className="text-sm text-secondary">Nothing planned yet</p>
      {note ? <p className="mt-1 text-xs text-tertiary">{note}</p> : null}
    </div>
  );
}
