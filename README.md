# Bannerwacht

[**Im Browser spielen**](https://42tank.github.io/bannerwacht/) · [PvP](https://42tank.github.io/bannerwacht/#pvp) · [Freunde einladen](https://42tank.github.io/bannerwacht/#online) · [Rangliste](https://42tank.github.io/bannerwacht/#rangliste)

Ein Duell am Zwillingssee. Verstecke deine Fahne, finde die gegnerische und nutze die besonderen Fähigkeiten deiner Waldtiere.

## Online spielen

- Klicke auf **PvP**, um einen zufällig ausgewählten Mitspieler zu finden. Lass das Spiel während der Suche geöffnet. Ist gerade niemand verfügbar, kannst du weiter warten oder die Suche abbrechen.
- Über **Einladen** kannst du ein privates Duell mit oder ohne Uhr erstellen. Wähle **Einladungslink erstellen** und **Link kopieren**. Schicke diesen Link an eine Person. Der zweite Platz wird fest vergeben, sobald sie auf **Als Blau beitreten** klickt.
- Stellt eure Figuren auf und klickt beide auf **Bereit**. Rot beginnt. Auf beiden Geräten steht die eigene Mannschaft unten. Für die Wiederaufnahme einer Partie braucht man denselben Browser und die dort gespeicherten Websitedaten. Ein privates Duell verfällt nach 24 Stunden ohne Spielaktion.

## Rangliste

Für PvP werden die Seiten ausgelost. Ihr habt zwei Minuten für die gemeinsame Aufstellungsphase und danach 60 Sekunden pro Zug. Sobald beide bereit sind, gilt die Wertung. Für einen Sieg gibt es drei Punkte, für ein Unentschieden einen. Wer aufgibt oder die Zugzeit überschreitet, verliert. Der Abbruch während der Aufstellung sowie private und lokale Spiele bringen keine Punkte.

Über den Pokal siehst du die besten 50 und deinen eigenen Platz. Bei gleicher Punktzahl entscheiden zuerst mehr Siege, dann weniger Spiele und zuletzt eine feste Reihenfolge der Profile. Ein zufälliger Schlüssel im Browser bestimmt deinen öffentlichen Waldnamen. Mit einem anderen Browser oder nach dem Löschen der Websitedaten erhältst du ein neues Profil. Es findet keine Kontoverknüpfung statt.

## Lokal spielen

- **Gegen den Computer** kannst du zwischen drei Spielstärken wählen. Tausche vor dem Start zwei Figuren per Klick oder ziehe eine auf die andere. Mit **Neu mischen** erhältst du eine neue Aufstellung.
- **Zu zweit** spielt ihr über **Neue Partie** und **Zu zweit vor Ort** am selben Gerät. Nach jedem Zug verdeckt ein Sichtschutz das Brett für die Übergabe.
- **Zum Üben** kannst du unter **Einstellungen** die gegnerischen Ränge einblenden und das Zeitlimit abschalten. Der Spielstand bleibt im jeweiligen Browser gespeichert.

Rot beginnt. Wähle eine Figur und anschließend ein markiertes Ziel. Der Fuchs kann als Aufklärer mehrere freie Felder in einer geraden Linie überqueren. Der Maulwurf ist der Mineur und kann Bomben entschärfen. Der Rabe besiegt als Spion den Feldmarschall, wenn er zuerst angreift. Alle Regeln findest du über das Buchsymbol im Spiel.

## Musik und Geräusche

„Am Zwillingssee“ ist ein 96 Sekunden langes Instrumentalstück mit Harfe, Flöte, Streichern und Glocken. Die Musik startet bei einer Spielaktion und pausiert in einem ausgeblendeten Tab. Stelle über das Zahnrad die Lautstärke ein oder schalte die Musik unabhängig von den kurzen Spieltönen aus. Die Komposition mit Klangsynthese liegt unter `music/score.py` und verwendet NumPy und SciPy. Die fertige MP3 gehört zum Spiel.

## Lokaler Start

Die statische Webanwendung liegt im Ordner `docs`. Alle Grafiken und Schriften werden mitgeliefert. Zum lokalen Spielen genügt ein HTTP-Server, zum Beispiel mit Python 3.

```sh
python3 -m http.server 8000 --directory docs
```

Öffne anschließend [localhost auf Port 8000](http://localhost:8000/). Mit Node.js 24 startet `node --test` die Regeltests, simulierte Partien und die Tests des Online-Dienstes in einer temporären SQLite-Datenbank.

## Spielserver

GitHub Pages stellt die Dateien aus `docs/` bereit. Der Online-Modus nutzt zusätzlich einen Cloudflare Worker mit D1. Auch ein lokal gestarteter Client verwendet standardmäßig den öffentlichen Spielserver. Der Worker prüft die Spielzüge, verwaltet die Plätze und übermittelt jeder Seite nur die für sie sichtbaren Ränge. Die Wertung speichert pro gewertetem Duell die Spiel-ID, beide Profil-Hashes und das Ergebnis.

Für einen eigenen Server `server/worker.js` samt dem importierten `docs/game.js` als ES-Modul bereitstellen, eine D1-Datenbank als `DB` einbinden und die SQL-Dateien unter `server/drizzle/` in Nummernfolge ausführen. In `docs/duell.js` die Adresse `endpoint` auf den eigenen Dienst mit dem Pfad `/v1/duell` setzen. Das Ziel `client` der Weiterleitung in `server/worker.js` zeigt auf die gewünschte Spielseite.

## Schriften

[Lora](docs/assets/lora-OFL.txt) und [Nunito](docs/assets/nunito-OFL.txt) stehen unter der SIL Open Font License.
