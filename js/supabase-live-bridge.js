(function () {
  'use strict';
  const { url, publishableKey, dataSchema } = globalThis.MedControlSupabaseConfig;

  let supabaseClient;
  let account;
  let pending = Promise.resolve(true);

  function client() {
    supabaseClient ||= window.supabase.createClient(url, publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      db: { schema: dataSchema === "medcontrol_v2" ? dataSchema : "public" }
    });
    return supabaseClient;
  }

  function changedRows(rows = [], previous = []) {
    const byId = new Map(previous.map(row => [row.id, JSON.stringify(row)]));
    return rows.filter(row => byId.get(row.id) !== JSON.stringify(row));
  }

  async function sync(target) {
    const { data, error } = await client().auth.getSession();
    if (error) throw error;
    if (data?.session?.user?.id !== target.userId) return false;

    const medicationIds = new Map();
    for (const medication of target.medications.values()) {
      const { data: id, error: saveError } = await client().rpc('mc_upsert_medication', {
        target_patient_id: target.patientId,
        target_legacy_local_id: medication.id,
        target_data: medication,
        target_cancelled: Boolean(medication.cancelled)
      });
      if (saveError) throw saveError;
      medicationIds.set(medication.id, id);
      target.medications.delete(medication.id);
    }

    for (const log of target.intakeLogs.values()) {
      let medicationId = medicationIds.get(log.medicationId);
      if (!medicationId) {
        const { data: medication, error: lookupError } = await client().from('mc_medications')
          .select('id').eq('patient_id', target.patientId)
          .eq('legacy_local_id', log.medicationId).maybeSingle();
        if (lookupError) throw lookupError;
        medicationId = medication?.id;
      }
      if (!medicationId) throw new Error('Medication for intake event is missing.');
      const { error: saveError } = await client().rpc('mc_upsert_intake_event', {
        target_patient_id: target.patientId,
        target_medication_id: medicationId,
        target_legacy_event_id: log.id,
        target_event_type: log.action === 'cancelled' ? 'cancelled' : 'taken',
        target_planned_at: log.plannedAt,
        target_actual_at: log.actualAt || null,
        target_status: log.status || null,
        target_metadata: log
      });
      if (saveError) throw saveError;
      target.intakeLogs.delete(log.id);
    }
    return true;
  }

  function queue(state, previous) {
    if (!account) return Promise.resolve(false);
    const snapshot = JSON.parse(JSON.stringify({
      medications: changedRows(state.medications, previous?.medications),
      intakeLogs: changedRows(state.intakeLogs, previous?.intakeLogs)
    }));
    if (!snapshot.medications.length && !snapshot.intakeLogs.length) return pending;
    const target = account;
    pending = pending.then(() => {
      for (const medication of snapshot.medications) target.medications.set(medication.id, medication);
      for (const log of snapshot.intakeLogs) target.intakeLogs.set(log.id, log);
      return sync(target);
    }).catch(error => {
      console.error('MedControl Supabase sync failed:', error);
      return false;
    });
    return pending;
  }

  function boot(userId, patientId) {
    account = { userId, patientId, medications: new Map(), intakeLogs: new Map() };
  }

  window.MedControlSupabaseBridge = { client, boot, queue, flush: () => pending, isReady: () => Boolean(account) };
})();
