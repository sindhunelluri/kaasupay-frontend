import React, { useEffect, useState } from "react";
import { apiUrl } from "./api";

const permissions = {
  SUPPORT: {
    viewUsers: true,
    freeze: true,
    unlockPin: true,
    propose: false,
    approve: false,
    audit: false,
    manageStaff: false,
  },
  FINANCE: {
    viewUsers: true,
    freeze: false,
    unlockPin: false,
    propose: true,
    approve: true,
    audit: false,
    manageStaff: false,
  },
  ADMIN: {
    viewUsers: true,
    freeze: true,
    unlockPin: true,
    propose: true,
    approve: true,
    audit: true,
    manageStaff: true,
  },
};

const money = (amount) =>
  `₹${(Number(amount || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
  })}`;

export default function StaffPage({ token, staffRole }) {
  const access = permissions[staffRole] || {};

  const [username, setUsername] = useState("");
  const [userResult, setUserResult] = useState(null);
  const [roleSelection, setRoleSelection] = useState("");
  const [roleReason, setRoleReason] = useState("");
  const [roleSaving, setRoleSaving] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [userReason, setUserReason] = useState("");
  const [userActionLoading, setUserActionLoading] = useState(false);

  const [adjustments, setAdjustments] = useState([]);
  const [adjustmentLoading, setAdjustmentLoading] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState("");
  const [direction, setDirection] = useState("CREDIT");
  const [amount, setAmount] = useState("");
  const [proposalReason, setProposalReason] = useState("");
  const [decisionReasons, setDecisionReasons] = useState({});

  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const request = async (path, options = {}) => {
    const response = await fetch(apiUrl(`/api/v1/admin${path}`), {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Request failed");
    }

    return data;
  };

  async function searchUser(event) {
    event.preventDefault();
    setSearchError("");
    setUserResult(null);
    setMessage("");
    setError("");

    if (!username.trim()) {
      setSearchError("Enter a customer's email address.");
      return;
    }

    setSearchLoading(true);

    try {
      const data = await request(
        `/users?username=${encodeURIComponent(username.trim())}`
      );
      setUserResult(data);
      setUserReason("");
      setRoleSelection(data.user.staffRole || "");
      setRoleReason("");
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setSearchLoading(false);
    }
  }

  async function performUserAction(action) {
    if (!userResult?.user?._id) return;

    if (userReason.trim().length < 5 || userReason.trim().length > 200) {
      setError("Enter a reason between 5 and 200 characters.");
      return;
    }

    setUserActionLoading(true);
    setMessage("");
    setError("");

    try {
      const data = await request(
        `/users/${userResult.user._id}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({ reason: userReason.trim() }),
        }
      );

      setMessage(data.message || "Action completed.");
      setUserReason("");

      const refreshed = await request(
        `/users?username=${encodeURIComponent(userResult.user.username)}`
      );
      setUserResult(refreshed);
    } catch (err) {
      setError(err.message);
    } finally {
      setUserActionLoading(false);
    }
  }

  async function updateStaffRole() {
  if (!userResult?.user?._id) return;

  if (roleReason.trim().length < 5 || roleReason.trim().length > 200) {
    setError("Enter a role-change reason between 5 and 200 characters.");
    return;
  }

  setRoleSaving(true);
  setError("");
  setMessage("");

  try {
    await request(`/users/${userResult.user._id}/role`, {
      method: "PUT",
      body: JSON.stringify({
        staffRole: roleSelection || null,
        reason: roleReason.trim(),
      }),
    });

    const refreshed = await request(
      `/users?username=${encodeURIComponent(userResult.user.username)}`
    );

    setUserResult(refreshed);
    setRoleSelection(refreshed.user.staffRole || "");
    setRoleReason("");
    setMessage("Staff role updated successfully.");
  } catch (err) {
    setError(err.message);
  } finally {
    setRoleSaving(false);
  }
}

  async function loadAdjustments() {
    setAdjustmentLoading(true);
    setAdjustmentError("");

    try {
      const data = await request("/adjustments?status=PENDING");
      setAdjustments(data.adjustments || []);
    } catch (err) {
      setAdjustmentError(err.message);
    } finally {
      setAdjustmentLoading(false);
    }
  }

  async function proposeAdjustment(event) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!userResult?.user?._id) {
      setError("Search for a customer first.");
      return;
    }

    const rupees = Number(amount);

    if (!Number.isFinite(rupees) || rupees < 1) {
      setError("Enter a valid amount of at least ₹1.");
      return;
    }

    if (
      proposalReason.trim().length < 5 ||
      proposalReason.trim().length > 200
    ) {
      setError("Enter a reason between 5 and 200 characters.");
      return;
    }

    try {
      const data = await request("/adjustments", {
        method: "POST",
        body: JSON.stringify({
          userId: userResult.user._id,
          direction,
          amount: Math.round(rupees * 100),
          reason: proposalReason.trim(),
        }),
      });

      setMessage(data.message || "Adjustment proposed.");
      setAmount("");
      setProposalReason("");
      await loadAdjustments();
    } catch (err) {
      setError(err.message);
    }
  }

  async function decideAdjustment(id, action) {
    const reason = (decisionReasons[id] || "").trim();

    if (reason.length < 5 || reason.length > 200) {
      setError("Enter a decision reason between 5 and 200 characters.");
      return;
    }

    setMessage("");
    setError("");

    try {
      const data = await request(`/adjustments/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });

      setMessage(data.message || "Decision recorded.");
      setDecisionReasons((current) => {
        const updated = { ...current };
        delete updated[id];
        return updated;
      });

      await loadAdjustments();
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadAudit() {
    setAuditLoading(true);
    setAuditError("");

    try {
      const data = await request("/audit?page=1&limit=25");
      setAuditLogs(data.logs || []);
    } catch (err) {
      setAuditError(err.message);
    } finally {
      setAuditLoading(false);
    }
  }

  useEffect(() => {
    if (access.propose) loadAdjustments();
    if (access.audit) loadAudit();
  }, [token, staffRole]);

  const fullName = userResult
    ? [userResult.user.firstName, userResult.user.lastName]
        .filter(Boolean)
        .join(" ") || "—"
    : "";

  return (
    <div className="staff-page">
      {/* ---------- Hero ---------- */}
      <header className="staff-hero">
        <div className="staff-hero-main">
          <div className="staff-hero-icon" aria-hidden="true">🛡</div>
          <div>
            <h2>Staff Console</h2>
            <p>Manage customer accounts and wallet operations securely.</p>
          </div>
        </div>

        <span className="staff-role">
          <i />
          Signed in as: {staffRole}
        </span>
      </header>

      {message && (
        <p className="staff-alert success" role="status">{message}</p>
      )}

      {error && (
        <p className="staff-alert error" role="alert">{error}</p>
      )}

      {/* ---------- Customer search ---------- */}
      {access.viewUsers && (
        <section className="staff-card">
          <div className="staff-card-head">
            <div>
              <h3>Customer Account Search</h3>
              <p>Look up a customer by their email address.</p>
            </div>
          </div>

          <form onSubmit={searchUser}>
            <div className="staff-search-row">
              <label className="staff-field">
                <span>Customer email address</span>
                <input
                  type="email"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="customer@example.com"
                />
              </label>

              <button
                className="staff-btn primary"
                type="submit"
                disabled={searchLoading}
              >
                {searchLoading ? "Searching..." : "Search Customer"}
              </button>
            </div>
          </form>

          {searchError && <p className="staff-inline-error">{searchError}</p>}

          {userResult && (
            <div className="staff-customer">
              <div className="staff-customer-head">
                <h4>Customer Details</h4>
                <span
                  className={
                    userResult.wallet?.frozen
                      ? "staff-pill frozen"
                      : "staff-pill active"
                  }
                >
                  {userResult.wallet?.frozen ? "Frozen" : "Active"}
                </span>
              </div>

              <div className="staff-details">
                <div className="staff-detail">
                  <small>Name</small>
                  <strong>{fullName}</strong>
                </div>
                <div className="staff-detail">
                  <small>Email</small>
                  <strong>{userResult.user.username}</strong>
                </div>
                <div className="staff-detail">
                  <small>User ID</small>
                  <strong>{userResult.user._id}</strong>
                </div>
                <div className="staff-detail">
                  <small>Staff role</small>
                  <strong>{userResult.user.staffRole || "Customer"}</strong>
                </div>
                <div className="staff-detail balance">
                  <small>Wallet balance</small>
                  <strong>{money(userResult.wallet?.balance)}</strong>
                </div>
              </div>

              {userResult.wallet?.frozen && (
                <p className="staff-freeze-reason">
                  Freeze reason:{" "}
                  {userResult.wallet.frozenReason || "Not provided"}
                </p>
              )}

              {access.freeze && (
                <div className="staff-action-box">
                  <label className="staff-field">
                    <span>Reason for account action</span>
                    <textarea
                      rows={2}
                      maxLength={200}
                      value={userReason}
                      onChange={(e) => setUserReason(e.target.value)}
                      placeholder="Enter a reason (5–200 characters)"
                    />
                  </label>
                </div>
              )}

              {(access.freeze || access.unlockPin) && (
                <div className="staff-actions">
                  {access.freeze &&
                    (userResult.wallet?.frozen ? (
                      <button
                        type="button"
                        className="staff-btn success"
                        disabled={userActionLoading}
                        onClick={() => performUserAction("unfreeze")}
                      >
                        Unfreeze Wallet
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="staff-btn danger"
                        disabled={userActionLoading}
                        onClick={() => performUserAction("freeze")}
                      >
                        Freeze Wallet
                      </button>
                    ))}

                  {access.unlockPin && (
                    <button
                      type="button"
                      className="staff-btn dark"
                      disabled={userActionLoading}
                      onClick={() => performUserAction("unlock-pin")}
                    >
                      Unlock Payment PIN
                    </button>
                  )}
                </div>
              )}
              {access.manageStaff && (
  <div className="staff-action-box">
    <h4>Staff Role Management</h4>

    <p>
      Current role: <strong>{userResult.user.staffRole || "Customer"}</strong>
    </p>

    <label className="staff-field">
      <span>Assign role</span>
      <select
        value={roleSelection}
        onChange={(e) => setRoleSelection(e.target.value)}
      >
        <option value="">Customer (Remove staff access)</option>
        <option value="SUPPORT">SUPPORT</option>
        <option value="FINANCE">FINANCE</option>
        <option value="ADMIN">ADMIN</option>
      </select>
    </label>

    <label className="staff-field">
      <span>Reason for role change</span>
      <textarea
        value={roleReason}
        onChange={(e) => setRoleReason(e.target.value)}
        placeholder="Enter reason (5–200 characters)"
        maxLength={200}
      />
    </label>

    <button
      type="button"
      className="staff-btn primary"
      disabled={roleSaving}
      onClick={updateStaffRole}
    >
      {roleSaving ? "Updating..." : "Update Staff Role"}
    </button>
  </div>
)}
            </div>
          )}
        </section>
      )}

      {/* ---------- Propose adjustment ---------- */}
      {access.propose && (
        <section className="staff-card">
          <div className="staff-card-head">
            <div>
              <h3>Propose Wallet Adjustment</h3>
              <p>
                Search for a customer above, then propose a credit or debit.
                Another staff member must approve it.
              </p>
            </div>
          </div>

          <form className="staff-form" onSubmit={proposeAdjustment}>
            <div className="staff-form-grid">
              <label className="staff-field">
                <span>Direction</span>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value)}
                >
                  <option value="CREDIT">Credit</option>
                  <option value="DEBIT">Debit</option>
                </select>
              </label>

              <label className="staff-field">
                <span>Amount (₹)</span>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Enter amount in rupees"
                />
              </label>

              <label className="staff-field staff-field-wide">
                <span>Reason</span>
                <textarea
                  rows={2}
                  maxLength={200}
                  value={proposalReason}
                  onChange={(e) => setProposalReason(e.target.value)}
                  placeholder="Explain why this adjustment is needed"
                />
                <small>5–200 characters.</small>
              </label>
            </div>

            <div>
              <button className="staff-btn primary" type="submit">
                Submit Proposal
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ---------- Pending adjustments ---------- */}
      {access.approve && (
        <section className="staff-card">
          <div className="staff-card-head">
            <div>
              <h3>
                Pending Adjustments{" "}
                <span className="staff-count">{adjustments.length}</span>
              </h3>
              <p>Review each request and record your decision.</p>
            </div>

            <button
              type="button"
              className="staff-btn ghost"
              onClick={loadAdjustments}
              disabled={adjustmentLoading}
            >
              {adjustmentLoading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {adjustmentError && (
            <p className="staff-inline-error">{adjustmentError}</p>
          )}

          {adjustmentLoading && adjustments.length === 0 && (
            <p className="staff-empty">Loading adjustments...</p>
          )}

          {!adjustmentLoading && adjustments.length === 0 && (
            <p className="staff-empty">No pending adjustments.</p>
          )}

          <div className="staff-list">
            {adjustments.map((item) => {
              const kind = String(item.direction).toLowerCase() === "debit"
                ? "debit"
                : "credit";

              return (
                <article key={item._id} className={`staff-adjustment ${kind}`}>
                  <div className="staff-adjustment-top">
                    <span className={`staff-amount ${kind}`}>
                      {kind === "credit" ? "+" : "−"}
                      {money(item.amount)}
                    </span>
                    <span className={`staff-badge ${kind}`}>
                      {item.direction}
                    </span>
                  </div>

                  <div className="staff-details">
                    <div className="staff-detail">
                      <small>Customer</small>
                      <strong>{item.userId?.username || "Unknown"}</strong>
                    </div>
                    <div className="staff-detail">
                      <small>Proposed by</small>
                      <strong>{item.proposedBy?.username || "Unknown"}</strong>
                    </div>
                    <div className="staff-detail">
                      <small>Created</small>
                      <strong>
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString()
                          : "—"}
                      </strong>
                    </div>
                    <div className="staff-detail">
                      <small>Reason</small>
                      <strong>{item.reason}</strong>
                    </div>
                  </div>

                  <label className="staff-field">
                    <span>Decision reason</span>
                    <textarea
                      rows={2}
                      maxLength={200}
                      value={decisionReasons[item._id] || ""}
                      onChange={(e) =>
                        setDecisionReasons((current) => ({
                          ...current,
                          [item._id]: e.target.value,
                        }))
                      }
                      placeholder="Enter your approval or rejection reason"
                    />
                  </label>

                  <div className="staff-actions">
                    <button
                      type="button"
                      className="staff-btn success"
                      onClick={() => decideAdjustment(item._id, "approve")}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="staff-btn danger"
                      onClick={() => decideAdjustment(item._id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Audit log ---------- */}
      {access.audit && (
        <section className="staff-card">
          <div className="staff-card-head">
            <div>
              <h3>Audit Log</h3>
              <p>The 25 most recent staff actions.</p>
            </div>

            <button
              type="button"
              className="staff-btn ghost"
              onClick={loadAudit}
              disabled={auditLoading}
            >
              {auditLoading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {auditError && <p className="staff-inline-error">{auditError}</p>}

          {auditLoading && auditLogs.length === 0 && (
            <p className="staff-empty">Loading audit logs...</p>
          )}

          {!auditLoading && auditLogs.length === 0 && (
            <p className="staff-empty">No audit records found.</p>
          )}

          <div>
            {auditLogs.map((log) => (
              <div key={log._id} className="staff-audit-row">
                <span className="staff-audit-action">{log.action}</span>
                <span className="staff-audit-time">
                  {log.createdAt
                    ? new Date(log.createdAt).toLocaleString()
                    : "—"}
                </span>

                <div className="staff-audit-meta">
                  <span>
                    <b>Role:</b> {log.actorRole || "—"}
                  </span>
                  <span>
                    <b>Target:</b> {log.targetType || "—"} /{" "}
                    {log.targetId || "—"}
                  </span>
                  <span>
                    <b>Reason:</b> {log.reason || "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}