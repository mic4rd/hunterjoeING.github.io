# e-Roadtrip Level 4 – Schottland mit Wohnwagen (freigegebener Plan, Stand 07.12.2026)

Dies ist der vollständige, vom Projektinhaber freigegebene Plan für Level 4. Er stammt aus einer Plan-Seite
(Canvas, TSX-Quelltext mit Komponenten wie <Section>, <Table>, <Text>). Der Quelltext unten ist nur die
Spezifikation (Daten, Regeln, Zahlen, Tests) – er ist **kein** Spielcode und wird nicht gebaut.
Alle Zahlen, Tabellen und Entscheidungen darin sind verbindlich, sofern im Auftrag nichts anderes steht.
Die neuesten Nachträge (Fahrmodi, 115-km/h-Deckel, Überfahrt-Risiko, Rangieren, Grenzfall-Gespanne
„nur leer“, kein Model Y Standard Range) haben Vorrang vor älteren Textstellen.

```tsx
import {
  Page, Section, Text, Callout, Table, Rows, Steps, BulletList, NumberedList, TableOfContents,
  Equation, Frac, Paren, CodeBlock, LinkCards, Bars, Properties, Footnote
} from "grok/canvas";

const toc = [
  { label: "Kernentscheidungen" },
  { label: "Ablauf des Levels" },
  { label: "Referenz-Reiseplan (14 Tage)" },
  { label: "Reisezeit Juni" },
  { label: "Anreise und Abreise" },
  { label: "Überfahrt-Risiko: Fähre gegen Tunnel" },
  { label: "Die drei Wohnwagen" },
  { label: "Anhängelast und erlaubte Gespanne" },
  { label: "Fahrmodi statt freiem Tempo" },
  { label: "Formeln: Zuladung, Verbrauch, Stress" },
  { label: "Verbrauch und Reichweite je Gespann" },
  { label: "Destillerien" },
  { label: "Rangieren mit Gespann (Kernmechanik)" },
  { label: "Weitere Spielelemente" },
  { label: "Highscore" },
  { label: "Datenmodell" },
  { label: "UI-Screens" },
  { label: "Phasen und PRs" },
  { label: "Assets" },
  { label: "Risiken" },
  { label: "Testplan" },
  { label: "Doku und Regeln" },
  { label: "Entscheidungen (07.12.2026)" },
  { label: "Quellen" }
];

export default function App() {
  return (
    <Page
      title="e-Roadtrip Level 4: Highlands-Tour mit Wohnwagen"
      summary="Detaillierter Plan zur Freigabe, alle offenen Fragen sind entschieden. Gebaut wird noch nichts. Basis ist der aktuelle main-Stand c8dfb09 (e-Roadtrip v0.9.1). Die Zahlen sind recherchiert, Unsicheres ist markiert."
      width="wide"
    >
      <TableOfContents items={toc} />

      <Section heading="Kernentscheidungen">
        <Callout lead="Der Zielkonflikt in einem Satz">
          Der Fendt Tendenza 550 SG bringt den meisten Komfort, wiegt leer aber 1.441 kg und kostet die höchste Miete. Ziehen dürfen ihn nur Model Y, EV6, ID.7 und mit sehr knappem Gepäck der XPeng G6. Er braucht rund 30 % mehr Strom als der Eriba (Model Y hinter Lkw: 27,8 statt 21,8 kWh/100 km). Der Eriba ist trotz 450 kg Mehrgewicht fast so sparsam wie der Kip. Die Fähre bringt dich einen halben bis ganzen Tag früher zur ersten Destillerie, kostet aber deutlich mehr.
        </Callout>
        <Callout tone="info" lead="Stand 07.12.2026: alle offenen Fragen entschieden">
          Michi hat alle 13 Fragen beantwortet (Übersicht ganz unten unter „Entscheidungen“). Eingearbeitet sind: beide Wohnwagen in Serie, Miete pro Tour, Juni, nur DFDS plus Eurotunnel, fest 14 Tage, Eintritte nur im Budget, eigene Single-Track-Szene, Dounreay als Legende, zuerst nur lokale Bestenliste, Verbrauch kalibriert auf Michis Model Y, Speyside ausgebaut und Dalmore mit Punktebonus. Vorher schon: Tendenza 550 SG (1.441 kg) statt Diamant 560 SG (1.616 kg). Nachtrag 07.12.2026: Kein freies Tempo mehr, sondern zwei Fahrmodi je Etappe. „Schnellstmöglich“ fährt bewusst leicht über dem Gespann-Limit, mit kleiner Blitzer-Chance. Nachtrag 07.12.2026: Die Fähre hat ein echtes Verpass-Risiko (eine Abfahrt am Tag), der Tunnel kaum eines. Rangieren mit dem Gespann, vor allem rückwärts, wird zur Kernmechanik der Top-down-Fahrszenen. MG4 Standard mit Kip und Model 3 mit Eriba sind als Grenzfälle erlaubt, aber nur mit leerem Wohnwagen. Das Model Y Standard Range kommt nicht als zehntes Auto dazu.
        </Callout>
        <BulletList items={[
          "Start und Ziel ist Aachen. Der alte Level-4-Entwurf ab Amsterdam (`level_4_scotland_highlands`, `playable: false`) wird ersetzt.",
          "Feste Tour: Edinburgh → Inverness → North Coast 500 im Uhrzeigersinn → Skye → Fort William → Glasgow. Im Uhrzeigersinn liegt Dounreay hinter Thurso, Skye folgt direkt auf die Westküste.",
          "An- und Abreise wählst du getrennt: Eurotunnel durch England oder die DFDS-Nachtfähre IJmuiden–Newcastle. P&O Rotterdam–Hull ist geprüft und bewusst nicht dabei (siehe Fährvergleich).",
          "Tempo wählst du nicht frei: Pro Etappe schaltest du zwischen „Hinter Lkw bleiben“ bzw. „Gemütlich“ und „Schnellstmöglich“ um. Auf Single-Track gibt es keine Modi.",
          "Fähre gegen Tunnel ist auch eine Risikoentscheidung: Verpasst du den DFDS-Check-in (16:45 in IJmuiden), ist die Fähre für heute weg, die nächste fährt 24 Stunden später. Beim Tunnel nimmst du einfach einen späteren Zug. Der Planer zeigt Puffer und Verpass-Risiko vor der Abfahrt an.",
          "Rangieren ist Kern: In den Top-down-Fahrszenen hängt der Wohnwagen mit echter Knick-Physik am Auto. Rückwärts lenkt er gegenläufig und kann querschlagen. Fährdeck, LeShuttle-Wagen, Stellplätze, Ausweichbuchten, Destillerie-Parkplätze und Ladesäulen sind Rangierstellen. Sauberes Rangieren senkt den Stress und bringt Lob von der Frau, Kratzer kosten Stress und etwas Geld.",
          "Reisezeit ist Juni. Der Urlaub dauert fest 14 Tage, Abfahrt ist an einem Samstag. Der Wohnwagen wird pro Tour gemietet. Jeder Tag in Schottland endet mit höchstens einer Destillerie. Danach wird nicht mehr gefahren, ihr schlaft im Wohnwagen.",
          "Die Zahl der besuchten Destillerien zählt 30 % im Highscore. Die übrigen 70 % verteilen sich auf die bestehenden Kategorien.",
          "Das Gratis-Schnellladen in Dounreay wird im Spiel als Legende erzählt (vergessene Ladesäule aus den 60ern). In Wirklichkeit gibt es dort keinen öffentlichen Lader, im Plan ist es als fiktiv markiert.",
          "Reihenfolge: Daten und Simulation, Planer, Mehrtagesfahrt, Rangieren mit Gespann, Single-Track-Szene, Grafik, dann Wertung mit lokaler Bestenliste im Testbetrieb. Ganz zuletzt und nur mit deinem ausdrücklichen Go: die Online-Bestenliste, weil sie den Worker automatisch deployt (nicht vergessen)."
        ]} />
      </Section>

      <Section heading="Ablauf des Levels">
        <Steps steps={[
          { title: "Gespann wählen", detail: "Das Auto kommt aus dem Autohaus. Dazu mietest du für diese Tour einen der drei Wohnwagen (Miete pro Tag, zählt in die Kosten). Gespanne, die nicht passen, sind gesperrt und erklärt (siehe Kombi-Matrix)." },
          { title: "Packen", detail: "Packliste mit Gewichten. Ein Balken zeigt die freie Zuladung. Was nicht mitkommt, kostet Komfort." },
          { title: "Anreise wählen", detail: "Tunnel oder Fähre, mit Kosten, Zeit, Ladestopps, Hunderegeln und Verpass-Risiko im Vergleich. Bei der Fähre legst du die Abfahrtszeit in Aachen fest und siehst den Puffer bis zum Check-in-Schluss." },
          { title: "Tourtage planen", detail: "Pro Tag eine Karte mit Etappe, Single-Track-Kilometern, Fahrmodus je Etappe (vorbelegt: Hinter Lkw bzw. Gemütlich), Ladern, Destillerie (letzte Tour) und Stellplatz (mit oder ohne Strom)." },
          { title: "Abreise wählen", detail: "Unabhängig von der Anreise. Spätestens am Abend von Tag 14 seid ihr wieder in Aachen." },
          { title: "Fahren, Tag für Tag", detail: "Autobahn und Fernstraßen auf der bestehenden Szene, einspurige Straßen in einer eigenen Single-Track-Szene mit Highland-Kulisse. Den Fahrmodus kannst du unterwegs jederzeit umschalten, er gilt ab dem nächsten Abschnitt. Eine Besichtigung beendet den Tag, über Nacht wird am Stellplatz geladen." },
          { title: "Ergebnis", detail: "Whisky-Pass mit Stempeln, Teilwertungen und Preisgeld. Eintrag in die lokale Bestenliste auf dem Gerät. Die Online-Bestenliste kommt erst ganz am Ende nach deinem Go." }
        ]} />
        <Section heading="Ein Tourtag">
          <Steps steps={[
            { title: "Morgen", detail: "Frühstück und eine lange Runde mit dem Hund. Abfahrt frei wählbar, Vorschlag 09:00. Die Akkuladung vom Stellplatz steht fest." },
            { title: "Fahrt", detail: "Etappe mit Ladestopps. Der Hund braucht etwa alle 3 Fahrstunden eine Pause. Events wie Kühe, Ausweichbuchten und Wetter." },
            { title: "Destillerie", detail: "Nur wer vor der letzten Tour ankommt, wird eingelassen. Die Vorstellungskarte erscheint, du bekommst einen Stempel. Danach ist der Tag vorbei." },
            { title: "Abend", detail: "Einfahrt auf den Platz und Einparken des Wohnwagens auf der Parzelle, meist rückwärts. Stellplatz mit oder ohne Strom. Mücken (im Juni die erste Generation), die Laune der Frau und die Erholung über Nacht hängen von Wohnwagen und Zuladung ab." }
          ]} />
        </Section>
      </Section>

      <Section heading="Referenz-Reiseplan (14 Tage)" caption="Kilometer sind gerundete Straßenwerte. Die genauen Spielwerte kommen aus den neuen Kanten in `europeMap.ts`. Der Plan zeigt eine gute Route mit Fähre hin und Tunnel zurück.">
        <Table
          columns={["Tag", "Etappe", "km", "Destillerie-Optionen", "Hinweis"]}
          rows={[
            ["1 Sa", "Aachen → IJmuiden, Fähre 17:30", "270", "—", "Der Hund in der Hundekabine"],
            ["2 So", "Newcastle → Edinburgh", "190", "Glenkinchie", "Ab hier Linksverkehr"],
            ["3 Mo", "Edinburgh → A9 Richtung Norden", "160–250", "Dalwhinnie oder Tomatin", "Oder abbiegen nach Speyside (Aviemore → Dufftown)"],
            ["4 Di", "Raum Inverness / Black Isle oder Speyside", "40–140", "Glen Ord oder Speyside: Glenfiddich, Glenlivet, Cardhu, Strathisla, Glen Grant", "Speyside kostet einen Tag, bringt aber die größte Auswahl"],
            ["5 Mi", "Inverness → Tain", "60", "Glenmorangie, Balblair, Dalmore", "Dalmore nur privat, £250 p. P., dafür Punktebonus"],
            ["6 Do", "Tain → Wick", "130", "Old Pulteney", "Sonntags Ruhetag"],
            ["7 Fr", "Wick → John o' Groats → Thurso → Dounreay", "70", "Wolfburn, 8 Doors", "Gratis-Laden an der Legenden-Säule in Dounreay (fiktiv)"],
            ["8 Sa", "Thurso → Tongue → Durness → Ullapool", "220", "keine", "Langer Single-Track, Whisky-Wüste"],
            ["9 So", "Ullapool → Torridon → Kyle → Skye", "230", "Torabhaig", "Bealach na Bà: nicht für Wohnwagen empfohlen"],
            ["10 Mo", "Skye", "60", "Talisker", "Skye Bridge mautfrei"],
            ["11 Di", "Skye → Fort William", "190", "Ben Nevis", "Glenfinnan-Abstecher mit dem Jacobite"],
            ["12 Mi", "Fort William → Glencoe → Loch Lomond", "170", "Glengoyne, Auchentoshan", "Letzte Destillerie"],
            ["13 Do", "Glasgow → England", "400–450", "—", "Tunnel-Rückweg Tag 1"],
            ["14 Fr", "England → Folkestone → Calais → Aachen", "650", "—", "Ankunft am Abend"]
          ]}
        />
        <Text>Mit dieser Route sind 10 Destillerien erreichbar. Wer den Tag-8-Abschnitt in einem Stück bis Skye fährt, holt eine elfte. Tag 8 ist so lang, dass es die Frau viel Laune kostet. Sonntags haben Old Pulteney und Wolfburn geschlossen, also lohnt es sich, auf den Wochentag zu achten. Wer zwei Tage in Speyside bleibt, verliert dafür einen Tag an der Küste.</Text>
        <Callout tone="info" lead="Gute Speyside-Auswahl">
          Speyside ist das dichteste Whisky-Gebiet der Welt, mit über 50 Destillerien. Im Spiel stehen fünf zur Wahl, alle mit Besucherzentrum und alle höchstens eine halbe Stunde voneinander entfernt: Glenfiddich (Dufftown), The Glenlivet (Ballindalloch), Cardhu (Knockando), Strathisla (Keith) und Glen Grant (Rothes). Pro Tag zählt weiter nur eine Destillerie, die Auswahl macht die Planung aber flexibel.
        </Callout>
      </Section>

      <Section heading="Reisezeit Juni" caption="Michi hat Juni festgelegt. Diese Fakten gehen als feste Spielwerte in die Tourdaten.">
        <Table
          columns={["Thema", "Juni in echt", "Im Spiel"]}
          rows={[
            ["Tageslicht", "Inverness am 21.6.: Aufgang 04:17, Untergang 22:19, rund 18 Stunden hell", "Keine Nachtfahrten nötig. Abends gibt es goldenes Licht in der Szene. Die Regel „nach der Destillerie nicht mehr fahren“ bleibt."],
            ["Midges", "Aktiv etwa Mai bis September. Im Juni fliegt die erste Generation, am schlimmsten ist es im Juli und August. Bei Wind über etwa 11 km/h fliegen sie nicht.", "Mücken sind ein Kern-Event, aber in mittlerer Stärke. Windstille Abende an Lochs kosten Laune, Smidge oder Netz helfen."],
            ["Destillerien", "Sommer-Öffnungszeiten, viele täglich offen (zum Beispiel Strathisla April bis Oktober täglich 10–17 Uhr). Wolfburn öffnet samstags nur April bis September.", "Letzte Tour einheitlich 16:00 Uhr. Old Pulteney und Wolfburn sonntags zu. 8 Doors ist saisonal offen, im Juni also offen."],
            ["Fähre und Tunnel", "Hauptsaison: Preise am oberen Ende der Spannen, Kabinen früh knapp", "Preise am oberen Ende der Spannen. Kurzfristige Buchung kostet einen Aufschlag."],
            ["Jacobite", "Ab 1. Juni täglich, über das Glenfinnan-Viadukt etwa 10:45 und 15:10 Uhr", "Foto-Bonus, wenn du zur richtigen Zeit dort bist"],
            ["Stellplätze", "Hauptsaison, Plätze mit Strom früh ausgebucht", "Plätze mit Strom kosten mehr und sind manchmal voll. Freistehen spart Geld, aber du lädst über Nacht nicht."]
          ]}
        />
      </Section>

      <Section heading="Anreise und Abreise" caption="Preise sind Spannen für eine Strecke im Juni (Hauptsaison) und werden im Spiel als Spannen verwendet, nicht als aktuelle Tarife.">
        <Table
          columns={["", "Eurotunnel (LeShuttle)", "Fähre DFDS IJmuiden–Newcastle"]}
          rows={[
            ["Fahrt-km je Richtung", "ca. 1.080 (Aachen–Calais 330, Folkestone–Edinburgh 750)", "ca. 460 (Aachen–IJmuiden 270, Newcastle–Edinburgh 190)"],
            ["Überfahrt", "35 Min., täglich viele Abfahrten", "täglich 17:30 → ca. 09:15, rund 16¾ h über Nacht"],
            ["Reisetage bis Edinburgh", "2 Fahrtage, Ankunft Tag 2 spät", "Ankunft Tag 2 gegen Mittag"],
            ["Ladestopps mit Wohnwagen", "5–6, oft ist Abkuppeln nötig", "2"],
            ["Preis Gespann", "ca. £206–308 Standard (Auto plus Caravan-Zuschlag)", "Auto ab 157 €, Caravan ab 209 € (bis 5 m) bzw. 327 € (bis 8 m), dazu Kabine und 35 € für den Hund, im Juni zusammen eher 800–1.000 €"],
            ["Hund", "bleibt im Auto, Check bei der Pet Reception", "Hundekabine oder Zwinger, nicht im Auto"],
            ["Gas", "Flaschen bis 47 kg, unter 80 % voll, anmelden, Geräte aus", "Gasflaschen zu, nach Vorgaben der Reederei"],
            ["Stress", "M25/M1, Linksverkehr ab Folkestone, lange Tage", "Schlaf an Bord, Seegang möglich"],
            ["Zu spät am Terminal", { text: "nächster Zug, meist kurze Wartezeit", tone: "success" }, { text: "Fähre weg, nächste in 24 h, neues Ticket", tone: "danger" }],
            ["Rangieren", "Kiosk, Spuren, gerade durch die einstöckigen Wagen, kein Rückwärtsfahren", "Check-in, Spuren, Auffahrt aufs Deck mit Einweisern, eng auffahren"]
          ]}
        />
        <BulletList items={[
          "Hunderegeln (echt): Für die Einreise nach Großbritannien braucht der Hund den EU-Heimtierausweis, den Chip, eine gültige Tollwutimpfung und eine Bandwurmbehandlung 24–120 Stunden vor der Ankunft. Im Spiel steht das als Punkt in der Checkliste vor der Abreise. Ist der Zeitpunkt falsch, musst du in Calais zum Tierarzt (das kostet Zeit und Geld). Mit der Fähre zählt die Ankunftszeit in Newcastle.",
          "Für die Frau und dich wird eine UK-ETA pro Person fällig. Die Quelle nennt £20.",
          "Ab Folkestone bzw. Newcastle gilt Linksverkehr, die Stadtszenen können das schon (`drivesOnLeft`).",
          "Tempo: Es gibt kein freies Tempo, sondern zwei Fahrmodi je Etappe (siehe Fahrmodi). Grundlage sind die echten Gespann-Limits: UK 60 mph (96 km/h) auf Autobahn und Schnellstraße, 50 mph (80 km/h) auf Landstraßen. NL 90 km/h. BE und FR 120 bzw. 130 km/h, wenn das Gespann höchstens 3,5 t zulässige Gesamtmasse hat, sonst 90 km/h. DE 100 km/h mit Tempo-100-Zulassung. Auf Autobahnen mit drei oder mehr Spuren ist in UK die rechte Spur für Gespanne tabu.",
          "Rosyth–Zeebrugge ist geprüft und bleibt draußen: Die Passagierfähre endete am 15.12.2010, die reine Frachtfähre 2018."
        ]} />
        <Section heading="Fährvergleich: DFDS oder P&O?">
          <Table
            columns={["Für den Spieler", "DFDS IJmuiden–Newcastle", "P&O Rotterdam–Hull"]}
            rows={[
              ["Aachen bis Hafen", "ca. 270 km", "ca. 250 km (Europoort)"],
              ["Überfahrt", "17:30 → ca. 09:15", "abends → morgens, ca. 12 h"],
              ["Hafen bis Edinburgh", { text: "ca. 190 km", tone: "success" }, { text: "ca. 420 km", tone: "danger" }],
              ["Ladestopps mit Gespann in GB", "1–2", "3"],
              ["Ankunft Edinburgh", "gegen Mittag", "später Nachmittag"],
              ["Glenkinchie an Tag 2", { text: "gut zu schaffen", tone: "success" }, { text: "kaum zu schaffen", tone: "warning" }],
              ["Preis und Hund", "ähnlich, Hundekabine oder Zwinger", "ähnlich, Hundekabine oder Zwinger"]
            ]}
          />
          <Callout tone="success" lead="Entscheidung: nur DFDS plus Eurotunnel">
            Für Schottland ist Hull in keinem Punkt besser als Newcastle. Die Fähre ist ähnlich teuer, aber danach fährst du mit dem Gespann über 200 km mehr durch England. Damit gäbe es keine klare Wahl, sondern nur eine schlechtere Fähre. Der Spieler entscheidet also wie gewünscht klar zwischen schnell und teuer (DFDS) und lang und günstiger (Eurotunnel). Die Hull-Kante bleibt in den Daten vorbereitet, falls Level 6 sie braucht.
          </Callout>
        </Section>
      </Section>

      <Section heading="Überfahrt-Risiko: Fähre gegen Tunnel" caption="Regeln geprüft am 07.12.2026 bei DFDS und LeShuttle (AGB gültig seit 16.03.2026). Folgekosten und Wahrscheinlichkeiten sind Spielwerte.">
        <Text>Wie in Level 7 mit der Fähre in Hirtshals gilt: Die Fähre ist ein fester Termin. Wer sie einplant, gewinnt Zeit, aber eine Verspätung wird teuer und stressig. Der Tunnel fährt mehrmals pro Stunde und verzeiht fast alles.</Text>
        <Table
          columns={["Echte Regel", "DFDS IJmuiden–Newcastle", "LeShuttle Folkestone–Calais"]}
          rows={[
            ["Abfahrten", "1 pro Tag und Richtung: IJmuiden 17:30, North Shields 17:00 (Ortszeit)", "mehrere pro Stunde, 35 Min. Fahrt"],
            ["Check-in-Schluss", "45 Min. vorher: 16:45 in IJmuiden, 16:15 in North Shields", "mindestens 60 Min. vor der gebuchten Abfahrt, höchstens 4 h vorher. Empfohlen: 1–2 h vorher da sein"],
            ["Zu spät, aber knapp", { text: "nicht mehr an Bord", tone: "danger" }, { text: "Standard-Ticket: weniger als 60 Min. vorher bis 60 Min. nach der Abfahrt wird kostenlos auf den nächsten freien Zug umgebucht", tone: "success" }],
            ["Deutlich zu spät", { text: "Ticket verfällt ohne Erstattung, nächste Abfahrt am nächsten Tag, je nach Platz", tone: "danger" }, { text: "ab 60 Min. nach der Abfahrt verfällt das Ticket, neues Ticket nötig", tone: "warning" }],
            ["Zu früh", "Terminal IJmuiden ab 09:00 offen, Warten kostet nur Zeit", "mehr als 60 Min. vorher: früherer Zug gegen Änderungsgebühr und Aufpreis möglich"]
          ]}
        />
        <Table
          columns={["Folge im Spiel", "Fähre verpasst", "Tunnel: Flex-Fenster", "Tunnel: Ticket verfallen"]}
          rows={[
            ["Wann", "Ankunft nach 16:45 (hin) bzw. 16:15 (zurück)", "bis 60 Min. nach der gebuchten Abfahrt", "60 Min. oder mehr nach der gebuchten Abfahrt"],
            ["Geld", { text: "neues Ticket für Gespann, Kabine und Hund ca. 900–1.200 €, dazu Nacht am Platz ca. 45 €", tone: "danger" }, { text: "0 €", tone: "success" }, { text: "neues Ticket am selben Tag ca. £250–400", tone: "warning" }],
            ["Zeit", { text: "24 h, ein Tourtag fällt weg (meist eine Destillerie)", tone: "danger" }, { text: "30–90 Min. warten (im Juni sind die einstöckigen Wagen voll)", tone: "success" }, { text: "45–120 Min. warten", tone: "warning" }],
            ["Stress", { text: "+25, die Frau ist sauer, der Hund unruhig", tone: "danger" }, { text: "+3", tone: "success" }, { text: "+10", tone: "warning" }],
            ["Ausweg", "Warten bis morgen oder umschwenken: rund 350 km nach Calais und ein Tunnel-Ticket kaufen (neues Ticket, mehr Ladestopps, Ankunft in Edinburgh frühestens an Tag 3)", "—", "—"]
          ]}
        />
        <Section heading="Verpass-Risiko nach Puffer">
          <Text>Puffer ist die Zeit zwischen geplanter Ankunft am Terminal und Check-in-Schluss. Die Verspätung unterwegs kommt aus vier Ereignissen pro Anreisetag: Stau (35 %, 15–60 Min.), Ladestopp dauert länger oder Abkuppeln nötig (30 %, 10–40 Min.), zusätzliche Pause für den Hund oder die Frau (40 %, 5–15 Min.), Unfall oder Sperrung (5 %, 60–150 Min.). Im Mittel sind das rund 30 Minuten. Mit festem Seed simuliert (200.000 Läufe):</Text>
          <Table
            columns={["Puffer", "Fähre: Risiko verpasst", "Tunnel: Flex-Fenster nötig", "Tunnel: Ticket verfällt", "Anzeige im Planer"]}
            rows={[
              ["30 Min.", "41 %", "41 %", "unter 1 %", { text: "rot", tone: "danger" }],
              ["60 Min.", "14 %", "14 %", "unter 1 %", { text: "rot", tone: "danger" }],
              ["90 Min.", "5 %", "5 %", "0 %", { text: "gelb", tone: "warning" }],
              ["120 Min.", "3 %", "3 %", "0 %", { text: "grün", tone: "success" }],
              ["180 Min.", "0,4 %", "0,4 %", "0 %", { text: "grün", tone: "success" }]
            ]}
          />
          <Text>Erwartete Kosten bei 60 Minuten Puffer: Fähre 14 % × rund 1.100 € ≈ 150 € plus ein verlorener Tourtag mit 14 % Wahrscheinlichkeit. Tunnel: 14 % × 3 Stress, fast nie Geld. Das ist der Kern der Abwägung: Die Fähre spart einen halben bis ganzen Tag, verlangt aber eine frühe Abfahrt.</Text>
          <BulletList items={[
            "Hinweg DFDS: Aachen–IJmuiden 270 km, mit Gespann rund 3:10 Fahrt plus ein Ladestopp, zusammen etwa 3:45. Vorschlag im Planer: Abfahrt 11:00, Ankunft 14:45, 2 h Puffer (grün).",
            "Rückweg DFDS: Raum Glasgow–North Shields rund 250 km, etwa 3:30 mit Ladestopp. Vorschlag: Abfahrt 10:45 UK-Zeit für 2 h Puffer bis 16:15. Ankunft in IJmuiden am nächsten Morgen 09:45, dann 270 km nach Aachen.",
            "Früh losfahren kostet auch etwas: Abfahrt vor 09:00 gibt +2 Stress je Stunde (Spielwert). So gibt es keine kostenlose Sicherheit.",
            "Tunnel: Der Puffer zählt bis 60 Min. vor der gebuchten Abfahrt. Selbst mit 0 Puffer bleibt das Flex-Fenster von zwei Stunden (60 Min. vor bis 60 Min. nach der Abfahrt).",
            "Wetter: Im Juni fällt eine Nordsee-Überfahrt selten aus. Spielwert: 2 % Chance auf 1–3 h spätere Ankunft in Newcastle, ohne Kosten."
          ]} />
        </Section>
        <Section heading="So sieht der Spieler das Risiko">
          <Rows rows={[
            { title: "Planer, Karte Fähre", detail: "„Check-in schließt 16:45 · Ankunft geplant 14:45 · Puffer 2:00 · Risiko ca. 3 %“, mit Ampel. Darunter die Folge in einem Satz: „Verpasst: Fähre weg, nächste in 24 h, ca. 1.100 € und ein Tourtag.“ Ein Schieber für die Abfahrtszeit in Aachen ändert Puffer und Ampel sofort." },
            { title: "Planer, Karte Tunnel", detail: "„Check-in bis 60 Min. vor Abfahrt · Flex-Fenster bis 60 Min. danach · Risiko klein“. Folge: „Zu spät: nächster Zug, 30–90 Min. warten, +3 Stress.“" },
            { title: "Unterwegs", detail: "Im Fahrbild läuft ein Countdown bis zum Check-in-Schluss mit derselben Ampel. Kommt ein Stau, springt sie um. Schnellstmöglich holt ein paar Minuten, kostet aber Strom und hat die Blitzer-Chance." },
            { title: "Am Terminal", detail: "Zu spät an der Fähre: Ereigniskarte mit den beiden Auswegen (warten oder nach Calais umschwenken). Zu spät am Tunnel: kurze Karte „Nächster Zug in 45 Min.“ und weiter." }
          ]} />
          <Callout tone="info" lead="Verhältnis zu Level 7 (Hirtshals)">
            Im Code ist die Dänemark-Fähre bisher nur eine Frist in der Konfiguration (`ferryDeadlineMinutes: 420`, bei Abfahrt 04:30 also 11:30). Die Stadtszene `ferry_denmark` endet am Check-in. Eine Folge bei Verspätung gibt es dort noch nicht (Architecture.md: „configuration only“). Level 4 baut die Logik deshalb allgemein als `CrossingRisk` für Fähre und Shuttle. Level 7 kann sie später übernehmen, wird in diesem Umfang aber nicht verändert.
          </Callout>
        </Section>
      </Section>

      <Section heading="Die drei Wohnwagen" caption="Beide Wohnwagen in Serienausführung, ohne Auflastung. Massen laut Hersteller, Masse in fahrbereitem Zustand mit ±5 % Toleranz. Miete, Komfort und ΔCdA sind Spielwerte.">
        <Table
          columns={["", "Kip Shelter Basic", "Eriba Touring 530", "Fendt Tendenza 550 SG"]}
          rows={[
            ["Masse fahrbereit", "560 kg", "1.010 kg", "1.441 kg"],
            ["Zul. Gesamtmasse (Serie)", "750 kg", "1.300 kg", "1.700 kg"],
            ["Zuladung laut Werk", "190 kg", "290 kg", "259 kg"],
            ["Länge × Breite", "4,60 × 1,84 m", "5,99 × 2,10 m", "7,72 × 2,32 m"],
            ["Bauart", "Mini mit Hubdach, 2 Schlafplätze", "Aluhaut, rund, Hubdach", "Obere Mittelklasse, 4 Schlafplätze, Einzelbetten, Mittelwaschraum"],
            ["Miete im Juni (Spiel)", "60 € pro Tag, 840 € für 14 Tage", "90 € pro Tag, 1.260 € für 14 Tage", "125 € pro Tag, 1.750 € für 14 Tage"],
            ["Listenpreis DE (nur Info)", "18.850 €", "28.990 €", "37.140 €"],
            ["Komfort (Spiel)", "2/5", "3,5/5", "4,5/5"],
            ["ΔCdA (Spiel, kalibriert)", "0,61 m²", "0,57 m²", "1,04 m²"],
            ["Fährklasse DFDS", "bis 5 m", "bis 8 m", "bis 8 m"]
          ]}
        />
        <Text>Die Tendenza-Werte stammen von der aktuellen Fendt-Modellseite: 1.441 kg (Spanne 1.369–1.513 kg), 1.700 kg, ca. 259 kg Zuladung und 37.140 €. Im Katalog 2026 standen noch 1.444 kg, 256 kg und 35.880 €. Breite und Höhe (2,32 m bzw. 2,66 m) sind kleiner als beim Diamant mit 2,50 m Breite, Die ΔCdA-Werte sind seit dem 07.12.2026 auf Michis echten Verbrauch kalibriert (siehe Formeln). Die Mietpreise sind geschätzte Hauptsaison-Spielwerte, keine Angebote. Gemietet wird pro Tour, es gibt also keinen Besitz und keinen Wiederverkauf. Die Miete zählt in die Kostenwertung.</Text>
        <Section heading="Fendt-Kandidaten unter 1.500 kg (Katalog 2026)">
          <Table
            columns={["Modell", "Masse fahrbereit", "zGM", "Zuladung", "L × B", "Preis 2026"]}
            rows={[
              ["Tendenza 550 SG (Wahl)", "1.444 kg (heute 1.441)", "1.700 kg", "256 kg (heute 259)", "7,72 × 2,32 m", "35.880 € (heute 37.140 €)"],
              ["Tendenza 515 SG", "1.438 kg", "1.700 kg", "262 kg", "7,51 × 2,32 m", "33.990 € (heute 35.180 €)"],
              ["Tendenza 560 SG", { text: "1.517 kg", tone: "warning" }, "1.800 kg", "283 kg", "7,72 × 2,50 m", "37.520 €"],
              ["Diamant 560 SG (bisher)", { text: "1.616 kg", tone: "danger" }, "2.000 kg", "384 kg", "7,71 × 2,50 m", "48.990 €"],
              ["Diamant 560 FD (leichtester Diamant)", { text: "1.603 kg", tone: "danger" }, "2.000 kg", "397 kg", "7,71 × 2,50 m", "49.400 €"]
            ]}
          />
          <Text>Keinen Diamant gibt es unter 1.600 kg. Der leichteste ist der 560 FD mit 1.603 kg. Die 1.616 kg für den Diamant 560 SG sind jetzt direkt im Katalog 2026 bestätigt. Fendt baut 2026 vier Baureihen: Apero, Bianco, Tendenza und Diamant. Der Tendenza ist die Stufe direkt unter dem Diamant. Der 550 SG ist ihm am ähnlichsten: gleiche Länge, Einzelbetten hinten, Mittelwaschraum, Truma Combi und CaravanConnect.</Text>
        </Section>
        <Text>Ein Fakt für die Vorstellung: ERIBA steht für ERIch BAchem. Er baute 1957 mit Erwin Hymer in Bad Waldsee den ersten Troll. Die runde Aluhaut und das Hubdach sollen den Luftwiderstand senken.</Text>
      </Section>

      <Section heading="Anhängelast und erlaubte Gespanne" caption="Freie Zuladung = min(zul. Gesamtmasse, Anhängelast) − Masse fahrbereit. ✗ bedeutet, dass schon der leere Wagen zu schwer ist. Anhängelasten gebremst laut Hersteller. Seit 07.12.2026 gibt es zwei Grenzfälle, die nur mit leerem Wohnwagen erlaubt sind.">
        <Table
          columns={["Auto (Spiel-ID)", "Anhängelast", "Kip Shelter", "Eriba 530", "Tendenza 550 SG"]}
          rows={[
            ["MG4 Standard", "500 kg", { text: "0 kg, nur leer (Grenzfall, leer 60 kg drüber)", tone: "warning" }, { text: "✗", tone: "danger" }, { text: "✗", tone: "danger" }],
            ["Model S 85 (2015)", "0 kg ab Werk", { text: "✗", tone: "danger" }, { text: "✗", tone: "danger" }, { text: "✗", tone: "danger" }],
            ["ID. Polo 52 kWh", "1.200 kg", { text: "190 kg", tone: "success" }, { text: "190 kg (knapp)", tone: "warning" }, { text: "✗ 241 kg zu schwer", tone: "danger" }],
            ["Model 3 Highland RWD", "1.000 kg", { text: "190 kg", tone: "success" }, { text: "0 kg, nur leer (Grenzfall, leer 10 kg drüber)", tone: "warning" }, { text: "✗ 441 kg zu schwer", tone: "danger" }],
            ["Model Y LR Juniper", "1.600 kg", { text: "190 kg", tone: "success" }, { text: "290 kg", tone: "success" }, { text: "159 kg", tone: "success" }],
            ["XPeng G6 LR", "1.500 kg", { text: "190 kg", tone: "success" }, { text: "290 kg", tone: "success" }, { text: "59 kg (nur Notgepäck)", tone: "warning" }],
            ["Kia EV6 RWD", "1.600 kg", { text: "190 kg", tone: "success" }, { text: "290 kg", tone: "success" }, { text: "159 kg", tone: "success" }],
            ["ID.7 Tourer GTX", "1.800 kg", { text: "190 kg", tone: "success" }, { text: "290 kg", tone: "success" }, { text: "259 kg", tone: "success" }],
            ["Taycan Turbo (2020)", "0 kg", { text: "✗", tone: "danger" }, { text: "✗", tone: "danger" }, { text: "✗", tone: "danger" }]
          ]}
        />
        <BulletList items={[
          "Die Werte im Spiel stimmen mit der Recherche überein (`vehicles.ts`). Nur beim Model S ist eine nachgerüstete TÜV-Kupplung möglich (1.850 kg). Ab Werk gab es keine, deshalb bleibt es bei 0 kg.",
          "Dein echtes Gespann aus Model Y und Eriba hat 290 kg freie Zuladung. Mit dem Tendenza bleiben dem Model Y 159 kg, das sind 31 kg weniger als das Wunschgewicht. Er ist damit spürbar, aber nicht stark eingeschränkt.",
          "Den Tendenza dürfen vier Autos ziehen: Model Y und EV6 mit je 159 kg, der ID.7 mit 259 kg und der XPeng G6 mit 59 kg. Beim ID.7 begrenzt die zulässige Gesamtmasse des Wagens (1.700 kg in Serie), nicht die Anhängelast. Eine Auflastung gibt es nicht. Beim XPeng passt nur Notgepäck, der Packkomfort fällt auf das Minimum. Das ist legal und zeigt den Zielkonflikt deutlich.",
          "Stützlast: ID. Polo und ID.7 erlauben je 75 kg, Model Y und Model 3 je 100 kg, der MG4 nur 50 kg, Eriba bis 100 kg. Im Spiel nur als Hinweis, nicht als eigene Mechanik.",
          "Führerschein: Gespanne über 3,5 t zulässige Gesamtmasse brauchen BE (oder die alte Klasse 3). Das Spiel setzt das voraus und erwähnt es nur in der Info.",
          "Erklärung in der UI: Eine gesperrte Karte zeigt zwei Balken (Anhängelast und Leermasse) mit dem fehlenden Rest, zum Beispiel „Dein Model 3 darf 1.000 kg ziehen. Der Tendenza wiegt leer schon 1.441 kg.“ Ein Klick auf „Welches Auto passt?“ springt ins Autohaus und filtert nach Anhängelast.",
          "Grenzfall-Karte: MG4 + Kip und Model 3 + Eriba sind wählbar, tragen aber ein gelbes Schild „Nur leer: alles ins Auto“. In der Packliste ist der Balken des Wohnwagens bei 0 kg gesperrt. Ziehst du trotzdem etwas hinein, wird er rot: „Überladen: 10 % über der Anhängelast. Bei Kontrollen drohen Bußgeld und Weiterfahrtverbot.“ Abfahren geht, aber nur nach einer Bestätigung."
        ]} />
        <Section heading="Grenzfälle: nur leer, alles ins Auto (07.12.2026)">
          <Table
            columns={["", "MG4 Standard + Kip Shelter", "Model 3 Highland + Eriba 530"]}
            rows={[
              ["Anhängelast / Masse fahrbereit", "500 kg / 560 kg: 60 kg (12 %) drüber", "1.000 kg / 1.010 kg: 10 kg (1 %) drüber"],
              ["In echt", { text: "auch leer zu schwer, selbst mit −5 % Werkstoleranz (532 kg)", tone: "danger" }, { text: "Grenzfall: mit ±5 % Toleranz (960–1.061 kg) kann ein einzelner Wagen darunter oder darüber liegen, das zeigt nur die Waage", tone: "warning" }],
              ["Im Spiel (Spielregel)", "erlaubt, Leermasse zählt als genau an der Grenze, Zuladung im Wohnwagen 0 kg", "erlaubt, Leermasse zählt als genau an der Grenze, Zuladung im Wohnwagen 0 kg"],
              ["Gepäck", "alles ins Auto: Kofferraum 363 l, Auto-Zuladung 448 kg (zGM 2.083 kg) für die Frau, den Hund, die Stützlast und das Gepäck. Im Spiel höchstens 80 kg Gepäck, weil der Platz fehlt.", "alles ins Auto: Kofferraum und Frunk. Im Spiel höchstens 100 kg Gepäck."],
              ["Packkomfort", { text: "fest 0,4 (Minimum)", tone: "danger" }, { text: "fest 0,4 (Minimum)", tone: "danger" }],
              ["Packstress", "+1 Stress jeden Morgen (Umräumen im vollen Auto, der Hund hat wenig Platz)", "+1 Stress jeden Morgen"],
              ["Gespannmasse (zGM)", "2.833 kg: BE/FR Schnellstmöglich 115 km/h", "3.489 kg, 11 kg unter 3,5 t: BE/FR ebenfalls 115 km/h"],
              ["Hinter Lkw 88 / Schnell UK 100", "20,7 kWh · 172 km / 28,1 kWh · 126 km", "19,9 kWh · 211 km / 26,7 kWh · 158 km"]
            ]}
          />
          <Text>Ehrlich gesagt: Das MG4-Gespann wäre in Wirklichkeit auch leer nicht zulässig. Beim Model 3 mit Eriba entscheidet die Waage. Im Spiel sind beide als Grenzfall geduldet. Das ist Spielstil und im Plan sowie in den Daten markiert (`emptyOnly: true`, `realOverweightEmptyKg: 60` bzw. `10`). Der MG4 lädt höchstens mit 88 kW und schafft hinter Lkw nur 172 km. Auf der Nordküste ist das eine echte Herausforderung.</Text>
          <Section heading="Wenn doch etwas im Wohnwagen liegt">
            <Equation>{"Überladung_Spiel = Gepäck_im_Wohnwagen / Anhängelast"}</Equation>
            <Text>Die Leermasse zählt im Spiel als 0 % (Spielregel). Beim MG4 sind 25 kg also 5 %, 50 kg 10 % und 100 kg 20 %. Beim Model 3 sind 50 kg 5 % und 200 kg 20 %. Die Bußgelder sind die echten Regelsätze:</Text>
            <Table
              columns={["Überladung", "DE (BKatV Nr. 198.2, Pkw bis 7,5 t)", "UK (Fixed Penalty Order, DVSA)"]}
              rows={[
                ["bis 5 %", "0 €", "£0 (5 % Kulanz)"],
                ["mehr als 5 bis 10 %", "10 €", "£100"],
                ["mehr als 10 bis 15 %", "30 €", "£200"],
                ["mehr als 15 bis 20 %", "35 €", "£300"],
                ["mehr als 20 %", "95 € und 1 Punkt", "£300"],
                ["mehr als 25 %", "140 € und 1 Punkt", "£300"],
                ["ab 30 %", "235 € und 1 Punkt", "Gericht statt Bußgeld"]
              ]}
            />
            <BulletList items={[
              "Die schwere Strafe ist das Weiterfahrtverbot: In UK stoppt der DVSA-Prüfer ein überladenes Fahrzeug, bis es abgeladen ist. In DE untersagt die Polizei die Weiterfahrt üblicherweise ebenso. Im Spiel heißt das: umladen, so viel ins Auto passt, und den Rest zurücklassen (Teile der Packliste weg) oder für 120 € nach Hause schicken. Dazu 90 Minuten und +15 Stress, die Frau ist sauer. Das Bußgeld zählt in Budget und Kostenwertung.",
              "Ehrlich zu den Beträgen: Die echten Bußgelder sind eher klein, in DE 10–235 €. Laut DVSA-Sanktionspolitik bekommen private Fahrer in UK oft gar kein Bußgeld, sondern nur das Verbot und ein Merkblatt. Das Spiel verhängt das Bußgeld trotzdem (Spielstil). Die echte Leermasse über der Grenze ignoriert die Kontrolle im Spiel.",
              "Kontrollchancen (Spielwerte, nur bei Überladung): DE-Gespannkontrolle ab Aachen 3 % am Abreisetag, Polizei oder DVSA in UK 2 % pro Fahrtag. Mit Fähre kommt die Hafenwaage North Shields dazu, 10 % (Spiel-Zuspitzung: Dass DFDS Pkw-Gespanne wiegt, ist nicht belegt). Über 14 Tage ergibt das rund 31 % mit Fähre und 24 % mit Tunnel.",
              "Ohne Überladung ist eine Kontrolle nur eine kurze Karte „Alles in Ordnung“."
            ]} />
          </Section>
        </Section>
      </Section>

      <Section heading="Fahrmodi statt freiem Tempo" caption="Änderung vom 07.12.2026 auf Michis Wunsch (weniger Komplexität). Blitzer-Chancen sind Spielwerte pro Etappe im Modus Schnellstmöglich, Bußgelder sind echte Regelsätze.">
        <Callout tone="info" lead="So funktioniert es">
          Pro Etappe gibt es genau zwei Modi, umschaltbar im Planer und unterwegs. „Hinter Lkw bleiben“ bzw. „Gemütlich“ ist entspannt und sparsam. „Schnellstmöglich“ fährt bewusst leicht über dem Gespann-Limit: in DE 107 km/h (100 plus 7), in UK 100 km/h auf Autobahnen, sonst 5 km/h über dem Limit. Mit Wohnwagen gilt überall eine Obergrenze von 115 km/h, auch wo mehr erlaubt wäre. Dafür gibt es mehr Stress, mehr Verbrauch und eine kleine Blitzer-Chance.
        </Callout>
        <Table
          columns={["Autobahn", "Gespann-Limit", "Hinter Lkw", "Schnellstmöglich", "Bußgeld (echt)", "Blitzer-Chance"]}
          rows={[
            ["UK (auch Schnellstraße)", "60 mph = 96 km/h", "88 km/h", "100 km/h", "£100 Fixed Penalty", "2 %"],
            ["NL", "90 km/h", "88 km/h", "95 km/h", "34 € + 9 € Gebühr (5 km/h nach Korrektur)", "3 %"],
            ["BE, Gespann über 3,5 t", "90 km/h", "88 km/h", "95 km/h", "58 € + 10,67 € (bis 10 km/h)", "3 %"],
            ["FR, Gespann über 3,5 t", "90 km/h", "88 km/h", "95 km/h", "68 € (45 € bei schneller Zahlung)", "2 %"],
            ["BE und FR, Gespann bis 3,5 t", "120 bzw. 130 km/h", "88 km/h", { text: "115 km/h, legal (Obergrenze)", tone: "success" }, "keins", "0 %"],
            ["DE (nur wenige km ab Aachen)", "100 km/h mit Tempo-100-Zulassung", "88 km/h", "107 km/h", "30 € (Gespann, bis 10 km/h)", "2 %"]
          ]}
        />
        <Table
          columns={["Landstraße UK", "Gespann-Limit", "Gemütlich", "Schnellstmöglich", "Bußgeld (echt)", "Blitzer-Chance"]}
          rows={[
            ["Einspurige Fahrbahn je Richtung (z. B. A82 Loch Lomond, A87, A835)", "50 mph = 80 km/h", "64 km/h, hinter Lkw (Lkw-Limit 40 mph in Schottland)", "85 km/h", "£100 Fixed Penalty", "2 %"],
            ["A9 Perth–Inverness, einspurige Abschnitte", "50 mph = 80 km/h", "80 km/h, hinter Lkw (Lkw dort 50 mph)", "85 km/h", "£100 Fixed Penalty", "4 %, Abschnittskontrolle"],
            ["Single-Track", "50 mph", { text: "keine Modi", tone: "warning" }, "—", "—", "—"]
          ]}
        />
        <BulletList items={[
          "Hinter Lkw passt zu den echten Lkw: In UK dürfen Lkw über 7,5 t auf Autobahnen 60 mph fahren, ihr Begrenzer ist aber auf 90 km/h eingestellt (56 mph). Auf dem Kontinent gilt derselbe Begrenzer.",
          "Gespannmasse zählt in BE und FR: Maßgeblich ist die zulässige Gesamtmasse von Auto plus Wohnwagen. Model Y LR (2.517 kg) mit Kip (750 kg) liegt bei 3.267 kg und darf 120 bzw. 130 fahren. Mit Eriba (3.817 kg) oder Tendenza (4.217 kg) gelten 90 km/h. Der ID.7 (2.800 kg) liegt schon mit dem Kip knapp darüber (3.550 kg). Die Grenzfälle liegen darunter: MG4 + Kip 2.833 kg, Model 3 + Eriba 3.489 kg.",
          "Entschieden am 07.12.2026: Mit Wohnwagen nie schneller als 115 km/h, auch wo mehr erlaubt ist. Leichte Gespanne bis 3,5 t fahren in BE und FR deshalb 115 km/h. Das liegt unter dem Limit von 120 bzw. 130, also gibt es dort kein Bußgeld und keine Blitzer-Chance.",
          "Ehrlich zur Blitzer-Chance: Bei +5 km/h liegt die Reisegeschwindigkeit oft noch in der Messtoleranz (NL zieht 3 km/h ab, DE 3 km/h bzw. 3 %, die britische Polizei-Richtlinie greift meist erst ab 10 % plus 2 mph). Geblitzt wird im Spiel deshalb beim Überholen, wenn du kurz deutlicher zu schnell bist. Darum ist die Chance klein.",
          "Ein Blitzer kostet das Bußgeld (Budget und Kostenwertung) und einmalig +6 Stress, dazu ein Kommentar der Frau. Punkte in Flensburg, in UK oder in FR spielen im Spiel keine Rolle.",
          "Single-Track hat keine Modi: Das Tempo geben Kurven, Kuppen und Gegenverkehr vor, im Schnitt etwa 45 km/h."
        ]} />
        <Callout tone="info" lead="Entschieden: Gemütlich bleibt bei 64 km/h">
          Auf schottischen Landstraßen fährt „Gemütlich“ 64 km/h, das sind genau 40 mph, nicht 70 km/h. Beschrieben wird es als „hinter Lkw, Traktor oder Wohnmobil“. So ist der Abstand zu Schnellstmöglich mit 85 km/h deutlich. Hinweis: Mit den HGV Speed Limit (Variation) (Scotland) Regulations 2026, beschlossen am 2.12.2026, dürfen Lkw über 7,5 t ab dem 1.4.2027 auf Landstraßen 50 statt 40 mph fahren. Die 64 km/h bleiben trotzdem, weil Traktoren, Wohnmobile und Highland-Verkehr ähnlich langsam sind. Auf der A9 bleibt Gemütlich bei 80 km/h.
        </Callout>
      </Section>

      <Section heading="Formeln: Zuladung, Verbrauch, Stress" caption="Alle Konstanten liegen später an einer Stelle in `src/sim/Towing.ts` und stehen in der Stellschrauben-Tabelle der Architecture.md.">
        <Equation>{"Zuladung_frei = min(zGM_Wagen, Anhängelast_Auto) − Masse_fahrbereit"}</Equation>
        <Equation>{"Packkomfort = clamp"}<Paren><Frac num="gepackt_kg" den="Wunsch_kg" />{", 0,4 … 1"}</Paren></Equation>
        <Text>Wunschgewicht laut Spiel: Kip 120 kg, Eriba 150 kg, Tendenza 190 kg (Kleidung, Essen, Hundesachen, Küche, Bettzeug, Vorzelt). Gesperrt wird ein Gespann erst unter 50 kg freier Zuladung. Ausnahme sind die zwei Grenzfälle MG4 + Kip und Model 3 + Eriba: Zuladung im Wohnwagen 0 kg, Packkomfort fest 0,4, dazu +1 Stress jeden Morgen. So bleibt der XPeng G6 mit 59 kg spielbar. Jede gekaufte Whiskyflasche bringt rund 1,4 kg auf die Zuladung.</Text>
        <Equation>{"Mehrverbrauch_kWh/100km = "}<Frac num={"ΔCdA · ½ρv² + c_r · m_Wagen · g"} den={"η · 36"} /></Equation>
        <Text>Werte: ρ = 1,225 kg/m³, c_r = 0,011, η = 0,88, v in m/s, m ist die beladene Masse. Der Grundverbrauch des Autos wächst jetzt physikalischer mit dem Tempo: 45 % sind tempounabhängig (Rollen, Nebenverbraucher), 55 % wachsen mit v². Die alte Formel (0,84 + 0,16 · v/100) hat den Tempo-Einfluss unterschätzt, und bei zwei festen Modi zählt er jetzt. Das ersetzt für Level 4 den pauschalen Faktor `1.42 + kg/1500 · 0,18` aus `EnergyModel.ts`. Level 6 behält ihn, bis wir es anders entscheiden. Gegenwind auf Skye und am A9 erhöht v effektiv, regnerische Atlantikfronten nutzen den bestehenden Wetterfaktor.</Text>
        <Equation>{"Verbrauch = [Basis · (0,45 + 0,55 · w · (v/100)²) + (w · ΔCdA · ½ρv² + c_r · m · g) / (η · 36)] · s"}</Equation>
        <Text>w ist der Windschatten: 0,85 im Modus Hinter Lkw, sonst 1. s ist der Aufschlag für Beschleunigen, Bremsen und Spurwechsel: 1,05 für Schnellstmöglich auf der Autobahn, 1,04 auf der Landstraße, 1,10 auf Single-Track wegen Anhalten und Steigungen, sonst 1. Die 15 % weniger Luftwiderstand ergeben rund 8 % weniger Gesamtverbrauch. Das liegt in der Mitte des schwedischen VTI-Messwerts: Ein Pkw rund 50 m hinter einem Lkw bei 85 km/h verbraucht 6–12 % weniger. Ein NREL-Test fand bei 46 m Abstand 10 % weniger Luftwiderstand. 50 m entsprechen dem Zwei-Sekunden-Abstand bei 88 km/h. Der Aufschlag von 5 % ist ein Spielwert: Mehr Beschleunigen, das die Rekuperation nur zum Teil zurückholt.</Text>
        <Callout tone="info" lead="Kalibrierung auf Michis Model Y">
          Messwert: Model Y Standard Range (RWD) mit Eriba Touring 530 bei 100 km/h im Schnitt 25,0 kWh/100 km. Der Long Range AWD braucht etwa 10 % mehr. Im Spiel gibt es nur `tesla_model_y_lr`, Zielwert also 27,5 kWh/100 km. Mit dem Spiel-Grundverbrauch von 15,0 bleibt für den Eriba ein Mehrverbrauch von 12,5 kWh/100 km. Daraus folgt ΔCdA(Eriba) = 0,57 m². Kip und Tendenza sind im selben Verhältnis skaliert wie vorher (0,85 : 0,80 : 1,45), also 0,61 und 1,04 m². Die Unterschiede zwischen den Wohnwagen bleiben damit physikalisch plausibel. Alle Werte sinken gleichmäßig um etwa 20 % beim Mehrverbrauch. Der Kalibrierpunkt ist gleichmäßige Fahrt mit 100 km/h, ohne Windschatten und ohne Aufschlag. Er bleibt durch die Fahrmodi unverändert.
        </Callout>
        <Equation>{"Stress/min (Autobahn, Landstraße) += 0,05 · Modusfaktor + 0,02 · Längenfaktor · [Schnellstmöglich] + 0,35 · (1 − Packkomfort) · Basisrate"}</Equation>
        <Equation>{"Stress/min (Single-Track) += 0,05 + 0,04 · Längenfaktor + 0,35 · (1 − Packkomfort) · Basisrate"}</Equation>
        <Text>Modusfaktor: Hinter Lkw 0,7, Gemütlich 0,8, Schnellstmöglich auf der Autobahn 1,5, auf der Landstraße 1,3. Spurwechsel und Überholen sind mit langem Wohnwagen stressiger, deshalb der Längenfaktor im Schnellmodus. Pro 100 km mit dem Eriba ergibt das etwa 2,4 Stress hinter Lkw gegen 5,7 bei Schnellstmöglich in UK. Mit dem Tendenza sind es 6,4, mit dem Kip 5,2. Ein Blitzer kostet einmalig +6.</Text>
        <Text>Längenfaktor: Kip 0,6, Eriba 1,0, Tendenza 1,6 (7,72 m lang, 2,32 m breit). Rangieren oder Zurücksetzen bis zur Ausweichbucht ist mit dem Tendenza deutlich stressiger. Die bestehende Dämpfung durch den Auto-Komfort (`comfortRating`) bleibt.</Text>
        <Equation>{"Stress_morgens = Stress_abends · (1 − (0,25 + 0,05 · Komfort_Wagen · Packkomfort + 0,05 · Strom))"}</Equation>
        <Text>Der Wohnwagen wirkt also vor allem nachts: Mit dem Tendenza erholt ihr euch besser, kostet aber tagsüber Strom und Nerven. Mit dem Kip sparst du Strom und schläfst schlechter. Fehlende Zuladung schadet beidem.</Text>
      </Section>

      <Section heading="Verbrauch und Reichweite je Gespann" caption="Kalibriert auf Michis Messwert. Wunschgewicht geladen, Verbrauch in kWh/100 km, Reichweite von 80 auf 10 % Akku. Die Werte gelten pro Fahrmodus.">
        <Bars
          bars={[
            { label: "Model Y + Tendenza, Schnellstmöglich UK 100", value: 37.7, display: "37,7 kWh · 139 km" },
            { label: "Model Y + Eriba, Schnellstmöglich UK 100", value: 28.9, display: "28,9 kWh · 182 km" },
            { label: "Model Y + Tendenza, hinter Lkw 88", value: 27.8, display: "27,8 kWh · 189 km" },
            { label: "Model Y + Kip, Schnellstmöglich UK 100", value: 27.7, display: "27,7 kWh · 189 km" },
            { label: "Model Y + Eriba, hinter Lkw 88", value: 21.8, display: "21,8 kWh · 241 km" },
            { label: "Model Y + Kip, hinter Lkw 88", value: 20.5, display: "20,5 kWh · 256 km" }
          ]}
          emphasis={4}
        />
        <Section heading="Model Y LR je Modus">
          <Table
            columns={["Modus", "Kip", "Eriba", "Tendenza"]}
            rows={[
              ["Hinter Lkw, 88 km/h", "20,5 · 256 km", "21,8 · 241 km", "27,8 · 189 km"],
              ["Schnellstmöglich UK, 100 km/h", "27,7 · 189 km", "28,9 · 182 km", "37,7 · 139 km"],
              ["Schnellstmöglich NL, 95 km/h", "25,9 · 202 km", "27,2 · 193 km", "35,3 · 149 km"],
              ["Schnellstmöglich BE/FR", "115 km/h: 33,6 · 156 km", "95 km/h: 27,2 · 193 km", "95 km/h: 35,3 · 149 km"],
              ["Schnellstmöglich DE, 107 km/h", "30,4 · 173 km", "31,4 · 167 km", "41,4 · 127 km"],
              ["Landstraße gemütlich, 64 km/h", "16,2 · 325 km", "17,6 · 299 km", "21,9 · 239 km"],
              ["A9 gemütlich, 80 km/h", "20,2 · 260 km", "21,5 · 245 km", "27,4 · 192 km"],
              ["Landstraße schnellstmöglich, 85 km/h", "22,5 · 234 km", "23,8 · 221 km", "30,5 · 172 km"],
              ["Single-Track, ca. 45 km/h", "13,8 · 380 km", "15,5 · 338 km", "18,7 · 281 km"],
              ["Kalibrierpunkt: gleichmäßig 100 km/h", "26,4", "27,5", "35,9"]
            ]}
          />
        </Section>
        <Section heading="Was Schnellstmöglich wirklich bringt">
          <Table
            columns={["Model Y LR + Eriba, je 100 km", "Fahrzeit", "Laden und Stopps", "Gesamt", "Stress"]}
            rows={[
              ["Hinter Lkw, 88 km/h", "68 Min.", "17 Min.", "85 Min.", "2,4"],
              ["Schnellstmöglich UK, 100 km/h", "60 Min.", "23 Min.", "83 Min.", "5,7"],
              ["Schnellstmöglich DE, 107 km/h", "56 Min.", "25 Min.", "81 Min.", "5,3"],
              ["Landstraße gemütlich, 64 km/h", "94 Min.", "14 Min.", "108 Min.", "3,8"],
              ["A9 gemütlich, 80 km/h", "75 Min.", "17 Min.", "92 Min.", "3,0"],
              ["Landstraße schnellstmöglich, 85 km/h", "71 Min.", "19 Min.", "89 Min.", "6,0"]
            ]}
          />
          <Text>Annahme: im Schnitt 100 kW Ladeleistung und 10 Minuten Zusatzzeit pro Ladestopp für Anfahrt und Abkuppeln. Auf der Autobahn spart Schnellstmöglich nach dem Laden nur 2 bis 4 Minuten pro 100 km, mit dem Tendenza praktisch nichts. Es lohnt sich vor allem, wenn das Ziel ohnehin ohne weiteren Ladestopp erreichbar ist oder die letzte Destillerie-Tour knapp wird. Auf Landstraßen bringt es mehr, nämlich rund 19 Minuten pro 100 km gegenüber Gemütlich. Model Y mit Kip bei 115 km/h in BE/FR kommt auf 79 Minuten pro 100 km, gegenüber 84 hinter Lkw. Genau so soll der Zielkonflikt im Spiel spürbar sein.</Text>
        </Section>
        <Section heading="Alle Gespanne">
          <Table
            columns={["Gespann", "Gespannmasse", "Hinter Lkw 88", "Schnell UK 100", "Land 64", "Land 85"]}
            rows={[
              ["Model Y LR + Kip", "3.267 kg", "20,5", "27,7", "16,2", "22,5"],
              ["Model Y LR + Eriba", "3.817 kg", "21,8", "28,9", "17,6", "23,8"],
              ["Model Y LR + Tendenza", "4.217 kg", "27,8", "37,7", "21,9", "30,5"],
              ["ID.7 GTX + Kip", "3.550 kg", "22,7", "30,6", "18,0", "24,8"],
              ["ID.7 GTX + Eriba", "4.100 kg", "24,0", "31,7", "19,4", "26,1"],
              ["ID.7 GTX + Tendenza", "4.500 kg", "30,1", "40,7", "23,9", "33,0"],
              ["Kia EV6 + Kip", "3.175 kg", "21,9", "29,6", "17,4", "24,0"],
              ["Kia EV6 + Eriba", "3.725 kg", "23,2", "30,8", "18,8", "25,3"],
              ["Kia EV6 + Tendenza", "4.125 kg", "29,3", "39,6", "23,1", "32,1"],
              ["XPeng G6 + Kip", "3.340 kg", "21,5", "29,1", "17,0", "23,6"],
              ["XPeng G6 + Eriba", "3.890 kg", "22,8", "30,2", "18,5", "24,9"],
              ["XPeng G6 + Tendenza", "4.290 kg", "28,5", "38,7", "22,5", "31,3"],
              ["ID. Polo + Kip", "ca. 2.750 kg", "20,6", "27,9", "16,3", "22,6"],
              ["ID. Polo + Eriba", "ca. 3.300 kg", "21,9", "29,1", "17,7", "23,9"],
              ["Model 3 + Kip", "2.939 kg", "19,2", "26,0", "15,1", "21,0"],
              [{ text: "Model 3 + Eriba (nur leer)", tone: "warning" }, "3.489 kg", "19,9", "26,7", "16,0", "21,8"],
              [{ text: "MG4 + Kip (nur leer)", tone: "warning" }, "2.833 kg", "20,7", "28,1", "16,3", "22,7"]
            ]}
          />
          <Text>Gespannmasse ist die zulässige Gesamtmasse von Auto plus Wohnwagen. Bis 3,5 t gilt in BE und FR das hohe Limit, darüber 90 km/h. Die zulässige Gesamtmasse des ID. Polo ist noch nicht belegt und vor P0 zu prüfen. Kip und Eriba liegen nah beieinander, der Tendenza braucht in jedem Modus rund 30 % mehr als der Eriba.</Text>
        </Section>
      </Section>

      <Section heading="Destillerien" caption="Alle mit öffentlichen Touren, Stand der Quellen von Dezember 2026, Öffnungszeiten für Juni. Die letzte Tour im Spiel ist 16:00 Uhr. Eintritte gehen vom Budget ab, aber nicht in die Kostenwertung.">
        <Table
          columns={["Destillerie", "Region", "Ort am Weg", "Tour", "Besonderheit"]}
          rows={[
            ["Glenkinchie", "Lowlands", "Pencaitland bei Edinburgh", "ja", "Johnnie-Walker-Haus"],
            ["Dalwhinnie", "Highlands", "A9", "ja, ca. 45 Min.", "höchste Destillerie"],
            ["Tomatin", "Highlands", "A9 vor Inverness", "ja", "einst die größte"],
            ["Glenfiddich", "Speyside", "Dufftown", "ja", "Familien-Handarbeit"],
            ["The Glenlivet", "Speyside", "Ballindalloch", "ab £20", "erste Lizenz 1824"],
            ["Cardhu", "Speyside", "Knockando", "ja", "rote Warnflagge"],
            ["Strathisla", "Speyside", "Keith", "£22, 80 Min., Juni täglich", "älteste aktive der Highlands"],
            ["Glen Grant", "Speyside", "Rothes", "ja, mit Garten", "erstes Auto der Highlands"],
            ["Glen Ord", "Highlands", "Muir of Ord", "£24, 75 Min.", "Black Isle"],
            ["Dalmore", "Highlands", "Alness", "nur privat, £250 p. P.", "Luxus-Option mit Punktebonus"],
            ["Glenmorangie", "Highlands", "Tain", "£27, 1 h", "Giraffen-Brennblasen"],
            ["Balblair", "Highlands", "Edderton", "ja", "Filmkulisse"],
            ["Old Pulteney", "Highlands", "Wick", "ab £25, So zu", "Maritime Malt"],
            ["8 Doors", "Highlands", "John o' Groats", "saisonal", "nördlichste"],
            ["Wolfburn", "Highlands", "Thurso", "werktags, Sa nur Apr–Sep", "Neugründung 2013"],
            ["Torabhaig", "Skye", "Sleat", "ja, max. 8 Pers.", "Skyes zweite"],
            ["Talisker", "Skye", "Carbost", "ja, ganzjährig", "Stevenson-Zitat"],
            ["Ben Nevis", "Highlands", "Fort William", "nach Anmeldung", "in japanischer Hand"],
            ["Glengoyne", "Highlands", "Dumgoyne bei Glasgow", "£25, 75 Min.", "auf der Highland Line"],
            ["Auchentoshan", "Lowlands", "Clydebank", "Di–So", "dreifach destilliert"]
          ]}
        />
        <Callout tone="warning" lead="Nicht mehr zu besichtigen">
          Clynelish in Brora hat die Touren im Februar 2026 eingestellt und das Besucherzentrum im März geschlossen. Im Spiel fährst du nur daran vorbei, mit einem kurzen Fakt am Straßenrand. Raasay ist nur per Fähre ab Sconser erreichbar und kollidiert mit der Regel „nach der Tour nicht mehr fahren“. Deshalb ist es nur optional.
        </Callout>
        <Section heading="Vorstellungskarten (Text im Spiel)">
          <Rows rows={[
            { title: "Glenkinchie", detail: "1825 gründeten die Brüder John und George Rate sie als Milton Distillery. Heute ist sie die Lowland-Heimat von Johnnie Walker. Ihre Wash Still fasst 30.963 Liter und gehört zu den größten Brennblasen Schottlands." },
            { title: "Dalwhinnie", detail: "Mit 351 m ist sie die höchstgelegene arbeitende Destillerie Schottlands. Auf dem Gelände misst eine Wetterstation des Met Office, die schon bemerkenswert tiefe Temperaturen für Großbritannien aufgezeichnet hat. Die Tour endet mit Whisky und Schokolade." },
            { title: "Tomatin", detail: "Gegründet 1897. 1974 war sie mit 23 Brennblasen und rund 12,5 Millionen Litern Kapazität die größte Malt-Destillerie der Welt. 1986 kauften Takara Shuzo und Okura sie, sie war damit eine der ersten schottischen Destillerien in japanischer Hand." },
            { title: "Glenfiddich", detail: "William Grant baute sie 1886 mit seiner Frau und neun Kindern von Hand. Am Weihnachtstag 1887 lief der erste Brand aus den Brennblasen." },
            { title: "The Glenlivet", detail: "George Smith holte 1824 als einer der Ersten im Tal eine legale Brennlizenz. Die Schwarzbrenner der Nachbarschaft nahmen ihm das übel, deshalb trug er zwei Steinschlosspistolen, ein Geschenk des Laird of Aberlour." },
            { title: "Cardhu", detail: "Gegründet 1824 von John und Helen Cumming. Helen soll eine rote Flagge gehisst haben, sobald Steuerbeamte kamen, als Warnung für die Schwarzbrenner ringsum. Heute ist Cardhu die Speyside-Heimat von Johnnie Walker." },
            { title: "Strathisla", detail: "Seit 1786 am Fluss Isla in Keith, die älteste noch arbeitende Destillerie der Highlands. Hier schlägt das Herz von Chivas Regal. Im Blending-Raum darfst du deinen eigenen Blend mischen." },
            { title: "Glen Grant", detail: "James „The Major“ Grant soll das erste Auto der Highlands gefahren haben. Er ließ hohe, schlanke Brennblasen mit Reinigern bauen und legte einen viktorianischen Garten an, der heute noch zur Tour gehört." },
            { title: "Glen Ord", detail: "Sie ist die letzte Single-Malt-Destillerie auf der Black Isle, ihr Whisky heißt The Singleton of Glen Ord. Die Tour dauert etwa 75 Minuten und endet mit drei Whiskys." },
            { title: "Dalmore", detail: "Der zwölfendige Hirsch auf jeder Flasche geht auf 1263 zurück: Colin of Kintail soll König Alexander III. vor einem angreifenden Hirsch gerettet haben. Ab 1917 baute die US Navy in den Lagerhäusern Seeminen. Besuch nur als private Drei-Stunden-Tour für £250 pro Person. Im Spiel gibt sie einen Punktebonus." },
            { title: "Glenmorangie", detail: "Hier stehen die höchsten Brennblasen Schottlands. Ihre Hälse messen 5,14 m, so viel wie eine ausgewachsene Giraffe. Die Stammmannschaft hieß früher „Sixteen Men of Tain“." },
            { title: "Balblair", detail: "John Ross gründete sie 1790. 2012 drehte Ken Loach im Lagerhaus Szenen für „The Angels' Share“. Der Titel meint den Anteil, der jedes Jahr aus dem Fass verdunstet." },
            { title: "Old Pulteney", detail: "Die „Maritime Malt“ aus der Heringsstadt Wick. Wick stimmte 1922 für die Prohibition und blieb bis 1947 trocken. Die Destillerie schloss aber schon 1926 aus wirtschaftlichen Gründen und brannte erst 1951 wieder." },
            { title: "8 Doors", detail: "Sie ist die nördlichste Destillerie auf dem schottischen Festland. Laut Legende baute der Holländer Jan de Groot hier ein achteckiges Haus mit acht Türen, mit einem achteckigen Tisch. So hatten er und seine sieben Söhne je eine eigene Tür, und niemand saß am Kopf des Tisches." },
            { title: "Wolfburn", detail: "William Smith gründete 1821 in Thurso die erste Wolfburn, benannt nach dem Bach. Um 1826 war sie die größte Destillerie in Caithness. Rund 350 m von den Resten entfernt lief am 25. Januar 2013, der Burns Night, der erste neue Brand. Sonntags bleibt das Tor zu." },
            { title: "Torabhaig", detail: "Skyes zweite Destillerie öffnete 2017 in einem restaurierten Bauernhof aus den 1820er-Jahren. Eine Tour nimmt höchstens acht Gäste mit." },
            { title: "Talisker", detail: "1830 von Hugh und Kenneth MacAskill in Carbost gegründet. Robert Louis Stevenson zählte Talisker 1880 in einem Gedicht zum „king o' drinks“." },
            { title: "Ben Nevis", detail: "Gegründet 1825 von „Long John“ MacDonald am Fuß des höchsten Bergs Großbritanniens. Seit 1989 gehört sie dem japanischen Hersteller Nikka." },
            { title: "Glengoyne", detail: "Sie steht genau auf der Highland Line. Gebrannt wird in den Highlands, gereift auf der anderen Seite der A81 in den Lowlands." },
            { title: "Auchentoshan", detail: "Die einzige schottische Destillerie, die ausschließlich dreifach destilliert. Beim Clydebank Blitz im März 1941 zerstörten Bomben drei Lagerhäuser, der Whisky floss in den Bach Richtung Clyde." }
          ]} />
          <Text>Die Legende von 8 Doors (sieben Söhne, nicht acht, also korrigiert) und die Gründung von Wolfburn 1821 sind jetzt mit Quellen belegt. Alle Fakten sind unten verlinkt.</Text>
        </Section>
      </Section>

      <Section heading="Rangieren mit Gespann (Kernmechanik)" caption="Grundlage ist die bestehende Top-down-Fahrszene `CityDriveScene` (main c8dfb09). Geometrie aus Herstellermaßen, Kupplung-bis-Achse geschätzt und vor P2b nachzumessen. Schwellen und Kosten sind Spielwerte.">
        <Text>Sauber zu rangieren, vor allem rückwärts, wird ein Kern des Levels. Der Wohnwagen hängt mit echter Knick-Physik am Auto: Vorwärts läuft er brav hinterher und schneidet Kurven. Rückwärts musst du gegenlenken, und wenn der Knickwinkel zu groß wird, schlägt das Gespann quer.</Text>
        <Section heading="So funktioniert die Fahrszene heute (Code)">
          <BulletList items={[
            "`CityDriveScene.ts` (1.760 Zeilen) steuert das Auto arcadig: Gas bis 230 px/s, rückwärts bis 115 px/s, die Drehrate ist 2,75 rad/s mal Lenkung, skaliert mit dem Tempo. Rückwärts kehrt sich die Lenkrichtung schon heute um (`dirSign`).",
            "Kollision: Das Auto ist eine Kapsel (`vehicleCapsule` aus `orientedCapsule`, Fußabdruck 28 × 44 px). Die Szene prüft in Teilschritten, gleitet an Hindernissen entlang (`slideAlongProperty`) und bewertet Stöße mit `evaluatePropertyDamage`: Kratzer ab 60 px/s (−8 Punkte), Beule ab 110 (−18), harter Stoß ab 200 (−30), höchstens −80.",
            "Parken gibt es schon: `isRearParked` prüft an Ladesäulen das Rückwärts-Einparken mit 35° Toleranz und höchstens 6 px/s. Für Durchfahrtsbuchten gibt es `driveThrough`. Darauf baut das Rangieren auf.",
            "Maßstab: Das Auto-Sprite ist 44 px lang, ein Model Y 4,75 m, also rund 9,3 px pro Meter. Kip 43 px, Eriba 55 px, Tendenza 72 px lang.",
            "Wichtig: Die Szene ist schon über der 300–500-Zeilen-Regel. Die Gespann-Logik kommt deshalb in neue Module (`src/sim/TrailerKinematics.ts`, `src/sim/Manoeuvres.ts`, `src/phaser/TrailerRig.ts`) und nicht in die Szene selbst."
          ]} />
        </Section>
        <Section heading="Physik des Anhängers">
          <Equation>{"dφ/dt = ω_Auto · (1 + h/D · cos φ) − v/D · sin φ"}</Equation>
          <Text>φ ist der Knickwinkel zwischen Auto und Wohnwagen, ω_Auto die Drehrate des Autos, v das Tempo (rückwärts negativ), D der Abstand Kupplung–Wohnwagenachse und h der Abstand Hinterachse–Kupplung (Model Y geschätzt 1,15 m). Vorwärts zieht der Term −v/D · sin φ den Wohnwagen gerade, das ist stabil. Rückwärts dreht sich das Vorzeichen um: Jede kleine Abweichung wächst von selbst. Das ist echt und genau das, was Rückwärtsfahren schwer macht.</Text>
          <Equation>{"Kipppunkt: L · sin φ_krit = tan δ_max · (D + h · cos φ_krit)"}</Equation>
          <Text>Ab dem Kipppunkt kann selbst voller Lenkeinschlag (δ_max ≈ 32°, Radstand L = 2,89 m) den Knick rückwärts nicht mehr verkleinern. Dann hilft nur vorziehen. Darüber liegt der mechanische Anschlag, an dem Deichsel und Heck sich berühren (im Spiel 70°). Das ist das Querschlagen (Jackknife).</Text>
          <Equation>{"Schleppkurve: R_Wohnwagen = √(R² + h² − D²)"}</Equation>
          <Text>Vorwärts fährt die Wohnwagenachse innen auf einem kleineren Radius als die Hinterachse des Autos. Beim Abbiegen schneidet der Wohnwagen also die Ecke. Bei 8 m Radius sind das beim Kip 0,5 m, beim Eriba 0,9 m und beim Tendenza 1,65 m. Darum touchiert der Tendenza Bordsteine und Poller, wenn du zu früh einlenkst.</Text>
        </Section>
        <Section heading="Schwierigkeit je Wohnwagen">
          <Table
            columns={["", "Kip Shelter", "Eriba 530", "Tendenza 550 SG"]}
            rows={[
              ["Länge × Breite", "4,60 × 1,84 m", "5,99 × 2,10 m", "7,72 × 2,32 m"],
              ["Kupplung bis Achse D (geschätzt)", "ca. 2,9 m", "ca. 3,9 m", "ca. 5,0 m"],
              ["Reaktionszeit rückwärts bei 5 km/h (D/v)", "2,1 s", "2,8 s", "3,6 s"],
              ["Knickänderung je Meter bei 10° Knick", "3,4°", "2,6°", "2,0°"],
              ["Kipppunkt φ_krit", { text: "51°", tone: "danger" }, { text: "69°", tone: "warning" }, { text: "70° (Anschlag)", tone: "success" }],
              ["Warnung ab (0,75 · Kipppunkt)", "38°", "52°", "52°"],
              ["Schleppkurve bei 8 m Radius", { text: "0,5 m", tone: "success" }, { text: "0,9 m", tone: "warning" }, { text: "1,65 m", tone: "danger" }],
              ["Sicht im Spiegel", { text: "schmaler als die meisten Zugautos, hinter dem Auto versteckt", tone: "danger" }, "knapp sichtbar", { text: "füllt beide Spiegel", tone: "success" }],
              ["Zielzüge Stellplatz (Spiel)", "3", "3", "4"],
              ["Charakter", "Rückwärts zappelig, kippt schnell. Passt überall hin.", "Mittelweg, dein echtes Gespann", "Rückwärts gutmütig, aber lang und breit: braucht Platz, schneidet Kurven"]
            ]}
          />
          <BulletList items={[
            "Echt: Kurze Anhänger sind rückwärts schwerer, weil der kurze Hebel D jede seitliche Bewegung der Kupplung in einen großen Winkel übersetzt. Lange Wohnwagen reagieren langsamer und verzeihen mehr, brauchen aber mehr Platz.",
            "Spiegel als Spielmechanik: Die Knickwinkel-Anzeige im Rangier-Bild erscheint beim Kip erst ab 10° Knick, weil man ihn in Wirklichkeit im Spiegel kaum sieht. Beim Tendenza ist sie immer da.",
            "Mit Gespann ist rückwärts höchstens 46 px/s erlaubt (40 % des heutigen Werts) und die Drehrate auf 1,4 rad/s gedeckelt. Beides wird im Playtest feinjustiert.",
            "Kein Mover: Beide Wohnwagen sind in Serie ohne Rangierhilfe. Einen Mover gibt es echt als Zubehör, im Spiel bewusst nicht."
          ]} />
        </Section>
        <Section heading="Rangierstellen im Spiel">
          <Table
            columns={["Ort", "Was du tust", "Echt", "Spiel-Zuspitzung"]}
            rows={[
              ["DFDS IJmuiden, Check-in und Deck", "Am Check-in-Fenster halten, Kontrolle, Wartespur mit Buchstaben, Auffahrt über die Heckrampe, auf dem Deck einer engen Spur folgen und dicht auffahren (Stopp 0,5–1 m hinter dem Vordermann)", "Du fährst selbst an Bord, Einweiser zeigen den Platz, es gibt eine Parkkarte. Ein Camper-Bericht beschreibt das Parken auf einer Rampe, die danach waagrecht gestellt wird. Die Princess Seaways hat mehr Deckfläche.", "Ist das Gespann schief, lässt der Einweiser 1–2 m zurücksetzen und neu ausrichten. Ein Rückwärts-Einparken auf dem Deck ist nicht belegt, im Spiel nur diese Korrektur."],
              ["North Shields, morgens", "Vorwärts von Bord, Linksverkehr ab der Hafenausfahrt", "Deck öffnet etwa 15 Min. vor dem Anlegen", "—"],
              ["LeShuttle Folkestone und Calais", "Kiosk, Wartezone, Spur „Large“, langsam und gerade durch die einstöckigen Wagen, Gas aus", "Gespanne fahren in die einstöckigen Wagen mit breiteren Einfahrten, Personal weist ein, eventuell eine kleine Rampe. Nur vorwärts, bis 18 m Gesamtlänge.", "Kontakt mit der Wagenwand kostet einen Kratzer. Mit dem Tendenza ist die Spur spürbar enger."],
              ["Stellplatz, jeden Abend", "Rückwärts auf die Parzelle, Tür zur richtigen Seite, Abstand zum Nachbarn", "Rückwärts einparken ist Alltag. Britische Clubplätze verlangen 6 m Abstand zwischen Einheiten.", "Drei Parzellentypen: Durchfahrt (vorwärts, leicht), Standard (rückwärts), eng zwischen Hecken (nur günstige Plätze)."],
              ["Ausweichbucht auf Single-Track", "Zur letzten Bucht zurücksetzen, 60–150 m, wenn der Gegenverkehr nicht kann", "Highway Code Regel 155: Bucht links nutzen oder gegenüber warten. Zurücksetzen gehört dazu.", "Wann Zurücksetzen nötig ist, entscheidet die Szene."],
              ["Destillerie-Parkplatz", "Bus- und Gespannplatz finden, bei vollen Plätzen in der Sackgasse wenden (Dreipunktwende mit Gespann)", "Kleine Destillerien haben enge Parkplätze", "Der Grundriss jedes Parkplatzes ist erfunden."],
              ["Ladesäule", "Durchfahrtsbucht nehmen oder abkuppeln. Danach rückwärts genau unter die Kupplung fahren (Ankuppeln).", "Viele Schnelllader sind mit Gespann nicht anfahrbar, Abkuppeln ist üblich", "Ankuppeln mit Rückfahrkamera-Ansicht, Toleranz 6 px und 10°."],
              ["Bealach na Bà (wenn du trotzdem fährst)", "Zurücksetzen in der Kehre", "„Not advised for caravans“", "Hohes Risiko, wie bisher geplant"]
            ]}
          />
        </Section>
        <Section heading="Wertung: Lob, Stress und Geld">
          <Table
            columns={["Ergebnis", "Bedingung", "Folge"]}
            rows={[
              [{ text: "Sauber", tone: "success" }, "Kein Kontakt, kein Querschlagen, höchstens die Zielzüge", "−4 Stress und Lob der Frau („Sauber, wie ein Profi!“). Der Hund wedelt."],
              ["Ordentlich", "Kein Kontakt, 1–3 Züge mehr", "keine Änderung"],
              [{ text: "Zäh", tone: "warning" }, "Mehr als Zielzüge plus 3 oder über dem Zeitlimit", "+2 Stress, die Frau steigt aus und winkt ein"],
              [{ text: "Kratzer am Wohnwagen", tone: "warning" }, "Kontakt ab 15 px/s", "+3 Stress, 80 € von der Kaution"],
              [{ text: "Delle", tone: "danger" }, "Kontakt ab 35 px/s", "+6 Stress, 300 €"],
              [{ text: "Harter Stoß", tone: "danger" }, "Kontakt ab 70 px/s", "+10 Stress, 700 €"],
              [{ text: "Querschlagen", tone: "danger" }, "Knickwinkel erreicht den Anschlag", "+8 Stress, 150 € (Deichselhaube, Heckschürze), Gespann stoppt, du musst vorziehen"]
            ]}
          />
          <BulletList items={[
            "Die Schwellen sind niedriger als beim Auto (60/110/200 px/s), weil rückwärts mit Gespann höchstens 46 px/s erlaubt sind. Sonst gäbe es nie einen Schaden.",
            "Schäden am Wohnwagen zahlst du aus der Kaution, höchstens 1.000 € Selbstbeteiligung pro Miete (Spielwert). Das Geld zählt in Budget und Kostenwertung. Schäden am Auto laufen wie heute über die Schadenspunkte.",
            "Hilfen: „Aussteigen und schauen“ (Taste G, +20 s Spielzeit) zeigt kurz Abstände und Zielposition. „Die Frau weist ein“ (+1 Min.) halbiert die Stresskosten, aber dann gibt es kein „Sauber“. Ein Rückfahr-Assistent in den Einstellungen lässt dich die Richtung des Wohnwagens lenken statt die des Autos (echte Vorbilder: VW Trailer Assist, Ford Pro Trailer Backup Assist). Auch dann gibt es kein Lob, aber Touch-Spieler kommen gut durch.",
            "In der Tagesbilanz steht „Saubere Manöver: x von y“. Am Ende gibt es dafür einen Satz im Gespann-Fazit, aber keine neue Wertungskategorie. Rangieren wirkt also über Stress, Geld und Schadenspunkte auf den Highscore."
          ]} />
          <Callout tone="warning" lead="Ehrlich: was echt ist und was Spiel">
            Echt sind die Physik (gegenläufiges Lenken rückwärts, Kipppunkt, Schleppkurve, kurze Anhänger zappeliger), die Abläufe bei DFDS (selbst an Bord fahren, Einweiser, Parkkarte) und LeShuttle (einstöckige Wagen, breitere Einfahrten, nur vorwärts), Rückwärts-Einparken am Stellplatz und Zurücksetzen auf Single-Track. Spiel sind die genauen Grenzwinkel (aus geschätzten Maßen), alle Tempo-, Stress- und Geldwerte, die Grundrisse von Deck, Parkplätzen und Parzellen und die Rückwärts-Korrektur auf dem Fährdeck.
          </Callout>
        </Section>
      </Section>

      <Section heading="Weitere Spielelemente">
        <Table
          columns={["Element", "Typ", "Mechanik", "Echter Hintergrund"]}
          rows={[
            ["Ausweichbuchten und Gruß", "Kern", "Gegenverkehr: in die Bucht links ziehen oder gegenüber warten. Grüßen hebt die Laune der Frau, in der Bucht parken gibt Abzug.", "Highway Code: Bucht links nutzen, sonst gegenüber warten, nie dort parken."],
            ["Linksverkehr", "Kern", "Banner nach Tunnel oder Fähre, Kreisverkehre im Uhrzeigersinn, Fehler kosten Stress", "UK"],
            ["Laden mit Gespann", "Kern", "Viele Säulen sind nicht durchfahrbar: abkuppeln (15 Min.) oder Durchfahrtsplatz suchen. Danach rückwärts ankuppeln (siehe Rangieren)", "Durchfahrtsbuchten gibt es im Spiel schon"],
            ["Grenzfall-Gespanne", "Kern", "MG4 + Kip und Model 3 + Eriba nur leer. Gepäck im Wohnwagen riskiert bei Kontrollen Bußgeld und Weiterfahrtverbot.", "Echte Bußgelder DE und UK, echte Leermassen. Die Duldung der Leermasse ist Spielstil."],
            ["Lader-Wüste im Norden", "Kern", "Wenige 50-kW-Lader auf dem Nordküstenabschnitt, Ausfälle möglich", "ChargePlace Scotland, zum Beispiel Bettyhill und Melvich"],
            ["Dounreay-Legende", "Kern", "Gratis-Schnellladen an einer vergessenen Ladesäule aus den 60ern neben der Reaktorkugel. Im Spiel als Legende erzählt, im Plan fiktiv.", "Kein öffentlicher Lader. Der Reaktor DFR speiste 1962 als erster schneller Reaktor ins Netz und ist seit 1977 aus, der Rückbau läuft."],
            ["Stellplatz-Strom", "Kern", "Über Nacht zwischen 2,3 und 3,6 kW über den Wohnwagen, oder ein Platz mit eigenem Lader", "Caravan Club: Laden mit Mode-2-Kabel über den Wohnwagen, max. 16 A, £7 pro Nacht"],
            ["Der Hund", "Kern", "Gassi-Bedarf, Fährkabine, Bandwurm-Termin. Bei Schafen will er hüten.", "Pet-Travel-Regeln GB"],
            ["Laune der Frau", "Kern", "Darstellung des Stresswerts als Gesicht, keine zweite Skala", "—"],
            ["Bealach na Bà", "Kern", "Das Schild am Fuß des Passes. Optionen: auslassen, Küstenstraße oder trotzdem fahren (hohes Risiko, Zurücksetzen in der Kehre)", "Bis 20 %, 626 m, „not advised for caravans“: kein Verbot, aber eine Warnung"],
            ["Hochlandrinder und Schafe", "Kern", "Blockieren die Straße, Warten oder Hupen (Hupen kostet Laune)", "—"],
            ["Wetter und Wind", "Kern", "Atlantikfronten, Seitenwind auf der Skye Bridge und am A9 mit Pendelgefahr", "—"],
            ["Mücken (Midges)", "Kern (Juni)", "Windstille Abende am Stellplatz kosten Laune, außer Mückennetz oder Smidge sind gepackt (Gewicht). Im Juni mittlere Stärke.", "Erste Generation im Juni, Spitze Juli und August, fliegen nicht bei Wind über etwa 11 km/h"],
            ["Mittsommerlicht", "Optional", "Abends goldenes Licht, späte Gassirunde mit dem Hund am Loch hebt die Laune der Frau", "Inverness: rund 18 Stunden hell am 21. Juni"],
            ["Glenfinnan und Jacobite", "Optional", "Abstecher von Fort William: Wer gegen 10:45 oder 15:10 dort ist, bekommt das Foto", "2026: ab 1. Juni täglich, Überfahrt des Viadukts etwa 10:45 und 15:10"],
            ["Skye Bridge", "Optional", "Faktkarte", "Seit 21.12.2004 mautfrei"],
            ["Nessie", "Optional", "Abstecher Drumnadrochit, zufällige „Sichtung“ als Foto für die Frau", "Augenzwinkernd"],
            ["Seegang", "Optional", "Nordsee-Event auf der Fähre, die Frau ist morgens schlechter gelaunt", "—"],
            ["Whisky-Shopping", "Optional", "Flaschen kaufen erhöht die Masse und kann die Zuladung sprengen. Der Preis geht vom Budget ab, nicht in die Kostenwertung.", "—"],
            ["Wild Haggis", "Optional", "Witz-Schild: Haggis mit kürzeren Beinen auf einer Seite", "als Witz gekennzeichnet"]
          ]}
        />
        <Section heading="Single-Track-Szene (eigene Szene)">
          <Text>Einspurige Straßen bekommen eine eigene Phaser-Szene und sind kein Modus der Autobahn-Szene. Die Kulisse wechselt je nach Abschnitt: Moor und Lochs zwischen Tongue und Durness, die Kegelberge Suilven und Stac Pollaidh in Assynt, Meeresbuchten mit Leuchttürmen an der Westküste und die Cuillin auf Skye. Passend zum Juni blühen Wollgras und gelber Ginster, die Heide ist noch grün. Dazu kommen Steinbrücken, Trockenmauern, rote Telefonzellen, weiße Rauten-Schilder „Passing Place“, Schafe und Hochlandrinder auf der Fahrbahn.</Text>
          <BulletList items={[
            "Mechanik: Gegenverkehr kündigt sich am Horizont an. Du entscheidest, ob du zur nächsten Ausweichbucht vorfährst, wartest oder zurücksetzt. Zurücksetzen fährst du selbst mit der Gespann-Physik aus P2b: Mit dem Kip ist es zappelig, mit dem Tendenza dauert es länger und kostet mehr Stress (Längenfaktor).",
            "Keine Fahrmodi: Das Tempo gibt die Szene vor, höchstens 80 km/h, real meist 30–60, im Schnitt etwa 45. Kurven und Kuppen ohne Sicht.",
            "Das Licht folgt der Uhrzeit, abends wird es golden. Das Wetter (Regen, Nebel, Sonne) kommt aus dem bestehenden Wettersystem.",
            "Wiederverwendet wird der Etappen-Rhythmus der heutigen Engine, gezeichnet wird neu."
          ]} />
        </Section>
        <Section heading="Dounreay-Legende (Text im Spiel)">
          <Callout tone="warning" lead="Fiktiv">
            Die Ladesäule gibt es nicht. Im Plan und in den Daten ist sie als Spiel-Legende markiert (`fictional: true`). Im Spiel wird sie aber als Legende erzählt, ohne Hinweis auf „fiktiv“.
          </Callout>
          <Rows rows={[
            { title: "Die vergessene Säule von Dounreay", detail: "In Thurso erzählt man sich: Als in Dounreay in den 60ern noch der schnelle Reaktor lief, stellten die Ingenieure hinter dem Zaun eine Ladesäule für ihren elektrischen Werkswagen auf. Strom gab es schließlich genug. Dann wurde abgeschaltet, abgebaut, vermessen und gesäubert, und auf jeder Liste stand alles, nur nicht die kleine grüne Säule. Sie steht noch heute am Rand des Parkplatzes, summt leise im Wind und will kein Geld. Fragt man, wer den Strom bezahlt, zuckt man im Pub nur mit den Schultern: „Aye, that'll be the Atomic Energy Authority.“" }
          ]} />
        </Section>
      </Section>

      <Section heading="Highscore">
        <Equation>{"Whisky = 100 · min(1, besuchte Destillerien / 11)"}</Equation>
        <Text>11 ist die Zahl, die eine sehr gute Planung im 14-Tage-Rahmen erreicht. Wer zweimal den Tunnel nimmt, kommt eher auf 9 bis 10. Das ist gewollt: Er spart dafür Geld.</Text>
        <Table
          columns={["Kategorie", "Standard (Level 1)", "Level 4", "Änderung in Level 4"]}
          rows={[
            ["Whisky", "—", "30 %", "neu"],
            ["Stress", "20 %", "20 %", "plus Nachterholung und Packkomfort"],
            ["Kosten", "25 %", "20 %", "Benchmark inklusive Überfahrt, Wohnwagenmiete, Stellplätze, Laden und Bußgelder. Destillerie-Eintritte und Whiskyflaschen zählen nicht."],
            ["Effizienz", "15 %", "10 %", "Bezug auf den Gespann-Basisverbrauch, nicht auf das Auto allein"],
            ["Zeit", "30 %", "10 %", "pünktlich zurück bis Tag 14, 22:00, statt Zielzeit in Minuten"],
            ["Entscheidungen", "10 %", "10 %", "plus Bonus für Regionenvielfalt (Lowlands, Highlands, Speyside, Skye)"]
          ]}
        />
        <Equation>{"Endscore = clamp(gewichtete Summe · 10 − Schaden + Dalmore-Bonus, 100 … 1.000)"}</Equation>
        <BulletList items={[
          "Dalmore-Bonus: +30 Punkte, wenn die private Dalmore-Tour gemacht wurde. Sie zählt außerdem wie jede andere Destillerie im Whisky-Wert. Die 2 × £250 gehen vom Budget ab, nicht in die Kostenwertung. Der Bonus ist also reiner Gewinn, aber das Budget kann danach für Stellplätze mit Strom knapp werden.",
          "Eintritte einfach erklärt: Die Touren bezahlst du aus der Reisekasse. Ist sie leer, kannst du keine Tour mehr buchen. Die Kostenwertung schaut aber nur auf die Reise (Fähre oder Tunnel, Miete, Stellplätze, Strom). So wirst du nicht dafür bestraft, dass du viel Whisky siehst."
        ]} />
        <Text>Der Rahmen bleibt unverändert: gewichtete Summe × 10, minus Schadenspunkte, begrenzt auf 100 bis 1.000. Neu ist nur der Dalmore-Bonus vor der Kappung. `ScoringWeights` bekommt ein optionales `whisky`. Für Level 1 bis 3 ändert sich nichts, ein Test sichert das ab.</Text>
      </Section>

      <Section heading="Datenmodell">
        <CodeBlock maxHeight={420}>{`// src/data/caravans.ts (neu, nur Daten)
interface CaravanSpec {
  id: 'kip_shelter' | 'eriba_touring_530' | 'fendt_tendenza_550';
  name: string; brand: string;
  massReadyKg: number; maxMassKg: number; optionalMaxMassKg?: number;
  noseLoadMaxKg: number; lengthM: number; widthM: number; heightM: number;
  deltaCdA: number; comfort: number; wishPayloadKg: number;
  rentPerDayEur: number; listPriceEur: number; ferryLengthClass: 'upTo5m' | 'upTo8m';
  modelKey: string; spriteKey: string;
}

// src/data/distilleries.ts (neu)
interface DistillerySpec {
  id: string; name: string; region: 'lowlands' | 'highlands' | 'speyside' | 'skye';
  nodeId: string; detourKm: number; tourMinutes: number; lastTourHour: number;
  closedWeekdays: number[]; feeGbp: number; scoreBonus?: number; card: string; sourceUrl: string;
}
// Gebühr: zieht vom Budget ab, nicht von der Kostenwertung. Dalmore: scoreBonus 30
// Ladepunkte bekommen optional { fictional?: boolean; legend?: string } für Dounreay
// Bestenliste: zuerst nur lokal (localStorage), boardId für online erst in P6

// src/data/routes/scotlandTour.ts (neu): Knoten, Kanten mit roadType
type RoadType = 'motorway' | 'dual_carriageway' | 'single_carriageway' | 'single_track' | 'ferry' | 'shuttle';
type DriveMode = 'calm' | 'fast';   // Hinter Lkw bzw. Gemütlich / Schnellstmöglich
// src/data/driveModes.ts (neu): Tempo, Limit, Bußgeld und Blitzer-Chance je Land und Straßentyp,
// BE/FR abhängig von Gespannmasse <= 3.500 kg, single_track ohne Modus
// fastSpeed = min(Limit + 5, 115), DE fest 107, UK Autobahn 100; über Limit gibt es Blitzer-Chance

// types.ts (Erweiterungen)
LevelConfig += { returnRouteOptions?: RouteOption[]; tour?: TourConfig;
                 caravanIds?: string[]; holidayDays?: 14 }
LevelRouteLegSpec += { roadType?: RoadType; country?: 'DE' | 'NL' | 'BE' | 'FR' | 'UK'; a9Section?: boolean;
                       fixedMinutes?: number; drivesOnLeft?: boolean }
ScoringWeights += { whisky?: number }
TripPlan += { caravanId?: string; packedItemIds?: string[]; tourDayPlans?: TourDayPlan[];
              driveModes?: Record<string, DriveMode> }   // je Etappe, Standard 'calm'
RunState += { currentDriveMode: DriveMode; fines: { country: string; amount: number }[]; dayIndex; caravanMassKg; visitedDistilleryIds: string[]; dogNeed; campsiteId? }

// src/sim/Towing.ts (neu): payload(), comboStatus(), towingConsumption(), nightRecovery()
// src/sim/TourDays.ts (neu): Tageswechsel, Besuch beendet Tag, Wochentage, Stellplatz-Laden

// src/data/crossings.ts (neu, Quelle und Prüfdatum je Eintrag)
interface CrossingSpec {
  id: 'dfds_ijm_ncl' | 'dfds_ncl_ijm' | 'leshuttle_fr_uk' | 'leshuttle_uk_fr';
  kind: 'ferry' | 'shuttle'; departuresLocal: string[];   // DFDS ['17:30'] bzw. ['17:00']
  checkInCloseMin: number;          // DFDS 45, LeShuttle 60
  flexBeforeMin?: number; flexAfterMin?: number;   // LeShuttle Standard 60 / 60
  missPolicy: 'next_day_new_ticket' | 'next_departure';
  missCostEur: [number, number]; missStress: number; sourceUrl: string; checkedAt: string;
}
// src/sim/CrossingRisk.ts (neu): bufferMinutes(), missProbability(seed), resolveArrival()
//   allgemein gebaut, Level 7 (ferryDeadlineMinutes) kann es später nutzen

// src/data/caravans.ts: emptyOnlyCombos = [['mg4_standard','kip_shelter'], ['tesla_model_3_highland','eriba_touring_530']]
//   je Eintrag realOverweightEmptyKg (60 bzw. 10) und carLuggageMaxKg (80 bzw. 100)
// Towing.comboStatus(): 'ok' | 'tight' | 'emptyOnly' | 'blocked'
// src/data/weightFines.ts (neu): Stufen DE und UK mit Quelle; src/sim/WeightCheck.ts: overloadPct(), check(seed)
// CaravanSpec += { hitchToAxleM: number; jackknifeDeg: number; sweepClass: 'short' | 'mid' | 'long' }
// src/sim/TrailerKinematics.ts (neu, ohne Phaser): step(phi, omegaCar, v, D, h, dt), critAngle(), offTrack(R)
// src/sim/Manoeuvres.ts (neu): grade(contacts, jackknife, moves, time) -> 'clean' | 'ok' | 'slow' ...
// src/phaser/TrailerRig.ts (neu): Sprite, Kapsel und Knickwinkel-Anzeige des Wohnwagens in CityDriveScene
// ChargingBay: isTrailerParked(bay, rig) neben isRearParked
// RunState += { crossingOutcomes: {...}[]; manoeuvres: { place: string; grade: string }[];
//               caravanDamageEur: number; caravanLoadKg: number; weightChecks: {...}[] }`}</CodeBlock>
        <BulletList items={[
          "Getrennte Rückwege für Level 4: Der heutige Mechanismus (`levelHasReturnRoutes`) setzt gespiegelte Kanten mit `reverse` voraus. Glasgow liegt aber nicht auf dem Hinweg. Deshalb kommen eigene `returnRouteOptions` dazu. Die bestehenden Level bleiben unverändert.",
          "Fähre und Tunnel werden echte Etappen mit fester Dauer und ohne Energieverbrauch. Heute ist `edge_amsterdam_newcastle` eine 530-km-Fahrkante mit 65 km/h.",
          "Für Level 6 ersetzt `trailerWeightKg` später das Wohnwagen-System. Das gehört nicht zu diesem Umfang.",
          "Alle Module bleiben unter 300–500 Zeilen (AGENTS.md Regel 3). Daten und Logik bleiben getrennt."
        ]} />
      </Section>

      <Section heading="UI-Screens">
        <Steps steps={[
          { title: "Gespann", detail: "Drei Wohnwagenkarten im bestehenden 3D-Showroom-Stil mit Masse, Zuladungsbalken für das aktuelle Auto, Komfort und geschätztem Verbrauch. Gesperrte Karten zeigen die Erklärung und „Welches Auto passt?“." },
          { title: "Packliste", detail: "Gegenstände mit Gewicht und Komfort (Vorzelt, Mückennetz, Grill, Hundekorb, Frischwasser, zweite Gasflasche). Ein Balken springt bei Überladung auf Rot." },
          { title: "Anreise und Abreise", detail: "Zwei nebeneinanderliegende Karten für Tunnel und Fähre, getrennt für Hin- und Rückweg wie heute in Level 1. Dazu die Hunde-Checkliste und die ETA. Bei der Fähre ein Schieber für die Abfahrtszeit mit Puffer, Ampel und Verpass-Risiko, beim Tunnel Check-in-Frist und Flex-Fenster." },
          { title: "Rangier-Bild", detail: "In der Top-down-Fahrszene: Knickwinkel-Anzeige mit Warnbereich, Zielrahmen (Parzelle, Spur, Kupplung), Zähler für Züge, Tasten für Aussteigen und Einweisen. Nach dem Manöver eine kurze Note mit Kommentar der Frau." },
          { title: "Tourtage", detail: "Waagrechte Tagesleiste. Jede Karte enthält Etappe, Single-Track-km, Lader, Wahl der Destillerie mit letzter Tour und Wochentag sowie Wahl des Stellplatzes." },
          { title: "Fahrmodus", detail: "Ein Schalter mit zwei Stellungen im Planer je Etappe und im Fahrbild. Er zeigt Tempo, Verbrauch, Zeit und Blitzer-Risiko des Modus. Auf Single-Track ist er ausgeblendet." },
          { title: "Destillerie-Karte", detail: "Modal nach dem Besuch mit Pixelbild, Region, Vorstellungstext, Quelle und Stempel im Whisky-Pass." },
          { title: "Ergebnis", detail: "Whisky-Pass mit allen Stempeln, sechs Teilwertungen und dem Gespann-Fazit." }
        ]} />
      </Section>

      <Section heading="Phasen und PRs" caption="Jede Phase hat einen eigenen Branch, Codex in einem eigenen Worktree, die Doku-Checkliste und keinen Upstream-PR ohne dein Go. Das Modell wählst du vor jedem Lauf.">
        <Table
          columns={["Phase", "Inhalt", "Ergebnis", "Größe"]}
          rows={[
            ["P0 Daten und Simulation", "caravans (Miete), distilleries (inkl. Speyside, Dalmore-Bonus), scotlandTour, Towing mit kalibrierter Formel, TourDays (fest 14 Tage, Juni), Fahrmodi mit Limits und Bußgeldern je Land, crossings und CrossingRisk, TrailerKinematics ohne Phaser, Grenzfälle `emptyOnly` und Gewichtskontrolle mit Bußgeldern, Typ-Erweiterungen, Tests", "Level bleibt `playable: false`", "mittel"],
            ["P1 Planer", "Gespann und Miete, Packliste, Anreise und Abreise (DFDS oder Tunnel) mit Puffer, Ampel und Verpass-Risiko, Schild „Nur leer“ und roter Überladen-Balken, Tourtage, Kartenkanten Schottland und Fähre", "Planbar mit Vorschau-URL", "groß"],
            ["P2 Mehrtagesfahrt", "Tagesablauf, Stellplatz-Laden, Besuch beendet Tag, Fähre und Tunnel als Sequenz mit Countdown und Folgen bei Verspätung (Fähre weg oder nächster Zug), Gewichtskontrolle als Event, Linksverkehr, Fahrmodus-Schalter, Blitzer-Event, Events, Midges", "Durchspielbar (Single-Track vorläufig als einfache Etappe)", "sehr groß"],
            [{ text: "P2b Rangieren mit Gespann (neu)", tone: "warning" }, "TrailerRig in den Top-down-Fahrszenen: Knick-Physik, Querschlagen, Kollision des Wohnwagens, Rangier-Bild und Note. Neue Layouts: DFDS-Terminal IJmuiden mit Deck, LeShuttle-Terminal mit Wagen, drei Parzellentypen, Destillerie-Parkplatz, Ankuppeln an der Ladesäule. Hilfen und Rückfahr-Assistent.", "Alle Rangierstellen spielbar, mit Vorschau-URL je Ort", "groß"],
            ["P3 Single-Track-Szene", "Eigene Szene mit Highland-Kulisse, Ausweichbuchten, Gegenverkehr, Zurücksetzen mit der Gespann-Physik aus P2b, Rinder und Schafe, Juni-Licht", "Single-Track spielt sich eigenständig", "groß"],
            ["P4 Grafik", "Wohnwagen-GLBs und Top-down-Sprites, Gespann im Fahrbild, Destilleriegebäude, Wahrzeichen, Dounreay-Säule", "Fertige Optik", "groß"],
            ["P5 Wertung, lokale Bestenliste, Testbetrieb", "Whisky-Formel, Dalmore-Bonus, Whisky-Pass, lokale Bestenliste auf dem Gerät, Balancing aller Gespanne, Doku, Release-Eintrag nach deinem Wort", "Spielbar im Testbetrieb, ohne Worker-Änderung", "mittel"],
            [{ text: "P6 Online-Bestenliste (nicht vergessen)", tone: "warning" }, "Board `eroadtrip_l4` in `cloudflare-worker/worker.js`, `boardId` im Level setzen", "Nur nach Freigabe von allem anderen und deinem ausdrücklichen Go, weil der Merge den Worker automatisch deployt", "klein"]
          ]}
        />
        <Callout tone="warning" lead="Nicht vergessen: P6">
          Die Online-Bestenliste ist der letzte Schritt und steht als offener Punkt in HANDOFF.md, bis sie erledigt ist. Ich frage dich vorher ausdrücklich, weil ein Merge auf main den Worker automatisch deployt.
        </Callout>
      </Section>

      <Section heading="Assets">
        <Table
          columns={["Asset", "Weg", "Lizenz"]}
          rows={[
            ["3 Wohnwagen-GLBs", "Eigenes Low-Poly in Blender auf der Box nach Maßen und Fotos. Wohnwagen sind einfache Formen. Für den Eriba kannst du eigene Fotos liefern.", "eigene Arbeit, keine Fremdlizenz"],
            ["Top-down-Sprites Gespann", "Aus denselben GLBs gerendert (4× HiDPI, webp) wie die Autos, mit Deichsel-Drehpunkt", "eigene Arbeit"],
            ["Destilleriegebäude", "Pixel-Prozedur mit Pagodendach, weißen Mauern und Lagerhäusern", "eigene Arbeit"],
            ["Wahrzeichen", "Edinburgh Castle, Dounreay-Kugel, Skye Bridge, Eilean Donan, Glenfinnan-Viadukt, Fähre, LeShuttle-Wagen", "eigene Arbeit"],
            ["Single-Track-Szene", "Eigene Kulisse in Ebenen: Berge (Suilven, Stac Pollaidh, Cuillin), Lochs und Meeresbuchten, Moor mit Wollgras und Ginster, Steinbrücken, Trockenmauern, Leuchtturm, rote Telefonzelle, Passing-Place-Schilder, Schafe, Hochlandrinder, Gegenverkehr (Wohnmobil, Traktor, Postauto), Juni-Abendlicht", "eigene Arbeit"],
            ["Dounreay-Ladesäule", "Kleine grüne Retro-Säule im 60er-Stil vor der Reaktorkugel", "eigene Arbeit"],
            ["Rangier-Layouts", "DFDS-Terminal IJmuiden und Fahrzeugdeck, LeShuttle-Terminal und einstöckiger Wagen, Parzellen (Durchfahrt, Standard, Hecke), Destillerie-Parkplatz, Ladesäule mit Abstellfläche. Im Stil der bestehenden Stadtpläne.", "eigene Arbeit"],
            ["Optional Sketchfab", "Nur wenn ein exaktes Modell existiert (Identitätsregel aus CREDITS.md). Du lädst herunter, Eintrag in CREDITS.md.", "CC BY oder BY-NC ist ok, weil nicht kommerziell"]
          ]}
        />
      </Section>

      <Section heading="Risiken">
        <BulletList items={[
          "Umfang: Die Mehrtagesfahrt ist ein neues Kernsystem. Ich schlage vor, sie mit den Tagen auf Schritt-für-Schritt-Etappen der heutigen Engine aufzubauen, nicht mit einer zweiten Engine.",
          "Worker: Die Online-Bestenliste `eroadtrip_l4` braucht eine Änderung in `cloudflare-worker/worker.js`, und ein Merge auf main deployt sie automatisch. Deshalb startet Level 4 mit lokaler Bestenliste ohne `boardId`. Die Online-Bestenliste kommt als P6 zuletzt, nur mit deinem Go.",
          "Single-Track-Szene: Eine zweite Fahrszene ist zusätzlicher Code. Sie nutzt deshalb den Etappen-Rhythmus und das Wetter der bestehenden Engine, nur Darstellung und Ausweich-Mechanik sind neu.",
          "Mietpreise und Juni-Zeiten sind Spielwerte. Echte Preise schwanken stark, deshalb nur als Spannen mit Datum in den Daten.",
          "Fakten veralten: Clynelish ist im Lauf von 2026 zugegangen. Touren und Preise deshalb nur als Spielwerte, mit Quellen und Datum in den Daten.",
          "Balancing: Den Tendenza ziehen vier Autos, aber MG4, Model S, ID. Polo, Model 3 und Taycan nicht. Der XPeng hat nur 59 kg Zuladung. Die gesperrte Karte und „Welches Auto passt?“ müssen das gut erklären.",
          "Fahrmodi: Auf der Autobahn spart Schnellstmöglich nach dem Laden nur wenige Minuten. Das ist realistisch, darf sich aber nicht nutzlos anfühlen. Das Spiel zeigt deshalb vor jeder Etappe Ankunftszeit und Ladestopps für beide Modi an.",
          "Bundle und Ladezeit: drei weitere GLBs. Ziel unter 1 MB pro Modell.",
          "Testlaufzeit: Der Mehrtagesablauf braucht schnelle Simulationstests ohne Phaser.",
          "Ehrlichkeit bei den Grenzfällen: Das Spiel duldet MG4 + Kip, obwohl das real auch leer zu schwer ist. Die Info-Karte sagt das offen, damit niemand es für echt erlaubt hält.",
          "Rangieren kann frustrieren: Rückwärts mit Anhänger ist schwer, auf dem Handy erst recht. Deshalb Hilfen, Rückfahr-Assistent und eine Übungsfläche vor der Abreise. Das Ziel ist fordernd, aber nicht quälend. Das entscheidet der Playtest.",
          "Arcade-Steuerung: Die heutige Drehrate (2,75 rad/s) ist für ein Gespann viel zu hoch. Deckel und Tempo-Grenzen müssen sich trotzdem wie das bekannte Auto anfühlen.",
          "Code-Größe: `CityDriveScene.ts` hat schon 1.760 Zeilen. Die Gespann-Logik darf dort nicht hinein, sie kommt in eigene Module. Sonst wird die Szene unwartbar.",
          "Geometrie: Kupplung-bis-Achse ist geschätzt. Die Werte werden vor P2b aus Datenblättern oder Fotos nachgemessen, sonst stimmen Kipppunkt und Schleppkurve nicht.",
          "Fährdeck: Wie DFDS Gespanne genau aufstellt, ist nur grob belegt (selbst fahren, Einweiser, Parkkarte). Das Deck-Layout ist Spiel und als solches markiert.",
          "Regeln veralten: LeShuttle hat die Ticket-AGB am 16.03.2026 geändert. Fristen und Folgen deshalb mit Quelle und Prüfdatum in `crossings.ts`.",
          "Lizenzen: Die Auto-GLBs sind teils CC BY-NC(-SA). Bei eigenen Wohnwagen-Modellen gibt es kein neues Risiko."
        ]} />
      </Section>

      <Section heading="Testplan">
        <BulletList items={[
          "Kombi-Matrix: alle 9 Autos × 3 Wohnwagen gegen die Tabelle oben, einschließlich der Grenzfälle MG4 + Kip und Model 3 + Eriba (`emptyOnly`, Wohnwagen-Zuladung 0 kg) und XPeng mit Tendenza (59 kg, knapp über der 50-kg-Sperre). Keine weitere Kombination wird durch die Grenzfälle frei.",
          "Grenzfälle: Packkomfort fest 0,4 und +1 Stress pro Morgen. Gepäck im Auto höchstens 80 kg (MG4) bzw. 100 kg (Model 3). 25 kg im Kip ergeben 5 % (kein Bußgeld), 50 kg 10 % (DE 10 €, UK £100), 100 kg 20 % (DE 35 €, UK £300). Bei Überladung folgt immer das Weiterfahrtverbot mit 90 Min. und +15 Stress. Kontrollchancen mit festem Seed reproduzierbar, ohne Überladung keine Strafe.",
          "Verbrauch der Grenzfälle (± 0,2): MG4 + Kip 20,7 / 28,1 / 16,3 / 22,7, Model 3 + Eriba 19,9 / 26,7 / 16,0 / 21,8. Beide fahren in BE/FR Schnellstmöglich 115 km/h.",
          "Verbrauch: Bei gleichmäßig 100 km/h ohne Windschatten ergibt Model Y LR mit Eriba 27,5 ± 0,3 kWh/100 km (Michis SR 25,0 plus 10 %). Hinter Lkw spart der Windschatten 8 ± 1 %. Model Y mit Eriba: hinter Lkw 21,8, Schnellstmöglich UK 28,9. Level 6 bleibt unverändert.",
          "Fahrmodi: Tempo je Land und Straßentyp laut Tabelle. Schnellstmöglich ist nie mehr als 7 km/h über dem Gespann-Limit und nie schneller als 115 km/h. Leichte Gespanne in BE und FR fahren 115 ohne Blitzer-Chance. BE und FR wechseln bei 3.500 kg Gespannmasse. Single-Track hat keinen Schalter.",
          "Blitzer: Im Modus Hinter Lkw bzw. Gemütlich nie. Bei Schnellstmöglich mit der Chance laut Tabelle, mit festem Seed reproduzierbar. Das Bußgeld zählt in Budget und Kostenwertung, dazu +6 Stress.",
          "Kosten: Eintritte und Whiskyflaschen senken das Budget, die Kostenwertung bleibt gleich. Die Wohnwagenmiete zählt in die Kostenwertung.",
          "Dalmore: mit Tour +30 Punkte und ein Stempel mehr, ohne Tour kein Bonus. Kappung bei 1.000 greift danach.",
          "Bestenliste: Einträge landen nur lokal. Es gibt keinen Netzwerkaufruf und keine `boardId`, bis P6 freigegeben ist.",
          "Dounreay: Laden kostet 0 €, der Ladepunkt hat `fictional: true`, im Spiel erscheint der Legendentext.",
          "Tagesregeln: Nach dem Besuch ist keine Fahrt mehr möglich, Ankunft nach der letzten Tour bedeutet keinen Stempel, sonntags kein Old Pulteney und kein Wolfburn.",
          "Überfahrt: DFDS-Check-in schließt 16:45 (IJmuiden) bzw. 16:15 (North Shields, Ortszeit). Ankunft 16:44 kommt mit, 16:46 verpasst die Fähre: neuer Tag, neues Ticket, Stress und ein Tourtag weniger. LeShuttle: 61 Min. vor Abfahrt normal, 59 Min. vorher bis 59 Min. danach nächster Zug ohne Kosten, ab 60 Min. danach neues Ticket.",
          "Verpass-Risiko: Mit festem Seed liefert CrossingRisk die Tabelle (30/60/90/120/180 Min. Puffer: 41/14/5/3/0,4 %) auf ±1 Prozentpunkt. Ampel rot unter 90, gelb ab 90, grün ab 120 Min.",
          "Level 7 bleibt unverändert: `ferryDeadlineMinutes` und die Szene `ferry_denmark` verhalten sich wie vorher (Snapshot).",
          "Gespann-Physik: Vorwärts geht ein Knick von 30° gegen 0. Rückwärts ohne Lenken wächst er. Kipppunkt Kip 51 ± 2°, Eriba 69 ± 2°, Tendenza auf 70° gekappt. Schleppkurve bei 8 m: 0,46 / 0,92 / 1,65 m (± 0,05).",
          "Rangier-Note: kein Kontakt und höchstens Zielzüge gibt Sauber mit −4 Stress und Lob. Kontakt ab 15/35/70 px/s gibt 80/300/700 €. Querschlagen gibt +8 Stress und 150 €. Kaution höchstens 1.000 € pro Miete. Mit Einweisen oder Assistent nie Sauber.",
          "Fahrszenen: Rückwärts mit Gespann nie schneller als 46 px/s. LeShuttle-Wagen nur vorwärts. Fährdeck: Stopp 0,5–1 m hinter dem Vordermann zählt als richtig.",
          "Hin- und Rückweg unabhängig in allen vier Kombinationen (DFDS oder Tunnel). Der Urlaub ist immer genau 14 Tage. Der Linksverkehr schaltet an der richtigen Etappe.",
          "Hunderegeln: Bandwurm-Fenster 24–120 h, gemessen an der Ankunft in GB.",
          "Wertung: Whisky hat 30 % Gewicht, die Summe der Gewichte ist 1. Level 1 bis 3 bleiben punktgleich (Snapshot).",
          "Release-Test: keine Spoiler, kein Werkzeugname, Autor Michi, Modell im Nutzerformat.",
          "Manuell: Vorschau-URLs auf den Fork-Pages, Hoch- und Querformat, hell und dunkel. Ich lese die Screenshots selbst, bevor ich sie für gut befinde.",
          "Pro Lauf: `npm run typecheck`, `npm run build`, `node --check dist/e-roadtrip.js`, `npm test`."
        ]} />
      </Section>

      <Section heading="Doku und Regeln">
        <BulletList items={[
          "Jeder Lauf hängt die Doku-Checkliste an. Architecture.md (englisch) bekommt Modulübersicht, Simulationsregeln, Stellschrauben und genau einen Changelog-Eintrag pro PR. HANDOFF.md bekommt §1-Zeile und Session-Eintrag.",
          "Codex committet nicht. Ich committe, trage SHAs nach und hole den Issue- und PR-Check nach.",
          "Locks nur in HANDOFF, nie auf main.",
          "Keine Version ohne dein Wort. Beim Release ein Feature-Eintrag mit 3–5 spoilerfreien Stichpunkten, Autor Michi.",
          "Kein POST an die Live-API, kein Worker-Deploy, keine GitHub-Kommentare ohne Go.",
          "P6 Online-Bestenliste steht als offener Punkt in HANDOFF.md, bis sie mit deinem Go erledigt ist."
        ]} />
      </Section>

      <Section heading="Entscheidungen (07.12.2026)" caption="Michis Antworten auf die 13 offenen Fragen und die Nachträge zu den Fahrmodi, und wo sie im Plan stehen.">
        <Table
          columns={["#", "Frage", "Entscheidung", "Auswirkung im Plan"]}
          rows={[
            ["1", "Tendenza auflasten?", "Serie, 1.700 kg", "Keine Auflastung, ID.7 behält 259 kg Zuladung"],
            ["2", "Kip auflasten?", "Serie, 750 kg", "190 kg Zuladung"],
            ["3", "Kaufen oder mieten?", "Pro Tour mieten", "Miete pro Tag (60, 90 oder 125 €), zählt in die Kosten"],
            ["4", "Reisezeit", "Juni", "Neuer Abschnitt Reisezeit Juni: Licht, Midges, Öffnungszeiten, Preise"],
            ["5", "Zweite Fähre?", "Nur bei klarer Wahl", "P&O Hull geprüft, für Schottland nur schlechter. Es bleiben DFDS und Eurotunnel."],
            ["6", "Urlaubslänge", "Fest 14 Tage", "`holidayDays: 14`, keine Auswahl"],
            ["7", "Tourgebühren", "Nicht in der Wertung", "Gehen vom Budget ab, aber nicht in die Kostenwertung"],
            ["8", "Single-Track", "Eigene Szene", "Neue Phase P3 und eigene Assets"],
            ["9", "Dounreay", "Kleine Legende", "Legendentext im Spiel, im Plan fiktiv"],
            ["10", "Bestenliste", "Zuerst lokal", "P5 lokal im Testbetrieb, P6 online zuletzt mit Go (nicht vergessen)"],
            ["11", "Kalibrierung", "Model Y SR + Eriba 25,0 bei 100 km/h, LR +10 %", "ΔCdA neu, alle Verbräuche und Reichweiten neu berechnet"],
            ["12", "Speyside", "Drin lassen", "Fünf Speyside-Destillerien zur Wahl"],
            ["13", "Dalmore", "Drin lassen, mit Bonus", "+30 Punkte im Endscore"],
            ["14", "Tempo", "Kein freies Tempo, zwei Fahrmodi je Etappe", "Neuer Abschnitt Fahrmodi, Formeln, Verbrauch, UI, Datenmodell und Tests angepasst"],
            ["15", "Schnellstmöglich", "Leicht zu schnell, mit kleiner Blitzer-Chance: DE 107, UK 100 bzw. 85, sonst Limit plus 5", "Bußgelder je Land mit Quelle"],
            ["16", "Obergrenze (07.12.2026)", "Mit Wohnwagen nie über 115 km/h, auch wo erlaubt", "Schnellstmöglich = min(Limit + 5, 115), DE 107. Leichte Gespanne in BE und FR fahren 115, legal und ohne Bußgeld."],
            ["17", "Landstraße Schottland (07.12.2026)", "Gemütlich bleibt 64 km/h (40 mph)", "„Hinter Lkw, Traktor oder Wohnmobil“, klarer Abstand zu 85 km/h. Lkw-Limit steigt am 1.4.2027 auf 50 mph, das ändert die 64 nicht."],
            ["18", "Fähre gegen Tunnel (07.12.2026)", "Fähre mit echtem Verpass-Risiko, Tunnel fast ohne", "Neuer Abschnitt Überfahrt-Risiko: echte Fristen (DFDS 45 Min., LeShuttle 60 Min. plus Flex-Fenster), Folgen, Risiko-Tabelle, Anzeige im Planer, CrossingRisk in P0 bis P2, Tests"],
            ["19", "Rangieren (07.12.2026)", "Kernmechanik in den Top-down-Fahrszenen, vor allem rückwärts", "Neuer Abschnitt Rangieren: Knick-Physik, Querschlagen, Schwierigkeit je Wohnwagen, Rangierstellen, Lob, Stress und Kaution. Neue Phase P2b, Risiken und Tests"],
            ["20", "Grenzfall-Gespanne (07.12.2026)", "MG4 Standard + Kip und Model 3 + Eriba erlaubt, aber ohne Zuladung im Wohnwagen", "Alles ins Auto, Packkomfort minimal, Packstress. Gepäck im Wohnwagen riskiert Bußgeld (echte Sätze DE und UK) und Weiterfahrtverbot. Leermasse an bzw. über der Grenze ist im Spiel geduldet (Spielstil, offen markiert)."],
            ["21", "Model Y Standard Range (07.12.2026)", "Kein zehntes Auto", "Bringt keinen zusätzlichen Spielspaß. Die Kalibrierung bleibt: dein SR mit Eriba 25,0 kWh/100 km, das LR im Spiel +10 %."],
          ]}
        />
        <Text>Geprüft am 07.12.2026: Rosyth–Zeebrugge fährt seit dem 15.12.2010 keine Passagiere mehr, die Frachtfähre endete 2018. Bei 8 Doors sind es laut Legende sieben Söhne plus Jan de Groot, also acht Türen. Wolfburn wurde 1821 von William Smith gegründet. Offen ist nur noch deine Freigabe des Plans.</Text>
      </Section>

      <Section heading="Quellen">
        <LinkCards links={[
          { title: "Kip Shelter: technische Daten", site: "kipcaravans.nl", href: "https://kipcaravans.nl/de/shelter/" },
          { title: "ERIBA Preisliste 2027 mit technischen Daten", site: "eriba.com", href: "https://www.eriba.com/eriba/drucksachen/preislisten/caravans/eriba-caravans-de_de.pdf" },
          { title: "Fendt Katalog 2026 (Massen Tendenza und Diamant)", site: "fendt-caravan.com", href: "https://www.fendt-caravan.com/fileadmin/downloads/2026/20252163_Fendt_EU_Katalog_IT_Internet_DE.pdf" },
          { title: "Fendt Diamant Saison 2026, Preise", site: "presse.fendt-caravan.com", href: "https://presse.fendt-caravan.com/pressreleases/diamant-saison-2026-fendt-caravan-3391373" },
          { title: "Fendt Tendenza Saison 2026, Preise", site: "presse.fendt-caravan.com", href: "https://presse.fendt-caravan.com/pressreleases/tendenza-saison-2026-fendt-caravan-3391364" },
          { title: "Fendt Tendenza 550 SG: aktuelle Daten", site: "fendt-caravan.com", href: "https://www.fendt-caravan.com/tendenza/550-sg.html" },
          { title: "ERIBA Chronik", site: "eriba.com", href: "https://www.eriba.com/de/de/markenwelt/eriba-chronik" },
          { title: "ID.7 Tourer GTX technische Daten", site: "volkswagen.at", href: "https://www.volkswagen.at/id7-tourer/id7-tourer-gtx/technische-daten/gtx-4motion" },
          { title: "ID. Polo Anhängelast", site: "volkswagen-newsroom.com", href: "https://www.volkswagen-newsroom.com/de/der-neue-id-polo-international-media-drive-20668/antriebsversionen-und-fahrwerte-20669" },
          { title: "Model Y Bedienungsanleitung (Anhängelast)", site: "tesla.com", href: "https://www.tesla.com/ownersmanual/modely/de_de/Owners_Manual.pdf" },
          { title: "MG4 Launch (500 kg)", site: "mgmotor.eu", href: "https://www.mgmotor.eu/media-centre/press-releases/mg4-electric-celebrates-its-european-launch" },
          { title: "Kia EV6 Usability (1.600 kg)", site: "kiapressoffice.com", href: "https://www.kiapressoffice.com/releases/1345" },
          { title: "Taycan Turbo: keine Anhängelast", site: "ev-database.org", href: "https://ev-database.org/car/1229/Porsche-Taycan-Turbo" },
          { title: "LeShuttle: Caravans und Gas", site: "leshuttle.com", href: "https://www.leshuttle.com/uk-en/travelling-with-us/travelling-with-different-vehicles/caravans-campervans-and-trailers" },
          { title: "LeShuttle: Reisen mit Haustier", site: "leshuttle.com", href: "https://www.leshuttle.com/uk-en/travelling-with-us/travelling-with-pets" },
          { title: "Tunnelpreise mit Caravan (inoffiziell)", site: "channeltunnelcost.com", href: "https://channeltunnelcost.com/caravan-channel-tunnel-cost/" },
          { title: "DFDS: Check-in und Boarding (45 Min.)", site: "dfds.com", href: "https://www.dfds.com/en-gb/passenger-ferries/passenger-information/check-in-and-boarding" },
          { title: "DFDS: verpasste Abfahrt ohne Erstattung", site: "dfds.com", href: "https://www.dfds.com/pl-pl/promy-pasazerskie/informacje-dla-pasazerow/przygotowanie-do-podrozy" },
          { title: "Amsterdam–Newcastle: Check-in-Fristen", site: "amsterdamnewcastle.com", href: "https://www.amsterdamnewcastle.com/check-in/" },
          { title: "Amsterdam–Newcastle: Caravans und Wohnmobile", site: "amsterdamnewcastle.com", href: "https://www.amsterdamnewcastle.com/motorhome/" },
          { title: "Camper-Bericht: an Bord in IJmuiden", site: "metdecamper.nl", href: "https://metdecamper.nl/metdecamper/2019/09/01/het-schip-in-voor-schotland/" },
          { title: "LeShuttle: Ticket-AGB ab 16.03.2026", site: "leshuttle.com", href: "https://www.leshuttle.com/getmedia/5371089f-c225-47c4-a55a-902222f7eb0b/UK-Ticket-Terms-and-Conditions-Valid-from-16-March-2026.pdf" },
          { title: "LeShuttle: Ablauf am Reisetag", site: "leshuttle.com", href: "https://www.leshuttle.com/uk-en/travelling-with-us/before-you-go/on-the-day" },
          { title: "LeShuttle: einstöckige Wagen für Gespanne", site: "leshuttle.com", href: "https://www.leshuttle.com/uk-en/travelling-with-us/travelling-with-different-vehicles" },
          { title: "BKatV Tabelle 3: Überladung und Anhängelast", site: "gesetze-im-internet.de", href: "https://www.gesetze-im-internet.de/bkatv_2013/anhang_2.html" },
          { title: "KBA: Punkte bei Überschreiten der Anhängelast", site: "kba.de", href: "https://www.kba.de/DE/Themen/ZentraleRegister/FAER/Punktekatalog/achslast_gesamtgewicht_anhaengelast_fahrlaessig.html" },
          { title: "DVSA: Bußgelder bei Übergewicht", site: "gov.uk", href: "https://www.gov.uk/government/publications/guide-to-graduated-fixed-penalties-financial-deposits/dvsa-roadside-checks-fines-and-financial-deposits" },
          { title: "Fixed Penalty Order 2000, Tabelle 5", site: "legislation.gov.uk", href: "https://www.legislation.gov.uk/uksi/2000/2792/schedule/2/paragraph/5" },
          { title: "DVSA-Sanktionspolitik bei Privatfahrern (Zusammenfassung)", site: "mamm.app", href: "https://mamm.app/blog/motorhome-payload-uk-weights-licences-weighbridges" },
          { title: "MG4 Standard: Gewichte, Anhänge- und Stützlast", site: "adac.de", href: "https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/mg/mg4/1generation/328710/" },
          { title: "Warum kurze Anhänger rückwärts schwerer sind", site: "thetrailerparker.com", href: "https://thetrailerparker.com/short-vs-long-trailers.html" },
          { title: "DFDS Amsterdam–Newcastle", site: "dfds.com", href: "https://www.dfds.com/en/passenger-ferries/ferry-crossings/ferries-to-uk/amsterdam-newcastle" },
          { title: "Preise Amsterdam–Newcastle", site: "amsterdamnewcastle.com", href: "https://www.amsterdamnewcastle.com/prices/" },
          { title: "Caravanpreise DFDS 2027 (Scan Britain)", site: "scanbritain.nl", href: "https://scanbritain.nl/overtochten/Overtochten%20DFDS%20IJmuiden%20-%20Newcastle%202027.html" },
          { title: "P&O Hull–Rotterdam", site: "poferries.com", href: "https://www.poferries.com/en/routes/hull-to-rotterdam" },
          { title: "Hund nach GB: Bandwurmbehandlung", site: "gov.uk", href: "https://www.gov.uk/bring-pet-to-great-britain/tapeworm-treatment-dogs" },
          { title: "UK Tempolimits", site: "gov.uk", href: "https://www.gov.uk/speed-limits" },
          { title: "Highway Code, Single-Track (Regel 155)", site: "gov.uk", href: "https://www.gov.uk/guidance/the-highway-code/general-rules-techniques-and-advice-for-all-drivers-and-riders-103-to-158" },
          { title: "Tempolimits Gespanne Europa", site: "acv.de", href: "https://www.acv.de/ratgeber/reisen/caravan-camping/wohnwagen-fahren-die-wichtigsten-regeln-in-europa" },
          { title: "Caravan Club: EV-Laden am Stellplatz", site: "caravanclub.co.uk", href: "https://www.caravanclub.co.uk/uk-holidays/uk-sites/club-campsites/facilities-on-club-sites/electric-vehicle-charging/" },
          { title: "Dounreay DFR", site: "world-nuclear.org", href: "https://world-nuclear.org/nuclear-reactor-database/details/Dounreay-DFR" },
          { title: "Lader bei Thurso", site: "triptotem.com", href: "https://triptotem.com/ev-charging/thurso" },
          { title: "Bealach na Bà", site: "driverods.com", href: "https://driverods.com/blog/bealach-na-ba-guide" },
          { title: "Glenfinnan-Fahrplan 2026", site: "nts.org.uk", href: "https://ntswebstorage01.blob.core.windows.net/nts-web-assets-production/downloads/Glenfinnan-Car-Free-Visit-Timetable-Summer-2026.pdf" },
          { title: "Skye Bridge mautfrei", site: "bbc.co.uk", href: "https://newsimg.bbc.co.uk/1/hi/scotland/4112085.stm" },
          { title: "Glenkinchie", site: "malts.com", href: "https://www.malts.com/en/distilleries/glenkinchie" },
          { title: "Dalwhinnie Tour", site: "malts.com", href: "https://www.malts.com/en/experiences/dalwhinnie-classic-distillery-tour" },
          { title: "Tomatin", site: "scotchwhisky.com", href: "https://scotchwhisky.com/whiskypedia/1901/tomatin/" },
          { title: "Glenfiddich", site: "scotchwhisky.com", href: "https://scotchwhisky.com/whiskypedia/1856/glenfiddich/" },
          { title: "Glen Ord", site: "distillerytours.scot", href: "https://www.distillerytours.scot/distilleries/glen-ord-distillery-visitor-centre" },
          { title: "The Dalmore: Geschichte", site: "thedalmore.com", href: "https://www.thedalmore.com/en/our-world/history-of-the-dalmore/" },
          { title: "The Dalmore: Besuche", site: "thedalmore.com", href: "https://www.thedalmore.com/en-gb/our-home/" },
          { title: "Glenmorangie Touren", site: "glenmorangie.com", href: "https://www.glenmorangie.com/pages/distillery-tours" },
          { title: "Glenmorangie", site: "wikipedia.org", href: "https://en.wikipedia.org/wiki/Glenmorangie_distillery" },
          { title: "Balblair Geschichte", site: "balblair.com", href: "https://www.balblair.com/timeline-our-story" },
          { title: "Clynelish schließt Besucherzentrum", site: "whiskyadvocate.com", href: "https://whiskyadvocate.com/Clynelish-Distillery-Visitor-Center-to-Close" },
          { title: "Old Pulteney Touren", site: "oldpulteney.com", href: "https://oldpulteney.com/pages/tours" },
          { title: "Wick und die Maritime Malt", site: "johnogroat-journal.co.uk", href: "https://www.johnogroat-journal.co.uk/news/two-centuries-of-wick-s-maritime-malt-there-is-always-that-436794/" },
          { title: "Wolfburn Touren", site: "wolfburn.com", href: "https://wolfburn.com/pages/wolfburn-distillery-tours-and-shop" },
          { title: "8 Doors Besuch", site: "8doorsdistillery.com", href: "https://www.8doorsdistillery.com/visit-us" },
          { title: "Torabhaig", site: "calmac.co.uk", href: "https://www.calmac.co.uk/en-gb/explore/activities/torabhaig-distillery-isle-of-skye/" },
          { title: "Raasay Touren", site: "raasaydistillery.com", href: "https://raasaydistillery.com/book-whisky-tours/" },
          { title: "Talisker", site: "venturehighland.com", href: "https://www.venturehighland.com/distilleries/talisker" },
          { title: "Ben Nevis Besucherzentrum", site: "bennevisdistillery.com", href: "https://bennevisdistillery.com/visitor-centre/" },
          { title: "Glengoyne FAQ", site: "glengoyne.com", href: "https://www.glengoyne.com/glengoyne-frequently-asked-questions-faq" },
          { title: "Auchentoshan Besuch", site: "auchentoshan.com", href: "https://www.auchentoshan.com/visit-our-distillery" },
          { title: "8 Doors: Geschichte des Namens", site: "8doorsdistillery.com", href: "https://www.8doorsdistillery.com/blog/the-story-behind-the-name" },
          { title: "Wolfburn: Geschichte seit 1821", site: "wolfburn.com", href: "https://wolfburn.com/pages/story" },
          { title: "Rosyth–Zeebrugge (Ende 2010 bzw. 2018)", site: "wikipedia.org", href: "https://en.wikipedia.org/wiki/Rosyth_%E2%80%93_Zeebrugge_ferry_service" },
          { title: "P&O Hull–Rotterdam Fahrplan", site: "poferries.com", href: "https://www.poferries.com/en/routes/hull-to-rotterdam/timetables" },
          { title: "Inverness Sonnenzeiten Juni 2026", site: "timeanddate.com", href: "https://www.timeanddate.com/sun/uk/inverness?month=6" },
          { title: "Midges: Saison und Wind", site: "gov.scot", href: "https://www.gov.scot/publications/guidance-accompany-statutory-nuisance-provisions-public-health-etc-scotland-act/pages/23/" },
          { title: "Midge-Generationen Juni und Juli", site: "biteforecast.scot", href: "https://biteforecast.scot/guide/midge-biology-lifecycle-scotland" },
          { title: "The Glenlivet: Geschichte", site: "theglenlivet.com", href: "https://www.theglenlivet.com/en/our-history/" },
          { title: "Cardhu", site: "diageorareandexceptional.com", href: "https://www.diageorareandexceptional.com/us/cardhu-distillery" },
          { title: "Strathisla: Touren und Zeiten", site: "maltwhiskytrail.com", href: "https://maltwhiskytrail.com/trail-site/strathisla/" },
          { title: "Chivas Brand Homes (Glenlivet, Strathisla)", site: "chivasbrothers.com", href: "https://www.chivasbrothers.com/our-brands/brand-homes/" },
          { title: "Glen Grant", site: "thesinglecask.co.uk", href: "https://www.thesinglecask.co.uk/blogs/distilleries/glen-grant" },
          { title: "VTI: Verbrauch hinter Lkw (6–12 % bei 50 m)", site: "trid.trb.org", href: "https://trid.trb.org/view/674708" },
          { title: "NREL: Luftwiderstand im Lkw-Windschatten", site: "doi.org", href: "https://doi.org/10.4271/2021-01-0941" },
          { title: "UK Lkw-Begrenzer 90 km/h", site: "drivercomply.com", href: "https://drivercomply.com/uk/hgv-speed-limits/" },
          { title: "A9: Lkw 50 mph und Abschnittskontrolle", site: "transport.gov.scot", href: "https://www.transport.gov.scot/transport-network/roads/road-safety/" },
          { title: "Schottland: Lkw-Limits ab 1.4.2027", site: "legislation.gov.uk", href: "https://www.legislation.gov.uk/ssi/2026/366/made" },
          { title: "UK Bußgeld £100", site: "gov.uk", href: "https://www.gov.uk/speeding-penalties" },
          { title: "NPCC-Richtlinie 10 % plus 2 mph", site: "askthe.police.uk", href: "https://www.askthe.police.uk/faq/?id=64ec161c-14db-eb11-bacb-0022483f57c9" },
          { title: "NL Bußgelder 2026 und Messkorrektur", site: "brossi.nl", href: "https://brossi.nl/kennisbank/boetebedragen-2026" },
          { title: "BE Tempolimits nach Gespannmasse", site: "codedelaroute.be", href: "https://www.codedelaroute.be/fr/code-de-la-route/explication-du-code-de-la-route/limitations-de-vitesse" },
          { title: "BE Bußgelder ab 1.7.2026", site: "police.be", href: "https://www.police.be/shape/en/news/traffic-fines-what-changes-july-1st-2026" },
          { title: "FR Gespanne über 3,5 t: 90 km/h", site: "assemblee-nationale.fr", href: "https://www.assemblee-nationale.fr/dyn/15/questions/QANR5L15QE12581" },
          { title: "FR Bußgelder für Tempoverstöße", site: "service-public.gouv.fr", href: "https://www.service-public.gouv.fr/particuliers/vosdroits/F19460" },
          { title: "DE Bußgeld mit Anhänger", site: "bussgeld-info.de", href: "https://www.bussgeld-info.de/bussgeldkatalog-anhaenger/" },
          { title: "Model Y LR: zulässige Gesamtmasse", site: "ev-database.org", href: "https://ev-database.org/de/pkw/3104/Tesla-Model-Y-Maximale-Reichweite-AWD" },
          { title: "Clydebank Blitz", site: "west-dunbarton.gov.uk", href: "https://www.west-dunbarton.gov.uk/leisure-parks-events/museums-and-galleries/collections/war-and-military/blitz" }
        ]} />
      </Section>

      <Footnote>Erstellt von Grok Bot am 7. Dezember 2026. Code-Stand: hunterjoeING.github.io main c8dfb09, e-Roadtrip v0.9.1. Aktualisiert am 7. Dezember 2026: Tendenza 550 SG statt Diamant 560 SG, danach alle 13 Entscheidungen von Michi eingearbeitet, Verbrauch kalibriert, zuletzt Fahrmodi statt freiem Tempo, Obergrenze 115 km/h und Landstraße 64 km/h, dann Überfahrt-Risiko, Rangieren als Kernmechanik, Grenzfall-Gespanne nur leer und kein Model Y SR als zehntes Auto.</Footnote>
    </Page>
  );
```
