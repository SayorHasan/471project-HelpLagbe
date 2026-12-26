import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
import { getAdminAuditLogs } from "../../services/adminService";
import "./queues.css";

const PAGE_SIZE = 20;

function AuditLogs() {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getAdminAuditLogs({ page: 1, limit: PAGE_SIZE })
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setPage(data.page);
        setTotalPages(data.totalPages);
        setError("");
      })
      .catch((loadError) => {
        if (!active) return;
        setError(
          loadError.response?.data?.message || "Unable to load the audit log."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const loadMore = useCallback(async () => {
    try {
      setLoadingMore(true);
      const data = await getAdminAuditLogs({
        page: page + 1,
        limit: PAGE_SIZE,
      });
      setItems((current) => [...current, ...data.items]);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setError("");
    } catch (loadError) {
      setError(
        loadError.response?.data?.message || "Unable to load the audit log."
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [page]);

  return (
    <section className="admin-queues">
      <header className="admin-queues-heading">
        <div>
          <span className="dashboard-eyebrow">ADMINISTRATION</span>
          <h1><T>Audit Log</T></h1>
          <p>Append-only history of sensitive administration actions.</p>
        </div>
      </header>

      {error && <p className="admin-queues-error" role="alert">{error}</p>}
      {loading ? (
        <p className="admin-queues-message">Loading audit entries…</p>
      ) : items.length === 0 ? (
        <p className="admin-queues-message">No audit entries yet.</p>
      ) : (
        <div className="admin-queues-table-wrap">
          <table className="admin-queues-table">
            <thead>
              <tr>
                <th><T>Time</T></th>
                <th><T>Administrator</T></th>
                <th><T>Action</T></th>
                <th><T>Target</T></th>
                <th><T>Reason</T></th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry) => (
                <tr key={entry._id}>
                  <td>{new Date(entry.timestamp).toLocaleString()}</td>
                  <td>{entry.actorId?.name || "Unknown admin"}</td>
                  <td>{entry.action}</td>
                  <td>{entry.targetType} · {entry.targetId}</td>
                  <td>{entry.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && page < totalPages && (
        <button
          type="button"
          className="admin-queues-load-more"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </section>
  );
}

export default AuditLogs;
