# WA-Ci Buchhaltung – Offline-Desktop-App (Windows)

## Starten / Bauen (Node.js 20+; jede Plattform baut ihre eigene Version)
    npm install
    npm start            # Entwicklungsmodus
    npm test             # Test des Abgleichs (Node), kein Electron nötig
    npm run dist:win     # auf Windows: Installer (.exe) + portable .exe in dist/
    npm run dist:mac     # auf einem Mac: .dmg + .zip für Apple Silicon (arm64) und Intel (x64) in dist/

Datenordner: Windows-Portable `daten` neben der .exe; Windows installiert `%APPDATA%\wa-ci-buchhaltung\daten`;
macOS `~/Library/Application Support/wa-ci-buchhaltung/daten`. Backup = diesen Ordner kopieren
(„Einstellungen → Datenordner öffnen“). Windows und Mac nutzen dasselbe Datenformat und können im selben Sync-Ordner abgleichen.

## macOS: erster Start
Die App ist nicht von Apple notarisiert (dafür braucht es ein kostenpflichtiges Entwicklerkonto), sondern nur ad-hoc signiert.
1. `.dmg` öffnen, App in „Programme“ ziehen.
2. Beim ersten Öffnen blockiert Gatekeeper: „Systemeinstellungen → Datenschutz & Sicherheit → Trotzdem öffnen“.
3. Falls das nicht hilft (neuere macOS-Versionen), einmalig im Terminal:
       xattr -dr com.apple.quarantine "/Applications/WA-Ci Buchhaltung.app"

## Sicherheit
- Datenbank: SQLite, auf der Platte nur als AES-256-GCM-verschlüsselte Datei (`data.db.enc`). Anhänge einzeln verschlüsselt.
- Zufälliger Tresorschlüssel, durch die Passphrase mit scrypt geschützt. Die Passphrase lässt sich nicht zurücksetzen.
- Nach 15 Minuten ohne Aktivität sperrt sich die App.

## Zwei Benutzer mit Abgleich
1. Benutzer 1: „Neuer Tresor“ → Einstellungen → „Einladungsdatei speichern“ (mit Einladungspasswort).
2. Benutzer 2: „Einladung importieren“ → Datei wählen, Einladungspasswort + eigene Passphrase.
3. Beide wählen denselben Sync-Ordner (USB-Stick, Netzlaufwerk, OneDrive/Dropbox-Ordner) und klicken „Synchronisieren“.
   Jeder legt dort einen verschlüsselten Snapshot ab und übernimmt die Änderungen des anderen.
Regeln: Pro Buchung gewinnt die zuletzt geänderte Fassung (Uhren beider PCs sollten stimmen). Löschungen werden mit abgeglichen.
Neue Buchungen beider Benutzer werden ergänzt. Wiederkehrende Buchungen erzeugen feste IDs und werden nicht doppelt angelegt.

### SFTP-Abgleich
Beide Geräte verwenden denselben Tresor (das zweite per Einladung), denselben
SFTP-Benutzer und denselben privaten Zielordner außerhalb des Webroots.
Die App verwendet den OpenSSH-Client des Betriebssystems. Unter Windows ist
gegebenenfalls das optionale Feature „OpenSSH-Client“ zu installieren.
Richte auf jedem Gerät einen eigenen SSH-Schlüssel für das gemeinsame
SFTP-Konto ein. Hinterlege nur den öffentlichen Schlüssel auf dem Server.
Prüfe beim ersten manuellen Verbindungsaufbau mit
`sftp -P PORT BENUTZER@SERVER` den angezeigten Hostschlüssel-Fingerabdruck
über die Serverkonsole oder den Anbieter. Ein passwortgeschützter privater
Schlüssel muss im SSH-Agent entsperrt sein. Ein Schlüssel mit abweichendem
Dateinamen kann in der lokalen SSH-Konfiguration per IdentityFile gewählt werden.

Unter Einstellungen → SFTP-Server einrichten die Verbindungsdaten eintragen
und „SFTP verwenden“ wählen. „Jetzt synchronisieren“ holt fremde Änderungen
und veröffentlicht den eigenen verschlüsselten Stand. Der Server muss
SFTP mit chmod und atomarem Ersetzen per rename unterstützen.
Die App legt im Zielordner ein Tresor-Unterverzeichnis (0700) an und setzt
veröffentlichte Dateien auf 0600. Übertragen werden ausschließlich
verschlüsselte Snapshots und verschlüsselte Belege. Dateigrößen, Zeitpunkte
und technische Kennungen bleiben sichtbar. Serveradministratoren können
Dateien kopieren, löschen oder durch ältere verschlüsselte Stände ersetzen.

**Passwortanmeldung:** Unter „SFTP-Server einrichten“ die Anmeldung „SFTP-Passwort“ auswählen und „SFTP verwenden“ klicken. Beim
Synchronisieren das Passwort des SFTP-Kontos eingeben. Der Server muss die
SSH-Anmeldemethode password erlauben. Der Hostschlüssel ist wie bei der
Schlüsselanmeldung vorab zu prüfen. Das Passwort wird für diesen Abgleich im
Arbeitsspeicher an OpenSSH übergeben. Mit „Passwort auf diesem Gerät speichern“ wird es nach erfolgreichem Abgleich
lokal verschlüsselt hinterlegt. Es kann in den SFTP-Einstellungen gelöscht
werden. Über „Darstellung“ lassen sich System, Hell und Dunkel wählen.

Für eigene Builds wird zusätzlich die Go-Toolchain benötigt. Der Paketbau
kompiliert die Anmeldehilfe für die jeweilige Zielarchitektur. Beim Start aus
dem Quellcode zuvor einmal `node tools/build-askpass.js` ausführen.
