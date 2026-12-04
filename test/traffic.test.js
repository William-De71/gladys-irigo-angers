import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  plainText,
  withoutPictographs,
  titleOf,
  linkOf,
  readableHeader,
  alertState,
  messageOf,
  parseTraffic,
  messageAt,
  lineTraffic,
  seriousMessages,
} from '../src/traffic.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { ALERTS, NOW, rawAlert } from './helpers/fixtures.js';

const HOUR = 3600;
const now = NOW / 1000;

test('texts: plain, a title, a link', () => {
  assert.equal(plainText(' Ligne 6 <br/>déviée\r\n\n  ce soir '), 'Ligne 6\ndéviée\nce soir');
  assert.equal(
    titleOf('', 'Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé. En raison de travaux…'),
    'Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé.',
  );
  assert.equal(
    linkOf('https://www.irigo.fr/deviation/a b.pdf'),
    'https://www.irigo.fr/deviation/a%20b.pdf',
  );
  assert.equal(linkOf('http://insecure.fr'), '');
  // A header that reads as an internal code gives way to the text; dates do not.
  assert.equal(readableHeader('    TR/L17/Dev/ TRL17Dev- 17DEV  2 SENSRUGBY'), false);
  assert.equal(readableHeader('Lignes 35 et 38 déviées du 30/11 au 14/12.'), true);
});

test('the pictographs leave the titles', () => {
  assert.equal(
    withoutPictographs('⛔ Ligne C : Ralliement non desservi '),
    'Ligne C : Ralliement non desservi',
  );
  assert.equal(withoutPictographs('⚠️Ligne 10 déviée ▶ Trélazé'), 'Ligne 10 déviée Trélazé');
  assert.equal(withoutPictographs('🚧 - Travaux'), 'Travaux');
  // Digits, letters and accents stay.
  assert.equal(withoutPictographs('Ligne A : 4/12, 10h30'), 'Ligne A : 4/12, 10h30');
  // In the text, they stay: Irigo marks the lines with them.
  const message = messageOf(rawAlert());
  assert.equal(message.title, 'Ligne B modifiée ce soir à Molière');
  assert.match(message.text, /^Ligne B modifiée ce soir\n⚠ En raison de travaux rue Molière\n⛔ /);
});

test('the weight of an alert: its effect, its severity, else its words', () => {
  const state = (fields, text = '') => alertState(rawAlert(fields), text);
  assert.equal(state({ effect: 1 }), 'major');
  assert.equal(state({ effect: 4 }), 'disrupted');
  assert.equal(state({ effect: 7 }), 'info');
  assert.equal(state({ severity: 4 }), 'major');
  // An interruption sent as a detour or a reduced service is major.
  assert.equal(state({ effect: 4 }, 'Service interrompu entre Molière et Monplaisir.'), 'major');
  assert.equal(state({ effect: 2 }, 'La ligne 6 est limitée à Jean Moulin.'), 'disrupted');
  // MODIFIED_SERVICE: Irigo sends it for real disruptions too: by its words.
  assert.equal(state({ effect: 6 }), 'info');
  assert.equal(state({ effect: 6 }, 'Horaires adaptés le 25/12.'), 'info');
  assert.equal(state({ effect: 6 }, '⛔ Stations Ralliement non desservies.'), 'disrupted');
  assert.equal(state({ effect: 6 }, 'Le réseau sera perturbé à partir de 13:30.'), 'disrupted');
  assert.equal(state({ effect: 6 }, 'Ligne B interrompue entre Molière et Monplaisir.'), 'major');
  assert.equal(state({}, 'Aucun tram entre Molière et Monplaisir.'), 'major');
  assert.equal(state({}, 'Pas de tram ce matin.'), 'major');
  assert.equal(state({}, 'La ligne 2 est déviée.'), 'disrupted');
  // A word ending with an accent still ends there (no `\b` after "é").
  assert.equal(state({}, 'Bus dévié par la route de Champigné'), 'disrupted');
  assert.equal(state({}, 'Trafic limité ce soir'), 'disrupted');
  assert.equal(state({}, 'Arrêt déplacé'), 'info');
  assert.equal(state({}, 'Arrêts non desservis dans les 2 sens.'), 'disrupted');
  assert.equal(state({}, 'Ligne exclusivement réservée aux usagers ESAT et MFR'), 'info');
});

test('the real alerts of Irigo: diversions under way, the tram C on Sunday', () => {
  const traffic = parseTraffic(decodeFeed(ALERTS));
  assert.equal(traffic.messages.length, 16);
  // The tram C modified on Sunday (MODIFIED_SERVICE): a station not served,
  // so a disruption, no emoji in the title.
  const tramC = traffic.messages.find((message) => message.id.startsWith('cc67aa6b'));
  assert.deepEqual(tramC, {
    id: 'cc67aa6b-3528-4a32-af9b-0c314bdb895a',
    lineIds: ['C'],
    state: 'disrupted',
    title: 'Ligne C modifiée le 06/12 de 15h15 à 17h00',
    text:
      'Ligne C modifiée le 06/12 de 15h15 à 17h00\n⚠ En raison de la Course des Pères Noël à ' +
      'Angers\n⛔ Stations Ralliement non desservies.\n▶ Se reporter aux stations Molière ou ' +
      'Foch Maison Bleue.',
    url: '',
    periods: [{ start: 1796566500000, end: 1796572800000 }],
    hours: '',
  });
  // The demonstration of Saturday: MODIFIED_SERVICE, "perturbé": disrupted.
  const demonstration = traffic.messages.find((message) => message.id.startsWith('c21134d1'));
  assert.equal(demonstration.state, 'disrupted');
  assert.equal(demonstration.lineIds.length, 25);
  // The lines reserved for an ESAT (OTHER_EFFECT): information.
  assert.equal(lineTraffic(traffic, '301', NOW).state, 'info');
  assert.ok(traffic.messages.every((message) => !/\p{Extended_Pictographic}/u.test(message.title)));
  // Tonight the tram C runs normally; Saturday and Sunday are coming.
  const tram = lineTraffic(traffic, 'C', NOW);
  assert.deepEqual(
    [tram.state, tram.messages, tram.upcoming.map((m) => [m.title, m.start])],
    [
      'normal',
      [],
      [
        ['Manifestation prévue samedi 05/12/2026.', 1796446800000],
        ['Ligne C modifiée le 06/12 de 15h15 à 17h00', 1796566500000],
      ],
    ],
  );
  // The bus 9: a diversion since June, another one on Monday.
  const line9 = lineTraffic(traffic, '09', NOW);
  assert.deepEqual([line9.state, line9.since], ['disrupted', 1781492400000]);
  assert.deepEqual(
    line9.messages.map((message) => message.title),
    ['Ligne 9 déviée du 15/06 au 28/02 aux Ponts de Cé'],
  );
  assert.deepEqual(
    line9.upcoming.map((message) => message.title),
    ['Manifestation prévue samedi 05/12/2026.', 'Ligne 9 déviée le 07/12 à Angers de 8h15 à 12h00'],
  );
  // The map of the diversion: a PDF on irigo.fr.
  const line8 = lineTraffic(traffic, '08', NOW);
  assert.equal(line8.state, 'disrupted');
  assert.match(line8.messages[0].url, /^https:\/\/www\.irigo\.fr\/deviation\/.+\.pdf$/);
  assert.deepEqual(line8.messages[0].lineIds, ['08']);
  assert.deepEqual(lineTraffic(traffic, 'N1', NOW), {
    state: 'normal',
    since: null,
    messages: [],
    upcoming: [],
  });
});

test('a platform alert concerns the lines calling there', () => {
  const message = messageOf(rawAlert({ routeIds: [], stopIds: ['1RALL'] }), (stopId) =>
    stopId === '1RALL' ? ['C'] : [],
  );
  assert.deepEqual(message.lineIds, ['C']);
  // No line at all: dropped.
  assert.deepEqual(parseTraffic({ alerts: [rawAlert({ routeIds: [] })] }).messages, []);
});

test('periods: under way, coming, over; the state of a line', () => {
  const base = messageOf(rawAlert());
  assert.equal(messageAt(base, NOW).coming, false);
  assert.equal(messageAt({ ...base, periods: [] }, NOW).start, null);
  assert.equal(
    messageAt(
      { ...base, periods: [{ start: (now - 5 * HOUR) * 1000, end: (now - HOUR) * 1000 }] },
      NOW,
    ),
    null,
  );
  const traffic = parseTraffic({
    alerts: [
      rawAlert({ id: 'detour' }),
      rawAlert({ id: 'cut', effect: 1, periods: [{ start: now - 600, end: null }] }),
      rawAlert({
        id: 'soon',
        header: 'Concert à l’Arena Loire',
        description: 'Desserte renforcée.',
        periods: [{ start: now + 24 * HOUR, end: now + 28 * HOUR }],
      }),
      rawAlert({ id: 'later', periods: [{ start: now + 5 * 24 * HOUR, end: null }] }),
    ],
  });
  const line = lineTraffic(traffic, 'B', NOW);
  assert.equal(line.state, 'major');
  assert.equal(line.since, NOW - 600000);
  assert.deepEqual(
    line.messages.map((m) => m.id),
    ['cut', 'detour'],
  );
  assert.deepEqual(
    line.upcoming.map((m) => m.id),
    ['soon'],
  );
  assert.equal(seriousMessages(line).length, 2);
  assert.equal(lineTraffic(traffic, 'A', NOW).state, 'normal');
  assert.equal(lineTraffic(null, 'B', NOW).state, 'unknown');
  const info = parseTraffic({
    alerts: [rawAlert({ effect: 6, header: 'Horaires adaptés', description: 'Horaires adaptés.' })],
  });
  assert.deepEqual(
    [lineTraffic(info, 'B', NOW).state, lineTraffic(info, 'B', NOW).since],
    ['info', null],
  );
});
