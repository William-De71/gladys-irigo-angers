import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  fold,
  slug,
  lineOf,
  byLine,
  groupStops,
  findLine,
  findStop,
  searchStops,
  gtfsDate,
  createNetwork,
  MODES,
} from '../src/network.js';
import { readGtfs } from '../src/gtfs.js';
import { createIrigoClient } from '../src/irigo-api.js';
import { createStore } from '../src/store.js';
import { newDaySince } from '../src/time.js';
import {
  GTFS_ZIP,
  NOW,
  TZ,
  LAST_MODIFIED,
  fakeIrigo,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
  storePath,
  silent,
} from './helpers/fixtures.js';

const reference = await readGtfs(GTFS_ZIP);
const lines = reference.routes.map(lineOf).sort(byLine);
const stops = groupStops(reference.stops, reference.linesByStop);

test('names folded for comparisons, slugs for the ids', () => {
  assert.equal(fold('Gare Routière (Angers)'), 'gare routiere angers');
  assert.equal(fold("BEAUCOUZÉ L'Atoll"), 'beaucouze l atoll');
  assert.equal(slug('Lorraine - Foch-Maison Bleue'), 'lorraine-foch-maison-bleue');
  assert.equal(gtfsDate(NOW, TZ), '20261204');
});

test('lines: route id, public name, mode and colour, in the order of Irigo', () => {
  assert.deepEqual(
    lines.find((line) => line.id === '02'),
    {
      id: '02',
      // "02" reads "2".
      name: '2',
      longName: 'AVRILLÉ Plateau Mayenne - ST-BARTHÉLEMY Venaiserie',
      mode: MODES.BUS,
      color: '#9B1670',
      order: null,
    },
  );
  // The route "20" is the express line "E20".
  assert.equal(lines.find((line) => line.id === '20').name, 'E20');
  // No route_sort_order: the trams, then the buses 1 to 42 with the express
  // lines among them (E20 reads as 20), then N1, N2.
  assert.deepEqual(
    lines.map((line) => [line.id, line.name, line.mode]),
    [
      ['A', 'A', 'tram'],
      ['B', 'B', 'tram'],
      ['C', 'C', 'tram'],
      ['01', '1', 'bus'],
      ['02', '2', 'bus'],
      ['03', '3', 'bus'],
      ['04', '4', 'bus'],
      ['06', '6', 'bus'],
      ['08', '8', 'bus'],
      ['09', '9', 'bus'],
      ['10', '10', 'bus'],
      ['11', '11', 'bus'],
      ['20', 'E20', 'bus'],
      ['21', 'E21', 'bus'],
      ['22', 'E22', 'bus'],
      ['40', '40', 'bus'],
      ['N1', 'N1', 'bus'],
      ['N2', 'N2', 'bus'],
    ],
  );
  // The whole plan of Irigo: the school runs (101 and beyond) come last,
  // after N1, NavM and SCO; any other route type is a bus.
  const plan = [
    { id: '151', shortName: '151', type: 3 },
    { id: 'SCO', shortName: 'SCO', type: 3 },
    { id: '42', shortName: '42', type: 3 },
    { id: '25', shortName: 'E25', type: 3 },
    { id: 'NavM', shortName: 'NavM', type: 3 },
    { id: '12', shortName: '12', type: 3 },
    { id: 'N1', shortName: 'N1', type: 3 },
    { id: 'C', shortName: 'C', type: 0 },
    { id: '05', shortName: '5', type: 3 },
    { id: 'X', shortName: 'X', type: 6 },
    { id: 'B', shortName: 'B', type: 0 },
  ]
    .map(lineOf)
    .sort(byLine);
  assert.deepEqual(
    plan.map((line) => line.name),
    ['B', 'C', '5', '12', 'E25', '42', 'N1', 'NavM', 'SCO', 'X', '151'],
  );
  assert.equal(plan.find((line) => line.id === 'X').mode, MODES.BUS);
  // A network that sends its order keeps it.
  const ordered = [
    { id: '2', shortName: '2', type: 3, sortOrder: 1 },
    { id: 'T', shortName: 'T', type: 0, sortOrder: 2 },
  ]
    .map(lineOf)
    .sort(byLine);
  assert.deepEqual(
    ordered.map((line) => line.id),
    ['2', 'T'],
  );
});

test('a line is typed the way users read it', () => {
  const id = (typed) => findLine(lines, typed)?.id ?? null;
  assert.equal(id('A'), 'A');
  assert.equal(id('a'), 'A');
  assert.equal(id('tram a'), 'A');
  assert.equal(id('Tramway B'), 'B');
  assert.equal(id('ligne C'), 'C');
  assert.equal(id('2'), '02');
  assert.equal(id('02'), '02');
  assert.equal(id('bus 2'), '02');
  assert.equal(id('ligne 11'), '11');
  // The express lines: by their name or their number.
  assert.equal(id('E20'), '20');
  assert.equal(id('e20'), '20');
  assert.equal(id('20'), '20');
  assert.equal(id('ligne E21'), '21');
  assert.equal(id('n1'), 'N1');
  // Not in the fixture (5, 12), no cable car in Angers: unknown.
  assert.equal(id('5'), null);
  assert.equal(id('12'), null);
  assert.equal(id('téléphérique'), null);
  assert.equal(id('tram'), null);
  assert.equal(id(''), null);
});

test('stops: the platforms of one name in one place, their codes and lines', () => {
  assert.equal(stops.length, 420);
  const haras = stops.find((stop) => stop.name === 'Foch-Haras');
  // The trams on their platforms, the buses on the street; the platforms
  // shown by their ids (the stop_code of Irigo is an internal number).
  assert.deepEqual(haras, {
    code: 'foch-haras',
    name: 'Foch-Haras',
    ids: ['1HARA', '2HARA', 'HARAS', 'HARAS-E'],
    platforms: ['1HARA', '2HARA', 'HARAS', 'HARAS-E'],
    lines: ['A', 'C', '01', '03', '08', '06', '02', '10', '04', '09', '11'],
    lat: 47.46699,
    lon: -0.55235,
  });
  assert.deepEqual(stops.find((stop) => stop.name === 'Ralliement').ids, ['1RALL', '2RALL']);
  // Every code is unique; a name in two places makes two stops (Avrillé and
  // Trélazé, 17 km apart).
  assert.equal(new Set(stops.map((stop) => stop.code)).size, stops.length);
  assert.deepEqual(
    stops.filter((stop) => stop.name === 'Chevallerie').map((stop) => [stop.code, stop.ids]),
    [
      ['chevallerie', ['CHEVA-E', 'CHEVAL']],
      ['chevallerie-2', ['TRELCH-E', 'TRELCHEV']],
    ],
  );
  const twins = groupStops(
    [
      { id: '1', code: '', name: 'Molière', lat: 0, lon: 0 },
      { id: '2', code: '', name: 'Moliere', lat: 0, lon: 0 },
    ],
    {},
  );
  assert.deepEqual(
    twins.map((stop) => stop.code),
    ['moliere'],
  );
});

test('a stop is typed by its name, a few of its words or a platform id', () => {
  const name = (typed) => findStop(stops, typed)?.name ?? null;
  assert.equal(name('ralliement'), 'Ralliement');
  assert.equal(name('RALLIEMENT'), 'Ralliement');
  assert.equal(name('moliere'), 'Molière');
  assert.equal(name('foch haras'), 'Foch-Haras');
  assert.equal(name('papin'), 'Gares Papin');
  assert.equal(name('1RALL'), 'Ralliement');
  assert.equal(name('haras-e'), 'Foch-Haras');
  assert.equal(findStop(stops, 'chevallerie-2').ids.join(), 'TRELCH-E,TRELCHEV');
  // "Foch-Haras", "Foch-Maison Bleue"…: the user says which.
  assert.equal(name('foch'), null);
  assert.equal(name('gares'), null);
  assert.equal(name('Nulle part'), null);
  assert.equal(name(''), null);
  assert.deepEqual(
    searchStops(stops, 'foch').map((stop) => stop.name),
    ['Foch-Haras', 'Foch-Maison Bleue', 'Foch-St-Aubin', 'Lorraine - Foch-Maison Bleue'],
  );
  assert.deepEqual(searchStops(stops, '  '), []);
});

/**
 * @description A network on the fake Irigo, with its store.
 * @param {object} [options] - `{ path, clock }`.
 * @returns {Promise<object>} `{ network, api, fetch, store, clock, path }`.
 */
async function network({ path = storePath(), clock = { now: NOW } } = {}) {
  const fetch = fakeIrigo();
  const api = createIrigoClient({
    fetch,
    now: () => clock.now,
    gtfsUrl: GTFS_URL,
    tripUpdatesUrl: TRIP_UPDATES_URL,
    alertsUrl: ALERTS_URL,
  });
  const store = createStore({ path });
  await store.load();
  return {
    network: createNetwork({
      api,
      store,
      zipPath: join(dirname(path), 'irigo-angers-gtfs.zip'),
      now: () => clock.now,
      isNewDay: (since) => newDaySince(since, clock.now, TZ),
      timeZone: TZ,
      logger: silent,
    }),
    api,
    fetch,
    store,
    clock,
    path,
  };
}

test('the timetable is read once, kept with the zip, asked again daily (304)', async () => {
  const first = await network();
  assert.equal((await first.network.lines()).length, 18);
  assert.equal((await first.network.stops()).length, 420);
  await first.network.resolveStop('ralliement');
  assert.equal(first.fetch.calls.length, 1);
  assert.equal(first.store.data.network.lastModified, LAST_MODIFIED);
  assert.ok(existsSync(join(dirname(first.path), 'irigo-angers-gtfs.zip')));
  // A restart: the store and the zip, nothing downloaded.
  const restart = await network({ path: first.path });
  assert.equal((await restart.network.resolveLine('E20')).id, '20');
  assert.equal(restart.fetch.calls.length, 0);
  // The next day: asked again with If-Modified-Since, unchanged.
  restart.clock.now = NOW + 24 * 3600 * 1000;
  await restart.network.lines();
  assert.deepEqual(restart.fetch.calls, [{ path: GTFS_URL, since: LAST_MODIFIED }]);
  assert.equal(restart.api.requests.notModified, 1);
  // A failure keeps what is known.
  restart.fetch.state.fail = 503;
  assert.equal((await restart.network.lines(true)).length, 18);
});

test('without anything kept, a failure is an error', async () => {
  const { network: net, fetch } = await network();
  fetch.state.fail = 'network';
  await assert.rejects(net.lines(), { kind: 'unreachable' });
});

test('the timetable of the stops: built from the zip, kept while it holds them', async () => {
  const { network: net } = await network();
  const ralliement = await net.resolveStop('ralliement');
  const haras = await net.resolveStop('foch haras');
  const first = await net.timetable([ralliement]);
  assert.deepEqual(first.codes, ['ralliement']);
  assert.equal(first.from, '20261203');
  assert.equal(first.to, '20261210');
  assert.ok(first.rows.length > 10);
  assert.ok(first.rows.every(([, stopId]) => ralliement.ids.includes(stopId)));
  // Kept as is for the same stop.
  assert.equal(await net.timetable([ralliement]), first);
  // Another stop: both.
  const both = await net.timetable([haras]);
  assert.deepEqual(both.codes, ['ralliement', 'foch-haras']);
  assert.equal(net.describeTimetable().stops.length, 2);
  // The lines of the stop of a platform (an alert names platforms).
  assert.deepEqual(net.linesOfPlatform('1HARA'), [
    'A',
    'C',
    '01',
    '03',
    '08',
    '06',
    '02',
    '10',
    '04',
    '09',
    '11',
  ]);
  assert.equal(net.peekLine('02').name, '2');
  assert.equal(net.peekLine('20').name, 'E20');
  assert.equal(net.peekLine('C').mode, 'tram');
});
