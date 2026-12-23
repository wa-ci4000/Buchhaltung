# WA-Ci Business OS 2.0

Die App verwendet den bisherigen Tresor und die bestehende Anwendungs-ID weiter. Vor dem ersten Einsatz eine getrennte Sicherung anlegen. Alle Geräte eines Tresors gemeinsam aktualisieren.

## Vom Angebot zur Zahlung

1. Im ausgestellten Angebot **Angebot annehmen** und Abrechnungsbeginn wählen. Verbindliche Monatspositionen ergeben pro Monat einen gemeinsamen Entwurf. Andere verbindliche Positionen stehen separat im ersten Entwurf. Optionale Positionen sind ausgenommen. Die App holt fehlende Monate beim Öffnen nach und prüft bei entsperrtem Tresor den Datumswechsel. Der ursprüngliche Monatstag bleibt erhalten. Bei Bedarf die Serie im Cockpit beenden.
2. Jeden Entwurf prüfen und ausstellen. Wer auf zwei Geräten arbeitet, synchronisiert vor dem Ausstellen und vor der Zahlungszuordnung. Dieselbe Rechnung nur auf einem Gerät bearbeiten. Gleichzeitige Offline-Zahlungen können nach dem Abgleich ein Guthaben ergeben.
3. Unter **Zahlungen & Mahnwesen** einen vorhandenen Geldeingang wählen oder einen neuen mit eindeutiger Referenz anlegen. Betrag und Verteilung müssen übereinstimmen. Eine neue Sammelzahlung erzeugt pro Rechnung eine Einnahme mit derselben Referenz. Bei gemischten Steuersätzen den Eingang vorab kontieren. Zugeordnete Einnahmen sind gesperrt. Die alte Markierung „bezahlt“ erfasst keinen Bankumsatz.
4. Nach Fälligkeit eine Zahlungserinnerung und nach Ablauf der jeweils neuen Frist bis zu drei Mahnungen erstellen. Die Stufe zählt ab Erstellung. Unter **Schreiben und Korrekturen** als PDF speichern und selbst versenden. Eine Gutschrift mindert den offenen Betrag. Bei unterschiedlichen Steuersätzen ist nur ein vollständiges Storno möglich. Bereits erhaltenes Geld bleibt als Guthaben sichtbar. Eine tatsächliche Rücküberweisung und deren Buchung erfolgen separat.

## Schulen

Im separaten DOT-Katalog Module auswählen. Der Vertriebsoptimierer prüft, ob die nächste Rabattstaffel durch zusätzliche Module insgesamt günstiger wird. Unter **Schulen & Lizenzen** die Auswahl übernehmen, Vertragsdaten erfassen und Schülerzahl bestätigen. Ein aktiver Vertrag erzeugt ab Beginn einen Entwurf. Der Sonderrabatt betrifft nur die Lizenz.

90 Tage vor Vertragsende wird die Schülerzahl zur Abfrage vorgemerkt. Den Text aus der Akte selbst versenden und als angefragt markieren. Nach 14 Tagen erscheint eine Erinnerung, falls das Folgejahr noch nicht bestätigt ist. Über **Folgejahr** Konditionen ändern und bestätigen. Nach Ablauf legt die App sonst den Folgevertrag zur Prüfung an. Gekündigte Verträge werden nicht verlängert. Keine automatische Annahme oder Nachrichtenübermittlung.

Die Hochrechnung kombiniert aktuelle Schuljahreswerte und zwölf laufende Monatsraten vor Umsatzsteuer. Sie ist keine Zahlungsprognose. Der lokale Copilot erkennt Themen anhand von Stichwörtern und berechnet Antworten aus dem offenen Tresor. Er hat keinen Modell-Download, Netzwerkzugriff oder Schreibzugriff auf die Daten. Unter **Protokoll & Backup** stehen Aktionen mit Tresorbenutzer und Gerätezeit. Das Protokoll ist kein extern beglaubigtes Archiv.

## SFTP und Wiederherstellung

Jeder SFTP-Abgleich legt im vorhandenen Tresorverzeichnis einen verschlüsselten Datenbankstand (.wabak) sowie je Anhang eine verschlüsselte Kopie (.bin.bak) ab. Die App stößt bei Änderungen und nach 24 Stunden ohne Sicherung im entsperrten Betrieb einen Abgleich an. Ohne gespeichertes Passwort oder verfügbaren Schlüssel ist eine Benutzereingabe erforderlich. Android benötigt bei Schlüsselanmeldung die ausgewählte Schlüsseldatei. Alte Stände werden nicht automatisch gelöscht. Speicherplatz überwachen und eine unabhängige Kopie behalten.

Zum Wiederherstellen den gewünschten Stand und alle .bin.bak-Dateien desselben Tresors in einen lokalen Ordner herunterladen. Im Quellverzeichnis desktop mit installierten npm-Abhängigkeiten in Bash ausführen.

```bash
read -rs -p 'Tresor-Passphrase des sichernden Geräts: ' pass
printf '%s' "$pass" | node tools/restore-backup.cjs /pfad/backup-....wabak /pfad/neuer-tresor
unset pass
```

Der Zielordner darf nicht existieren. Das Werkzeug prüft Datenbank und Anhänge und vergibt eine neue Geräte-ID. App schließen und die wiederhergestellten Dateien in einen leeren, separaten Tresorordner übernehmen. Vor dem erneuten Einrichten der Verbindung den Stand prüfen. SFTP-Zugangsdaten werden nicht wiederhergestellt.

## Builds

Der Workflow verify.yml startet bei jedem Push Tests, Android-Debug-APK, Windows-NSIS und macOS-DMG für Intel und Apple Silicon unabhängig voneinander. Die Artefakte dienen zum Testen. Keine automatische Veröffentlichung, Signierung für den Vertrieb oder Notarisierung.
