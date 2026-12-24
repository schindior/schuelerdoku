# Schülerdoku

Web-App für Lehrkräfte zur schnellen Schülerdokumentation auf dem iPad.

- Alle Schülerdaten bleiben **nur auf dem Gerät** (Browser-Speicher). Dieses Repository enthält ausschließlich den Programmcode.
- Installation: Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.
- Schülerlisten je Klasse oder Kurs als PDF drucken: nach Anzahl der Eintragungen, nach Kategorien oder alphabetisch.
- PDF-Erzeugung mit [jsPDF](https://github.com/parallax/jsPDF) und jsPDF-AutoTable (MIT-Lizenz), lokal eingebunden.
- PDF-Schrift: umbenannte Teilmenge von Liberation Sans (SIL OFL 1.1), damit auch Namen wie Şahin oder Łukasz richtig gedruckt werden.
- PDF-Text wird lokal mit [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0) ausgelesen.
