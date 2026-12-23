const pageSize = 100;

async function readPages(query) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function appendText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.appendChild(element);
  return element;
}

export function mountLegacyHistory(section, client, userId, t, tablePrefix = "") {
  const heading = section.querySelector('summary');
  const status = section.querySelector('[role="status"]');
  const selector = section.querySelector('select');
  const content = section.querySelector('[data-history]');
  let loaded = false;
  let loading = false;
  let selection = 0;

  heading.textContent = t("legacy_archive");
  section.querySelector('label').textContent = t("patient_name");
  section.hidden = false;

  async function showPatient() {
    const request = ++selection;
    const patientId = selector.value;
    content.replaceChildren();
    if (!patientId) return;
    status.textContent = t("loading");
    try {
      const [medications, sharedHistory] = await Promise.all([
        readPages(client.from(tablePrefix + "medications").select("id,name,dose,schedule")
          .eq("patient_id", patientId).order("id")),
        readPages(client.from(tablePrefix + "medication_logs").select("id,medication_id,status,scheduled_at,created_at")
          .eq("patient_id", patientId).order("created_at", { ascending: false }).order("id"))
      ]);
      if (request !== selection) return;

      const medicationNames = new Map(medications.map(row => [row.id, row.name]));
      const personalHistory = [];
      const medicationIds = [...medicationNames.keys()];
      for (let offset = 0; offset < medicationIds.length; offset += pageSize) {
        const records = await readPages(client.from(tablePrefix + "intake_log")
          .select("id,medication_id,status,scheduled_time,taken_time")
          .eq("user_id", userId).in("medication_id", medicationIds.slice(offset, offset + pageSize))
          .order("scheduled_time", { ascending: false }).order("id"));
        if (request !== selection) return;
        personalHistory.push(...records);
      }

      appendText(content, "h3", t("meds"));
      const medicationsList = document.createElement("ul");
      for (const med of medications) {
        appendText(medicationsList, "li", [med.name, med.dose, med.schedule].filter(Boolean).join(" — "));
      }
      if (medications.length) content.appendChild(medicationsList);
      else appendText(content, "p", t("no_meds"));

      appendText(content, "h3", t("history"));
      const renderEvents = (events, label, planned, recorded, recordedLabel) => {
        if (!events.length) return;
        appendText(content, "h4", label);
        const list = document.createElement("ul");
        for (const event of events) {
          const name = medicationNames.get(event.medication_id) || t("legacy_unknown_medication");
          const details = [name, event.status];
          if (event[planned]) details.push(t("planned_slot") + " " + event[planned]);
          if (event[recorded]) details.push(recordedLabel + " " + event[recorded]);
          appendText(list, "li", details.filter(Boolean).join(" — "));
        }
        content.appendChild(list);
      };
      renderEvents(sharedHistory, t("legacy_shared_history"), "scheduled_at", "created_at", t("legacy_recorded_at"));
      personalHistory.sort((a, b) => String(b.scheduled_time || "").localeCompare(String(a.scheduled_time || "")));
      renderEvents(personalHistory, t("legacy_personal_history"), "scheduled_time", "taken_time", t("legacy_taken_at"));
      if (!sharedHistory.length && !personalHistory.length) appendText(content, "p", t("no_history"));
      status.textContent = "";
    } catch {
      if (request === selection) status.textContent = t("legacy_load_error");
    }
  }

  selector.addEventListener("change", showPatient);
  section.addEventListener("toggle", async () => {
    if (!section.open || loading) return;
    if (loaded) {
      if (selector.value && status.textContent === t("legacy_load_error")) await showPatient();
      return;
    }
    loading = true;
    status.textContent = t("loading");
    try {
      const patients = await readPages(client.from(tablePrefix + "patients").select("id,display_name")
        .order("created_at", { ascending: false }).order("id"));
      selector.replaceChildren(new Option(t("legacy_choose_patient"), ""));
      for (const patient of patients) {
        selector.add(new Option(patient.display_name || t("legacy_unnamed_patient"), patient.id));
      }
      selector.disabled = !patients.length;
      status.textContent = patients.length ? "" : t("no_patients");
      loaded = true;
    } catch {
      status.textContent = t("legacy_load_error");
    } finally {
      loading = false;
    }
  });
}
