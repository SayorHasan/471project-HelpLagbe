import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getAdminBookings, getAdminUsers } from "../../services/adminService";
import "./queues.css";

const PAGE_SIZE = 20;

function AdminQueues() {
  const { pathname } = useLocation();
  const isBookings = pathname.endsWith("/bookings");
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const loadPage = useCallback(async (page = 1, append = false) => {
    try {
      if (append) setLoadingMore(true);
      else setLoading(true);
      const params = { page, limit: PAGE_SIZE };
      if (filter) params[isBookings ? "status" : "role"] = filter;
      const data = isBookings
        ? await getAdminBookings(params)
        : await getAdminUsers(params);
      const pageItems = data.items || [];
      setItems((current) => (append ? [...current, ...pageItems] : pageItems));
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      });
      setError("");
    } catch (loadError) {
      setError(
        loadError.response?.data?.message ||
          `Unable to load ${isBookings ? "bookings" : "users"}.`
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [filter, isBookings]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPage();
    });
    return () => {
      active = false;
    };
  }, [loadPage]);

  return (
    <section className="admin-queues">
      <header className="admin-queues-heading">
        <div>
          <span className="dashboard-eyebrow">ADMINISTRATION</span>
          <h1>{isBookings ? "Booking Queue" : "User Queue"}</h1>
          <p>
            {isBookings
              ? "Review recent platform bookings."
              : "Review registered platform accounts."}
          </p>
        </div>
        <label>
          <span>{isBookings ? "Booking status" : "User role"}</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">All</option>
            {isBookings ? (
              <>
                <option value="confirmed">Confirmed</option>
                <option value="in-progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </>
            ) : (
              <>
                <option value="customer">Customers</option>
                <option value="provider">Providers</option>
                <option value="admin">Admins</option>
              </>
            )}
          </select>
        </label>
      </header>

      <p className="admin-queues-total">{pagination.total} total records</p>
      {error && <p className="admin-queues-error" role="alert">{error}</p>}
      {loading ? (
        <p className="admin-queues-message">Loading…</p>
      ) : items.length === 0 ? (
        <p className="admin-queues-message">No records found.</p>
      ) : (
        <div className="admin-queues-table-wrap">
          <table className="admin-queues-table">
            <thead>
              {isBookings ? (
                <tr>
                  <th>Service</th>
                  <th>Customer</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              ) : (
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Account status</th>
                  <th>Joined</th>
                </tr>
              )}
            </thead>
            <tbody>
              {items.map((item) =>
                isBookings ? (
                  <tr key={item._id}>
                    <td>{item.jobTitle || item.jobCategory || "Service booking"}</td>
                    <td>{item.customer?.name || "Unknown"}</td>
                    <td>{item.provider?.name || "Unknown"}</td>
                    <td>{item.status}</td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                  </tr>
                ) : (
                  <tr key={item._id}>
                    <td>{item.name}</td>
                    <td>{item.email}</td>
                    <td>{item.role}</td>
                    <td>
                      {item.isActive ? "Active" : "Inactive"}
                      {item.role === "provider" && item.providerVerification
                        ? ` · ${item.providerVerification}`
                        : ""}
                    </td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
      {!loading && pagination.page < pagination.totalPages && (
        <button
          type="button"
          className="admin-queues-load-more"
          onClick={() => loadPage(pagination.page + 1, true)}
          disabled={loadingMore}
        >
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </section>
  );
}

export default AdminQueues;
