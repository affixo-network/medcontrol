(function () {
  'use strict';

  function normalizeMedication(row, index) {
    const data = { ...row.data };
    data.id = row.legacy_local_id;
    data.order = Number(data.order) || index + 1;
    data.cancelled = Boolean(row.cancelled);
    data.active = data.active !== false;
    data.times = Array.isArray(data.times) ? data.times : [];
    data.intakeQuantity = data.intakeQuantity ?? data.doseQuantity ?? '';
    data.intakeUnit = data.intakeUnit || data.doseUnit || '';
    return data;
  }

  function normalizeIntake(rows, medicationIds) {
    const bySlot = new Map();
    // Older clients created a separate row when correcting an existing slot.
    for (const row of rows) {
      const medicationId = medicationIds.get(row.medication_id);
      if (!medicationId) continue;
      const plannedAt = new Date(row.planned_at).toISOString();
      bySlot.set(JSON.stringify([medicationId, plannedAt]), {
        ...row.metadata,
        id: row.legacy_event_id,
        medicationId,
        plannedAt,
        actualAt: row.actual_at ? new Date(row.actual_at).toISOString() : row.metadata?.actualAt,
        action: row.event_type,
        status: row.status
      });
    }
    return [...bySlot.values()];
  }

  async function restore(bridge) {
    const client = bridge.client();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const userId = data?.session?.user?.id;
    if (!userId) {
      location.replace('auth.html');
      return false;
    }

    const local = getState();
    const timezone = local.settings.timezone || 'UTC';
    const { data: patientId, error: patientError } = await client.rpc('mc_get_or_create_patient', {
      patient_timezone: timezone
    });
    if (patientError) throw patientError;

    const [medications, intake] = await Promise.all([
      client.from('mc_medications').select('id,legacy_local_id,data,cancelled,created_at')
        .eq('patient_id', patientId).order('created_at'),
      client.from('mc_intake_events').select('legacy_event_id,event_type,planned_at,actual_at,status,metadata,medication_id,created_at')
        .eq('patient_id', patientId).order('created_at')
    ]);
    if (medications.error) throw medications.error;
    if (intake.error) throw intake.error;
    const { data: active, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (active?.session?.user?.id !== userId) throw new Error('Session changed while loading.');

    const medicationRows = medications.data || [];
    const medicationIds = new Map(medicationRows.map(row => [row.id, row.legacy_local_id]));
    const next = {
      ...local,
      medications: medicationRows.map(normalizeMedication),
      intakeLogs: normalizeIntake(intake.data || [], medicationIds)
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    bridge.boot(userId, patientId);
    return true;
  }

  async function start(view) {
    try {
      if (await restore(window.MedControlSupabaseBridge)) mount(view);
    } catch (error) {
      const root = document.getElementById('app');
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = 'Не удалось загрузить данные. Обновите страницу, чтобы повторить попытку. / Could not load data. Reload the page to retry.';
      root.replaceChildren(message);
      console.error('MedControl restore failed:', error);
    }
  }

  window.MedControlSupabaseRestore = { start };
})();
