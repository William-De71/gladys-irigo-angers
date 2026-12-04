// Builds the widget contents of the illustrations with the integration's own
// code: node gen.mjs <repo> <out.json> (run by render.sh)
//
// The two widgets on a real Friday evening in Angers: the open data of Irigo
// read on 2026-12-04 at 18:36 and kept in test/fixtures (the GTFS of
// Foch-Haras, the trip updates and the alerts of that minute) go through the
// real code (src/gtfs.js, src/departures.js, src/traffic.js) and the real
// widget builders (src/widgets.js). One thing is added to show what the
// departures widget does: the second bus 1 towards ANGERS Lorraine is marked
// cancelled (no trip was cancelled at Foch-Haras that evening). The traffic
// widget shows the real alerts: the diversions of the lines 8 and 9, the
// tram C not serving Ralliement on Sunday, the demonstration of Saturday.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(`${repo}/${path}`).href);
const { buildDeparturesWidget, buildTrafficWidget } = await load('src/widgets.js');
const { parseTraffic, lineTraffic } = await load('src/traffic.js');
const { LANGUAGES } = await load('src/i18n.js');
const { NOW, TZ, fixturePassages, ALERTS } = await load('test/helpers/fixtures.js');
const { decodeFeed } = await load('src/gtfs-rt.js');
const manifest = JSON.parse(readFileSync(`${repo}/gladys-assistant-integration.json`, 'utf8'));

// The vehicles at the platform at that very minute are left out, so the
// picture shows waits rather than five "approaching".
const passages = (await fixturePassages('Foch-Haras')).filter((p) => p.at >= NOW + 90 * 1000);
// The second bus 1 towards ANGERS Lorraine cancelled (added, see above).
const lorraine = passages.filter((p) => p.line === '1' && p.destination === 'ANGERS Lorraine');
if (lorraine[1]) {
  lorraine[1].cancelled = true;
}
const traffic = parseTraffic(decodeFeed(ALERTS));
const LINES = [
  { id: 'A', name: 'A', mode: 'tram' },
  { id: 'B', name: 'B', mode: 'tram' },
  { id: 'C', name: 'C', mode: 'tram' },
  { id: '01', name: '1', mode: 'bus' },
  { id: '08', name: '8', mode: 'bus' },
  { id: '09', name: '9', mode: 'bus' },
];
const lines = LINES.map((line) => ({ line, traffic: lineTraffic(traffic, line.id, NOW) }));

const contents = {};
for (const language of LANGUAGES) {
  contents[language] = {
    departures: buildDeparturesWidget({
      title: 'Foch-Haras',
      passages,
      readAt: NOW,
      count: 8,
      language,
      now: NOW,
      timeZone: TZ,
    }),
    traffic: buildTrafficWidget({
      lines,
      readAt: NOW - 2 * 60 * 1000,
      language,
      now: NOW,
      timeZone: TZ,
    }),
  };
}
const widgets = Object.fromEntries(
  manifest.widgets.map((w) => [w.key, { icon: w.icon, label: w.label }]),
);
writeFileSync(out, JSON.stringify({ now: NOW, widgets, contents }));
