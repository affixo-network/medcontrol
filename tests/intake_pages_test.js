const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const medication = { id: 'synthetic', name: 'Synthetic fixture', active: true, scheduleType: 'daily', times: ['09:34'] };
const plannedAt = '2026-08-12T06:34:00.000Z';
const actualAt = '2026-08-12T06:34:30.000Z';
const localeKey = 'affixo_medcontrol_standard_v3';
process.env.TZ = 'Europe/Moscow';

function loadPage(filename, { withIntake = false, restoreError = false } = {}) {
  const nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) {
      nodes.set(id, {
        innerHTML: '',
        showModal() {},
        close() {},
        querySelector: () => ({}),
        setAttribute() {},
        replaceChildren(child) { this.child = child; }
      });
    }
    return nodes.get(id);
  };
  const storage = new Map([[localeKey, JSON.stringify({
    settings: { interfaceLanguage: 'en', country: 'Russia', timezone: process.env.TZ },
    medications: [{ ...medication, name: 'Previous account fixture' }],
    intakeLogs: []
  })]]);
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'test-user' } } } }) },
    rpc: async () => restoreError ? { error: new Error('Synthetic outage') } : { data: 'test-patient' },
    from(table) {
      const data = table === 'mc_medications'
        ? [{ id: 'db-med', legacy_local_id: medication.id, data: medication }]
        : withIntake
          ? [{ legacy_event_id: 'test-event', medication_id: 'db-med', planned_at: plannedAt, actual_at: actualAt, event_type: 'taken' }]
          : [];
      return { select: () => ({ eq: () => ({ order: async () => ({ data }) }) }) };
    }
  };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [actualAt])); }
    static now() { return Date.parse(actualAt); }
  }
  const document = {
    body: element('body'),
    getElementById: element,
    createElement: element
  };
  const context = vm.createContext({
    document,
    Date: FixedDate,
    console: { log() {}, error() {} },
    navigator: { language: 'en' },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    setInterval: () => 0,
    clearInterval() {},
    supabase: { createClient: () => client }
  });
  context.window = context;
  const run = code => vm.runInContext(code, context);
  const html = read(filename);
  for (const match of html.matchAll(/<script src="(js\/[^"]+|core\.js)"><\/script>/g)) {
    vm.runInContext(read(match[1]), context, { filename: match[1] });
  }
  const entry = html.match(/<script>(MedControlSupabaseRestore\.start\('[^']+'\));<\/script>/);
  assert.ok(entry, filename);
  return { context, document, element, run, start: () => run(entry[1]) };
}

async function testPages() {
  const dashboard = loadPage('dashboard.html');
  await dashboard.start();
  assert.match(dashboard.document.body.innerHTML, /Synthetic fixture/);
  const action = loadPage('action.html', { withIntake: true });
  await action.start();
  assert.match(action.document.body.innerHTML, /Synthetic fixture/);
  assert.equal(action.run('buildTodayEntries()[0].displayStatus'), 'taken_on_time');

  action.context.openCorrection(medication.id, plannedAt);
  const field = action.element('correctionContent').innerHTML.match(/value="(2026-[^"]+)"/)[1];
  assert.equal(field, '2026-08-12T09:34:30');
  action.element('correction_action').value = 'taken';
  action.element('correction_time').value = field;
  let saved;
  action.context.MedControlSupabaseBridge.queue = state => { saved = state; };
  action.context.applyCorrection(medication.id, plannedAt);
  assert.equal(saved.intakeLogs[0].actualAt, actualAt);
  assert.equal(saved.intakeLogs[0].id, "test-event");

  for (const page of ['dashboard.html', 'action.html', 'input.html']) {
    const failure = loadPage(page, { restoreError: true });
    await failure.start();
    assert.equal(failure.context.MedControlSupabaseBridge.isReady(), false);
    assert.match(failure.element('app').child.textContent, /Could not load data/);
    assert.equal(failure.document.body.innerHTML, '');
  }
}

async function testMainApp() {
  const nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, {});
    return nodes.get(id);
  };
  let recorded;
  const context = vm.createContext({
    document: { getElementById: element },
    Date,
    mockSupabase: {
      rpc: async (name, payload) => {
        recorded = { name, payload };
        return { data: name === 'create_patient' ? 'test-patient' : 'test-event' };
      }
    }
  });
  const module = read('app.html').match(/<script type="module">([\s\S]*?)<\/script>/)[1]
    .replace(/^import .*$/gm, '')
    .replace('createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)', 'mockSupabase')
    .replace('await init();', '');
  vm.runInContext(module, context, { filename: 'app.html' });
  const run = code => vm.runInContext(code, context);
  assert.equal(run('computeRecordedStatus(Date.parse("2026-08-12T06:34:00Z"), "2026-08-12T06:33:30Z")'), 'Taken early');
  assert.equal(run('computeRecordedStatus(Date.parse("2026-08-12T06:34:00Z"), "2026-08-12T06:34:30Z")'), 'Taken on time');

  run('selectedPatientId = "test-patient"; loadToday = async () => {}; loadHistory = async () => {};');
  await run('mark("test-med", "2026-08-12T23:59:00Z", "taken")');
  assert.equal(recorded.name, 'record_taken_intake');
  assert.equal(recorded.payload.target_planned_at, '2026-08-12T23:59:00Z');

  run(`
    fetchPatients = async () => [{ id: 'test-patient', display_name: 'Synthetic patient', timezone: 'UTC' }];
    renderPatientsList = async () => {};
    selectPatient = async id => { selectedPatientId = id; };
    currentTimezone = 'Europe/Moscow';
  `);
  element('patient-name').value = '  Synthetic patient  ';
  await element('new-patient').onsubmit({ preventDefault() {} });
  assert.equal(recorded.name, 'create_patient');
  assert.equal(recorded.payload.patient_name, 'Synthetic patient');
  assert.equal(recorded.payload.patient_timezone, 'Europe/Moscow');
  assert.equal(element('new-patient').hidden, true);
  assert.equal(run('selectedPatientId'), 'test-patient');
}

async function testDeviceSync() {
  const calls = [];
  let userId = 'owner';
  let failId;
  const mock = {
    auth: { getSession: async () => ({ data: { session: { user: { id: userId } } } }) },
    rpc: async (name, payload) => {
      calls.push({ name, payload });
      return payload.target_legacy_event_id === failId ? { error: new Error('Transient outage') } : {};
    },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: { id: 'remote-med' } })
      };
      return query;
    }
  };
  const window = { supabase: { createClient: () => mock } };
  vm.runInNewContext(read('js/supabase-live-bridge.js'), { window, console: { error() {} } });
  const bridge = window.MedControlSupabaseBridge;
  bridge.boot('owner', 'test-patient');
  const unchangedLog = { id: 'older', medicationId: medication.id, plannedAt, actualAt, action: 'taken' };
  const newLog = { ...unchangedLog, id: 'newer' };
  const previous = { medications: [medication], intakeLogs: [unchangedLog] };
  assert.equal(await bridge.queue({ ...previous, intakeLogs: [unchangedLog, newLog] }, previous), true);
  assert.deepEqual(calls.map(call => call.name), ['mc_upsert_intake_event']);
  assert.equal(calls[0].payload.target_legacy_event_id, 'newer');

  const failedLog = { ...unchangedLog, id: 'queued-during-outage' };
  const nextLog = { ...unchangedLog, id: 'next-save' };
  const afterFirstSave = { ...previous, intakeLogs: [unchangedLog, newLog] };
  const afterFailedSave = { ...previous, intakeLogs: [...afterFirstSave.intakeLogs, failedLog] };
  failId = failedLog.id;
  assert.equal(await bridge.queue(afterFailedSave, afterFirstSave), false);
  failId = undefined;
  assert.equal(await bridge.queue({ ...previous, intakeLogs: [...afterFailedSave.intakeLogs, nextLog] }, afterFailedSave), true);
  assert.deepEqual(calls.map(call => call.payload.target_legacy_event_id), [
    'newer', 'queued-during-outage', 'queued-during-outage', 'next-save'
  ]);

  userId = 'different-account';
  assert.equal(await bridge.queue({ ...previous, intakeLogs: [unchangedLog, newLog] }, previous), false);
  assert.equal(calls.length, 4);
}

Promise.all([testPages(), testMainApp(), testDeviceSync()])
  .then(() => console.log('intake_pages_test: PASS'))
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
