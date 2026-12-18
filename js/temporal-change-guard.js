function ensureTemporalChangeState(med) {
  if (!med.temporalChangePermissions || typeof med.temporalChangePermissions !== 'object') {
    med.temporalChangePermissions = { schedule: true, time: true };
  }
  if (!med.temporalPending || typeof med.temporalPending !== 'object') {
    med.temporalPending = { schedule: false, time: false };
  }
  return med;
}

function temporalScheduleSignature(med) {
  return JSON.stringify({
    scheduleType: med.scheduleType || 'daily',
    weekdays: Array.isArray(med.weekdays) ? [...med.weekdays].sort() : [],
    explicitDates: Array.isArray(med.explicitDates) ? [...med.explicitDates].sort() : [],
    startDate: med.startDate || '',
    endDate: med.endDate || ''
  });
}

function temporalTimeSignature(med) {
  return JSON.stringify(Array.isArray(med.times) ? [...med.times].sort() : []);
}

function temporalScheduleChanged(before, after) {
  return temporalScheduleSignature(before) !== temporalScheduleSignature(after);
}

function temporalTimeChanged(before, after) {
  return temporalTimeSignature(before) !== temporalTimeSignature(after);
}

function computePendingSlotStatus(plannedMs, nowMs) {
  const minuteEnd = plannedMs + 60 * 1000;
  return nowMs < minuteEnd ? 'expected' : 'overdue';
}

function computeTakenTemporalStatus(plannedMs, actualMs, action) {
  if (action === 'cancelled') return 'cancelled';
  if (actualMs < plannedMs) return 'taken_early';
  if (actualMs < plannedMs + 60 * 1000) return 'taken_on_time';
  return 'taken_late';
}

if (typeof window !== 'undefined') {
  window.guardTemporalEdit = () => true;
  window.validateTemporalEditAuthorization = (med, updated) => ({
    scheduleChanged: temporalScheduleChanged(med, updated),
    timeChanged: temporalTimeChanged(med, updated)
  });
  window.completeTemporalEdit = med => {
    ensureTemporalChangeState(med);
    med.temporalChangePermissions.schedule = true;
    med.temporalChangePermissions.time = true;
    med.temporalPending.schedule = false;
    med.temporalPending.time = false;
  };
  window.beginTemporalCancellation = function() {};
  window.saveTemporalCancellation = function() {};
  window.cancelTemporalCancellationDraft = function() {};
}

function temporalPendingNoticeHtml() {
  return '';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    temporalScheduleChanged,
    temporalTimeChanged,
    computePendingSlotStatus,
    computeTakenTemporalStatus
  };
}
