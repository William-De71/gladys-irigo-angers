import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeConfig,
  readLanguage,
  readInterval,
  parseLines,
  parseAddedStops,
  DEFAULT_INTERVAL,
  MAX_ADDED_STOPS,
} from '../src/config.js';

test('stops, lines, interval and language from the raw config', () => {
  const config = normalizeConfig({
    stop_1: ' Foch-Haras ',
    stop_1_line: 'A',
    stop_1_direction: 'Roseraie',
    stop_2: '',
    stop_3: 'gares papin',
    lines: 'B, C ; n1, b',
    interval: '30',
    language: 'de',
  });
  assert.deepEqual(config, {
    stops: [
      { slot: 1, stop: 'Foch-Haras', line: 'A', direction: 'Roseraie' },
      { slot: 3, stop: 'gares papin', line: '', direction: '' },
    ],
    addedStops: [],
    lines: ['B', 'C', 'n1'],
    interval: 30,
    language: 'de',
  });
  assert.deepEqual(normalizeConfig(null), {
    stops: [],
    addedStops: [],
    lines: [],
    interval: DEFAULT_INTERVAL,
    language: 'auto',
  });
});

test('bounds: six lines, the intervals offered, the stored language', () => {
  assert.equal(parseLines('1,2,3,4,5,6,7,8').length, 6);
  assert.deepEqual(parseLines(undefined), []);
  assert.equal(readInterval(45), DEFAULT_INTERVAL);
  assert.equal(readInterval(300), 300);
  assert.equal(readLanguage({ last_language: 'es' }, 'fr'), 'es');
  assert.equal(readLanguage({ last_language: 'español' }, 'fr'), 'fr');
  assert.equal(readLanguage(undefined, 'en'), 'en');
});

test('the stops added with the buttons follow the three of the form', () => {
  const added = [
    { stop: 'foch-haras', line: 'A', direction: '' },
    { stop: ' Chevallerie-2 ', line: '', direction: 'Gare routière' },
    { stop: '', line: '40' },
    'Molière',
  ];
  const config = normalizeConfig({ stop_2: 'Molière', added_stops: added });
  assert.deepEqual(config.stops, [
    { slot: 2, stop: 'Molière', line: '', direction: '' },
    { slot: null, added: 1, stop: 'foch-haras', line: 'A', direction: '' },
    { slot: null, added: 2, stop: 'Chevallerie-2', line: '', direction: 'Gare routière' },
  ]);
  assert.equal(config.addedStops.length, 2);
  // Stored as JSON text by an older core: read the same.
  assert.deepEqual(parseAddedStops(JSON.stringify(added)), config.addedStops);
  assert.deepEqual(parseAddedStops('not json'), []);
  assert.deepEqual(parseAddedStops(undefined), []);
  const many = Array.from({ length: 20 }, (_, n) => ({ stop: `S${n}` }));
  assert.equal(parseAddedStops(many).length, MAX_ADDED_STOPS);
});
