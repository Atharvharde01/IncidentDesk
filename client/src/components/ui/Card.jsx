export function Card({ children, padded = false, className = '' }) {
  return (
    <section className={`id-card ${padded ? 'id-card-padded' : ''} ${className}`.trim()}>
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle = null, action = null, className = '' }) {
  return (
    <div className={`id-card-header ${className}`.trim()}>
      <div>
        <h2 className="id-card-title">{title}</h2>
        {subtitle ? <p className="id-card-subtitle">{subtitle}</p> : null}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function CardBody({ children, className = '' }) {
  return <div className={`id-card-body ${className}`.trim()}>{children}</div>;
}

export default Card;
