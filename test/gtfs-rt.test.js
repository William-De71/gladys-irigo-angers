import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeFeed, readVarint } from '../src/gtfs-rt.js';
import { TRIP_UPDATES, ALERTS, NOW, encodeFeed, varint } from './helpers/fixtures.js';

test('varints, negative ones on 64 bits', () => {
  assert.deepEqual(readVarint(varint(300), 0), [300n, 2]);
  assert.equal(BigInt.asIntN(64, readVarint(varint(-44), 0)[0]), -44n);
  assert.throws(() => readVarint(Buffer.from([0x80]), 0), { kind: 'invalid' });
});

test('the real trip updates of Irigo', () => {
  const feed = decodeFeed(TRIP_UPDATES);
  // The trip updates and the time of the fixture are one reading.
  assert.equal(feed.timestamp, NOW / 1000);
  assert.equal(feed.tripUpdates.length, 135);
  const [first] = feed.tripUpdates;
  assert.deepEqual([first.tripId, first.routeId, first.startDate], ['6906978', '01', '']);
  // Times only: no delay, no start date.
  const events = feed.tripUpdates.flatMap((update) =>
    update.stops.flatMap((stop) => [stop.arrival, stop.departure].filter(Boolean)),
  );
  assert.ok(events.length > 5000);
  assert.ok(events.every((event) => event.delay === null && Number.isFinite(event.time)));
  assert.ok(feed.tripUpdates.every((update) => update.startDate === '' && update.delay === null));
  // The stop_sequence counts from 1 (the GTFS from 0), and the estimates of
  // the next hour only: this tram C ends at Molière (19:36:20), two stations
  // before its terminus.
  const tram = feed.tripUpdates.find((update) => update.tripId === '6905268');
  assert.deepEqual(
    tram.stops.slice(0, 2).map((stop) => [stop.sequence, stop.stopId]),
    [
      [1, '2ANRO'],
      [2, '2JVIL'],
    ],
  );
  assert.deepEqual(
    [tram.stops.at(-1).sequence, tram.stops.at(-1).stopId, tram.stops.at(-1).departure.time],
    [11, '2MOLIE', 1796409380],
  );
  // The bus 8 diverted at Beaucouzé: its stops skipped, one of them twice.
  const diverted = feed.tripUpdates.find((update) => update.tripId === '6906431');
  assert.equal(diverted.stops.filter((stop) => stop.skipped).length, 12);
  assert.deepEqual(
    diverted.stops
      .filter((stop) => stop.stopId === 'BEAUCOUZ')
      .map((stop) => [stop.sequence, stop.skipped]),
    [
      [50, false],
      [70, false],
    ],
  );
});

test('the real alerts of Irigo: lines, periods, effects, texts', () => {
  const { alerts } = decodeFeed(ALERTS);
  assert.equal(alerts.length, 16);
  // The tram C modified on Sunday: MODIFIED_SERVICE, a station not served.
  const tramC = alerts.find((alert) => alert.routeIds.includes('C') && alert.routeIds.length === 1);
  assert.deepEqual(
    [tramC.id, tramC.cause, tramC.effect, tramC.periods, tramC.url],
    ['cc67aa6b-3528-4a32-af9b-0c314bdb895a', 2, 6, [{ start: 1796566500, end: 1796572800 }], ''],
  );
  assert.equal(tramC.header, 'Ligne C modifiée le 06/12 de 15h15 à 17h00');
  assert.match(tramC.description, /⛔ Stations Ralliement non desservies/);
  const feneu = alerts.find((alert) => /Feneu/.test(alert.header));
  assert.deepEqual([feneu.routeIds, feneu.effect], [['33'], 4]);
  assert.match(feneu.url, /^https:\/\/www\.irigo\.fr\/deviation\/[0-9a-f-]+\.pdf$/);
  // A demonstration on Saturday, about almost every line.
  const demonstration = alerts.find((alert) => /Manifestation/.test(alert.header));
  assert.equal(demonstration.effect, 6);
  assert.ok(demonstration.routeIds.includes('A') && demonstration.routeIds.includes('02'));
  assert.equal(demonstration.routeIds.length, 25);
});

test('cancelled trips, skipped stops, effects; garbage refused', () => {
  const feed = decodeFeed(
    encodeFeed({
      tripUpdates: [
        { tripId: '1', routeId: 'A', cancelled: true },
        {
          tripId: '2',
          routeId: '02',
          directionId: 1,
          stops: [
            { stopId: 'HARAS', time: 1796406000, delay: -30 },
            { stopId: 'HARAS-E', skipped: true },
          ],
        },
      ],
      alerts: [{ id: 'a', routeIds: ['C'], stopIds: ['1RALL'], effect: 1, url: 'https://x.fr' }],
    }),
  );
  assert.equal(feed.tripUpdates[0].cancelled, true);
  const [arrival, skipped] = feed.tripUpdates[1].stops;
  assert.deepEqual(arrival.departure, { delay: -30, time: 1796406000 });
  assert.equal(skipped.skipped, true);
  assert.equal(feed.tripUpdates[1].directionId, 1);
  assert.deepEqual(
    [feed.alerts[0].effect, feed.alerts[0].stopIds, feed.alerts[0].url],
    [1, ['1RALL'], 'https://x.fr'],
  );
  assert.throws(() => decodeFeed(Buffer.from('<html>Bad Gateway</html>')), { kind: 'invalid' });
  assert.throws(() => decodeFeed(Buffer.alloc(0)), { kind: 'invalid' });
});
