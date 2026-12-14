import React, { useId, useMemo, useState } from 'react';
import { t } from '@lingui/macro';
import {
  matchContactValues,
  MIN_CONTACT_QUERY_LENGTH,
  type ContactDetails,
  type ContactValueField,
} from '@/shared/domain/contactSuggestions';
import { matchKnownPeople, mergeKnownPeople, personKey, type KnownPerson } from '@/features/projects/lib/knownPeople';

type PersonSuggestFieldProps = {
  value: string;
  onChange: (value: string) => void;
  people?: readonly ContactDetails[];
  placeholder: string;
  type?: 'text' | 'email' | 'tel';
  autoFocus?: boolean;
  openAbove?: boolean;
  className?: string;
  limit?: number;
} & (
  | { field: 'name'; onPick: (person: KnownPerson) => void }
  | { field: ContactValueField; onPick?: never }
);

const DEFAULT_LIMIT = 6;

/**
 * Deliberately self-contained (no Popover/Command): it renders inside a Radix
 * DropdownMenu in TeamBlock, and nesting another floating layer there is
 * fragile. Keyboard events are stopped from bubbling so the host menu/form
 * doesn't also act on Arrow/Enter/Escape while the suggestion list is open.
 */
export const PersonSuggestField: React.FC<PersonSuggestFieldProps> = ({
  field,
  value,
  onChange,
  onPick,
  people = [],
  placeholder,
  type = 'text',
  autoFocus,
  openAbove,
  className,
  limit = DEFAULT_LIMIT,
}) => {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const knownPeople = useMemo(() => field === 'name' ? mergeKnownPeople(people) : [], [field, people]);
  const suggestions = useMemo(() => {
    if (!open || !people.length) return [];
    if (field !== 'name') return matchContactValues(people, field, value, limit);
    const trimmed = value.trim();
    if (trimmed.length < MIN_CONTACT_QUERY_LENGTH) return [];
    const matches = matchKnownPeople(knownPeople, trimmed);
    if (matches.length === 1 && matches[0].name.toLowerCase() === trimmed.toLowerCase()) return [];
    return matches.slice(0, limit);
  }, [open, field, people, knownPeople, value, limit]);

  const showList = suggestions.length > 0;

  const pick = (suggestion: KnownPerson | string) => {
    if (typeof suggestion === 'string') onChange(suggestion);
    else if (field === 'name') onPick(suggestion);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      // Only consume Enter when a suggestion is highlighted; otherwise let the
      // surrounding form submit as usual.
      const suggestion = suggestions[highlight];
      if (suggestion) {
        event.preventDefault();
        event.stopPropagation();
        pick(suggestion);
      }
    } else if (event.key === 'Escape') {
      // Close the list first instead of letting the form's Escape (cancel) fire.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        type={type}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => {
          setOpen(true);
          setHighlight(0);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        // Always full-width: the input sits inside a `relative` wrapper (not a
        // flex child), so without this it shrinks to its intrinsic size and
        // looks narrower than the sibling fields.
        className={`w-full ${className ?? ''}`}
        role="combobox"
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={showList ? `${listId}-${highlight}` : undefined}
        aria-expanded={showList}
        aria-autocomplete="list"
      />
      {showList && (
        <ul
          id={listId}
          className={`absolute left-0 right-0 z-10 max-h-52 overflow-auto rounded-md border border-border bg-card py-1 shadow-lg ${openAbove ? 'bottom-full mb-1' : 'top-full mt-1'}`}
          role="listbox"
        >
          <li role="presentation" className="px-2 pb-1 pt-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t`Previously entered`}
          </li>
          {suggestions.map((suggestion, index) => {
            const isValue = typeof suggestion === 'string';
            const label = isValue ? suggestion : suggestion.name;
            const secondary = isValue ? null : [suggestion.company, suggestion.tag, suggestion.role, suggestion.email]
              .filter(Boolean).join(' · ');
            return (
              <li role="presentation" key={isValue ? suggestion : personKey(suggestion)}>
                <button
                  type="button"
                  role="option"
                  id={`${listId}-${index}`}
                  aria-selected={index === highlight}
                  tabIndex={-1}
                  // onMouseDown (not onClick) so the pick fires before input blur.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(suggestion);
                  }}
                  onMouseEnter={() => setHighlight(index)}
                  className={`flex w-full flex-col items-start gap-0 px-2 py-1 text-left ${
                    index === highlight ? 'bg-muted' : 'hover:bg-muted/60'
                  }`}
                >
                  <span className="max-w-full break-words text-[12px] font-medium leading-tight">{label}</span>
                  {secondary && (
                    <span className="max-w-full truncate text-[10px] text-muted-foreground">{secondary}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
