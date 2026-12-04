# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for Irigo, the trams (A, B, C)
and buses of Angers Loire Métropole (operated by RD Angers, RATP Dev):
a Node.js service (Node 22+, ESM, no
build step) that runs in its own sandboxed Docker container and talks to
Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. It reads the official open data of Irigo (no
key, Licence Ouverte 2.0): the timetable (GTFS zip, through the stable link
of data.gouv.fr, kept in /data and asked again daily with
If-Modified-Since), the GTFS-RT trip updates of the whole network
(`ara-api.enroute.mobi/irigo/gtfs/trip-updates`, the estimates of the next
hour, one request for every followed stop) and the GTFS-RT service alerts
(`notify.ratpdev.com/api/networks/RD%20ANGERS/alerts/gtfsrt`). The passages of the followed stops —
three in the form, up to 10 more added with the "Add a stop" button — come
from the timetable corrected by the real time.
Transport: cloud only.
Dataset: https://transport.data.gouv.fr/datasets/angers-loire-metropole-reseau-irigo-gtfs-gtfs-rt-siri

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/widgets.test.js          # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the timers
src/irigo-api.js        HTTP client of the open data of Irigo: GTFS (304), feeds, errors
src/gtfs.js             the GTFS zip (central directory + zlib, stop_times streamed) and its CSV
src/gtfs-rt.js          a GTFS Realtime (Protocol Buffers) decoder, without dependency
src/network.js          lines (tram, bus), stops (platforms of one name in one place), the timetable
src/departures.js       timetable + trip updates -> passages (real time, delay, cancelled)
src/traffic.js          alerts -> messages (title, periods, weight), the state of a line
src/events.js           scene trigger transitions, payloads, scene action outputs
src/device.js           the stop and line devices and their states
src/widgets.js          departures and traffic dashboard widgets
src/store.js            /data/irigo-angers.json: network, `seen` (the zip: /data/irigo-angers-gtfs.zip)
src/time.js             Paris wall-clock times, times of day (TZ), the service day
src/config.js           configuration (three stops + `added_stops`, lines, interval, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/fixtures/          real open data of Irigo, reduced (Licence Ouverte 2.0): GTFS files, two feeds
test/helpers/           the fake Irigo: a zip writer, a GTFS-RT encoder, fetch
.github/scripts/release.mjs         version, changelog, bump (tested in test/)
```

## Rules

- **External ids are forever**, and so is every key users store: device and
  feature external ids (`stop:<stop code>_<line name>_<direction>`, e.g.
  `stop:foch-haras_a_roseraie`, `line:<line name>`, e.g. `line:a`, `line:2`;
  the stop code is the slug of the stop name, another place of the same slug
  gets "-2", "-3"… in the order of its smallest platform id — "Chevallerie",
  "Petite Lande"),
  feature `category` / `type` / `unit` / `min` / `max` / `step`, the keys of
  `config_schema`, `actions`, the widgets and their settings, scene triggers
  (fields, options, variables) and scene actions (fields, outputs), and the
  internal config keys `added_stops` (`[{ stop, line, direction }]`, stored as
  stop codes and route ids) and `last_language`. `test/structure.test.js`
  compares them to `test/fixtures/discovery.baseline.json`: never update the
  baseline to make a test pass without a documented migration.
- **Category / type pairs.** The next passage and the line traffic are `text`
  / `text`, the waits and the delay `duration` / `integer` in minutes (0-180,
  0-120), the count of messages `counter-sensor` / `integer` (0-20). Without a
  passage the waits are not published (a 0 would announce a bus now); without
  real time the delay is not published.
- **`should_poll` stays false**: the integration reads on its own timer — the
  trip updates of the network in ONE request for every followed stop every
  `interval` (30 s to 5 min, 1 min by default; 10 min while no stop announces
  anything in the next half hour); the alerts every 5 min; the timetable
  daily after 04:00 (If-Modified-Since: 304 when unchanged). A widget or a
  scene action reuses a reading of less than 90 s.
- **Memory.** The container has 256 MB: stop_times.txt (13 MB inflated, from a 5.5 MB zip) is
  inflated as a stream and scanned line by line, never held whole, and only
  the rows of the followed platforms are kept; the heap is bounded in the
  Dockerfile (measure a real reading: `docker run -m 256m`).
  The timetable of the stops lives in memory only (eight service days),
  rebuilt from the zip each day and when a stop is added.
- **Times.** GTFS times count from the noon of the service day in Paris minus
  12 hours (`serviceStart()`), beyond 24:00 after midnight; GTFS-RT times are
  Unix seconds. Never parse a GTFS time as a wall-clock time.
- **Real time.** A trip update is matched by trip id (the GTFS and the
  GTFS-RT share them; the feed has no start_date), a platform by its id and
  the estimate closest to the timetable: the stop_sequence of Irigo counts
  from 1 where the GTFS counts from 0, and a loop calls twice at a platform.
  Irigo sends times without `delay`: the delay is the estimate minus the
  timetable. Irigo drops the platforms a vehicle has left AND sends only the
  estimates of the next hour: a platform missing from a trip update of the
  same run is `passed` (left out, an early vehicle is not announced again)
  only when due within `PASSED_MS` (30 min) from now; later, it is beyond
  the hour of the feed and keeps its timetable. A platform without an estimate otherwise
  takes the delay of the platform before it when the feed sends delays. A
  cancelled trip or a skipped platform is a cancelled passage (left out of the
  waits, shown in the widget, fired once by `departure_cancelled`). Without a
  trip update, the timetable only (say it: "(timetable)"). Never invent a
  delay.
- **Traffic.** The state of a line is its heaviest alert under way: by its
  effect when set, else by its words (`traffic.js`); `normal` without one.
  Words of a stop ("interrompu", "hors service") raise a disrupted effect to
  major. MODIFIED_SERVICE (6) is weighed by its words: Irigo sends it for
  stations not served ("Ligne C modifiée … Stations Ralliement non
  desservies") and demonstrations ("perturbé") as well as for plain changes.
  The emojis leave the titles (they stay in the texts: ⚠ ⛔ ▶); the
  alerts often link a PDF of the diversion on irigo.fr. An alert counts during one of its periods; one
  starting in the next three days is "coming". A header that reads as a code
  gives way to the first sentence of the description.
- **Lines and headsigns.** Route types 0 tram (A, B, C), 3 bus. Irigo sends
  no `route_sort_order`: the lines follow the plan (`busRank()`): the trams,
  the lines 1 to 42 with the express lines among them ("E20" as 20), the
  others by name (N1, N2, NavM, SCO), then the school runs (101 and beyond,
  301-302 reserved to ESAT and MFR users). A call with pickup_type 2 (on
  demand; Irigo sends none today) is never a departure. Headsigns are kept as
  Irigo writes them ("ANGERS Lorraine"); "Aller" / "Retour" would become the
  last stop (`gtfs.js`). Lines are typed "A", "tram A", "1", "01", "ligne 1",
  "E20", "20" (the route id), "N1". Route ids are "A", "01", "20": devices use
  the line name ("1", "E20"), never the route id. The platforms shown are the
  stop ids ("1HARA"): the stop_code of Irigo is an internal number. The
  traffic widget shows the trams A, B and C by default.
- **Events once.** `seen` (in /data) remembers the reminders fired and the
  cancellations reported per stop, the state and messages of each followed
  line. The first reading of a stop or a line is a baseline: nothing fires. A
  scene action or a widget never fires an event.
- **Data licence.** Licence Ouverte 2.0: keep "Irigo" and the time of the
  reading visible in the widgets, and the credit (Irigo, Angers Loire Métropole) in
  the README, the docs and NOTICE.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it. Names of stops, destinations and the
  traffic messages stay in French.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `gladys_version` is `>=5.3.0` (widgets, scene triggers, catalog
  `keywords` and `countries`). Transport: `["cloud"]`. No permission, no
  secret.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (the fake API of
  `test/helpers/fixtures.js`).
