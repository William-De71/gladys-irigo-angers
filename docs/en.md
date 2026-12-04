# Irigo Angers

## Overview

This integration brings the **Irigo network** into Gladys: the three tram lines (A, B and C) and the buses of Angers Loire Métropole. It gives the **next departures, corrected in real time, with their delay**, at the stops you choose (three in the form, up to 10 more with a button), filtered by line and direction. It also follows the **traffic** of up to six lines (normal, traffic information, disrupted, heavily disrupted), from the alerts of Irigo: diversions, stations not served, works, events. Each stop and each line becomes a device to show on a dashboard and to use in scenes.

The data come from the **official open data of the Irigo network**, published on `transport.data.gouv.fr` under the Licence Ouverte 2.0 (Etalab): no account, no key. The **timetable** (GTFS) is downloaded once a day when it changed, and kept by the integration. The **real time** (GTFS-RT) of the whole network is read in **one single request for every followed stop**, every minute by default (every 10 minutes while no stop announces anything in the next half hour, at night). The alerts are read every 5 minutes.

Irigo sends its **estimates for the coming hour**: a departure of the next hour has its estimated time and its delay. Beyond, it is the **timetable**, marked "(timetable)". **Cancelled trips** and **stops not served** (diversions) are shown; a tram or a bus that has already left is no longer announced, even when it was early.

This is a **cloud** integration: it contacts `www.data.gouv.fr` and `chouette.enroute.mobi` (timetable), `ara-api.enroute.mobi` (real time, the server that publishes the one of Irigo) and `notify.ratpdev.com` (alerts, the server of RATP Dev, whose RD Angers runs the network). Nothing else leaves your network.

## Requirements

- Gladys Assistant 5.3.0 or later.
- Nothing else: the open data of Irigo need no account and no key.

## Configuration

| Field             | What to enter                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Stop 1, 2, 3      | The name of the stop as written on it ("Foch-Haras", "Gares Papin") or the id of a platform ("1HARA").     |
| Line              | Only this line: "A", "tram B", "1" or "E20". Empty: every line of the stop.                                |
| Direction         | Only the destinations holding these words: "Roseraie", "Avrillé \| Verneau". Empty: both directions.       |
| Followed lines    | The lines whose traffic you follow, six at most: "A, B, C, 1".                                             |
| Real-time reading | Every 30 seconds, every minute, every 2 minutes or every 5 minutes.                                        |
| Language of texts | Names of the devices, summaries and outputs of the scenes. Stop names and traffic messages stay in French. |

A stop gathers the platforms of one name in one place: "Foch-Haras" gives both directions of the trams and buses calling there. When the same name exists in two places ("Chevallerie", "Petite Lande"), they are two stops: then type the id of one of its platforms. The **Find a stop** button gives the stops holding a few words, with the ids of their platforms and their lines ("Foch-Haras [1HARA, 2HARA, HARAS, HARAS-E] → A, C, 1, 2, 3, 4, 6, 8, 9, 10, 11, 301"). A few words are enough when one stop only holds them. The tram stations have their own platforms ("1HARA", "2HARA"). **Test the connection** asks for the timetable again and reads each stop and each line at once.

A line is written as on the vehicle: "A", "B", "C" ("tram A" works too), "1" (or "01"), "E20" (or "20"), "N1", "NavM"… The school lines ("101"…) are kept, like the lines 301 and 302, reserved for the users of the ESAT and MFR.

More stops than the three of the form (home, work, school…): **Add a stop** takes the same three fields — stop, line, direction — and follows up to 10 more stops. **List the stops** shows every followed stop, numbered; **Remove a stop** takes that number (or the name). The added stops are kept in the configuration of Gladys, so in its backups.

## Usage

### Devices

In the **Discover** tab, create the devices you want:

- **Irigo \<stop\>**: the next departure as text ("A → Roseraie · 3 min (+2 min late)"), the wait of the next departure and of the following one (minutes), and the delay of the next one (minutes, published only when it is followed in real time);
- **Irigo tram A**, **Irigo line 8**, **Irigo line E20**…: the traffic as text ("Disrupted traffic: Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé") and the number of traffic messages under way.

At night, without a departure in the next three hours, the device gives the first departure of the morning.

### Traffic

Irigo publishes **alerts**: a title, a text, the lines concerned, their periods and often the map of the diversion (a PDF on irigo.fr). The emojis of the titles are removed; the ones of the text stay (⚠ the cause, ⛔ the stops not served, ▶ the instruction). The state of a line comes from its heaviest alert under way: **heavily disrupted** for an interruption or a closing, **disrupted** for a diversion, stations not served, an event or delays, **traffic information** otherwise (holiday timetables, reserved line); **normal** without an alert. An alert starting in the next three days is shown as "coming". The periods are the ones Irigo publishes: a diversion "du 09/11 au 18/12" counts over its whole span.

### Dashboard widgets

![The Irigo departures widget at Foch-Haras and the Irigo traffic widget of the trams and bus lines (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-irigo-angers/main/docs/assets/widgets.en.png)

- **Irigo departures**: the next departures of a stop, compact. One row per line and destination, with its next two departures, each with its unit ("2 min · 17 min"; the time beyond an hour of wait: "23:55 · 00:05"). A departure of another day gives its day ("tomorrow 05:30") and is then shown alone. The trips cancelled in the next hour and the stops not served are shown ("7 min · cancelled 18:58 · 22 min") and turn the row orange, like a delay of 5 minutes or more. When a row is too long, the departure after goes first, then the cancellations: the next departure always stays. The **Routes shown** setting sets the number of rows. Choose a followed stop, or type any stop (and a line) in the widget settings. With **Several stops**, a widget shows several stop devices: the ones of one stop are merged under its name; for different stops, each stop starts with a row of its name.
- **Irigo traffic**: the state of each line, then the alerts under way and the ones of the next three days, with their period. Tap a card for the full text. The followed lines, the ones typed in the settings, or the trams A, B and C when you follow none.

### Scenes

Triggers, once per change (the first reading is only a baseline):

- **Irigo: departure soon**: a departure of a followed stop leaves in 2, 3, 5, 10, 15 or 20 minutes, counted on its real-time estimate.
- **Irigo: departure cancelled**: a trip of the next hour at a followed stop is cancelled, or does not serve the stop.
- **Irigo: line disrupted**: a followed line becomes disrupted or heavily disrupted.
- **Irigo: back to normal**: no disruption under way on the line any more.
- **Irigo: new traffic message**: Irigo publishes an alert about a followed line, under way or coming.

Each gives a ready-made sentence, `{{triggerEvent.data.summary}}`, and its values (line, destination, time, delay, title, text, start and end…). The actions **Irigo: next departures** and **Irigo: traffic of a line** return the same kind of values, to put in a message or to test in a condition.

Examples:

- When tram A towards Roseraie leaves Foch-Haras in 10 minutes → turn the hall lamp green.
- When a departure of your stop is cancelled, or line 8 is diverted → send the summary to your phone before you leave.
- Every weekday at 7:30 → read the next departures of your stop and have the kitchen speaker announce them.

### Transport

Cloud only: the data come from the internet. The timetable once a day, the real time of the whole network in one request, the alerts every 5 minutes.

## Troubleshooting

- **"Unknown or ambiguous"**: use **Find a stop**, then copy the exact name or a platform id (a name found in two places needs a platform id); for a line, its name as on the vehicle ("A", "1", "E20", "N1").
- **"(timetable)" after a departure**: the departure is more than an hour away (Irigo sends estimates for the coming hour only), or the trip is not followed in real time yet; the time is the one of the timetable.
- **No departure in the typed direction**: the destinations are the ones written on the vehicles ("Roseraie", "Avrillé-Ardenne", "ANGERS Lorraine", "TRÉLAZÉ Quantinière"); empty the direction to see them all.
- **"The open data of Irigo do not answer"**: the integration tries again at each reading; meanwhile, the departures come from the timetable kept.
- **To report a problem**: press **Diagnostic**, then copy the lines starting with "Irigo diagnostic" from the Logs tab into a GitHub issue or a reply on the forum, with the versions of Gladys and of the integration.
