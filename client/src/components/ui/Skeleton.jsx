export function Skeleton({ width = '100%', height = '16px', className = '' }) {
  return (
    <div
      className={`id-skeleton ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="p-4 d-flex flex-column gap-3" aria-label="Loading incidents">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="d-flex align-items-center justify-content-between gap-3">
          <div className="d-flex flex-column gap-2" style={{ flex: 2 }}>
            <Skeleton width="65%" height="14px" />
            <Skeleton width="40%" height="11px" />
          </div>
          <Skeleton width="76px" height="24px" />
          <Skeleton width="90px" height="24px" />
          <Skeleton width="100px" height="14px" />
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
