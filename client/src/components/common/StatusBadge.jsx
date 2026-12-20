function StatusBadge({ label, variant = 'secondary', icon: Icon }) {
  return (
    <span className={`badge text-bg-${variant} d-inline-flex align-items-center gap-1 px-2 py-1`}>
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}
      <span>{label}</span>
    </span>
  );
}

export default StatusBadge;
