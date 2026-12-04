// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`), which checks the discovered
// devices, the states and the scene events like the host API does, and a
// fake Irigo serving real (reduced) open data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, SCENE_ACTIONS, ACTIONS, IDLE_INTERVAL_MS } from '../src/app.js';
import { WIDGETS } from '../src/widgets.js';
import { TRIGGERS } from '../src/events.js';
import { formatTime } from '../src/time.js';
import {
  fakeIrigo,
  storePath,
  silent,
  encodeFeed,
  alert1,
  NOW,
  TZ,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
} from './helpers/fixtures.js';

const CONFIG = {
  stop_1: 'Gares Papin',
  stop_1_line: 'E20',
  stop_1_direction: 'Atoll',
  stop_2: 'moliere',
  stop_3: 'Nulle part',
  lines: 'tram B, 2, ligne 8, Z9',
  interval: '60',
  language: 'fr',
};
const URLS = { gtfsUrl: GTFS_URL, tripUpdatesUrl: TRIP_UPDATES_URL, alertsUrl: ALERTS_URL };
const PREFIX = 'ext:test-integration';
const PAPIN_E20 = `${PREFIX}:stop:gares-papin_e20_atoll`;
const PAPIN_ALL_4 = `${PREFIX}:stop:gares-papin_4`;
const MOLIERE = `${PREFIX}:stop:moliere`;
const TRAM_B = `${PREFIX}:line:b`;
const BUS_2 = `${PREFIX}:line:2`;
const BUS_8 = `${PREFIX}:line:8`;
const MINUTE = 60 * 1000;
const TRIP_UPDATES = 'trip_updates';

/**
 * @description The integration, connected to a fake Gladys and a fake Irigo.
 * @param {object} [options] - `{ config, path, logger }`.
 * @returns {Promise<object>} `{ gladys, app, api, clock, path }`.
 */
async function startApp({ config = CONFIG, path = storePath(), logger = silent } = {}) {
  const clock = { now: NOW };
  const api = fakeIrigo();
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger,
  });
  await gladys.connect();
  await app.whenReady();
  return { gladys, app, api, clock, path };
}

const created = async (gladys, externalId) => {
  const device = gladys.fake.discoveredDevices.find((d) => d.external_id === externalId);
  assert.ok(device, `${externalId} is offered`);
  await gladys.fake.deviceCreated(device);
  return device;
};
const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((event) => event.key === key);
const realtimeReads = (app) => app.api.requests.byEndpoint[TRIP_UPDATES] ?? 0;
const tripOf = (passage) => passage.trip.split('@')[0];

test('two stops and three lines become five devices; unknown names are reported', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => [device.external_id, device.name]),
    [
      [PAPIN_E20, 'Irigo Gares Papin (E20 → Atoll)'],
      [MOLIERE, 'Irigo Molière'],
      [TRAM_B, 'Irigo tram B'],
      [BUS_2, 'Irigo ligne 2'],
      [BUS_8, 'Irigo ligne 8'],
    ],
  );
  const status = gladys.fake.connectionStatus;
  assert.equal(status.connected, true);
  assert.equal(
    status.message.fr,
    'Connecté au réseau Irigo : 2 arrêt(s), 3 ligne(s), temps réel lu toutes les 60 s. Inconnu ou ambigu : Nulle part, Z9.',
  );
  // The timetable once, the real time of both stops in one request, the alerts.
  assert.deepEqual(
    api.calls.map((call) => call.path),
    [GTFS_URL, TRIP_UPDATES_URL, ALERTS_URL],
  );
  // The first readings are a baseline: nothing fires.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('created devices get their states, sent again after the creation', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, PAPIN_E20);
  await created(gladys, MOLIERE);
  await created(gladys, BUS_8);
  const [next] = app.getSnapshot('gares-papin_e20_atoll').passages;
  assert.equal(next.destination, "BEAUCOUZÉ L'Atoll");
  assert.equal(gladys.fake.lastState(`${PAPIN_E20}:wait`), Math.floor((next.at - NOW) / MINUTE));
  assert.equal(
    gladys.fake.lastState(`${PAPIN_E20}:next`),
    "E20 → BEAUCOUZÉ L'Atoll · 7 min (+2 min de retard)",
  );
  assert.equal(gladys.fake.lastState(`${PAPIN_E20}:delay`), 2);
  // The tram C a few seconds from Molière.
  assert.equal(gladys.fake.lastState(`${MOLIERE}:next`), 'C → Roseraie · À l’approche');
  // The bus 8 diverted at Beaucouzé since November.
  assert.equal(
    gladys.fake.lastState(`${BUS_8}:status`),
    'Trafic perturbé : Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé',
  );
  assert.equal(gladys.fake.lastState(`${BUS_8}:messages`), 1);
  // The bus gets six minutes late; the line not created gets nothing.
  api.state.tripUpdates = encodeFeed({
    timestamp: (NOW + MINUTE) / 1000,
    tripUpdates: [
      {
        tripId: tripOf(next),
        routeId: '20',
        stops: [{ stopId: next.platform, time: (next.scheduled + 6 * MINUTE) / 1000 }],
      },
    ],
  });
  clock.now += MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.lastState(`${PAPIN_E20}:delay`), 6);
  assert.match(gladys.fake.lastState(`${PAPIN_E20}:next`), /\(\+6 min de retard\)$/);
  assert.equal(gladys.fake.lastState(`${BUS_2}:status`), undefined);
});

test('departure soon: fired close to its mark, once, between two readings too', async (t) => {
  const { gladys, app, api, clock } = await startApp({
    config: {
      stop_1: 'Foch-Haras',
      stop_1_line: 'A',
      stop_1_direction: 'Roseraie',
      language: 'en',
    },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('foch-haras_a_roseraie')
    .passages.find((entry) => entry.scheduled > NOW + 20 * MINUTE);
  clock.now += MINUTE;
  const at = clock.now + 12 * MINUTE;
  api.state.tripUpdates = encodeFeed({
    timestamp: clock.now / 1000,
    tripUpdates: [
      {
        tripId: tripOf(passage),
        routeId: 'A',
        stops: [{ stopId: passage.platform, time: at / 1000 }],
      },
    ],
  });
  await app.readStops({ force: true });
  const ours = () =>
    eventsOf(gladys, TRIGGERS.DEPARTURE_SOON).filter(
      (event) => event.data.time === formatTime(at, TZ),
    );
  assert.deepEqual(ours(), []);
  // Seven minutes later, without a reading: the 5-minute mark (between readings).
  clock.now += 7 * MINUTE + 10000;
  await app.checkReminders();
  assert.deepEqual(
    ours().map((event) => [event.data.minutes, event.data.line, event.data.destination]),
    [['5', 'A', 'Roseraie']],
  );
  assert.equal(ours()[0].data.stop, `${PREFIX}:stop:foch-haras_a_roseraie`);
  assert.match(
    ours()[0].data.summary,
    new RegExp(`^A towards Roseraie leaves Foch-Haras in 5 min \\(${formatTime(at, TZ)}`),
  );
  await app.checkReminders();
  await app.readStops({ force: true });
  assert.equal(ours().length, 1);
});

test('departure cancelled: fired once per trip of the next hour', async (t) => {
  const { gladys, app, api } = await startApp({
    config: { stop_1: 'Gares Papin', stop_1_line: '4', language: 'fr' },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('gares-papin_4')
    .passages.find(
      (entry) => entry.destination === 'ANGERS Parc Expo' && entry.scheduled > NOW + 10 * MINUTE,
    );
  api.state.tripUpdates = encodeFeed({
    tripUpdates: [{ tripId: tripOf(passage), routeId: '04', cancelled: true }],
  });
  await app.readStops({ force: true });
  await app.readStops({ force: true });
  const time = formatTime(passage.scheduled, TZ);
  const cancelled = eventsOf(gladys, TRIGGERS.DEPARTURE_CANCELLED);
  assert.deepEqual(
    cancelled.map((event) => [event.data.line, event.data.time, event.data.stop]),
    [['4', time, PAPIN_ALL_4]],
  );
  assert.equal(
    cancelled[0].data.summary,
    `Le 4 de ${time} vers ANGERS Parc Expo à Gares Papin est supprimé.`,
  );
  // Shown in the widget, left out of the waits.
  const widget = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language: 'fr' });
  assert.ok(
    widget.data.content.components[2].items.some((item) => item.value.includes(`supprimé ${time}`)),
  );
});

test('beyond the hour of the feed: the timetable, said so, never dropped', async (t) => {
  const { gladys, app, api } = await startApp({
    config: {
      stop_1: 'Ralliement',
      stop_1_line: 'C',
      stop_1_direction: 'Roseraie',
      language: 'fr',
    },
  });
  t.after(() => gladys.fake.shutdown());
  const stop = `${PREFIX}:stop:ralliement_c_roseraie`;
  await created(gladys, stop);
  // The feed follows the trams of the next hour: the one of 19:39:40 is
  // listed with its timetable, not taken for gone.
  const passages = app.getSnapshot('ralliement_c_roseraie').passages;
  assert.deepEqual(
    passages.map((p) => [formatTime(p.scheduled, TZ), p.realtime]),
    [
      ['18:39', true],
      ['18:54', true],
      ['19:09', true],
      ['19:24', true],
      ['19:39', false],
      ['19:54', false],
      ['20:11', false],
    ],
  );
  // A feed without any estimate of this stop: the timetable, and no delay.
  const delays = () =>
    gladys.fake.states.filter((state) => state.device_feature_external_id === `${stop}:delay`)
      .length;
  const published = delays();
  api.state.tripUpdates = encodeFeed({ tripUpdates: [] });
  await app.readStops({ force: true });
  assert.equal(gladys.fake.lastState(`${stop}:next`), 'C → Roseraie · 2 min (théorique)');
  assert.equal(delays(), published);
});

test('a disruption, then back to normal: fired once each, never again after a restart', async (t) => {
  const path = storePath();
  const config = { stop_1: 'Molière', lines: 'B', language: 'fr' };
  const { gladys, app, api, clock } = await startApp({ config, path });
  t.after(() => gladys.fake.shutdown());
  // The tram B diverted.
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  await app.trafficTick();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => [event.key, event.data.line_name, event.data.kind]),
    [
      [TRIGGERS.LINE_DISRUPTED, 'Tram B', undefined],
      [TRIGGERS.TRAFFIC_MESSAGE, 'Tram B', 'disrupted'],
    ],
  );
  const [disrupted] = gladys.fake.sceneEvents;
  assert.equal(disrupted.data.line, TRAM_B);
  assert.deepEqual(
    [disrupted.data.state, disrupted.data.title, disrupted.data.start],
    ['disrupted', 'Ligne B modifiée ce soir à Molière', '04/12 17:36'],
  );
  assert.equal(
    disrupted.data.summary,
    'Tram B : Trafic perturbé (Ligne B modifiée ce soir à Molière)',
  );
  // The same reading again: nothing new.
  await app.trafficTick();
  assert.equal(gladys.fake.sceneEvents.length, 2);
  // A restart on the same /data: nothing replayed, nothing downloaded again.
  const second = createFakeGladys({ config });
  t.after(() => second.fake.shutdown());
  const calls = api.calls.length;
  const restarted = createApp(second, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger: silent,
  });
  await second.connect();
  await restarted.whenReady();
  assert.deepEqual(second.fake.sceneEvents, []);
  assert.ok(!api.calls.slice(calls).some((call) => call.path === GTFS_URL));
  // The detour over; a mere information still runs (MODIFIED_SERVICE, its
  // words say no disruption).
  clock.now += 30 * MINUTE;
  api.state.alerts = encodeFeed({
    alerts: [
      alert1({
        effect: 6,
        header: 'Ligne B : horaires adaptés',
        description: 'Ligne B : horaires adaptés ce soir.',
      }),
    ],
  });
  await restarted.trafficTick();
  assert.deepEqual(
    second.fake.sceneEvents.map((event) => [event.key, event.data.state]),
    [[TRIGGERS.LINE_RESTORED, 'info']],
  );
});

test('one request for every stop; quiet stops every 10 minutes', async (t) => {
  const { gladys, app, clock } = await startApp({
    config: {
      stop_1: 'Ralliement',
      stop_2: 'Gares Papin',
      stop_2_line: '2',
      interval: '30',
      added_stops: [
        { stop: 'moliere', line: '', direction: '' },
        { stop: 'chevallerie-2', line: '40', direction: '' },
      ],
    },
  });
  t.after(() => gladys.fake.shutdown());
  assert.equal(app.getStops().length, 4);
  const before = realtimeReads(app);
  clock.now += 31 * 1000;
  await app.readStops();
  assert.equal(realtimeReads(app), before + 1, 'four devices, one request');
  // The night bus N1 leaves Cœur de Maine at 01:30: read every 10 minutes.
  const night = await startApp({ config: { stop_1: 'Cœur de Maine', stop_1_line: 'N1' } });
  t.after(() => night.gladys.fake.shutdown());
  const quiet = realtimeReads(night.app);
  night.clock.now += 2 * MINUTE;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet);
  night.clock.now += IDLE_INTERVAL_MS;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet + 1);
});

test('the open data down: a clear status; without real time, the timetable', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, PAPIN_E20);
  api.state.fail = 503;
  await app.trafficTick();
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /do not answer \(alerts: HTTP 503\)/);
  // The timetable kept in /data still gives the departures.
  assert.match(gladys.fake.lastState(`${PAPIN_E20}:next`), /\(théorique\)$/);
  api.state.fail = null;
  await app.trafficTick();
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.doesNotMatch(gladys.fake.lastState(`${PAPIN_E20}:next`), /théorique/);
  // The real time alone failing: still connected, the timetable meanwhile.
  api.state.failRealtime = 502;
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(gladys.fake.lastState(`${PAPIN_E20}:next`), /\(théorique\)$/);
});

test('widgets: followed stops, a typed stop, lines; valid in every language', async (t) => {
  const { gladys } = await startApp();
  t.after(() => gladys.fake.shutdown());
  for (const language of ['en', 'fr', 'de', 'es']) {
    const answers = [
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stops: [PAPIN_E20, MOLIERE] },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stop_name: 'Molière', line: 'tram B' },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: { lines: 'C' }, language }),
    ];
    for (const answer of answers) {
      assert.equal(answer.success, true);
      assert.deepEqual(validateWidgetContent(answer.data.content), [], language);
    }
  }
  const typed = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
    settings: { stop_name: 'Molière', line: 'tram B' },
    language: 'fr',
  });
  const [heading, , status] = typed.data.content.components;
  assert.equal(heading.text, 'Molière (B)');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['B → Belle-Beille Campus', 'À l’approche · 10 min'],
      ['B → Monplaisir', '8 min · 22 min'],
    ],
  );
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Tram B', 'Trafic normal'],
      ['Ligne 2', 'Trafic normal'],
      ['Ligne 8', 'Trafic perturbé'],
    ],
  );
  const unknown = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, {
    settings: { lines: 'Z9' },
    language: 'en',
  });
  assert.equal(unknown.data.content.components[0].text, 'Unknown or ambiguous: Z9.');
});

test('the traffic widget shows the trams when no line is followed', async (t) => {
  const { gladys } = await startApp({ config: { stop_1: 'Ralliement' } });
  t.after(() => gladys.fake.shutdown());
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Tram A', 'Trafic normal'],
      ['Tram B', 'Trafic normal'],
      ['Tram C', 'Trafic normal'],
    ],
  );
});

test('scene actions: next departures of a stop, traffic of a line', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const next = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_NEXT_DEPARTURES, { stop: MOLIERE });
  assert.equal(next.success, true);
  const { outputs } = next.data;
  assert.deepEqual(
    [outputs.found, outputs.line, outputs.destination, outputs.minutes, outputs.realtime],
    [true, 'C', 'Roseraie', 0, true],
  );
  assert.equal(outputs.delay_minutes, 0);
  // The tram B follows within the minute.
  assert.equal(
    outputs.summary,
    'Prochain passage à Molière : C vers Roseraie à l’approche. Le suivant à l’approche.',
  );
  const bus8 = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, {
    line: BUS_8,
  });
  assert.deepEqual(
    [bus8.data.outputs.line_name, bus8.data.outputs.state, bus8.data.outputs.disrupted],
    ['Ligne 8', 'disrupted', true],
  );
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const traffic = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, { line: TRAM_B });
  // A reading of less than 90 s is reused: the alert is not seen yet.
  assert.equal(traffic.data.outputs.state, 'normal');
  const first = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, {});
  assert.deepEqual(
    [first.data.outputs.line_name, first.data.outputs.summary],
    ['Tram B', 'Tram B : Trafic normal.'],
  );
});

test('configuration actions: test, find a stop, diagnostic', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const tested = await gladys.fake.action(ACTIONS.TEST_CONNECTION);
  assert.equal(tested.success, true);
  const fr = tested.data.message.fr;
  assert.match(fr, /^Open data Irigo joint : 18 lignes, 420 arrêts/);
  assert.match(fr, /Gares Papin \(E20 → Atoll\) : \d+ passage\(s\), prochain E20 dans 7 min/);
  assert.match(fr, /Molière : 28 passage\(s\), prochain C à l’approche/);
  // The alerts replaced by the one of the tram B.
  assert.match(fr, /Tram B : Trafic perturbé · Ligne 2 : Trafic normal · Ligne 8 : Trafic normal/);
  assert.match(fr, /inconnu ou ambigu : Nulle part · inconnu ou ambigu : Z9/);
  // The timetable asked again, unchanged.
  assert.notEqual(api.calls.filter((call) => call.path === GTFS_URL).at(-1).since, '');
  const found = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'foch' });
  const text = found.data.message.fr;
  assert.match(text, /^Saisissez le nom/);
  // The ids of the platforms, the lines in the order of the network.
  assert.match(
    text,
    /\n• Foch-Haras \[1HARA, 2HARA, HARAS, HARAS-E\] → A, C, 1, 2, 3, 4, 6, 8, 9, 10, 11\n/,
  );
  assert.match(
    text,
    /\n• Lorraine - Foch-Maison Bleue \[LOR-FO-A, LORRAIN1\] → 2, 3, 4, 6, 9, 10, 11$/,
  );
  const short = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'r' });
  assert.match(short.data.message.en, /at least two letters/);
  const none = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'zzz' });
  assert.equal(none.data.message.en, 'No stop matches "zzz".');
  const diagnostic = await gladys.fake.action(ACTIONS.DIAGNOSTIC);
  assert.match(diagnostic.data.message.en, /Irigo diagnostic/);
});

test('add, list and remove stops with the buttons, beyond the three of the form', async (t) => {
  const { gladys, app } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const added = await gladys.fake.action(ACTIONS.ADD_STOP, {
    stop: 'foch haras',
    line: 'ligne 11',
  });
  assert.match(added.data.message.en, /^Stop added: Foch-Haras \(11\)\. 3 stop\(s\)/);
  assert.deepEqual(gladys.fake.config.added_stops, [
    { stop: 'foch-haras', line: '11', direction: '' },
  ]);
  assert.ok(
    gladys.fake.discoveredDevices.some(
      (device) => device.external_id === `${PREFIX}:stop:foch-haras_11`,
    ),
  );
  const snapshot = app.getSnapshot('foch-haras_11');
  assert.ok(snapshot.passages.length > 0);
  assert.ok(snapshot.passages.every((p) => p.lineId === '11'));
  const again = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'foch-haras', line: '11' });
  assert.match(again.data.message.en, /already followed/);
  const unknown = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'Nowhere' });
  assert.equal(unknown.data.message.en, 'Unknown or ambiguous: Nowhere.');
  const list = await gladys.fake.action(ACTIONS.LIST_STOPS);
  assert.equal(
    list.data.message.fr,
    '4 arrêt(s) suivi(s) :\n' +
      '1. Gares Papin (E20 → Atoll) (formulaire, arrêt 1)\n' +
      '2. Molière (formulaire, arrêt 2)\n' +
      '3. Nulle part (formulaire, arrêt 3, inconnu ou ambigu)\n' +
      '4. Foch-Haras (11)',
  );
  const inForm = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '2' });
  assert.match(inForm.data.message.en, /is stop 2 of the form/);
  const removed = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '4' });
  assert.match(removed.data.message.en, /^Stop removed: Foch-Haras \(11\)/);
  assert.deepEqual(gladys.fake.config.added_stops, []);
  assert.equal(app.getStops().length, 2);
});
