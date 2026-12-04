import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  directionTerms,
  serviceStart,
  indexTripUpdates,
  applyRealtime,
  buildPassages,
  minutesLeft,
  upcomingPassages,
  cancelledPassages,
  routeOf,
} from '../src/departures.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import {
  NOW,
  TRIP_UPDATES,
  encodeFeed,
  paris,
  passage,
  fixturePassages,
} from './helpers/fixtures.js';

const MINUTE = 60 * 1000;
const index = (tripUpdates) => indexTripUpdates(decodeFeed(encodeFeed({ tripUpdates })));

test('GTFS times count from noon minus 12 hours, even when the clocks change', () => {
  assert.equal(serviceStart('20261204'), Date.parse('2026-12-03T23:00:00Z'));
  // 25 October 2026: back to winter time at 03:00. Noon minus 12 hours is
  // 01:00 summer time, not midnight.
  assert.equal(serviceStart('20261025'), Date.parse('2026-10-24T23:00:00Z'));
  assert.deepEqual(directionTerms('Roseraie | Belle-Beille'), ['roseraie', 'belle beille']);
  assert.deepEqual(directionTerms(''), []);
});

test('real time: the estimate of the platform closest to the timetable', () => {
  const scheduled = paris('18:50');
  const at = (minutes) => (scheduled + minutes * MINUTE) / 1000;
  const updates = index([
    {
      // A loop calls twice at one platform (the bus 8 at Beaucouzé).
      tripId: '1',
      stops: [
        { stopId: 'HARAS', time: at(-40) },
        { stopId: 'STAUBIN', time: at(-5) },
        { stopId: 'HARAS', time: at(3) },
        { stopId: 'HARAS', time: at(2) },
      ],
    },
    { tripId: '2', cancelled: true },
    { tripId: '3', stops: [{ stopId: 'HARAS', skipped: true }] },
    // A feed that sends delays: the platform before gives its delay.
    { tripId: '4', stops: [{ stopId: 'STAUBIN', time: at(-5), delay: 30 }] },
  ]);
  assert.deepEqual(applyRealtime(updates.get('1'), 'HARAS', scheduled, NOW), {
    at: scheduled + 2 * MINUTE,
    realtime: true,
    cancelled: false,
    passed: false,
  });
  assert.equal(applyRealtime(updates.get('2'), 'HARAS', scheduled, NOW).cancelled, true);
  // A cancelled trip of today says nothing of tomorrow.
  assert.equal(
    applyRealtime(updates.get('2'), 'HARAS', scheduled + 24 * 60 * MINUTE, NOW).cancelled,
    false,
  );
  assert.equal(applyRealtime(updates.get('3'), 'HARAS', scheduled + MINUTE, NOW).cancelled, true);
  // No update, or one of another day: the timetable only.
  assert.deepEqual(applyRealtime(undefined, 'HARAS', scheduled, NOW), {
    at: scheduled,
    realtime: false,
    cancelled: false,
    passed: false,
  });
  assert.equal(
    applyRealtime(updates.get('1'), 'HARAS', scheduled + 24 * 60 * MINUTE, NOW).realtime,
    false,
  );
  // Irigo sends no delay: a platform missing from the update of the run, due
  // within half an hour, is passed (the vehicle left it), not the timetable.
  assert.deepEqual(applyRealtime(updates.get('1'), 'LICES', scheduled, NOW), {
    at: scheduled,
    realtime: false,
    cancelled: false,
    passed: true,
  });
  // Due later, it is beyond the hour of estimates of the feed: the timetable.
  assert.deepEqual(applyRealtime(updates.get('1'), 'LICES', scheduled + 20 * MINUTE, NOW), {
    at: scheduled + 20 * MINUTE,
    realtime: false,
    cancelled: false,
    passed: false,
  });
  // The run of another day (21 hours ago) says nothing of tonight.
  assert.equal(
    applyRealtime(updates.get('1'), 'LICES', scheduled + 21 * 60 * MINUTE, NOW).passed,
    false,
  );
  assert.deepEqual(applyRealtime(updates.get('4'), 'LICES', scheduled, NOW), {
    at: scheduled + 30000,
    realtime: true,
    cancelled: false,
    passed: false,
  });
});

test('a real trip cut by the hour of the feed keeps its timetable beyond it', async () => {
  // The tram C 6905273 towards Roseraie: the feed of 18:36:29 follows it to
  // Doutre (19:34:40), the next hour only; Ralliement, at 19:39:40, is
  // further: its timetable, never "passed".
  const updates = indexTripUpdates(decodeFeed(TRIP_UPDATES));
  const update = updates.get('6905273');
  assert.equal(update.stops.at(-1).stopId, '1DOUT');
  assert.ok(!update.stops.some((stop) => stop.stopId === '1RALL'));
  assert.deepEqual(applyRealtime(update, '1RALL', paris('19:39:40'), NOW), {
    at: paris('19:39:40'),
    realtime: false,
    cancelled: false,
    passed: false,
  });
  const ralliement = await fixturePassages('Ralliement', { lineId: 'C', direction: 'roseraie' });
  assert.deepEqual(
    ralliement.map((p) => [p.trip.split('@')[0], p.realtime]),
    [
      ['6905259', true],
      ['6905258', true],
      ['6905275', true],
      ['6905274', true],
      ['6905273', false],
      ['6905272', false],
      ['6905271', false],
    ],
  );
});

test('the passages of a real stop: timetable, real time, filters', async () => {
  const papin = await fixturePassages('Gares Papin');
  assert.equal(papin.length, 30);
  assert.ok(papin.every((p, i) => i === 0 || papin[i - 1].at <= p.at));
  // The buses followed, a few minutes late; the express line E20 too.
  assert.deepEqual(
    papin.slice(0, 3).map((p) => [p.line, p.destination, p.realtime, p.delay, minutesLeft(p, NOW)]),
    [
      ['4', 'ANGERS Parc Expo', true, 1, 2],
      ['E20', "BEAUCOUZÉ L'Atoll", true, 2, 7],
      ['2', 'ST-BARTHÉLEMY Venaiserie', true, 3, 9],
    ],
  );
  // The next hour in real time, the timetable after.
  assert.equal(papin.filter((p) => p.realtime).length, 20);
  assert.ok(papin.filter((p) => !p.realtime).every((p) => p.at > NOW + 55 * MINUTE));
  assert.ok(papin.every((p) => p.at > NOW - 30000 && p.at <= NOW + 24 * 60 * MINUTE));
  // The next three hours, eight per route at most.
  const haras = await fixturePassages('Foch-Haras');
  assert.equal(haras.length, 118);
  const routes = Map.groupBy(haras, routeOf);
  assert.ok([...routes.values()].every((list) => list.length <= 8));
  assert.equal(routes.get('A|roseraie').length, 7);
  const timetable = await fixturePassages('Gares Papin', { realtime: false });
  assert.ok(timetable.every((p) => !p.realtime && p.delay === 0));
  // The tram B at Molière towards Monplaisir.
  const tramB = await fixturePassages('Molière', { lineId: 'B', direction: 'monplaisir' });
  assert.deepEqual(
    tramB.map((p) => [p.destination, p.realtime, p.delay]),
    [
      ['Monplaisir', true, 1],
      ['Monplaisir', true, 0],
      ['Monplaisir', true, 0],
      ['Monplaisir', true, 0],
      ['Monplaisir', false, 0],
      ['Monplaisir', false, 0],
    ],
  );
  assert.deepEqual(buildPassages({ timetable: null, stop: { ids: [] }, now: NOW }), []);
});

test('an early vehicle gone from the platform is not announced', () => {
  const timetable = {
    services: { W: ['20261204'] },
    trips: { t1: ['A', 'W', 'Roseraie', 0], t2: ['A', 'W', 'Roseraie', 0] },
    rows: [
      ['t1', '1HARA', (18 * 60 + 38) * 60],
      ['t2', '1HARA', (18 * 60 + 53) * 60],
    ],
  };
  const realtime = index([
    // t1 is ahead of its time: Foch-Haras is already left.
    { tripId: 't1', stops: [{ stopId: '1FMBL', time: NOW / 1000 + 30 }] },
    { tripId: 't2', stops: [{ stopId: '1HARA', time: (NOW + 16 * MINUTE) / 1000 + 31 }] },
  ]);
  const list = buildPassages({ timetable, stop: { ids: ['1HARA'] }, realtime, now: NOW });
  assert.deepEqual(
    list.map((p) => [p.trip, p.realtime, p.delay]),
    [['t2@20261204', true, 0]],
  );
  // Without real time, the timetable.
  assert.equal(buildPassages({ timetable, stop: { ids: ['1HARA'] }, now: NOW }).length, 2);
});

test('a trip leaving from two platforms of one stop is listed once', () => {
  const timetable = {
    services: { W: ['20261204'] },
    trips: { t1: ['02', 'W', 'AVRILLÉ Plateau Mayenne', 0] },
    rows: [
      ['t1', 'HARAS-E', (19 * 60 + 2) * 60],
      ['t1', 'HARAS', (19 * 60 + 4) * 60],
    ],
  };
  const list = buildPassages({
    timetable,
    stop: { ids: ['HARAS', 'HARAS-E'] },
    now: NOW,
    lineName: (id) => id.replace(/^0/, ''),
  });
  assert.deepEqual(
    list.map((p) => [p.line, p.platform]),
    [['2', 'HARAS']],
  );
});

test('waits, the passages to come, the cancelled ones', () => {
  const list = [
    passage({ time: '18:35:41' }),
    passage({ time: '18:43', cancelled: true }),
    passage({ time: '18:48' }),
  ];
  assert.equal(minutesLeft(list[2], NOW), 11);
  assert.equal(minutesLeft(list[0], NOW), 0);
  assert.deepEqual(
    upcomingPassages(list, NOW).map((p) => p.trip),
    ['A-18:48'],
  );
  assert.deepEqual(
    cancelledPassages(list, NOW).map((p) => p.trip),
    ['A-18:43'],
  );
  assert.equal(routeOf(list[0]), 'A|roseraie');
  assert.equal(passage({ line: '2' }).lineId, '02');
});
