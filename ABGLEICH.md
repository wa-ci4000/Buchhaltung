# Buchhaltung 1.2.11

Die Anwendung liegt direkt unter `desktop/` und `android/`. Der Quellstand enthält die Änderungen aus dem Build-Zweig 1.2.10 (27c6f3d) und den älteren Leistungskatalog aus 1.2.3. Historische ZIP-Archive und Patch-Skripte sind keine Voraussetzung mehr und dürfen nicht erneut auf diesen Stand angewandt werden.

## Lokal prüfen

Mit Node 22 im Verzeichnis `desktop` zuerst `npm ci` und dann `npm test` ausführen. Für Android anschließend aus dem Projektstamm `python3 android/prepare.py` und `gradle -p android assembleDebug` mit JDK 17 und Gradle 8.11.1 ausführen. Die Vorbereitung lädt die PDF-Bibliothek über npm. Der Workflow „Buchhaltung prüfen“ testet zusätzlich SFTP, PDF-Ausgabe und Plattform-Builds ohne Veröffentlichung.

## Bestehende Daten

Vor einem Wechsel den gesamten Datenordner bei geschlossener App sichern. Alle Geräte gemeinsam aktualisieren. Leistungen aus dem alten Katalog bleiben unter „Leistungen ohne Preis“ sichtbar und erscheinen im PDF als „Auf Anfrage“. Erst „Preis ergänzen“ und Speichern übernimmt eine Leistung mit gleicher ID in den neuen Katalog. Ältere Clients kennen diesen Eintragstyp nicht. Bereits erzeugte Serienbuchungen werden nicht rückwirkend geändert.
