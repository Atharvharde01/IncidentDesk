import { AlertCircle } from 'lucide-react';

export function Input({
  id,
  label,
  required = false,
  helperText = null,
  error = null,
  leftIcon: LeftIcon = null,
  rightAction = null,
  className = '',
  ...rest
}) {
  const errorId = error ? `${id}-error` : undefined;
  const helperId = helperText && !error ? `${id}-helper` : undefined;

  return (
    <div className={`id-field ${className}`.trim()}>
      {label ? (
        <label htmlFor={id} className="id-label">
          <span>{label}</span>
          {required ? (
            <span className="id-required-star" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="id-input-wrap">
        {LeftIcon ? (
          <span className="id-input-icon-left" aria-hidden="true">
            <LeftIcon size={16} />
          </span>
        ) : null}
        <input
          id={id}
          className={[
            'id-input',
            LeftIcon ? 'has-left-icon' : '',
            rightAction ? 'has-right-action' : '',
            error ? 'is-invalid' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId || helperId}
          {...rest}
        />
        {rightAction}
      </div>

      {error ? (
        <span id={errorId} className="id-error-text" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </span>
      ) : helperText ? (
        <span id={helperId} className="id-helper-text">
          {helperText}
        </span>
      ) : null}
    </div>
  );
}

export function Select({
  id,
  label,
  required = false,
  helperText = null,
  error = null,
  options = [],
  placeholder = null,
  className = '',
  ...rest
}) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className={`id-field ${className}`.trim()}>
      {label ? (
        <label htmlFor={id} className="id-label">
          <span>{label}</span>
          {required ? (
            <span className="id-required-star" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <select
        id={id}
        className={`id-select ${error ? 'is-invalid' : ''}`.trim()}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={errorId}
        {...rest}
      >
        {placeholder !== null ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => {
          const value = typeof opt === 'string' ? opt : opt.value;
          const text = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>

      {error ? (
        <span id={errorId} className="id-error-text" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </span>
      ) : helperText ? (
        <span className="id-helper-text">{helperText}</span>
      ) : null}
    </div>
  );
}

export function Textarea({
  id,
  label,
  required = false,
  helperText = null,
  error = null,
  maxLength = null,
  value = '',
  className = '',
  ...rest
}) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className={`id-field ${className}`.trim()}>
      {label ? (
        <div className="d-flex align-items-center justify-content-between gap-2">
          <label htmlFor={id} className="id-label">
            <span>{label}</span>
            {required ? (
              <span className="id-required-star" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
          {maxLength ? (
            <span className="id-helper-text id-tabular">
              {String(value).length}/{maxLength}
            </span>
          ) : null}
        </div>
      ) : null}

      <textarea
        id={id}
        value={value}
        maxLength={maxLength || undefined}
        className={`id-textarea ${error ? 'is-invalid' : ''}`.trim()}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={errorId}
        {...rest}
      />

      {error ? (
        <span id={errorId} className="id-error-text" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </span>
      ) : helperText ? (
        <span className="id-helper-text">{helperText}</span>
      ) : null}
    </div>
  );
}
