import { useId, useMemo, useState } from 'react';
import './SearchableSelect.css';

export default function SearchableSelect({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  loading = false,
  error = '',
  emptyMessage = 'No matching options.',
  required = false,
}) {
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const filteredOptions = useMemo(() => {
    const query = String(value || '').trim().toLocaleLowerCase();
    return options.filter(option => option.label.toLocaleLowerCase().includes(query));
  }, [options, value]);

  function choose(option) {
    onChange(option, option.label);
    setIsOpen(false);
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex(index => Math.min(index + 1, filteredOptions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && isOpen && filteredOptions[activeIndex]) {
      event.preventDefault();
      choose(filteredOptions[activeIndex]);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  }

  return (
    <div className="searchable-select">
      <input
        className="form-input"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-invalid={Boolean(error)}
        autoComplete="off"
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKeyDown}
        onChange={event => {
          onChange(null, event.target.value);
          setActiveIndex(0);
          setIsOpen(true);
        }}
      />
      {isOpen && !disabled && (
        <div className="searchable-select-menu" id={listId} role="listbox">
          {loading ? (
            <div className="searchable-select-message">Loading options…</div>
          ) : error ? (
            <div className="searchable-select-message searchable-select-error">{error}</div>
          ) : filteredOptions.length ? (
            filteredOptions.map((option, index) => (
              <button
                type="button"
                role="option"
                aria-selected={value === option.label}
                className={`searchable-select-option${index === activeIndex ? ' active' : ''}`}
                key={option.id}
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
              >
                {option.label}
              </button>
            ))
          ) : (
            <div className="searchable-select-message">{emptyMessage}</div>
          )}
        </div>
      )}
    </div>
  );
}
