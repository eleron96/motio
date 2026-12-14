import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { t } from '@lingui/macro';
import { Input } from '@/shared/ui/input';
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
  mobile?: boolean;
  openAbove?: boolean;
  className?: string;
  limit?: number;
} & (
  | { field: 'name'; onPick: (person: KnownPerson) => void }
  | { field: ContactValueField; onPick?: never }
);

const DEFAULT_LIMIT = 6;

/** MobileFormSheet already follows the keyboard. Keep the list inside its
 * visible area as the sheet resizes or the user scrolls between fields. */
const useSheetPlacement = (active: boolean) => {
  const wrapper = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<{ above: boolean; maxHeight: number }>();
  useLayoutEffect(() => {
    if (!active) return;
    const field = wrapper.current;
    const sheet = field?.closest('[role="dialog"]');
    if (!field || !sheet) return;

    const update = () => {
      const bounds = sheet.getBoundingClientRect();
      if (!bounds.height) return;
      const rect = field.getBoundingClientRect();
      const above = rect.top - bounds.top;
      const below = bounds.bottom - rect.bottom;
      setPlacement({ above: above > below, maxHeight: Math.min(208, Math.max(above, below) - 8) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(sheet);
    sheet.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      sheet.removeEventListener('scroll', update);
    };
  }, [active]);
  return { wrapper, placement };
};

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
  mobile = false,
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
  const { wrapper, placement } = useSheetPlacement(mobile && showList);
  const above = mobile ? placement?.above : openAbove;
  const Field = mobile ? Input : 'input';

  const pick = (suggestion: KnownPerson | string) => {
    if (typeof suggestion === 'string') onChange(suggestion);
    else if (field === 'name') onPick(suggestion);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (highlight + step + suggestions.length) % suggestions.length;
      setHighlight(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: 'nearest' });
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
    <div className="relative" ref={wrapper}>
      <Field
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
        role={people.length ? 'combobox' : undefined}
        aria-label={placeholder}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={showList ? `${listId}-${highlight}` : undefined}
        aria-expanded={people.length ? showList : undefined}
        aria-autocomplete={people.length ? 'list' : undefined}
      />
      {showList && (
        <ul
          id={listId}
          className={`absolute left-0 right-0 z-10 max-h-52 overflow-y-auto overscroll-contain rounded-md border border-border bg-card py-1 shadow-lg ${above ? 'bottom-full mb-1' : 'top-full mt-1'}`}
          style={mobile ? { maxHeight: placement?.maxHeight } : undefined}
          role="listbox"
          aria-label={placeholder}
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
                  // Keep focus on the input. On touch screens wait for a completed
                  // tap so a swipe through a long list never selects an option.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    if (!mobile) pick(suggestion);
                  }}
                  onClick={mobile ? () => pick(suggestion) : undefined}
                  onMouseEnter={() => setHighlight(index)}
                  className={`flex w-full flex-col items-start justify-center px-2 py-1 text-left ${mobile ? 'min-h-11 text-sm' : 'text-[12px]'} ${
                    index === highlight ? 'bg-muted' : 'hover:bg-muted/60'
                  }`}
                >
                  <span className="max-w-full break-words font-medium leading-tight">{label}</span>
                  {secondary && (
                    <span className={`max-w-full truncate text-muted-foreground ${mobile ? 'text-xs' : 'text-[10px]'}`}>{secondary}</span>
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
