# Buchhaltung 1.2.4 · SchulDOT

Unter **Leistungskatalog** steht oberhalb der eigenen Bausteine der DOT-Katalog. Er startet mit allen 41 Modulen und der Beispielgröße von 500 Schülern. Die Auswahl ist temporär und ändert keine gespeicherten Daten. Für den separaten Export „DOT-Auswahl als PDF“ verwenden.

[Preisliste vom 22.12.2026](https://schuldot.de/preise.html) · [Demo](https://schuldot.de/live-demo/index.php)

Der Rechner zählt nur kostenpflichtige Module. Ab zehn Modulen gelten 5 %, danach je Modul ein weiterer Prozentpunkt bis 20 %. Schul-Design wird erst nach dem Rabatt einmalig addiert. Sonderpreise kleiner Schulen sind individuell zu klären.

## Paket lokal prüfen

In einem leeren Verzeichnis das Base64-Paket wie im Build-Workflow dekodieren, SHA-256 prüfen und das ZIP entpacken. Die Datei desktop/renderer/dot.js enthält die Preisliste in Cent und die Berechnung. Mit `node desktop/test/dot.cjs` die Preise ohne zusätzliche Abhängigkeiten prüfen.

Für 500 Schüler ergeben sich 874,40 €, 1.441,35 € und 4.371,60 € pro Schuljahr. Das Paket 1.2.3 bleibt erhalten.
