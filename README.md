# Crusade Command

Ein GitHub-Pages-faehiger MVP fuer Warhammer-40k-Crusade-Kampagnen.

## Was die App aktuell kann

- Registrierung und Login mit lokaler Speicherung im Browser
- Vorkonfigurierter Admin-Benutzer fuer Roster-Verwaltung und Rundenplanung
- Automatisches Anlegen eines Spielers bei der Registrierung
- Kampagnen-Dashboard mit Spieleranzahl, offenen Paarungen und Spielhistorie
- Zusatzspieler/Gastspieler nur ueber den Admin zur Kampagne hinzufuegen
- Naechste Runde nur ueber den Admin automatisch ausrollen
- Spielresultate inklusive Notizen erfassen, aber nur fuer eigene Spiele

## Technische Entscheidung

Die App ist bewusst als reine Static-Web-App umgesetzt, damit sie ohne Backend direkt auf GitHub Pages deploybar ist. Daten werden aktuell in `localStorage` gespeichert.

Das bedeutet:

- Keine echte serverseitige Authentifizierung
- Keine gemeinsame Datenbank zwischen mehreren echten Benutzern
- Gut geeignet fuer Prototyp, Demo oder lokalen Admin-Workflow

## Standard-Admin

- E-Mail: `admin@crusade.local`
- Passwort: `crusade-admin`

## Deployment auf GitHub Pages

1. Repository nach GitHub pushen.
2. In den Repository-Einstellungen GitHub Pages aktivieren.
3. Als Source den Branch mit `index.html` im Root auswaehlen.

## Sinnvolle naechste Schritte

Wenn daraus ein echtes Mehrbenutzer-Tool werden soll, waeren als naechster Schritt sinnvoll:

- Backend fuer Auth und Persistenz, zum Beispiel Supabase oder Firebase
- Rollen und Berechtigungen fuer Kampagnenleiter und Spieler
- Mehrere Kampagnen statt nur einer aktiven Kampagne
- Echte Uploads fuer Missionsberichte, Bilder oder PDFs
- Tieferes Crusade-Tracking fuer Requisition, Battle Honours und Battle Scars
