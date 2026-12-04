// The widget contents pass the validator of the SDK (what the core would
// drop or truncate), in every language.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import {
  buildDeparturesWidget,
  buildTrafficWidget,
  messageContent,
  readCount,
  routeValue,
  shortDate,
  dateText,
  BOARD_COUNT,
} from '../src/widgets.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { NOW, TZ, passage, rawAlert, fixturePassages } from './helpers/fixtures.js';

const PAPIN = await fixturePassages('Gares Papin');
const MOLIERE = await fixturePassages('Molière');
const line = (id, name, mode = 'bus') => ({ id, name, mode });

/**
 * @description Assert that the core would keep the content whole.
 * @param {object} content - The content.
 * @param {string} label - For the message.
 */
function assertValid(content, label) {
  assert.deepEqual(validateWidgetContent(content), [], label);
}

test('departures widget: one compact row per route, soonest first, in every language', () => {
  for (const language of LANGUAGES) {
    const content = buildDeparturesWidget({
      title: 'Gares Papin',
      passages: PAPIN,
      readAt: NOW,
      count: 6,
      language,
      now: NOW,
      timeZone: TZ,
    });
    assertValid(content, language);
    const [heading, caption, status] = content.components;
    assert.equal(heading.text, 'Gares Papin');
    assert.match(caption.text, /^Irigo · .*18:36/);
    assert.equal(status.items.length, 6);
  }
  const fr = buildDeparturesWidget({
    title: 'Gares Papin',
    passages: PAPIN,
    readAt: NOW,
    count: 4,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assert.deepEqual(
    fr.components[2].items.map((item) => [item.label, item.value]),
    [
      ['4 → ANGERS Parc Expo', '2 min · 17 min'],
      ["E20 → BEAUCOUZÉ L'Atoll", '7 min · 25 min'],
      ['2 → ST-BARTHÉLEMY Venaiserie', '9 min · 23 min'],
      ['10 → ANGERS Provins', '10 min · 37 min'],
    ],
  );
});

test('departures widget: a cancelled trip and a late one colour their row', () => {
  const passages = [
    passage({ time: '18:41', cancelled: true, trip: 'C1' }),
    passage({ time: '18:49', trip: 'C2' }),
    passage({ time: '18:39', line: 'B', destination: 'Monplaisir', delay: 6 }),
    passage({ time: '18:43', line: '2', destination: 'AVRILLÉ Plateau Mayenne' }),
  ].sort((a, b) => a.at - b.at);
  const content = buildDeparturesWidget({
    title: 'Foch-Haras',
    passages,
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'troubled');
  assert.deepEqual(
    content.components[2].items.map((item) => [item.label, item.value, item.color]),
    [
      ['2 → AVRILLÉ Plateau Mayenne', '6 min', 'success'],
      ['B → Monplaisir', '8 min', 'warning'],
      ['A → Roseraie', 'supprimé 18:41 · 12 min', 'warning'],
    ],
  );
});

test('departures widget: the two next trips, the cancellations of the hour, the colour of what is shown', () => {
  const rows = (passages) =>
    buildDeparturesWidget({
      title: 'Foch-Haras',
      passages: passages.sort((a, b) => a.at - b.at),
      readAt: NOW,
      count: 6,
      language: 'fr',
      now: NOW,
      timeZone: TZ,
    }).components[2].items.map((item) => [item.label, item.value, item.color]);
  // A short destination: room for two trips and a cancellation.
  const short = (fields) => passage({ destination: 'Verneau', ...fields });
  // A cancellation after the two next trips is shown: it explains the orange.
  assert.deepEqual(
    rows([
      short({ time: '18:43' }),
      short({ time: '18:53' }),
      short({ time: '19:03', cancelled: true }),
    ]),
    [['A → Verneau', '6 min · 16 min · supprimé 19:03', 'warning']],
  );
  // A cancellation between two trips does not hide the second one.
  assert.deepEqual(
    rows([
      short({ time: '18:43' }),
      short({ time: '18:53', cancelled: true }),
      short({ time: '19:03' }),
    ]),
    [['A → Verneau', '6 min · supprimé 18:53 · 26 min', 'warning']],
  );
  // Beyond the hour, the same service day: still two trips.
  assert.deepEqual(rows([short({ time: '23:55' }), short({ time: '24:05' })]), [
    ['A → Verneau', '23:55 · 00:05', 'success'],
  ]);
  // Too long for one line: the trip after the next goes first, then the
  // latest cancellations; the next trip that runs always stays.
  const far = (fields) => passage({ destination: 'Avrillé-Ardenne', ...fields });
  assert.deepEqual(
    rows([
      far({ time: '18:40', cancelled: true }),
      far({ time: '18:41', cancelled: true }),
      far({ time: '18:44' }),
      far({ time: '18:58' }),
    ]),
    [['A → Avrillé-Ardenne', 'supprimé 18:40 · 7 min', 'warning']],
  );
  // A row cut down to its next trip is no longer orange for what it hides.
  const longest = (fields) =>
    passage({
      destination: 'ANGERS Gare routière Esplanade / Saumuroise / TRÉLAZÉ Gare',
      ...fields,
    });
  assert.deepEqual(
    rows([longest({ time: '18:41', cancelled: true }), longest({ time: '18:44' })]).map(
      ([, value, color]) => [value, color],
    ),
    [['7 min', 'success']],
  );
});

test('departures widget: times beyond an hour, nothing announced', () => {
  const options = { language: 'en', now: NOW, timeZone: TZ };
  const late = [passage({ time: '18:43' }), passage({ time: '24:10', realtime: false })];
  assert.equal(routeValue(late, options), '6 min · 00:10');
  // A night passage of the same service day stays a plain time; the next
  // service day says its day, and only the next passage is shown then.
  assert.equal(routeValue([passage({ time: '24:30' })], options), '00:30');
  const timetable = (time) => passage({ time, realtime: false });
  const morning = buildDeparturesWidget({
    title: 'Chevallerie',
    passages: [timetable('28:50'), timetable('29:20')],
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(morning, 'tomorrow');
  assert.equal(morning.components[2].items[0].value, 'demain 04:50');
  assert.equal(routeValue([timetable('53:10')], options), 'Sun 05:10');
  const empty = buildDeparturesWidget({
    title: 'Chevallerie',
    passages: [],
    readAt: NOW,
    count: 6,
    language: 'de',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(empty, 'empty');
  assert.equal(
    empty.components[1].text,
    'Keine Abfahrt angekündigt. Irigo · aktualisiert um 18:36.',
  );
  assert.equal(empty.ttl_seconds, 300);
});

test('departures widget: several stops in one list, a row per stop then its routes', () => {
  const content = buildDeparturesWidget({
    boards: [
      { title: 'Gares Papin', label: 'Gares Papin', passages: PAPIN, readAt: NOW },
      { title: 'Molière', label: 'Molière', passages: MOLIERE, readAt: NOW - 60000 },
      { title: 'Chevallerie', label: 'Chevallerie', passages: [], readAt: NOW },
    ],
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'several');
  const [heading, caption, status] = content.components;
  assert.equal(heading.text, 'Gares Papin · Molière · Chevallerie');
  assert.equal(caption.text, 'Irigo');
  assert.equal(status.items[0].icon, 'map-pin');
  assert.equal(status.items[0].value, 'lu à 18:36');
  const moliere = status.items.findIndex((item) => item.label === 'Molière');
  // A tram a few seconds away is at the platform: "À l’approche".
  assert.deepEqual(
    status.items.slice(moliere, moliere + 4).map((item) => [item.label, item.value]),
    [
      ['Molière', 'lu à 18:35'],
      ['C → Roseraie', 'À l’approche · 15 min'],
      ['B → Belle-Beille Campus', 'À l’approche · 10 min'],
      ['Chevallerie', 'Aucun passage annoncé'],
    ],
  );
  assert.equal(status.items.at(-1).value, 'Aucun passage annoncé');
  assert.ok(status.items.length <= 10);
});

test('traffic widget: states, messages under way and coming, in every language', () => {
  const traffic = parseTraffic({
    alerts: [
      rawAlert(),
      rawAlert({
        id: 'hours',
        routeIds: ['C'],
        effect: 6,
        header: 'Ligne C : horaires adaptés',
        description: 'Ligne C : horaires adaptés ce soir, derniers départs vers 23h.',
        url: 'https://www.irigo.fr/deviation/info.pdf',
      }),
      rawAlert({
        id: 'bressigny',
        routeIds: ['02'],
        header: 'TR/L02/Dev/ CODE',
        description:
          'Travaux rue Bressigny : la ligne 2 est déviée. Arrêts non desservis : "Bressigny" et "Foch-Haras".',
        periods: [{ start: NOW / 1000 + 2 * 86400, end: NOW / 1000 + 2 * 86400 + 5 * 3600 }],
      }),
      rawAlert({
        id: 'cut',
        routeIds: ['A'],
        effect: 1,
        header: '⛔ Ligne A interrompue entre Foch-Haras et Roseraie',
        description: 'Aucun tram entre Foch-Haras et Roseraie.',
        periods: [{ start: 1796400000, end: 1796428800 }],
      }),
    ],
  });
  const lines = [
    line('A', 'A', 'tram'),
    line('B', 'B', 'tram'),
    line('C', 'C', 'tram'),
    line('02', '2'),
    line('20', 'E20'),
  ].map((entry) => ({ line: entry, traffic: lineTraffic(traffic, entry.id, NOW) }));
  for (const language of LANGUAGES) {
    const content = buildTrafficWidget({ lines, readAt: NOW, language, now: NOW, timeZone: TZ });
    assertValid(content, language);
  }
  const fr = buildTrafficWidget({ lines, readAt: NOW, language: 'fr', now: NOW, timeZone: TZ });
  const [heading, status, cards, caption] = fr.components;
  assert.equal(heading.text, 'Trafic Irigo');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['Tram A', 'Trafic très perturbé', 'danger'],
      ['Tram B', 'Trafic perturbé', 'warning'],
      ['Tram C', 'Info trafic', 'info'],
      ['Ligne 2', 'Trafic normal', 'success'],
      ['Ligne E20', 'Trafic normal', 'success'],
    ],
  );
  // Under way, the heaviest first, then the coming ones, with their period.
  assert.deepEqual(
    cards.items.map((item) => [item.title, item.badge.text, item.subtitle]),
    [
      [
        'Ligne A interrompue entre Foch-Haras et Roseraie',
        'Tram A',
        'Forte perturbation · 17:00 → 05/12 01:00',
      ],
      ['Ligne B modifiée ce soir à Molière', 'Tram B', 'Perturbation · 17:36 → 21:36'],
      ['Ligne C : horaires adaptés', 'Tram C', 'Information · 17:36 → 21:36'],
      [
        'Travaux rue Bressigny : la ligne 2 est déviée.',
        'Ligne 2',
        'À venir · 06/12 18:36 → 06/12 23:36',
      ],
    ],
  );
  assert.match(cards.items[1].description, /non desservie/);
  assert.equal(cards.items[2].links[0].url, 'https://www.irigo.fr/deviation/info.pdf');
  assert.equal(caption.text, 'Irigo · mis à jour à 18:36');
  // Nothing to say.
  const calm = buildTrafficWidget({
    lines: [lines[4]],
    readAt: NOW,
    language: 'es',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(calm, 'calm');
  assert.equal(
    calm.components[2].text,
    'Ningún aviso de tráfico para estas líneas. Irigo · actualizado a las 18:36.',
  );
});

test('messages and settings', () => {
  assertValid(messageContent('Hello'), 'message');
  assert.equal(readCount(undefined, BOARD_COUNT), BOARD_COUNT.default);
  assert.equal(readCount('99', BOARD_COUNT), BOARD_COUNT.max);
  assert.equal(readCount(0, BOARD_COUNT), BOARD_COUNT.min);
  assert.equal(shortDate(Date.parse('2026-12-31T22:59:00Z'), TZ), '31/12');
  assert.equal(shortDate(null, TZ), '');
  assert.equal(dateText(Date.parse('2026-12-04T15:48:00Z'), NOW, TZ), '16:48');
  assert.equal(dateText(Date.parse('2026-12-02T20:31:00Z'), NOW, TZ), '02/12 21:31');
  assert.equal(dateText(null, NOW, TZ), '');
});
