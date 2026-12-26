import { T } from "../../Language";
import { useMemo, useRef, useState } from "react";
import { CheckCircle2, Circle, Search, X } from "lucide-react";
import "./bookingSelector.css";

const pageSize = 10;
const statuses = {
  "in-progress": "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
  confirmed: "Confirmed",
};
const filters = ["all", "in-progress", "completed", "cancelled"];
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
});
const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka",
});
const title = (item) => item.jobTitle || item.request?.title || item.jobCategory || item.request?.category || "Service";
const party = (item, role) => (role === "provider" ? item.customer : item.provider)?.name;

function BookingSummary({ item, role }) {
  const date = new Date(item.startTime || item.createdAt);
  const name = party(item, role);
  return (
    <>
      <span className="cp-job-heading">
        <span><strong>{title(item)}</strong>{name && ` with ${name}`}</span>
        <span className="cp-job-status" data-status={item.status}>{statuses[item.status]}</span>
      </span>
      <span className="cp-job-meta">
        <span>{Number.isNaN(date.getTime()) ? "Date unavailable" : `${dateFormat.format(date)}, ${timeFormat.format(date)}`}</span>
        <strong>{item.agreedPrice == null ? "Price unavailable" : `৳${Number(item.agreedPrice).toLocaleString("en-BD")}`}</strong>
        <span>#{item._id.slice(-8).toUpperCase()}</span>
      </span>
    </>
  );
}

function BookingList({ bookings, role, onSelect }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(pageSize);
  const list = useRef(null);
  const index = useMemo(() => bookings.map((item) => ({
    item,
    text: [title(item), item.jobCategory, item.request?.category, party(item, role), item._id]
      .join(" ").toLowerCase(),
  })), [bookings, role]);
  const matches = useMemo(() => {
    const terms = query.trim().toLowerCase().replace(/^#/, "").split(/\s+/);
    return index.filter(({ item, text }) =>
      (filter === "all" || item.status === filter) && terms.every((term) => text.includes(term))
    );
  }, [index, query, filter]);

  const resetList = () => {
    setLimit(pageSize);
    list.current.scrollTop = 0;
  };
  return (
    <>
      <div className="cp-job-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search by name, service, or booking ID"
          placeholder="Search by name, service, or booking ID…"
          value={query}
          onChange={(event) => { setQuery(event.target.value); resetList(); }}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
        />
      </div>
      <div className="cp-job-filters" role="group" aria-label="Filter bookings">
        {filters.map((value) => (
          <button type="button" key={value} aria-pressed={filter === value}
            onClick={() => { setFilter(value); resetList(); }}>
            {value === "all" ? "All Recent" : statuses[value]}
          </button>
        ))}
      </div>
      <span role="status" className="cp-job-count">
        {matches.length ? `Showing ${Math.min(limit, matches.length)} of ${matches.length} · Recent activity first`
          : "No matches. Try another name or filter."}
      </span>
      <div ref={list} className="cp-job-list">
        {matches.slice(0, limit).map(({ item }) => (
          <button type="button" className="cp-job" key={item._id} onClick={() => onSelect(item._id)}>
            <BookingSummary item={item} role={role} />
          </button>
        ))}
        {limit < matches.length && (
          <button type="button" className="cp-job-more" onClick={() => {
            setLimit(limit + pageSize);
            requestAnimationFrame(() => list.current?.children[limit]?.focus());
          }}><T>Load more bookings</T></button>
        )}
      </div>
    </>
  );
}

export default function BookingSelector({ bookings, role, bookingId, selected, onSelect, error, disabled }) {
  const picker = useRef(null);
  const change = (id) => {
    onSelect(id);
    requestAnimationFrame(() => picker.current?.querySelector(id ? ".cp-job-change" : "input")?.focus());
  };
  const Icon = bookingId ? Circle : CheckCircle2;
  return (
    <fieldset className="cp-picker" ref={picker} disabled={disabled}>
      <legend>Related booking (optional)</legend>
      <button type="button" className="cp-job-none" aria-pressed={!bookingId} onClick={() => onSelect("")}>
        <Icon size={17} aria-hidden="true" /> <T>Not about a specific booking</T>
      </button>
      {error ? <span role="alert">{error}</span>
        : !bookings ? <span role="status">Loading bookings…</span>
        : selected ? (
          <div className="cp-job cp-job-selected">
            <div className="cp-job-heading">
              <strong>Selected booking</strong>
              <button type="button" className="cp-job-change" onClick={() => change("")}>
                <X size={15} aria-hidden="true" /> <T>Change</T>
              </button>
            </div>
            <BookingSummary item={selected} role={role} />
          </div>
        ) : (
          <>
            {bookingId && <span role="alert">Booking unavailable. Choose another booking or select “Not about a specific booking”.</span>}
            {bookings.length ? <BookingList bookings={bookings} role={role} onSelect={change} />
              : <span>No bookings yet.</span>}
          </>
        )}
    </fieldset>
  );
}
