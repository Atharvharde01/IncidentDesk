import { Link } from 'react-router-dom';

function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  iconOnly = false,
  leftIcon: LeftIcon = null,
  rightIcon: RightIcon = null,
  to = null,
  type = 'button',
  className = '',
  ...rest
}) {
  const classes = [
    'id-btn',
    `id-btn-${variant}`,
    size === 'sm' ? 'id-btn-sm' : '',
    size === 'lg' ? 'id-btn-lg' : '',
    iconOnly ? 'id-btn-icon' : '',
    fullWidth ? 'id-btn-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {loading ? (
        <span className="id-spinner" aria-hidden="true" />
      ) : LeftIcon ? (
        <LeftIcon size={size === 'sm' ? 14 : 16} aria-hidden="true" />
      ) : null}
      {children ? <span>{children}</span> : null}
      {!loading && RightIcon ? (
        <RightIcon size={size === 'sm' ? 14 : 16} aria-hidden="true" />
      ) : null}
    </>
  );

  if (to && !disabled && !loading) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {content}
    </button>
  );
}

export default Button;
