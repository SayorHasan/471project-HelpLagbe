import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { getProfessionalSuggestions } from "../../services/professionalService";
import "./professionalKeywordInput.css";

export default function ProfessionalKeywordInput({
  id, value, onChange, onSelect, placeholder,
}) {
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState({ query: "", items: [] });
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = value.trim();
  const items = response.query === query ? response.items : [];
  const expanded = open && items.length > 0;
  const listId = `${id}-suggestions`;

  useEffect(() => {
    if (!open || !query) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const suggestions = await getProfessionalSuggestions(query, controller.signal);
        if (!controller.signal.aborted) {
          setResponse({ query, items: suggestions });
        }
      } catch {
        // A failed suggestion request must not prevent ordinary keyword search.
        if (!controller.signal.aborted) setResponse({ query, items: [] });
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  useEffect(() => {
    if (expanded && activeIndex >= 0) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, expanded, listId]);

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const choose = (item) => {
    close();
    onChange(item);
    onSelect(item);
  };

  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!items.length) return;
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => event.key === "ArrowDown"
        ? (index + 1) % items.length
        : (index <= 0 ? items.length - 1 : index - 1));
    } else if (event.key === "Enter") {
      if (expanded && items[activeIndex]) {
        event.preventDefault();
        choose(items[activeIndex]);
      } else {
        close();
      }
    }
  };

  return (
    <div className="professional-keyword-input">
      <input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        maxLength={100}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && items[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onChange={(event) => {
          onChange(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {expanded && (
        <ul className="professional-keyword-suggestions" id={listId} role="listbox" aria-label="Search suggestions">
          {items.map((item, index) => (
            <li
              id={`${listId}-${index}`}
              key={item}
              role="option"
              aria-selected={activeIndex === index}
              className={activeIndex === index ? "is-active" : ""}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
            >
              <Search size={15} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
