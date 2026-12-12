# Umsetzungsplan: Either Or als Website

## Ziel

Eine browserbasierte Mehrspieler-Website für **Either Or (Entweder oder)**. Bis zu 24 Teilnehmende treten in einem gemeinsamen Spiel mit geheimen Entscheidungen, vier Minispielen und einem öffentlich sichtbaren Punktestand gegeneinander an. Die Website soll auf Desktop und Smartphone funktionieren und ohne Installation nutzbar sein.

Als technische Referenz dient [König und Bettler](https://mirko-kobolla.github.io/Kartenspiel-Knack/koenig-und-bettler/index.html). Dessen PeerJS-Ablauf ist grundsätzlich passend: Eine Person eröffnet einen Raum, die anderen treten mit einem Raum-Code bei, und der Host verwaltet den gemeinsamen Spielzustand.

## Was die Referenz technisch vormacht

- Die Website ist statisch auslieferbar und bindet PeerJS im Browser ein.
- Der Host erstellt einen Peer mit einer Raum-ID; beitretende Clients verbinden sich mit dieser ID.
- Nach dem Verbindungsaufbau melden Clients Name und Wiederverbindungs-Token (`HELLO`); der Host bestätigt die Teilnahme (`WELCOME`).
- Der Host ist autoritativ: Er prüft Aktionen, aktualisiert den Spielzustand und verteilt pro Client einen passenden Zustandsabzug (`STATE_SYNC`).
- Clients senden Aktionen an den Host, statt den gemeinsamen Punktestand selbst zu ändern.
- Die Referenz behandelt Verbindungsabbrüche, erneute Verbindungsversuche und einen Host-Wechsel. Für Either Or sollte Host-Wechsel zunächst als spätere Erweiterung eingeplant werden.

## Vorgeschlagene Architektur

### Unabhängigkeit von WaagenSpiel

Either Or soll ein eigenständig start- und spielbares Webprojekt im selben Repository sein, keine Erweiterung der bestehenden WaagenSpiel-Anwendung:

- Der Webclient liegt in einem eigenen Ordner, vorgeschlagen: `Web/EitherOr/`, mit eigenem Einstiegspunkt (`index.html`), Styles, Skripten und Ressourcen.
- Er wird weder in das WaagenSpiel-.NET-Projekt eingebunden noch benötigt er dessen Programmcode, Startprozess oder lokale Spieldaten.
- Die Website wird unabhängig veröffentlicht, zum Beispiel unter einem eigenen GitHub-Pages-Pfad.
- Beide Spiele können gleichzeitig in verschiedenen Tabs oder auf verschiedenen Geräten laufen. Ein Neustart oder Verbindungsabbruch in einem Spiel darf den Zustand des anderen nicht verändern.
- Browser-Speicher und PeerJS-Räume erhalten eigene Either-Or-Namespaces.

### PeerJS-Raum

- **Host-Spieler:** eröffnet den Raum, verwaltet Lobby und Spielablauf und ist während der Partie die maßgebliche Instanz für Regeln, Timer, Entscheidungen und Punkte.
- **Teilnehmende:** verbinden sich über einen kurzen Raum-Code und erhalten ausschließlich die für sie bestimmten geheimen Daten sowie den öffentlichen Spielstand.
- **Nachrichten:** versionierte, typisierte Nachrichten für Beitritt, Zustandsabgleich, Entscheidungen, Minispiel-Aktionen, Host-Steuerung und Fehler.
- **Raum-Code:** lesbarer Code, der auf eine eindeutige Peer-ID abgebildet wird. Kollisionen müssen erkannt und beim Erstellen erneut versucht werden.
- **Wiederbeitritt:** ein lokaler, zufälliger Spieler-Token ermöglicht die Zuordnung nach einem Reload oder kurzen Verbindungsabbruch. Der Host synchronisiert anschließend den aktuellen Zustand.
- **Spielerlimit:** maximal 24 Teilnehmende; Beitritt nach Spielstart ist standardmäßig gesperrt, außer es wird später eine klare Regel dafür festgelegt.

### Spielzustand und Geheimhaltung

Der Host verwaltet einen expliziten Phasenautomaten, zum Beispiel:

`LOBBY → REVEAL → DISCUSSION → CHOICE → RESOLUTION → MINIGAME → SCOREBOARD → FINAL`

Die tatsächlichen Phasen werden je nach Aufgabe ergänzt. Jede Aktion wird hostseitig im Host-Client geprüft (Spieler ist verbunden, richtige Phase, noch nicht abgegeben, Eingabe im erlaubten Format). Entscheidungen werden bis zum Abgabeschluss nur dem Host übermittelt und nicht an andere Spieler verteilt. Nach der Auflösung werden die dafür vorgesehenen Ergebnisse offengelegt.

Jeder Client erhält eine gefilterte Ansicht des Zustands:

- **Öffentlich:** Spielernamen, Verbindungsstatus, Phase, Timer, aufgedeckte Regeln, Punktestand und veröffentlichte Ergebnisse.
- **Privat:** eigene noch geheime Wahl, eigene individuelle Minispiel-Daten und gegebenenfalls dem Host vorbehaltene Konfiguration.
- **Nur Host:** nicht aufgedeckte Entscheidungen anderer Spieler und administrative Steuerungsmöglichkeiten.

PeerJS bietet in dieser Architektur keine vertrauenswürdige, unabhängige Spielinstanz: Der Host-Browser ist maßgeblich und könnte manipuliert werden. Für ein Freundes-/Partyspiel ohne Backend ist das einfach und entspricht der Referenz. Manipulationssichere Ranglisten oder ein dauerhaft verlässlicher Jackpot würden später einen zentralen Server erfordern.

### Frontend

- Lobby mit Raum-Code, Spielerübersicht, Verbindungsstatus und Startkontrolle.
- Spielansicht mit aktuell enthüllter Aufgabe, verbleibender Zeit, Eingabe und Abgabestatus.
- Öffentlicher Punktestand, der nach jeder Punkteänderung aktualisiert wird.
- Host-Steuerung zum Starten, Phasenfortschritt und Auflösen; Aktionen mit Auswirkungen auf die ganze Gruppe nur mit deutlicher Bestätigung.
- Responsive Darstellung, Tastaturbedienbarkeit, verständliche Status- und Fehlermeldungen.
- Regeln/Spielhilfe als jederzeit erreichbarer Bereich.

## Fachliche Module

1. **Lobby und Spielerverwaltung:** Raum erstellen/beitreten, Namen, 24er-Limit, Verbindungsstatus, Start.
2. **Entscheidungs-Engine:** Regeln einer Entscheidung enthüllen, Timer starten, geheime Wahl annehmen, Abgaben zählen und Ergebnis regelbasiert auflösen.
3. **Punkte-Engine:** Änderungen zentral berechnen und protokollieren; Punktestand öffentlich anzeigen. Regeln wie „nicht unter 0“ müssen als Spielerzustand bzw. aktiver Vorteil berücksichtigt werden.
4. **Minispiele:** jedes Minispiel als eigenes Modul mit klar definierten Eingaben, Phasen, Timer, Wertung und Abbruch-/Gleichstandsregeln.
5. **Spielhistorie und Abschluss:** Ereignisprotokoll, finale Rangliste und später festzulegende Belohnungen.

## Vorgehen in Etappen

### Etappe 0 – Festgelegte Regeln als Umsetzungsvorgabe

Der Regelstand umfasst sieben Entscheidungen; Entscheidungen 8–10 gibt es nicht. Für die Umsetzung gelten folgende Festlegungen:

- **Entscheidung 2 und Count the Rectangles:** Vor dem Minispiel wird gewählt, ob man in einem 3er-Team spielt und mit wem, oder einzeln. Zudem wird festgelegt, ob alle gleichzeitig antworten oder ob der schnellste Buzzed den Antwortzug erhält. Direkt nach dem Minispiel und mit Entscheidung 3 erfolgt die passende Punkteverteilung. Es gibt keine anderen Teamgrößen.
- **Count the Cubes:** Die richtigen Antworten bestimmen die Ränge nach Geschwindigkeit. Das Spiel endet nach der richtigen Antwort der vorletzten Person; die letzte Person erhält automatisch den letzten Rang. Dieser Rang gibt in späteren Minispielen bei Gleichständen Vorrang.
- **Entscheidung 7:** Nominierung gilt ab 12 Stimmen, das Treppen-System ab 13 Stimmen. Bei 24 Spielern können nicht beide Bedingungen gleichzeitig erfüllt sein.
- **Preisgeld-Mission:** Bei Entscheidung 4 gilt die Schwelle von mindestens 13 aus 24 für Gemeinwohl; bei Erreichen erhalten die Top 5 den festgelegten Gewinn und es wird ein Token of Prize gewonnen.
- **Entscheidung 6:** Die Option „Ja“ verlängert die Zeit um 20 Sekunden.
- **Feste Spielreihenfolge:** Entscheidung 1 → Count the Cubes → Entscheidung 2 → Count the Rectangles → Entscheidung 3 → Entscheidung 4 → Entscheidung 5 → Rechenturm → Entscheidung 6 → Entscheidung 7 → Memory Poker → finale Rangliste.

Die nachfolgenden Minispiel-Spezifikationen sind die Grundlage für die Umsetzung. Regeln werden nicht durch abweichende Annahmen ersetzt.

### Etappe 1 – Projektgerüst und PeerJS-Lobby

- Eigenständiges statisches Webprojekt unter `Web/EitherOr/` mit eigenem Einstiegspunkt und klar getrennten Bereichen für Oberfläche, Spielzustand, Peer-Kommunikation und Minispiele anlegen.
- PeerJS-Raum erstellen und per Code beitreten lassen.
- Host- und Client-Verbindung, Spielerlimit, Reconnect-Token, Wiederverbindung und gefilterten Zustandsabgleich umsetzen.
- Verbindungsstatus sichtbar machen und verständliche Fehlerfälle für ungültigen Code, volle Lobby und fehlendes PeerJS behandeln.

**Abnahme:** Bis zu 24 Browser können derselben Lobby beitreten; Reload eines Teilnehmenden führt nach Wiederverbindung zum richtigen Spieler und zum aktuellen Lobby-Zustand. Either Or startet unabhängig vom WaagenSpiel-Projekt und nutzt eigene Raum- und Browser-Speicher-Namespaces.

### Etappe 2 – Gemeinsamer Spielablauf

- Phasenautomaten und Host-Steuerung implementieren.
- Eine erste Entscheidung vollständig abbilden: Regeln enthüllen, geheime Wahl abgeben, Abgabeschluss, Auflösung und Punkteveröffentlichung.
- Punktelogik, Rundung/Gleichstände und Ereignisprotokoll mit Tests absichern.
- Lobby-Start und Abbruch/Wiederaufnahme durch Verbindungsverlust definieren.

**Abnahme:** Alle Clients sehen denselben öffentlichen Zustand; kein Client kann direkt den Punktestand oder die Wahl eines anderen Spielers ändern bzw. einsehen.

### Etappe 3 – Entscheidungen und Abstimmungen

- Alle sieben Entscheidungen als datengetriebene Regeln modellieren.
- Unterschiedliche Gruppenentscheidungen und Mehrheitsbedingungen unterstützen.
- Wahlen bis zur gemeinsamen Auflösung geheim halten; Abgaben, Enthüllung und Ergebnis nachvollziehbar darstellen.
- Schutz gegen doppelte, verspätete oder phasenfremde Abgaben testen.

### Etappe 4 – Minispiele einzeln ergänzen

In dieser Reihenfolge jeweils ein Minispiel samt eigenen Tests und UI integrieren:

1. **Count the Cubes:** Langsam rotierende 3D-Würfelstruktur mit verdeckten Innenwürfeln anzeigen. Falsche Antworten sperren die Eingabe 20 Sekunden. Die richtigen Antworten werden nach Geschwindigkeit gereiht; das Spiel endet nach der richtigen Antwort der vorletzten Person, die letzte Person erhält automatisch den letzten Rang. Diese Rangfolge dient in späteren Minispielen als Gleichstands-Vorrang.
2. **Count the Rectangles:** Pro Runde gibt es ein Zahlenraster und eine Zielsumme. Gezählt werden alle zusammenhängenden Rechtecke im Raster, deren Zahlen genau diese Summe ergeben. Spieler wählen zuvor in Entscheidung 2 ein 3er-Team (einschließlich Teamzuordnung) oder Einzelspiel und legen den Antwortmodus fest. Im Eingabemodus geben alle Spieler gleichzeitig ihre Antwort ein. Im Buzzermodus erhält der schnellste Spieler die Eingabefreigabe. Eine falsche Antwort sperrt diesen Spieler nur für die aktuelle Runde; mit dem nächsten Raster darf er wieder antworten oder buzzern. Die schnellste richtige Antwort gewinnt die Runde, worauf ein neues Zahlenraster erscheint. Wer zwei Runden gewonnen hat, beendet seine Teilnahme. Einzelspieler erhalten +7 bzw. verlieren 3 Punkte. Nach Ende des Minispiels folgt Entscheidung 3: Jedes Team stimmt entsprechend seinem Sieg oder seiner Niederlage separat über die passende Punkteverteilung ab; Einzelspieler wählen zwischen Sicherheit und einer zusätzlichen Rechteckrunde. In dieser Runde treten nur die Herausforderer an; der Sieger erhält +3, die übrigen Herausforderer verlieren 3 Punkte. Team-Punkte werden erst durch die Entscheidung-3-Verteilung angewendet.
3. **Rechenturm:**
   - Vier Bauplätze stehen nebeneinander. Zu Rundenbeginn werden alle für die Runde vorgegebenen Rechen- und Zahlenblöcke gemischt und als ein Turm auf Platz 1 gestapelt; Plätze 2–4 dienen zum Umbau. Die aktuelle Blockliste lautet: `3, -2, +5, -7, +7, ×3, ×5, +3, 5, +2, -5, 2, -3, 7, ×2, ×7`.
   - Pro Runde wird eine zufällige Zielzahl von 10 bis 99 vorgegeben. Die Anzahl der Blöcke liegt unter 20 und muss so gewählt werden, dass die Aufgabe lösbar ist.
   - Ein Zug nimmt einen einzelnen Block oder einen zusammenhängenden Teilstapel von der Spitze eines Turms, darf diesen einmal vollständig umdrehen und setzt ihn auf einen der vier Plätze.
   - Es wird strikt von oben nach unten ohne Punkt-vor-Strich gerechnet. Der oberste Block ist die Startzahl; danach werden die Vorzeichen der übrigen Blöcke nacheinander angewendet. Am Ende müssen alle für die Runde vorgegebenen Blöcke wieder einen einzigen geschlossenen Turm bilden; oben muss ein Block ohne Vorzeichen liegen. Es werden keine Blöcke hinzugefügt oder entfernt.
   - Beim Bieten nennen Spieler die benötigten Züge. Bei gleichem niedrigstem Gebot gewinnt der Spieler mit dem besseren Count-the-Cubes-Rang. Nach Zuschlag hat die Person 30 Sekunden, um das Gebot auszuführen.
   - Die Runde endet nach dem letzten gebotenen Zug oder nach Ablauf der Zeit. Ist der Turm gültig und ergibt er die Zielzahl, erhält die Person 1 Punkt; andernfalls verliert sie 1 Punkt. Die Option „Kein Minusbereich“ verhindert einen Gesamtpunktestand unter 0. Neue Runden laufen, bis jemand 4 Rechenturm-Punkte erreicht.
4. **Memory Poker:**
   - Ein normales gemischtes 52-Karten-Pokerblatt (2 bis Ass in vier Farben) wird verwendet. 16 zufällige Karten werden als 4×4-Raster ausgelegt; anschließend werden drei weitere Karten aus den verbleibenden Karten als Gemeinschaftskarten offen hingelegt. Die anderen 33 Karten bleiben ungenutzt.
   - Zu Beginn jedes Duells werden 16 Rasterkarten 30 Sekunden lang aufgedeckt und danach verdeckt. Anschließend werden drei weitere, zufällige Karten aus dem 52-Karten-Blatt offen als Gemeinschaftskarten hingelegt.
   - Die Duellanten wählen je innerhalb von 20 Sekunden geheim zwei verschiedene Rasterpositionen. Eine Rasterkarte kann nicht in beiden Händen vorkommen. Die Entscheidung „Mehr Zeit“ verlängert diese Auswahlzeit um 20 Sekunden. Bei Zeitablauf erhält jede Person ohne vollständige Auswahl zufällig zwei noch verfügbare Positionen.
   - Vor der Aufdeckung der Hände setzen alle anderen aktiven Spieler eine ganze Anzahl verfügbarer Punkte auf einen der beiden Duellanten oder enthalten sich. Einsätze dürfen den eigenen aktuellen Punktestand nicht überschreiten. Die Auswahl der Duellanten und die Einsätze bleiben bis zur Auswertung jeweils privat.
   - Bei Gewinn des getippten Duellanten erhält der Tippende seinen Einsatz zurück und zusätzlich den gleichen Betrag als Gewinn. Bei einer falschen Tippwahl geht der Einsatz verloren. Enthaltung verändert die Punkte nicht. Bei einem Unentschieden werden alle Einsätze zurückgegeben.
   - Pokerhände werden von stark nach schwach gewertet: Royal Flush, Straight Flush, Vierling, Full House, Flush, Straße, Drilling, zwei Paare, ein Paar, höchste Karte. Die niedrigste Straße ist Ass–2–3–4–5. Die höhere Hand gewinnt; bei gleicher Kategorie entscheidet zuerst der Wert der Kombination, danach die höchsten Beikarten. Bei völligem Gleichstand werden das Raster mit 16 neuen Karten und die Gemeinschaftskarten mit drei neuen Karten wiederholt.
   - Die Startplätze richten sich nach dem aktuellen Gesamtrang. Im Treppen-System fordert der niedrigste aktive Platz den direkt darüber liegenden heraus. Bei Sieg tauschen die beiden die Plätze; der Aufsteiger fordert weiter nach oben heraus. Bei Niederlage endet dessen Serie und der Zug wechselt zurück zum untersten aktiven Platz. Verliert der unterste aktive Spieler, scheidet er aus dem Spiel aus und die Leiter verkürzt sich.
   - Im Nominierungsmodus wählt der unterste aktive Spieler einen beliebigen höher platzierten Gegner. Bei Sieg rückt er genau einen Platz auf und darf erneut frei herausfordern; bei Niederlage wechselt der Zug zurück zum untersten aktiven Platz. Eine Niederlage des untersten Spielers bedeutet Ausscheiden.
   - Wird bei Entscheidung 7 keine der erforderlichen Stimmenzahlen erreicht, gilt das Treppen-System. Das Minispiel endet nach dem finalen Duell der letzten beiden Aktiven.

**Abnahme:** Jede Phase lässt sich mit mehreren Test-Clients durchspielen; Punkte und nächste Phase bleiben nach Wiederverbindung konsistent.

### Etappe 5 – Abschluss, Qualität und Veröffentlichung

- Finale Rangliste und bestätigte Belohnungsregeln implementieren.
- Mobile Bedienung, Barrierefreiheit, Lade-/Offline-Zustände und PeerJS-Fehlermeldungen prüfen.
- Tests für Regel- und Grenzfälle sowie Mehrspieler-Durchläufe mit bis zu 24 Verbindungen durchführen.
- Statische Veröffentlichung (zum Beispiel als eigener Pfad auf GitHub Pages) einrichten, ohne die bestehende WaagenSpiel-Anwendung oder deren Veröffentlichung zu ersetzen; PeerJS-Verbindungen in der veröffentlichten Umgebung testen.
- Beide Spiele unabhängig starten und gleichzeitig in getrennten Tabs testen; sicherstellen, dass Räume, Nachrichten und gespeicherte Spielzustände nicht vermischt werden.
- Hosting-Ausfall, Host-Reload und vollständigen Host-Verlust dokumentieren; Host-Übergabe nur ergänzen, wenn der Spielzustand sicher und vollständig übertragen werden kann.

## Teststrategie

- **Unit-Tests:** Mehrheitsentscheidungen, Punktänderungen, Mindestpunktzahl, Pokerwertung, Rectangle-Zählung, Teamaufteilung und Phasenübergänge.
- **Protokolltests:** ungültige Nachrichten, doppelte Eingaben, falsche Phase, wiederholte Verbindungen und ungültige Spieler-IDs.
- **Mehrspieler-Tests:** Lobby mit mehreren Browsern, geheime Entscheidungen, gleichzeitige Eingaben, Disconnect/Reconnect und Zustandsabgleich.
- **Manuelle Abnahme:** ein vollständiges Spiel mit 24 Teilnehmenden bzw. simulierten Clients sowie mobile Ansicht.

## Voraussichtliche MVP-Grenze

Ein sinnvoller erster spielbarer Stand umfasst eine PeerJS-Lobby, 24 Teilnehmende, Wiederbeitritt, Host-gesteuerte Phasen, Punktestand und mindestens eine vollständige geheime Entscheidung. Danach folgen die restlichen Entscheidungen und Minispiele schrittweise. Die finale Belohnungsmechanik, nicht dokumentierte Entscheidungen und Host-Migration sollten erst nach Klärung ihrer Regeln bzw. Verlässlichkeit eingebaut werden.
