<<<<<<< HEAD
import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import { hasAccess } from "../../utils/adminAccess";
import { T } from "../../Language";
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
=======
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
>>>>>>> 777ea14 (admin fix)
import {
  changeAdminUserRole,
  getAdminBookings,
  getAdminUsers,
  setUserSuspension,
} from "../../services/adminService";
import ReasonDialog from "../../components/admin/ReasonDialog";
import { refreshWorkspaceState } from "../../utils/workspaceState";
import { useAuth } from "../../context/useAuth";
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
  const { user: admin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isBookings = pathname.endsWith("/bookings");
  const filter = searchParams.get(isBookings ? "status" : "role") || "";
  const verification = !isBookings ? searchParams.get("verification") || "" : "";
  const accountStatus = !isBookings ? searchParams.get("status") || "" : "";
  const search = !isBookings ? searchParams.get("search") || "" : "";
  const requestVersion = useRef(0);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [actionTarget, setActionTarget] = useState(null);
  const [savingAction, setSavingAction] = useState(false);

  const loadPage = useCallback(async (page = 1, append = false, showLoading = true) => {
    const version = ++requestVersion.current;
    try {
      if (append) setLoadingMore(true);
      else if (showLoading) setLoading(true);
      const params = { page, limit: PAGE_SIZE };
      if (filter) params[isBookings ? "status" : "role"] = filter;
      if (verification) params.verification = verification;
      if (accountStatus) params.status = accountStatus;
      if (search.trim()) params.search = search.trim();
      const data = isBookings
        ? await getAdminBookings(params)
        : await getAdminUsers(params);
      if (version !== requestVersion.current) return;
      const pageItems = data.items || [];
      setItems((current) => (append ? [...current, ...pageItems] : pageItems));
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      });
      setError("");
    } catch (loadError) {
      if (version === requestVersion.current) {
        setError(
          loadError.response?.data?.message ||
            `Unable to load ${isBookings ? "bookings" : "users"}.`
        );
      }
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [accountStatus, filter, isBookings, search, verification]);

  const openAction = (type, user) => setActionTarget({ type, user });

  const applyUpdatedUser = (updated) => {
    if (!updated) return;
    setItems((current) => {
      if ((accountStatus === "active" && !updated.isActive) ||
          (accountStatus === "suspended" && updated.isActive)) {
        return current.filter((item) => item._id !== updated._id);
      }
      return current.map((item) => item._id === updated._id ? { ...item, ...updated } : item);
    });
  };

  const handleUserAction = async ({ reasonCode, reason, role }) => {
    if (!actionTarget) return;
    const { type, user } = actionTarget;
    try {
      setSavingAction(true);
      setError("");
      let updated;
      if (type === "role") {
        updated = (await changeAdminUserRole(user._id, { role, reason })).user;
      } else {
        updated = (await setUserSuspension(user._id, {
          suspended: true,
          reasonCode,
          reason,
        })).user;
      }
      applyUpdatedUser(updated);
      refreshWorkspaceState();
      setActionTarget(null);
      await loadPage(1, false, false);
    } catch (actionError) {
      setError(
        actionError.response?.data?.message || "Unable to complete admin action."
      );
    } finally {
      setSavingAction(false);
    }
  };

  const unsuspendUser = async (user) => {
    if (!window.confirm(`Unsuspend ${user.name}'s account?`)) return;
    try {
      setSavingAction(true);
      const data = await setUserSuspension(user._id, { suspended: false });
      applyUpdatedUser(data.user);
      refreshWorkspaceState();
      await loadPage(1, false, false);
    } catch (actionError) {
      setError(
        actionError.response?.data?.message || "Unable to unsuspend user."
      );
    } finally {
      setSavingAction(false);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadPage();
    }, search ? 250 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
      requestVersion.current += 1;
    };
  }, [loadPage, search]);

  const setQueueParam = (key, value) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  };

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
          <select value={filter} onChange={(event) => {
            const value = event.target.value;
            setSearchParams((current) => {
              const next = new URLSearchParams(current);
              if (value) next.set(isBookings ? "status" : "role", value);
              else next.delete(isBookings ? "status" : "role");
              if (!isBookings && value !== "provider") next.delete("verification");
              return next;
            });
          }}>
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
        {!isBookings && filter === "provider" && (
          <label>
            <span>Verification</span>
            <select value={verification} onChange={(event) => {
              const value = event.target.value;
              setSearchParams((current) => {
                const next = new URLSearchParams(current);
                if (value) next.set("verification", value);
                else next.delete("verification");
                return next;
              });
            }}>
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        )}
        {!isBookings && (
          <>
            <label>
              <span>Account status</span>
              <select value={accountStatus} onChange={(event) => setQueueParam("status", event.target.value)}>
                <option value="">All</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="flagged">Flagged Risk</option>
              </select>
            </label>
            <label className="admin-queues-search">
              <span>Search</span>
              <input type="search" placeholder="Name, email, phone, or IP" value={search}
                onChange={(event) => setQueueParam("search", event.target.value)} />
            </label>
          </>
        )}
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
<<<<<<< HEAD
                  <th><T>Name</T></th>
                  <th><T>Email</T></th>
                  <th><T>Role</T></th>
                  <th><T>Account status</T></th>
                  <th><T>Joined</T></th>
                  <th><T>Admin actions</T></th>
=======
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>IP addresses</th>
                  <th>Role</th>
                  <th>Account status</th>
                  <th>Joined</th>
                  <th>Admin actions</th>
>>>>>>> 777ea14 (admin fix)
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
<<<<<<< HEAD
                    <td>{item.role === "admin" ? (item.adminLevel || "super")+" admin" : item.role}</td>
=======
                    <td>{item.phone || "—"}</td>
                    <td>
                      {item.registrationIp && <div>Registration: {item.registrationIp}</div>}
                      {item.lastLoginIp && <div>Last login: {item.lastLoginIp}</div>}
                      {!item.registrationIp && !item.lastLoginIp && "—"}
                    </td>
                    <td>{item.role}</td>
>>>>>>> 777ea14 (admin fix)
                    <td>
                      {item.isActive ? "Active" : "Suspended"}
                      {item.role === "provider" && item.providerVerification
                        ? ` · ${item.providerVerification}`
                        : ""}
                      {item.riskFlagged && <span className="admin-queues-risk" title={item.riskReason || "Suspicious IP / Duplicate Risk"}>Suspicious IP / Duplicate Risk</span>}
                      {item.underReview && <span className="admin-queues-risk" title={item.underReviewReason || "Repeat offender review"}>Under Review</span>}
                      {item.warningCount > 0 && <span className="admin-queues-risk">Warnings: {item.warningCount}</span>}
                    </td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                    <td className="admin-queues-actions">
                      <Link to={"/admin/people/"+item._id}>Investigate</Link>
                      {hasAccess(user,"roles") && <button
                        type="button"
                        onClick={() => openAction("role", item)}
                        disabled={savingAction}
                      >
<<<<<<< HEAD
                        <T>Change role</T>
                      </button>}
                      {hasAccess(user,"providers") && item.role === "provider" &&
=======
                        Change role
                      </button>
                      {["customer", "provider"].includes(item.role) && item._id !== (admin.id || admin._id) &&
>>>>>>> 777ea14 (admin fix)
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
                            onClick={() => unsuspendUser(item)}
                            disabled={savingAction}
                          >
<<<<<<< HEAD
                            <T>Reactivate</T>
=======
                            Unsuspend
>>>>>>> 777ea14 (admin fix)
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
              : "Select a suspension category and add the reason. The user will receive a saved notification."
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
            actionTarget.type === "role" ? "Change role" : "Suspend user"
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
