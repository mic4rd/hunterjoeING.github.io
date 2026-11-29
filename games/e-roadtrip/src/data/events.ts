import { GameEventDef, WifeDialogueDef } from '../types';
import { WINTER_EVENTS } from './winterEvents';
import { SECTION_CONTROL_EVENT_ID, WINTER_TUNNEL } from '../sim/WinterTunnel';

export const HOTEL_AC = { maxKw: 11, stayMinutes: 960, targetSocPct: 95, lodgingEur: 289 };
export const REST_AREA_STAY_MINUTES = 840;
export const AUSTRIAN_VIGNETTE = { costEur: 11.5, minutes: 2 };
const vignettePrice = `${AUSTRIAN_VIGNETTE.costEur.toFixed(2).replace('.', ',')} €`;

export const GAME_EVENTS: Record<string, GameEventDef> = {
  ...WINTER_EVENTS,
  evt_accident_help: {
    id: 'evt_accident_help',
    title: 'Auffahrunfall auf der Nebenspur',
    category: 'accident',
    icon: '🚑',
    description:
      'Auf dem Standstreifen der A2 hat ein Kleinwagen eine Panne/Kollision mit Warnblinker, noch kein Rettungswagen vor Ort. Du kannst anhalten, absichern und Hilfe anbieten.',
    choices: [
      {
        id: 'help_stop',
        label: 'Anhalten, Warndreieck aufstellen & helfen',
        hint: '+22 Dynamik-Punkte · -14 Min Zeit · -2 % Akku (Warnblinker/Heizung)',
        timeDeltaMin: 14,
        socDeltaPct: -2,
        costDeltaEur: 0,
        stressDelta: 4,
        decisionPoints: 22,
        resultText: 'Vorbildlich! Der Fahrer ist unverletzt, die Polizei übernimmt nach 14 Minuten. Starke Aktion!'
      },
      {
        id: 'help_call',
        label: 'Notruf 112 per Freisprecheinrichtung absetzen & weiterrollen',
        hint: '+8 Dynamik-Punkte · +2 Min Zeit',
        timeDeltaMin: 2,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 1,
        decisionPoints: 8,
        resultText: 'Du meldest den genauen Autobahnkilometer sofort an die Leitstelle.'
      },
      {
        id: 'help_film',
        label: 'Mit dem Handy filmen und live auf YouTube streamen',
        hint: '+500 € · +5 Min · −10 Stress · 30 % Risiko einer Anzeige (−1000 €, +45 Min, +50 Stress)',
        timeDeltaMin: 5,
        socDeltaPct: 0,
        costDeltaEur: -500,
        stressDelta: -10,
        decisionPoints: -8,
        resultText: 'Der Stream läuft. 500 € kommen in den ersten Minuten rein, das Gefühl bleibt schal.',
        fineRisk: {
          probability: 0.3,
          amountEur: 1000,
          label: 'Anzeige',
          timeDeltaMin: 45,
          stressDelta: 50
        }
      }
    ]
  },

  evt_stau_kamen: {
    id: 'evt_stau_kamen',
    title: 'Vollsperrung / Stau vor dem Kreuz',
    category: 'traffic',
    icon: '🚧',
    description:
      'Vor dir stehen 8 km Rückstau wegen einer Tagesbaustelle. Das Navi schlägt eine Umleitung über kurvige Landstraßen (B1/B61) vor.',
    choices: [
      {
        id: 'wait_jam',
        label: 'Im Stau bleiben & Rekuperation nutzen',
        hint: '+24 Min Zeit · geringer Verbrauch · +14 Stress',
        timeDeltaMin: 24,
        socDeltaPct: -1,
        costDeltaEur: 0,
        stressDelta: 14,
        decisionPoints: 4,
        resultText: 'Stop-and-Go kostet 24 Minuten Nerven, aber der Verbrauch bleibt im Schneckentempo minimal.'
      },
      {
        id: 'detour_country',
        label: 'Umleitung über die Landstraße (70 km/h)',
        hint: '+11 Min Zeit · 70 km/h bis zum Etappenende · -3 % Akku · -2 Stress',
        timeDeltaMin: 11,
        socDeltaPct: -3,
        costDeltaEur: 0,
        stressDelta: -2,
        decisionPoints: 16,
        adjustSpeedKmh: 70,
        resultText: 'Gute Entscheidung! Über die Dörfer rollst du mit 70 km/h am Stau vorbei.'
      }
    ]
  },

  evt_rain_front: {
    id: 'evt_rain_front',
    title: 'Starkregen-Front im Weserbergland',
    category: 'traffic',
    icon: '🌧️',
    description:
      'Dichter Regen setzt ein. Der Rollwiderstand steigt und die Scheibenwischer laufen auf Hochtouren (+12 % Verbrauch bei hohem Tempo).',
    choices: [
      {
        id: 'slow_cruise',
        label: 'Richtgeschwindigkeit auf 115 km/h senken',
        hint: 'Sicher & effizient · +8 Effizienz-Punkte · -6 Stress',
        timeDeltaMin: 5,
        socDeltaPct: 2,
        costDeltaEur: 0,
        stressDelta: -6,
        decisionPoints: 14,
        adjustSpeedKmh: 115,
        resultText: 'Vernünftig! Bei 115 km/h schwimmt nichts auf und der Akku dankt es dir spürbar.'
      },
      {
        id: 'push_through',
        label: 'Reisetempo beibehalten',
        hint: 'Kein Zeitverlust · -4 % Extra-Akku · +10 Stress',
        timeDeltaMin: 0,
        socDeltaPct: -4,
        costDeltaEur: 0,
        stressDelta: 10,
        decisionPoints: 2,
        resultText: 'Du hältst den Schnitt hoch, aber die Verbrauchsanzeige klettert merklich nach oben.'
      }
    ]
  },

  evt_wc_coffee: {
    id: 'evt_wc_coffee',
    title: 'Kaffee- & WC-Bedarf an Bord',
    category: 'family',
    icon: '☕',
    description:
      'Nach zweieinhalb Stunden auf der Autobahn meldet sich der Harndrang. Eine Raststätte mit Schnelllader liegt direkt voraus.',
    choices: [
      {
        id: 'quick_pitstop',
        label: 'Kurzer 8-Min-Raststätten-Stopp (ohne Laden)',
        hint: '+8 Min · 5,50 € Kaffee · WC · −18 Stress',
        timeDeltaMin: 8,
        socDeltaPct: 0,
        costDeltaEur: 0,
        pauseCostEur: 5.5,
        resetBladder: true,
        stressDelta: -18,
        decisionPoints: 10,
        resultText: 'Toilette, frischer Kaffee und kurz die Beine vertreten: Die Stimmung bessert sich.'
      },
      {
        id: 'combine_charge',
        label: 'Direkt nächsten Schnelllader ansteuern',
        hint: 'Fügt Ladestopp ein · spart Gesamtzeit · -12 Stress',
        timeDeltaMin: 4,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: -12,
        decisionPoints: 16,
        insertNearestCharger: true,
        resultText: 'Der Ladestopp ist eingeplant. Dort könnt ihr in der Ladepause aufs WC.'
      },
      {
        id: 'hold_on',
        label: '„Wir halten durch bis zum nächsten Plan-Stopp!“',
        hint: '0 Min · +16 Stress',
        timeDeltaMin: 0,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 16,
        decisionPoints: -4,
        resultText: 'Die Stimmung im Cockpit wird deutlich angespannter…'
      }
    ]
  },

  evt_speed_trap: {
    id: 'evt_speed_trap',
    title: 'Blitzer am Fahrbahnrand',
    category: 'police',
    icon: '📸',
    description: 'Ein Blitzer steht an der Strecke. Du liegst deutlich über dem Schild.',
    requiresSpeeding: true,
    choices: [
      {
        id: 'brake_smooth',
        label: 'Sofort vom Strom und sanft auf das Schild rekuperieren',
        hint: 'Kein Bußgeld · +3 Min · +8 Dynamik-Punkte',
        timeDeltaMin: 3,
        socDeltaPct: 1,
        costDeltaEur: 0,
        stressDelta: 4,
        decisionPoints: 10,
        resultText: 'Rechtzeitig abgebremst – kein Blitz.'
      },
      {
        id: 'risk_ticket',
        label: 'Laufen lassen – vielleicht ist der Blitzer aus',
        hint: '65 % Risiko auf ein Bußgeld · 0 Min',
        timeDeltaMin: 0,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 11,
        decisionPoints: -8,
        fineRisk: { probability: 0.65, amountEur: 70, label: 'Blitzer' },
        resultText: 'Du hältst das Tempo…'
      }
    ]
  },

  evt_charger_defect: {
    id: 'evt_charger_defect',
    title: 'Ladesäule meldet eine Störung!',
    category: 'charger',
    icon: '🔌',
    description:
      'Beim Anschließen meldet deine Ladesäule „Störung – Kommunikation fehlgeschlagen“. Die Hotline kann die Säule neu starten.',
    choices: [
      {
        id: 'wait_free_stall',
        label: 'Hotline anrufen und auf Neustart warten',
        hint: '+11 Min Wartezeit · +6 Stress',
        timeDeltaMin: 11,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 6,
        decisionPoints: 6,
        resultText: 'Nach 11 Minuten ist deine Ladesäule wieder bereit.'
      },
      {
        id: 'reroute_next_hub',
        label: 'Sofort weiter zum nächsten großen Ladepark',
        hint: 'Nutzt Restakku · +14 Dynamik-Punkte · Risiko bei niedrigem SoC',
        timeDeltaMin: 4,
        socDeltaPct: -4,
        costDeltaEur: 0,
        stressDelta: 8,
        decisionPoints: 14,
        insertNearestCharger: true,
        resultText: 'Du fährst zügig weiter zum Ausweich-Standort.'
      }
    ]
  },

  // Future-level ready event templates
  evt_border_nl_limit: {
    id: 'evt_border_nl_limit',
    title: 'Grenze Niederlande: Tempo 100 km/h',
    category: 'border',
    icon: '🇳🇱',
    description:
      'Willkommen in den Niederlanden! Tagsüber (6–19 Uhr) gilt strikt Tempo 100 km/h auf Autobahnen mit hohen Strafen.',
    choices: [
      {
        id: 'nl_100',
        label: 'Tempomat exakt auf 100 km/h stellen',
        hint: 'Extrem sparsam · 0 € Strafe · +12 Punkte',
        timeDeltaMin: 6,
        socDeltaPct: 4,
        costDeltaEur: 0,
        stressDelta: -4,
        decisionPoints: 12,
        adjustSpeedKmh: 100,
        resultText: 'Entspanntes Gleiten durch Holland bei Rekordverbrauch!'
      },
      {
        id: 'nl_125',
        label: 'Mit 125 km/h mitschwimmen',
        hint: '55 % Risiko auf 165 € NL-Bußgeld',
        timeDeltaMin: 0,
        socDeltaPct: -2,
        costDeltaEur: 0,
        stressDelta: 9,
        decisionPoints: -6,
        fineRisk: { probability: 0.55, amountEur: 165, label: 'Trajectcontrole Niederlande' },
        resultText: 'Hoffentlich waren die Abschnittskameras gnädig…'
      }
    ]
  },

  evt_vignette_check: {
    id: 'evt_vignette_check',
    title: 'Maut & Vignette / Pickerl-Entscheidung',
    category: 'toll',
    icon: '🎫',
    description:
      `Vor der Landesgrenze benötigst du eine Autobahn-Vignette (${vignettePrice}). Alternativ lockt eine mautfreie Passstraße.`,
    choices: [
      {
        id: 'buy_vignette',
        label: `Digitale Vignette kaufen (${vignettePrice})`,
        hint: 'Schnell & legal · keine Strafe',
        timeDeltaMin: AUSTRIAN_VIGNETTE.minutes,
        socDeltaPct: 0,
        costDeltaEur: AUSTRIAN_VIGNETTE.costEur,
        stressDelta: -3,
        decisionPoints: 10,
        resultText: `Digital-Vignette in ${AUSTRIAN_VIGNETTE.minutes} Minuten aktiviert – freie Fahrt auf der Autobahn.`
      },
      {
        id: 'skip_vignette',
        label: 'Ohne Vignette durchschlüpfen',
        hint: '75 % Risiko auf 120 € Ersatzmaut',
        timeDeltaMin: 0,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 15,
        decisionPoints: -10,
        fineRisk: { probability: 0.75, amountEur: 120, label: 'ASFINAG Mautkamera' },
        resultText: 'Die Kamerabrücke blitzt grün über der Spur…'
      }
    ]
  },

  evt_family_tablet: {
    id: 'evt_family_tablet',
    title: 'Rückbank-Alarm: „Sie hat mein Tablet genommen!“',
    category: 'family',
    icon: '👧',
    description:
      'Auf der Rückbank eskaliert ein Streit ums Tablet und der Hund bellt im Kofferraum.',
    requiresFamily: true,
    choices: [
      {
        id: 'family_stop',
        label: 'Kurzer Eis-/Snack-Stopp zur Schlichtung',
        hint: '+15 Min · 12 € · -24 Stress',
        timeDeltaMin: 15,
        socDeltaPct: 0,
        costDeltaEur: 0,
        pauseCostEur: 12,
        hungerDelta: -25,
        stressDelta: -24,
        decisionPoints: 12,
        resultText: 'Nach 15 Minuten und zwei Kugeln Eis herrscht wieder himmlische Ruhe.'
      },
      {
        id: 'family_firm',
        label: 'Klar & ruhig ein Machtwort sprechen (weiterfahren)',
        hint: 'Nur bei niedrigem Stress sicher · 0 Min',
        timeDeltaMin: 0,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 12,
        decisionPoints: 6,
        resultText: 'Es grummelt noch etwas hinten, aber die Fahrt geht ohne Zeitverlust weiter.'
      }
    ]
  },

  evt_carabinieri_trailer: {
    id: 'evt_carabinieri_trailer',
    title: 'Carabinieri-Kontrolle am Brenner / Italien',
    category: 'police',
    icon: '🚓',
    description:
      'Die italienische Polizei winkt dein Gespann heraus und prüft Stützlast, Anhängergewicht und Reifenprofil.',
    requiresTrailer: true,
    choices: [
      {
        id: 'polite_docs',
        label: 'Freundlich Papiere zeigen & ruhiges Gespräch auf Englisch/Italienisch',
        hint: '+10 Min · +15 Punkte · minimiert Bußgeldrisiko',
        timeDeltaMin: 10,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 6,
        decisionPoints: 15,
        resultText: '„Tutto bene, buona strada!“ – Die Kontrolle endet freundlich ohne Bußgeld.'
      },
      {
        id: 'argue_police',
        label: 'Ungeduldig diskutieren & auf deutsche Vorschriften verweisen',
        hint: '60 % Risiko auf 180 € Vor-Ort-Strafe · +18 Stress',
        timeDeltaMin: 18,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 18,
        decisionPoints: -12,
        fineRisk: { probability: 0.6, amountEur: 180, label: 'Verbale Carabinieri (Gespann)' },
        resultText: 'Die Carabinieri ziehen das volle Prüfprogramm durch…'
      }
    ]
  },

  evt_dirty_toilets: {
    id: 'evt_dirty_toilets',
    title: 'Dreckige Toiletten an der Aire',
    category: 'family',
    icon: '🚻',
    description:
      'An der französischen Raststätte sind die WCs in einem üblen Zustand. Ehefrau und Kinder sind angewidert und wollen hier nicht bleiben.',
    requiresFamily: true,
    choices: [
      {
        id: 'next_aire',
        label: 'Zur nächsten saubereren Aire weiterfahren',
        hint: '+14 Min · etwas Stress, weil die Kinder warten müssen',
        timeDeltaMin: 14,
        socDeltaPct: -1,
        costDeltaEur: 0,
        stressDelta: 8,
        resetBladder: true,
        decisionPoints: 10,
        resultText: 'Die nächste Aire ist erträglich. Frau und Kinder sind trotzdem genervt von der Warterei.'
      },
      {
        id: 'use_anyway',
        label: 'Trotzdem diese Toiletten benutzen',
        hint: '+6 Min · Toilettendrang auf 0 % · Stress steigt deutlich',
        timeDeltaMin: 6,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 22,
        resetBladder: true,
        decisionPoints: -4,
        resultText: 'Frau und Kinder kommen wütend zurück. Die Stimmung im Auto ist spürbar schlechter.'
      },
      {
        id: 'kids_only',
        label: 'Nur die Kinder schnell, Erwachsene halten durch',
        hint: '+8 Min · mittlerer Stress',
        timeDeltaMin: 8,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 14,
        decisionPoints: 4,
        resultText: 'Die Kinder sind durch, die Erwachsenen beißen die Zähne zusammen. Der Stress bleibt.'
      }
    ]
  },

  evt_hotel_overnight: {
    id: 'evt_hotel_overnight',
    title: 'Übernachtung in {ORT}',
    category: 'family',
    icon: '🏨',
    description:
      'Ihr macht in {ORT} über Nacht Halt. Wo wollt ihr schlafen? Im guten Hotel kann das Auto laden, während ihr euch im Spa und am Frühstücksbuffet erholt.',
    requiresFamily: true,
    choices: [
      {
        id: 'hotel_good',
        label: 'Sehr gutes Hotel mit AC, Spa und Buffet',
        hint: `${HOTEL_AC.lodgingEur} € · ${HOTEL_AC.stayMinutes / 60} Stunden · AC bis ${HOTEL_AC.maxKw} kW inklusive · Spa und Frühstücksbuffet`,
        timeDeltaMin: HOTEL_AC.stayMinutes,
        socDeltaPct: 0,
        costDeltaEur: 0,
        lodgingDeltaEur: HOTEL_AC.lodgingEur,
        hungerDelta: -70,
        stressDelta: -36,
        decisionPoints: 14,
        resultText:
          'Suite, Spa und Frühstücksbuffet. Frau und Kinder sind satt und erholt. Der Preis ist gesalzen.'
      },
      {
        id: 'hotel_budget',
        label: 'Budgethotel ohne Laden',
        hint: `84 € · ${HOTEL_AC.stayMinutes / 60} Stunden · Stress neutral · Akku bleibt, wie er ist`,
        timeDeltaMin: HOTEL_AC.stayMinutes,
        socDeltaPct: 0,
        costDeltaEur: 0,
        lodgingDeltaEur: 84,
        stressDelta: 0,
        decisionPoints: 8,
        resultText: 'Im schlichten Zimmer könnt ihr in Ruhe schlafen. Stimmung und Akkustand bleiben gleich.'
      },
      {
        id: 'sleep_car',
        label: 'Im Auto am Rastplatz schlafen',
        hint: `0 € · ${REST_AREA_STAY_MINUTES / 60} Stunden · Stress steigt · 10 % Risiko auf Einbruch`,
        timeDeltaMin: REST_AREA_STAY_MINUTES,
        socDeltaPct: -2,
        costDeltaEur: 0,
        lodgingDeltaEur: 0,
        stressDelta: 18,
        decisionPoints: -2,
        followUpEventId: 'evt_rest_area_robbery',
        followUpChance: 0.1,
        resultText:
          'Kostenlos, aber eng und stickig. Frau und Kinder schlafen schlecht. Hoffentlich bleibt das Auto während der Pause unangetastet.'
      }
    ]
  },

  evt_rest_area_robbery: {
    id: 'evt_rest_area_robbery',
    title: 'Einbruch an der Aire',
    category: 'police',
    icon: '🚨',
    description:
      'Nach der Schlafpause ist die Seitenscheibe eingeschlagen und die Geldbörse weg. Die Gendarmerie will ein Protokoll. Das kostet Geld, Nerven und Zeit.',
    choices: [
      {
        id: 'file_report',
        label: 'Anzeige aufnehmen und auf die Gendarmerie warten',
        hint: '−500 € · +2 Stunden Bürokratie · Stress steigt noch einmal',
        timeDeltaMin: 120,
        socDeltaPct: -1,
        costDeltaEur: 0,
        fineDeltaEur: 500,
        stressDelta: 24,
        decisionPoints: 8,
        resultText:
          'Die Börse ist weg (−500 €). Zwei Stunden Formulare, Fotos und Warten auf den Protokollbogen. Frau und Kinder sind fertig mit den Nerven.'
      },
      {
        id: 'short_protocol',
        label: 'Kurzprotokoll, Scheibe notdürftig abkleben, weiter',
        hint: '−500 € · trotzdem +2 Stunden · etwas weniger Streit',
        timeDeltaMin: 120,
        socDeltaPct: -1,
        costDeltaEur: 0,
        fineDeltaEur: 500,
        stressDelta: 20,
        decisionPoints: 6,
        resultText:
          'Das Geld ist weg (−500 €). Auch das Kurzprotokoll dauert zwei Stunden. Danach rollt ihr mit Pappe in der Scheibe weiter.'
      },
      {
        id: 'insurer_wait',
        label: 'Versicherung anrufen und alles zu Protokoll geben',
        hint: '−500 € · +2 Stunden · höchster Stress',
        timeDeltaMin: 120,
        socDeltaPct: -1,
        costDeltaEur: 0,
        fineDeltaEur: 500,
        stressDelta: 28,
        decisionPoints: 4,
        resultText:
          'Hotline, Aktenzeichen, Gendarmerie. −500 € und zwei Stunden. Die Stimmung im Auto ist am Boden.'
      }
    ]
  },

  evt_tailgate: {
    id: 'evt_tailgate',
    title: 'Lichthupe und zu dicht',
    category: 'police',
    icon: '🚨',
    description: 'Du hast dem Vordermann aus kurzer Distanz Lichthupe gegeben. Die Polizei hat es gesehen.',
    choices: [
      {
        id: 'tailgate_pay',
        label: 'Bußgeld zahlen und Abstand halten',
        hint: 'Betrag und Zeit stehen im Hinweis',
        timeDeltaMin: 8,
        socDeltaPct: 0,
        costDeltaEur: 0,
        fineDeltaEur: 100,
        stressDelta: 10,
        decisionPoints: -4,
        resultText: 'Abstand zu gering. Das Bußgeld ist fällig.'
      }
    ]
  }
};

export const WIFE_DIALOGUES: Record<string, WifeDialogueDef> = {
  dlg_diesel_remark: {
    id: 'dlg_diesel_remark',
    speaker: 'Partnerin (Beifahrer / Telefon)',
    quote: '„Mit einem Diesel wäre das viel besser gegangen! Jetzt fällt der Akku und vorne staut es sich auch noch!“',
    contextHint:
      'Du kannst während dieses Dialogs rechts/unten die Alternativen auf der Karte prüfen (z. B. +15 Min Sicherheits-Zwischenladung vs. optimierte Geschwindigkeit) und dann ruhig antworten.',
    suggestedQuickStopMinutes: 14,
    choices: [
      {
        id: 'calm_confident',
        text: '„Ich verstehe dich total – schau, die Kurve ist exakt berechnet. Wenn es dir lieber ist, machen wir kurz einen 14-Min-Kaffeestopp am nächsten Schnelllader.“',
        tone: 'calming',
        stressDelta: -22,
        decisionPoints: 20,
        replyText: '„Okay… danke, dass du meine Sorge ernst nimmst und einen klaren Plan hast. Dann trinken wir kurz einen Kaffee.“'
      },
      {
        id: 'data_reassure',
        text: '„Kein Grund zur Sorge: Mit 120 km/h verbrauchen wir 25 % weniger und kommen sicher mit Puffer an. Ich habe jede Ladesäule im Blick.“',
        tone: 'confident',
        stressDelta: -14,
        decisionPoints: 16,
        replyText: '„Na gut, du hast die Zahlen im Griff. Aber fahr bitte nicht wieder unnötig 160!“'
      },
      {
        id: 'defensive_snap',
        text: '„Der Diesel hätte heute auch nicht gezaubert – die Reichweite reicht locker, vertrau mir einfach!“',
        tone: 'defensive',
        stressDelta: 14,
        decisionPoints: -10,
        replyText: '„Na toll, wehe wir bleiben nachher mit 0 % auf dem Standstreifen stehen!“'
      }
    ]
  },

  dlg_tight_buffer: {
    id: 'dlg_tight_buffer',
    speaker: 'Partnerin (Zeitdruck-Check)',
    quote: '„Wir haben kaum noch Puffer bis zum Termin! Wenn die nächste Ladesäule voll ist, wird das richtig eng!“',
    contextHint:
      'Prüfe die Belegungsrisiken der nächsten Stationen auf der Karte oder justiere dein Reisetempo.',
    suggestedQuickStopMinutes: 10,
    choices: [
      {
        id: 'proactive_plan',
        text: '„Ich habe bewusst den großen 20-Stall-Ladepark gewählt – kaum Wartezeit, und wir laden nur genau so viel, wie wir bis zum Ziel brauchen.“',
        tone: 'calming',
        stressDelta: -18,
        decisionPoints: 18,
        replyText: '„Stimmt, so verlieren wir keine Zeit beim Vollladen auf 100 %. Gute Strategie!“'
      },
      {
        id: 'speed_push',
        text: '„Dann fahren wir jetzt schneller und laden dafür später kürzer nach – das holen wir locker auf!“',
        tone: 'risky',
        stressDelta: 8,
        decisionPoints: 4,
        replyText: '„Mir wird bei dem Tempo und niedrigem Akku echt mulmig…“'
      }
    ]
  }
};

/** Game fines. Germany follows außerorts Bußgeldkatalog tiers. France starts at the 135 € radar ticket. */
export function speedingFineEur(country: string, excessKmh: number): { amountEur: number; label: string } {
  const over = Math.max(0, Math.round(excessKmh));
  if (country === 'FR') {
    const amountEur = over >= 50 ? 1500 : over >= 40 ? 375 : 135;
    return { amountEur, label: `Radar automatique (+${over} km/h)` };
  }
  if (country === 'DE') {
    const amountEur =
      over <= 10 ? 30 : over <= 15 ? 50 : over <= 20 ? 70 : over <= 25 ? 115 : over <= 30 ? 180 : over <= 40 ? 260 : over <= 50 ? 480 : over <= 60 ? 600 : 700;
    return { amountEur, label: `Blitzer (+${over} km/h)` };
  }
  const amountEur = over >= 40 ? 350 : over >= 20 ? 180 : 90;
  return { amountEur, label: `Radarkontrolle (+${over} km/h)` };
}

/** Das Radar ist in Sicht, die Messung steht noch bevor. */
export function buildSpeedTrapEvent(ctx: { country: string; signKmh: number; actualKmh: number }): GameEventDef {
  const excess = Math.max(0, ctx.actualKmh - ctx.signKmh);
  const fine = speedingFineEur(ctx.country, excess);
  const brakeTo = Math.max(40, Math.round(ctx.signKmh / 5) * 5);
  const french = ctx.country === 'FR';
  const driven = Math.round(ctx.actualKmh);
  return {
    id: 'evt_speed_trap',
    title: french ? 'Radar automatique / Gendarmerie' : ctx.country === 'DE' ? 'Blitzer am Fahrbahnrand' : 'Radarkontrolle',
    category: 'police',
    icon: '📸',
    description: french
      ? `Vor dir steht ein Radar automatique. Du fährst ${driven} km/h, erlaubt sind ${ctx.signKmh} km/h.`
      : `Du siehst vor dir ein Radargerät. Du fährst ${driven} km/h, erlaubt sind ${ctx.signKmh} km/h.`,
    requiresSpeeding: true,
    choices: [
      {
        id: 'brake_smooth',
        label: `Sofort vom Strom und sanft auf ${brakeTo} km/h rekuperieren`,
        hint: 'Kein Bußgeld · +3 Min · +8 Dynamik-Punkte',
        timeDeltaMin: 3,
        socDeltaPct: 1,
        costDeltaEur: 0,
        stressDelta: 4,
        decisionPoints: 10,
        adjustSpeedKmh: brakeTo,
        resultText: 'Rechtzeitig abgebremst – kein Blitz.'
      },
      {
        id: 'risk_ticket',
        label: french ? 'Weiterfahren – vielleicht ist das Radar aus' : 'Laufen lassen – vielleicht ist der Blitzer aus',
        hint: `65 % Risiko auf ${fine.amountEur} € · 0 Min`,
        timeDeltaMin: 0,
        socDeltaPct: 0,
        costDeltaEur: 0,
        stressDelta: 11,
        decisionPoints: -8,
        fineRisk: { probability: 0.65, amountEur: fine.amountEur, label: fine.label },
        resultText: french ? 'Du lässt das Tempo stehen…' : 'Du hältst das Tempo…'
      }
    ]
  };
}

export function buildSectionControlEvent(averageKmh: number): GameEventDef {
  const { limitKmh } = WINTER_TUNNEL;
  const { amountEur } = speedingFineEur('AT', averageKmh - limitKmh);
  const average = Number(averageKmh.toFixed(1)) === limitKmh
    ? `knapp über ${limitKmh}` : `bei ${averageKmh.toFixed(1).replace('.', ',')}`;
  return {
    id: SECTION_CONTROL_EVENT_ID,
    title: 'Abschnittskontrolle im Tunnel',
    category: 'police',
    icon: '📸',
    description: `Dein Schnitt im Tunnel lag ${average} km/h. Erlaubt sind ${limitKmh} km/h.`,
    requiresSpeeding: true,
    choices: [{
      id: 'winter_section_control_ack',
      label: 'Bußgeld bestätigen',
      hint: `Bußgeld: ${amountEur} €`,
      timeDeltaMin: 0,
      socDeltaPct: 0,
      costDeltaEur: 0,
      fineDeltaEur: amountEur,
      stressDelta: 8,
      decisionPoints: -8,
      resultText: `Die Abschnittskontrolle hat eine Überschreitung gemessen. Das Bußgeld beträgt ${amountEur} €.`
    }]
  };
}

export function buildTailgateEvent(country: string, amountEur: number): GameEventDef {
  const where =
    country === 'FR' ? 'Frankreich (Abstand / Nötigung)' : country === 'DE' ? 'Deutschland (Abstandsverstoß)' : 'Benelux';
  const base = GAME_EVENTS.evt_tailgate;
  const choice = base.choices[0];
  return {
    ...base,
    description: `Du hast dem Vordermann aus kurzer Distanz Lichthupe gegeben. Kontrolle: ${where}.`,
    choices: [
      {
        ...choice,
        hint: `+${amountEur} € · +8 Min · +10 Stress`,
        fineDeltaEur: amountEur,
        resultText: `Kontrolle (${where}): ${amountEur} € wegen zu geringem Abstand.`
      }
    ]
  };
}

export const HANNOVER_MESSE_REPORTS: string[] = [
  'Halle 12: Der Kaffee war stärker als der Pitch. Drei Visitenkarten, ein Kuli, der nicht schreibt.',
  'Am Stand gegenüber lief den ganzen Vormittag dasselbe Video. Nach der dritten Schleife hat die Partnerin den Ton ausgemacht.',
  'Jemand hat dir eine Tasche voller Kataloge in die Hand gedrückt. Die Tasche war das beste Produkt des Tages.',
  'In der Mittagsschlange stand ein Roboterarm und hat Brötchen belegt. Die Brötchen waren besser als der Roboter.',
  'Der Vortrag „Zukunft der Ladekurve“ endete, als der Beamer ausging. Alle haben trotzdem geklatscht.',
  'Du hast denselben Vertriebler dreimal getroffen. Beim dritten Mal habt ihr so getan, als wärt ihr alte Freunde.',
  'Halle 27 roch nach Teppich und neuen Reifen. Der Hund wäre begeistert gewesen.',
  'Ein Startup hat eine App gezeigt, die genau das kann, was dein Notizbuch schon kann. Nur mit Login.',
  'Am Ausgang gab es eine Tombola. Gewonnen hat der Stand, der die meisten Kulis verschenkt hat.',
  'Die Partnerin fasst die Messe in einem Satz zusammen: „Schön laut, und der Kaffee war umsonst.“'
];

export function randomMesseReport(): string {
  const i = Math.floor(Math.random() * HANNOVER_MESSE_REPORTS.length);
  return HANNOVER_MESSE_REPORTS[i] || HANNOVER_MESSE_REPORTS[0];
}

export function getEventById(id: string): GameEventDef | undefined {
  return GAME_EVENTS[id];
}

export function getWifeDialogueById(id: string): WifeDialogueDef | undefined {
  return WIFE_DIALOGUES[id];
}
