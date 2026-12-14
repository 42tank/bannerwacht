# Bannerwacht

[**Bannerwacht im Browser spielen**](https://42tank.github.io/bannerwacht/)

Ein Duell am Zwillingssee. Verstecke deine Fahne, finde die gegnerische und nutze die besonderen Fähigkeiten deiner Waldtiere.

## So startest du

- **Gegen den Computer** kannst du zwischen drei Spielstärken wählen. Tausche vor dem Start zwei Figuren per Klick oder ziehe eine auf die andere. Mit **Neu mischen** erhältst du eine neue Aufstellung.
- **Zu zweit** spielt ihr über **Neue Partie** und **Zu zweit vor Ort** am selben Gerät. Nach jedem Zug verdeckt ein Sichtschutz das Brett für die Übergabe.
- **Zum Üben** kannst du unter **Einstellungen** die gegnerischen Ränge einblenden und das Zeitlimit abschalten. Der Spielstand bleibt im jeweiligen Browser gespeichert.

Rot beginnt. Wähle eine Figur und anschließend ein markiertes Ziel. Der Fuchs kann als Aufklärer mehrere freie Felder in einer geraden Linie überqueren. Der Maulwurf ist der Mineur und kann Bomben entschärfen. Der Rabe besiegt als Spion den Feldmarschall, wenn er zuerst angreift. Alle Regeln findest du über das Buchsymbol im Spiel.

## Lokaler Start

Die statische Webanwendung liegt im Ordner `docs`. Alle Grafiken und Schriften werden mitgeliefert. Zum lokalen Spielen genügt ein HTTP-Server, zum Beispiel mit Python 3.

```sh
python3 -m http.server 8000 --directory docs
```

Öffne anschließend [localhost auf Port 8000](http://localhost:8000/). Die Regeltests und die simulierten Partien laufen mit Node.js über `node --test`.

## Schriften

[Lora](docs/assets/lora-OFL.txt) und [Nunito](docs/assets/nunito-OFL.txt) stehen unter der SIL Open Font License.
