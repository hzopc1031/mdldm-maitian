const auditLifetime = 3 * 60_000;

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
