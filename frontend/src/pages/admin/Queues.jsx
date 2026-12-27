import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import { hasAccess } from "../../utils/adminAccess";
import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  changeAdminUserRole,
  getAdminBookings,
  getAdminUsers,
  setProviderSuspension,
} from "../../services/adminService";
import ReasonDialog from "../../components/admin/ReasonDialog";
import "./queues.css";

const PAGE_SIZE = 20;
const SUSPENSION_REASONS = [
  "policy_violation",
  "safety_concern",
  "fraud_or_misrepresentation",
  "repeated_complaints",
  "other",
];
const SUSPENSION_REASON_LABELS = {
  policy_violation: "Policy violation",
  safety_concern: "Safety concern",
  fraud_or_misrepresentation: "Fraud or misrepresentation",
  repeated_complaints: "Repeated complaints",
  other: "Other",
};

function AdminQueues() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isBookings = pathname.endsWith("/bookings");
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [actionTarget, setActionTarget] = useState(null);
  const [savingAction, setSavingAction] = useState(false);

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

  const openAction = (type, user) => setActionTarget({ type, user });

  const handleUserAction = async ({ reasonCode, reason, role }) => {
    if (!actionTarget) return;
    const { type, user } = actionTarget;
    try {
      setSavingAction(true);
      setError("");
      if (type === "role") {
        await changeAdminUserRole(user._id, { role, reason });
      } else {
        await setProviderSuspension(user._id, {
          suspended: true,
          reasonCode,
          reason,
        });
      }
      setActionTarget(null);
      await loadPage(1);
    } catch (actionError) {
      setError(
        actionError.response?.data?.message || "Unable to complete admin action."
      );
    } finally {
      setSavingAction(false);
    }
  };

  const reactivateProvider = async (user) => {
    if (!window.confirm(`Reactivate provider account for ${user.name}?`)) return;
    try {
      setSavingAction(true);
      await setProviderSuspension(user._id, { suspended: false });
      await loadPage(1);
    } catch (actionError) {
      setError(
        actionError.response?.data?.message || "Unable to reactivate provider."
      );
    } finally {
      setSavingAction(false);
    }
  };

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
          <h1><T>{isBookings ? "Booking Queue" : "User Queue"}</T></h1>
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
                  <th><T>Service</T></th>
                  <th><T>Customer</T></th>
                  <th><T>Provider</T></th>
                  <th><T>Status</T></th>
                  <th><T>Created</T></th>
                </tr>
              ) : (
                <tr>
                  <th><T>Name</T></th>
                  <th><T>Email</T></th>
                  <th><T>Role</T></th>
                  <th><T>Account status</T></th>
                  <th><T>Joined</T></th>
                  <th><T>Admin actions</T></th>
                </tr>
              )}
            </thead>
            <tbody>
              {items.map((item) =>
                isBookings ? (
                  <tr key={item._id}>
                    <td><Link to={"/admin/jobs/"+item._id}>{item.jobTitle || item.jobCategory || "Service booking"}</Link></td>
                    <td>{item.customer?.name || "Unknown"}</td>
                    <td>{item.provider?.name || "Unknown"}</td>
                    <td>{item.status}</td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                  </tr>
                ) : (
                  <tr key={item._id}>
                    <td><Link to={"/admin/people/"+item._id}>{item.name}</Link></td>
                    <td>{item.email}</td>
                    <td>{item.role === "admin" ? (item.adminLevel || "super")+" admin" : item.role}</td>
                    <td>
                      {item.isActive ? "Active" : "Inactive"}
                      {item.role === "provider" && item.providerVerification
                        ? ` · ${item.providerVerification}`
                        : ""}
                    </td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                    <td className="admin-queues-actions">
                      <Link to={"/admin/people/"+item._id}>Investigate</Link>
                      {hasAccess(user,"roles") && <button
                        type="button"
                        onClick={() => openAction("role", item)}
                        disabled={savingAction}
                      >
                        <T>Change role</T>
                      </button>}
                      {hasAccess(user,"providers") && item.role === "provider" &&
                        (item.isActive ? (
                          <button
                            type="button"
                            onClick={() => openAction("suspend", item)}
                            disabled={savingAction}
                          >
                            <T>Suspend</T>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => reactivateProvider(item)}
                            disabled={savingAction}
                          >
                            <T>Reactivate</T>
                          </button>
                        ))}
                    </td>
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
      {actionTarget && (
        <ReasonDialog
          key={`${actionTarget.type}-${actionTarget.user._id}`}
          title={
            actionTarget.type === "role"
              ? `Change ${actionTarget.user.name}'s role`
              : `Suspend ${actionTarget.user.name}`
          }
          description={
            actionTarget.type === "role"
              ? "Role changes revoke the user's existing sessions and are recorded in the audit log."
              : "Select a suspension category and add the reason. The provider will receive a saved notification."
          }
          reasonCodes={
            actionTarget.type === "suspend" ? SUSPENSION_REASONS : []
          }
          reasonLabels={SUSPENSION_REASON_LABELS}
          roleOptions={
            actionTarget.type === "role"
              ? [
                  { value: "customer", label: "Customer" },
                  { value: "provider", label: "Provider" },
                  { value: "admin", label: "Administrator" },
                ]
              : []
          }
          initialRole={actionTarget.user.role}
          submitLabel={
            actionTarget.type === "role" ? "Change role" : "Suspend provider"
          }
          saving={savingAction}
          onCancel={() => setActionTarget(null)}
          onSubmit={handleUserAction}
        />
      )}
    </section>
  );
}

export default AdminQueues;
