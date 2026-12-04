# Irigo Angers

## Überblick

Diese Integration bringt das **Netz Irigo** in Gladys: die drei Tramlinien (A, B und C) und die Busse von Angers Loire Métropole. Sie liefert die **nächsten Abfahrten, in Echtzeit korrigiert, mit ihrer Verspätung**, an den Haltestellen deiner Wahl (drei im Formular, bis zu 10 weitere per Schaltfläche), gefiltert nach Linie und Richtung. Sie verfolgt auch die **Verkehrslage** von bis zu sechs Linien (normal, Verkehrsinformation, gestört, stark gestört) nach den Meldungen von Irigo: Umleitungen, nicht bediente Stationen, Bauarbeiten, Veranstaltungen. Jede Haltestelle und jede Linie wird ein Gerät, das du auf einem Dashboard anzeigen und in Szenen nutzen kannst.

Die Daten stammen aus den **offiziellen Open Data des Netzes Irigo**, veröffentlicht auf `transport.data.gouv.fr` unter der Licence Ouverte 2.0 (Etalab): kein Konto, kein Schlüssel. Der **Fahrplan** (GTFS) wird einmal am Tag heruntergeladen, wenn er sich geändert hat, und von der Integration gespeichert. Die **Echtzeit** (GTFS-RT) des ganzen Netzes wird in **einer einzigen Anfrage für alle verfolgten Haltestellen** gelesen, standardmäßig jede Minute (alle 10 Minuten, solange keine Haltestelle in der nächsten halben Stunde etwas ankündigt, also nachts). Die Meldungen werden alle 5 Minuten gelesen.

Irigo sendet seine **Schätzungen für die kommende Stunde**: Eine Abfahrt der nächsten Stunde hat ihre geschätzte Zeit und ihre Verspätung. Darüber hinaus gilt der **Fahrplan**, markiert mit „(Fahrplan)“. **Ausgefallene Fahrten** und **nicht bediente Haltestellen** (Umleitungen) werden gemeldet; eine Tram oder ein Bus, die schon abgefahren sind, werden nicht mehr angekündigt, auch wenn sie zu früh waren.

Dies ist eine **Cloud**-Integration: Sie kontaktiert `www.data.gouv.fr` und `chouette.enroute.mobi` (Fahrplan), `ara-api.enroute.mobi` (Echtzeit, der Server, der die von Irigo veröffentlicht) und `notify.ratpdev.com` (Meldungen, der Server von RATP Dev, dessen Tochter RD Angers das Netz betreibt). Sonst verlässt nichts dein Netzwerk.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Sonst nichts: Die Open Data von Irigo brauchen weder Konto noch Schlüssel.

## Konfiguration

| Feld                | Was einzugeben ist                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Haltestelle 1, 2, 3 | Der Name der Haltestelle, wie er dort steht („Foch-Haras“, „Gares Papin“), oder die Kennung eines Bahnsteigs („1HARA“).   |
| Linie               | Nur diese Linie: „A“, „tram B“, „1“ oder „E20“. Leer: alle Linien der Haltestelle.                                        |
| Richtung            | Nur die Ziele, die diese Wörter enthalten: „Roseraie“, „Avrillé \| Verneau“. Leer: beide Richtungen.                      |
| Verfolgte Linien    | Die Linien, deren Verkehrslage du verfolgst, höchstens sechs: „A, B, C, 1“.                                               |
| Lesen der Echtzeit  | Alle 30 Sekunden, jede Minute, alle 2 Minuten oder alle 5 Minuten.                                                        |
| Sprache der Texte   | Namen der Geräte, Zusammenfassungen und Ausgaben der Szenen. Haltestellennamen und Verkehrsmeldungen bleiben Französisch. |

Eine Haltestelle fasst die Bahnsteige eines Namens an einem Ort zusammen: „Foch-Haras“ liefert beide Richtungen der Trams und Busse, die dort halten. Gibt es denselben Namen an zwei Orten („Chevallerie“, „Petite Lande“), ergibt das zwei Haltestellen: Gib dann die Kennung eines ihrer Bahnsteige ein. Die Schaltfläche **Haltestelle suchen** liefert die Haltestellen mit einigen Wörtern, mit den Kennungen ihrer Bahnsteige und ihren Linien („Foch-Haras [1HARA, 2HARA, HARAS, HARAS-E] → A, C, 1, 2, 3, 4, 6, 8, 9, 10, 11, 301“). Einige Wörter genügen, wenn nur eine Haltestelle sie enthält. Die Tramstationen haben eigene Bahnsteige („1HARA“, „2HARA“). **Verbindung testen** fragt den Fahrplan erneut ab und liest jede Haltestelle und jede Linie sofort.

Eine Linie wird geschrieben wie auf dem Fahrzeug: „A“, „B“, „C“ („tram A“ geht auch), „1“ (oder „01“), „E20“ (oder „20“), „N1“, „NavM“… Die Schullinien („101“…) bleiben erhalten, ebenso die Linien 301 und 302, die den Nutzern der ESAT und MFR vorbehalten sind.

Mehr Haltestellen als die drei des Formulars (Zuhause, Arbeit, Schule…): **Haltestelle hinzufügen** nimmt dieselben drei Felder — Haltestelle, Linie, Richtung — und verfolgt bis zu 10 weitere Haltestellen. **Haltestellen auflisten** zeigt alle verfolgten Haltestellen, nummeriert; **Haltestelle entfernen** nimmt diese Nummer (oder den Namen). Die hinzugefügten Haltestellen werden in der Konfiguration von Gladys gespeichert und sind so in seinen Sicherungen enthalten.

## Verwendung

### Geräte

Lege im Tab **Entdecken** die gewünschten Geräte an:

- **Irigo \<Haltestelle\>**: die nächste Abfahrt als Text („A → Roseraie · 3 Min. (+2 Min. Verspätung)“), die Wartezeit der nächsten Abfahrt und der folgenden (Minuten) und die Verspätung der nächsten (Minuten, nur veröffentlicht, wenn sie in Echtzeit verfolgt wird);
- **Irigo Tram A**, **Irigo Linie 8**, **Irigo Linie E20**…: die Verkehrslage als Text („Gestörter Betrieb: Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé“) und die Zahl der laufenden Verkehrsmeldungen.

Nachts, ohne Abfahrt in den nächsten drei Stunden, zeigt das Gerät die erste Abfahrt am Morgen.

### Verkehrslage

Irigo veröffentlicht **Meldungen**: einen Titel, einen Text, die betroffenen Linien, ihre Zeiträume und oft den Plan der Umleitung (ein PDF auf irigo.fr). Die Emojis der Titel werden entfernt; die des Textes bleiben (⚠ die Ursache, ⛔ die nicht bedienten Haltestellen, ▶ die Anweisung). Der Zustand einer Linie ergibt sich aus ihrer schwersten laufenden Meldung: **stark gestört** bei einer Unterbrechung oder Schließung, **gestört** bei einer Umleitung, nicht bedienten Stationen, einer Veranstaltung oder Verspätungen, sonst **Verkehrsinformation** (Feiertagsfahrpläne, vorbehaltene Linie); **normal** ohne Meldung. Eine Meldung, die in den nächsten drei Tagen beginnt, wird als „demnächst“ gezeigt. Die Zeiträume sind die, die Irigo veröffentlicht: Eine Umleitung „du 09/11 au 18/12“ zählt über ihre ganze Dauer.

### Dashboard-Widgets

![Das Widget der Irigo-Abfahrten an Foch-Haras und das Widget der Irigo-Verkehrslage der Trams und von Buslinien (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-irigo-angers/main/docs/assets/widgets.de.png)

- **Irigo Abfahrten**: die nächsten Abfahrten einer Haltestelle, kompakt. Eine Zeile pro Linie und Ziel, mit ihren nächsten zwei Abfahrten, jeweils mit Einheit („2 Min. · 17 Min.“; die Uhrzeit ab einer Stunde Wartezeit: „23:55 · 00:05“). Eine Abfahrt an einem anderen Tag nennt ihren Tag („morgen 05:30“) und steht dann allein. Die in der nächsten Stunde ausgefallenen Fahrten und die nicht bedienten Haltestellen werden angezeigt („7 Min. · entfällt 18:58 · 22 Min.“) und färben die Zeile orange, wie eine Verspätung ab 5 Minuten. Ist eine Zeile zu lang, fällt zuerst die übernächste Abfahrt weg, dann die Ausfälle: Die nächste Abfahrt bleibt immer. Die Einstellung **Angezeigte Fahrten** legt die Zahl der Zeilen fest. Wähle eine verfolgte Haltestelle oder gib in den Widget-Einstellungen eine beliebige Haltestelle (und eine Linie) ein. Mit **Mehrere Haltestellen** zeigt ein Widget mehrere Haltestellengeräte: Die einer Haltestelle werden unter ihrem Namen zusammengefasst; bei verschiedenen Haltestellen beginnt jede mit einer Zeile mit ihrem Namen.
- **Irigo Verkehrslage**: der Zustand jeder Linie, dann die laufenden Meldungen und die der nächsten drei Tage, mit ihrem Zeitraum. Tippe auf eine Karte für den vollen Text. Die verfolgten Linien, die in den Einstellungen eingegebenen oder die Trams A, B und C, wenn du keine verfolgst.

### Szenen

Auslöser, einmal pro Änderung (das erste Lesen dient nur als Ausgangswert):

- **Irigo: Abfahrt bald**: Eine Abfahrt an einer verfolgten Haltestelle fährt in 2, 3, 5, 10, 15 oder 20 Minuten, gezählt nach der Echtzeit-Schätzung.
- **Irigo: Abfahrt entfällt**: Eine Fahrt der nächsten Stunde an einer verfolgten Haltestelle entfällt oder bedient die Haltestelle nicht.
- **Irigo: Linie gestört**: Eine verfolgte Linie wird gestört oder stark gestört.
- **Irigo: wieder normal**: Keine laufende Störung mehr auf der Linie.
- **Irigo: neue Verkehrsmeldung**: Irigo veröffentlicht eine Meldung zu einer verfolgten Linie, aktuell oder demnächst.

Jeder liefert einen fertigen Satz, `{{triggerEvent.data.summary}}`, und seine Werte (Linie, Ziel, Uhrzeit, Verspätung, Titel, Text, Beginn und Ende…). Die Aktionen **Irigo: nächste Abfahrten** und **Irigo: Verkehrslage einer Linie** liefern dieselbe Art von Werten, für eine Nachricht oder eine Bedingung.

Beispiele:

- Wenn die Tram A Richtung Roseraie in 10 Minuten an Foch-Haras abfährt → die Flurlampe grün schalten.
- Wenn eine Abfahrt deiner Haltestelle entfällt oder Linie 8 umgeleitet wird → die Zusammenfassung vor dem Losgehen aufs Handy schicken.
- Jeden Werktag um 7:30 → die nächsten Abfahrten deiner Haltestelle lesen und vom Küchenlautsprecher ansagen lassen.

### Transport

Nur Cloud: Die Daten kommen aus dem Internet. Der Fahrplan einmal am Tag, die Echtzeit des ganzen Netzes in einer Anfrage, die Meldungen alle 5 Minuten.

## Fehlerbehebung

- **„Unbekannt oder mehrdeutig“**: Nutze **Haltestelle suchen** und kopiere den genauen Namen oder eine Bahnsteigkennung (ein Name an zwei Orten braucht eine Bahnsteigkennung); bei einer Linie ihren Namen wie auf dem Fahrzeug („A“, „1“, „E20“, „N1“).
- **„(Fahrplan)“ bei einer Abfahrt**: Die Abfahrt ist mehr als eine Stunde entfernt (Irigo sendet Schätzungen nur für die kommende Stunde), oder die Fahrt wird noch nicht in Echtzeit verfolgt; die Zeit ist die des Fahrplans.
- **Keine Abfahrt in der eingegebenen Richtung**: Die Ziele sind die auf den Fahrzeugen („Roseraie“, „Avrillé-Ardenne“, „ANGERS Lorraine“, „TRÉLAZÉ Quantinière“); leere die Richtung, um alle zu sehen.
- **„Die Open Data von Irigo antworten nicht“**: Die Integration versucht es bei jedem Lesen erneut; bis dahin kommen die Abfahrten aus dem gespeicherten Fahrplan.
- **Ein Problem melden**: Drücke **Diagnose**, kopiere dann die Zeilen, die mit „Irigo diagnostic“ beginnen, aus dem Tab Protokolle in ein GitHub-Issue oder eine Antwort im Forum, mit den Versionen von Gladys und der Integration.
