// The traps of the Gladys core that the fake Gladys does not catch
// (community feedback, thread 11005): a device is only polled with
// should_poll AND poll_frequency, every feature needs min / max / read_only /
// has_feedback, a wrong category / type pair shows no icon nor label, and a
// single invalid field rejects the whole discovery batch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

import {
  stopKey,
  followedName,
  idsOf,
  parseExternalId,
  buildStopDevice,
  buildStopStates,
  buildLineDevice,
  buildLineStates,
  lineStatusText,
  DEVICE_TYPES,
} from '../src/device.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { fakeGladys, NOW, TZ, passage, rawAlert } from './helpers/fixtures.js';

const HARAS_A = {
  stop: { code: 'foch-haras', name: 'Foch-Haras' },
  line: { id: 'A', name: 'A', mode: 'tram' },
  direction: 'Roseraie',
};
HARAS_A.key = stopKey(HARAS_A.stop, HARAS_A.line, HARAS_A.direction);
HARAS_A.name = followedName(HARAS_A);
const PAPIN = {
  stop: { code: 'gares-papin', name: 'Gares Papin' },
  line: null,
  direction: '',
};
PAPIN.key = stopKey(PAPIN.stop, null, '');
PAPIN.name = followedName(PAPIN);
const TRAM_B = { id: 'B', name: 'B', mode: 'tram' };
const BUS_2 = { id: '02', name: '2', mode: 'bus' };
const NIGHT_N1 = { id: 'N1', name: 'N1', mode: 'bus' };
const TRAM_C = { id: 'C', name: 'C', mode: 'tram' };
const EXPRESS_E20 = { id: '20', name: 'E20', mode: 'bus' };
const PASSAGES = [
  passage({ time: '18:50', delay: 1 }),
  passage({ time: '19:05', delay: 0 }),
  passage({ time: '18:46', line: '2', destination: 'AVRILLÉ Plateau Mayenne' }),
];
const forStop = (list) => list.filter((entry) => entry.lineId === 'A').sort((a, b) => a.at - b.at);
const traffic = parseTraffic({
  alerts: [
    rawAlert(),
    rawAlert({
      id: 'info-c',
      routeIds: ['C'],
      effect: 6,
      header: 'Ligne C : horaires adaptés le 24/12',
      description: 'Ligne C : horaires adaptés le 24/12, derniers départs vers 21h.',
    }),
  ],
});

const devices = (language) => [
  buildStopDevice(fakeGladys, HARAS_A, language),
  buildStopDevice(fakeGladys, PAPIN, language),
  buildLineDevice(fakeGladys, TRAM_B, language),
  buildLineDevice(fakeGladys, BUS_2, language),
  buildLineDevice(fakeGladys, TRAM_C, language),
  buildLineDevice(fakeGladys, NIGHT_N1, language),
  buildLineDevice(fakeGladys, EXPRESS_E20, language),
];

// Pairs with an icon and a label in the Gladys front (front/src/utils/consts.js).
const PAIRS = [
  [DEVICE_FEATURE_CATEGORIES.TEXT, DEVICE_FEATURE_TYPES.TEXT.TEXT, undefined],
  [
    DEVICE_FEATURE_CATEGORIES.DURATION,
    DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    DEVICE_FEATURE_UNITS.MINUTES,
  ],
  [DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR, DEVICE_FEATURE_TYPES.SENSOR.INTEGER, undefined],
];

test('devices are never polled by Gladys: the integration has its own timer', () => {
  for (const device of devices('en')) {
    assert.equal(device.should_poll, false, device.external_id);
    assert.equal(device.poll_frequency, undefined);
  }
});

test('every feature carries min, max, read_only and has_feedback, in every language', () => {
  for (const language of LANGUAGES) {
    for (const device of devices(language)) {
      for (const feature of device.features) {
        for (const key of ['min', 'max']) {
          assert.equal(typeof feature[key], 'number', `${feature.external_id}.${key}`);
        }
        assert.ok(feature.min <= feature.max, feature.external_id);
        assert.equal(feature.read_only, true, feature.external_id);
        assert.equal(feature.has_feedback, false, feature.external_id);
        assert.ok(feature.name.length > 0 && feature.name.length <= 255);
      }
      const names = new Set(device.features.map((feature) => feature.name));
      assert.equal(names.size, device.features.length, 'every feature has its own name');
    }
  }
});

test('category / type / unit pairs known to the Gladys front, from the SDK constants', () => {
  for (const feature of devices('en').flatMap((device) => device.features)) {
    assert.ok(
      PAIRS.some(
        ([category, type, unit]) =>
          feature.category === category && feature.type === type && feature.unit === unit,
      ),
      `${feature.external_id}: ${feature.category}/${feature.type}/${feature.unit}`,
    );
  }
});

test('ids from the code of the stop, the line name and the direction; read back', () => {
  const [haras, papin, tramB, bus2, tramC, n1, e20] = devices('fr');
  assert.equal(haras.external_id, 'ext:irigo-angers:stop:foch-haras_a_roseraie');
  assert.equal(haras.name, 'Irigo Foch-Haras (A → Roseraie)');
  assert.equal(papin.external_id, 'ext:irigo-angers:stop:gares-papin');
  assert.equal(papin.name, 'Irigo Gares Papin');
  // The line name ("2"), never the route id ("02").
  assert.deepEqual([bus2.external_id, bus2.name], ['ext:irigo-angers:line:2', 'Irigo ligne 2']);
  assert.deepEqual([tramB.external_id, tramB.name], ['ext:irigo-angers:line:b', 'Irigo tram B']);
  assert.deepEqual([tramC.external_id, tramC.name], ['ext:irigo-angers:line:c', 'Irigo tram C']);
  assert.equal(n1.external_id, 'ext:irigo-angers:line:n1');
  // The express line: its name ("E20"), never its route id ("20").
  assert.deepEqual([e20.external_id, e20.name], ['ext:irigo-angers:line:e20', 'Irigo ligne E20']);
  assert.deepEqual(
    devices('de')
      .slice(2, 5)
      .map((device) => device.name),
    ['Irigo Tram B', 'Irigo Linie 2', 'Irigo Tram C'],
  );
  assert.equal(devices('en')[6].name, 'Irigo line E20');
  assert.equal(devices('es')[2].name, 'Irigo tranvía B');
  assert.deepEqual(parseExternalId('ext:irigo-angers:stop:gares-papin:wait'), {
    type: 'stop',
    key: 'gares-papin',
  });
  assert.deepEqual(parseExternalId('ext:irigo-angers:line:c'), { type: 'line', key: 'c' });
  assert.equal(parseExternalId('something'), null);
  // Other accents or case in the direction: the same device.
  assert.equal(stopKey(HARAS_A.stop, HARAS_A.line, 'ROSERAIE'), HARAS_A.key);
  assert.deepEqual(
    haras.params.map((param) => [param.name, param.value]),
    [
      ['IRIGO_STOP', 'Foch-Haras'],
      ['IRIGO_LINE', 'A'],
      ['IRIGO_DIRECTION', 'Roseraie'],
    ],
  );
});

test('stop states: the next passage, the two waits and the delay', () => {
  const states = buildStopStates(fakeGladys, HARAS_A, forStop(PASSAGES), {
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').pop(), s.state ?? s.text]),
  );
  // 18:36:29: the A of 18:50, 1 min late (18:51), then the one of 19:05.
  assert.equal(byKey.wait, 14);
  assert.equal(byKey.following, 28);
  assert.equal(byKey.delay, 1);
  assert.equal(byKey.next, 'A → Roseraie · 14 min (+1 min de retard)');
  // The timetable only: no delay published, the text says it.
  const scheduled = buildStopStates(
    fakeGladys,
    HARAS_A,
    [passage({ time: '18:42', realtime: false })],
    { language: 'en', now: NOW, timeZone: TZ },
  );
  assert.deepEqual(
    scheduled.map((s) => s.device_feature_external_id.split(':').pop()),
    ['next', 'wait'],
  );
  assert.equal(scheduled[0].text, 'A → Roseraie · 5 min (timetable)');
  // A first trip of the next service day says its day, like the widget.
  const morning = buildStopStates(
    fakeGladys,
    HARAS_A,
    [passage({ time: '28:50', realtime: false })],
    { language: 'fr', now: NOW, timeZone: TZ },
  );
  assert.equal(morning[0].text, 'A → Roseraie · demain 04:50 (théorique)');
  // Nothing announced: the waits are left untouched.
  const empty = buildStopStates(fakeGladys, PAPIN, [], { language: 'es', now: NOW });
  assert.deepEqual(
    empty.map((s) => s.text),
    ['Ningún paso anunciado'],
  );
});

test('line states: the state with the title of the heaviest message, the count', () => {
  assert.deepEqual(
    buildLineStates(fakeGladys, TRAM_B, lineTraffic(traffic, 'B', NOW), 'fr').map(
      (s) => s.text ?? s.state,
    ),
    ['Trafic perturbé : Ligne B modifiée ce soir à Molière', 1],
  );
  assert.deepEqual(
    buildLineStates(fakeGladys, BUS_2, lineTraffic(traffic, '02', NOW), 'en').map(
      (s) => s.text ?? s.state,
    ),
    ['Normal traffic', 0],
  );
  const [status] = buildLineStates(fakeGladys, TRAM_C, lineTraffic(traffic, 'C', NOW), 'de');
  assert.equal(status.text, 'Verkehrsinformation: Ligne C : horaires adaptés le 24/12');
  assert.equal(lineStatusText({ state: 'major', messages: [] }, 'es'), 'Tráfico muy alterado');
});

test('the discovery batch and the states pass the checks of the fake host API', async (t) => {
  const gladys = createFakeGladys({});
  t.after(() => gladys.fake.shutdown());
  await gladys.connect();
  for (const language of LANGUAGES) {
    await gladys.publishDiscoveredDevices([
      buildStopDevice(gladys, HARAS_A, language),
      buildLineDevice(gladys, TRAM_B, language),
    ]);
  }
  const [stop, line] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(stop);
  await gladys.fake.deviceCreated(line);
  await gladys.publishStates(
    buildStopStates(gladys, HARAS_A, forStop(PASSAGES), { language: 'en', now: NOW }),
  );
  await gladys.publishStates(buildLineStates(gladys, TRAM_B, lineTraffic(traffic, 'B', NOW), 'en'));
  assert.equal(idsOf(gladys, DEVICE_TYPES.STOP, HARAS_A.key).device, stop.external_id);
  assert.equal(idsOf(gladys, DEVICE_TYPES.LINE, 'B').device, line.external_id);
  assert.equal(gladys.fake.lastState(`${stop.external_id}:wait`), 14);
  assert.equal(gladys.fake.lastState(`${line.external_id}:messages`), 1);
});
