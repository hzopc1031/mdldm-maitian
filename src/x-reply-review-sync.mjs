const auditLifetime = 3 * 60_000;
const reviewFolderId = '19mVKdqH9gqso06Zni17MlFVFRUWjlvRd';

export function driveRevisionSnapshot(evidence) {
  if (typeof evidence?.driveRevisionId !== 'string' || !evidence.driveRevisionId.trim() ||
      !Array.isArray(evidence.parentIds) || !evidence.parentIds.includes(reviewFolderId) ||
      evidence.contentMatches !== true) return null;
  const modified = Date.parse(evidence.driveRevisionModifiedAt);
  if (!Number.isFinite(modified)) return null;
  return {driveRevisionId:evidence.driveRevisionId, driveRevisionModifiedAt:new Date(modified).toISOString()};
}

export function reviewDocumentVersionMatches(review, evidence) {
  if (!review.driveRevisionId) return evidence.revisionId === review.revisionId;
  const snapshot = driveRevisionSnapshot(evidence);
  return snapshot?.driveRevisionId === review.driveRevisionId &&
    snapshot.driveRevisionModifiedAt === review.driveRevisionModifiedAt;
}

export function synchronizedDriveReview(review, audit, hold, now = Date.now()) {
  const snapshot = driveRevisionSnapshot(audit);
  if (!review || !snapshot || audit.docId !== review.docId ||
      audit.comments !== 0 || audit.chatClear !== true) return null;
  if (review.driveRevisionId && !reviewDocumentVersionMatches(review, audit)) return null;

  const before = Date.parse(review.modifiedAt);
  const observed = Date.parse(audit.modifiedAt);
  const ready = Date.parse(review.readyAt);
  const checked = Date.parse(audit.checkedAt);
  const revisionModified = Date.parse(snapshot.driveRevisionModifiedAt);
  if (![before, observed, ready, checked].every(Number.isFinite) ||
      observed < before || observed > ready || revisionModified > ready ||
      checked < ready || checked > now || now - checked > auditLifetime) return null;

  if (hold) {
    const held = Date.parse(hold.at);
    if (hold.reason !== 'drive_change' || !Number.isFinite(held) ||
        held < ready || held > checked) return null;
  }
  return {...snapshot, modifiedAt:new Date(observed).toISOString()};
}

export function synchronizedModifiedAt(review, audit, hold, now = Date.now()) {
  if (!review || !audit || audit.docId !== review.docId || audit.revisionId !== review.revisionId ||
      audit.comments !== 0 || audit.chatClear !== true || audit.contentMatches !== true) return null;

  const before = Date.parse(review.modifiedAt);
  const observed = Date.parse(audit.modifiedAt);
  const ready = Date.parse(review.readyAt);
  const checked = Date.parse(audit.checkedAt);
  if (![before, observed, ready, checked].every(Number.isFinite) ||
      observed <= before || observed > ready || checked < ready ||
      checked > now || now - checked > auditLifetime) return null;

  if (hold) {
    const held = Date.parse(hold.at);
    if (hold.reason !== 'drive_change' || !Number.isFinite(held) ||
        held < ready || held > checked) return null;
  }
  return new Date(observed).toISOString();
}
