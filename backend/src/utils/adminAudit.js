import AdminAuditLog from "../models/AdminAuditLog.js";

export const writeAdminAuditLog = async ({
  actorId,
  action,
  targetType,
  targetId,
  reason,
  metadata = {},
}) =>
  AdminAuditLog.create({
    actorId,
    action,
    targetType,
    targetId,
    reason,
    metadata,
  });
