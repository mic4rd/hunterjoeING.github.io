import { displayLiveSoc, displaySoc, htmlText, shortfallText } from './TripDisplay';
import {
  ChargerStation,
  CollisionInfo,
  EventChoice,
  GameEventDef,
  LevelConfig,
  PoliceViolationKind,
  RunState,
  WifeDialogueChoice,
  WifeDialogueDef
} from '../types';
import { getVehicleById } from '../data/vehicles';
import { findReachableAdditionalStop, MESSE_CHARGE_MINUTES, NO_REACHABLE_CHARGER, predictLiveTripSoc } from '../sim/RoutePlanner';
import { SoundFX } from '../phaser/SoundFX';
import { renderChargingDialog, type ChargingCompletePayload } from './ChargingDialog';

export type { ChargingCompletePayload } from './ChargingDialog';

export class EventModal {
  private modalEl: HTMLElement;
  private cleanCharging?: () => void;

  constructor(modalEl: HTMLElement, private renderDriveStatus = () => '') {
    this.modalEl = modalEl;
  }

  public close(): void {
    this.cleanCharging?.();
    this.cleanCharging = undefined;
    this.modalEl.classList.add('hidden');
    this.modalEl.removeAttribute('aria-labelledby');
    this.modalEl.innerHTML = '';
  }

  public showDynamicEvent(
    evt: GameEventDef,
    onChoose: (choice: EventChoice) => string,
    onResume: () => void
  ): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">${evt.icon}</span>
          <div>
            <div class="er-modal-kicker">Unterwegs-Ereignis</div>
            <h3>${evt.title}</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <p class="er-modal-body">${evt.description}</p>
        <div class="er-modal-choices" id="evt-choices">
          ${evt.choices
            .map(
              c => `
            <button type="button" class="er-choice-btn" data-cid="${c.id}">
              <strong>${c.label}</strong>
              <span>${c.hint}</span>
            </button>`
            )
            .join('')}
        </div>
        <div id="evt-outcome" class="hidden"></div>
      </div>
    `;

    this.modalEl.querySelectorAll('.er-choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = (btn as HTMLElement).dataset.cid;
        const choice = evt.choices.find(c => c.id === cid);
        if (!choice) return;
        SoundFX.click();
        const msg = onChoose(choice);
        const choicesBox = this.modalEl.querySelector('#evt-choices');
        const outBox = this.modalEl.querySelector('#evt-outcome');
        if (choicesBox) choicesBox.classList.add('hidden');
        if (outBox) {
          outBox.classList.remove('hidden');
          outBox.innerHTML = `
            <div class="er-outcome-box">${msg}</div>
            <button type="button" class="er-primary-btn" id="btn-evt-continue">Weiterfahren →</button>
          `;
          outBox.querySelector('#btn-evt-continue')?.addEventListener('click', () => {
            SoundFX.click();
            this.close();
            onResume();
          });
        }
      });
    });
  }

  public showChainFitting(minutes: number, onFitted: () => void): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">⛓️</span>
          <div>
            <div class="er-modal-kicker">Haltebucht · +${minutes} Min</div>
            <h3 id="chain-title">Schneeketten aufziehen</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <p class="er-modal-body" aria-live="polite" id="chain-progress">Raste die linke Schneekette ein.</p>
        <button type="button" class="er-primary-btn" id="chain-click">Linke Kette einrasten</button>
      </div>
    `;
    this.modalEl.setAttribute('aria-labelledby', 'chain-title');
    const button = this.modalEl.querySelector<HTMLButtonElement>('#chain-click');
    const progress = this.modalEl.querySelector('#chain-progress');
    let leftFitted = false;
    button?.focus();
    button?.addEventListener('click', () => {
      if (button.disabled) return;
      SoundFX.click();
      if (!leftFitted) {
        leftFitted = true;
        button.textContent = 'Rechte Kette einrasten';
        if (progress) progress.textContent = 'Linke Kette sitzt. Jetzt die rechte einrasten.';
        return;
      }
      button.disabled = true;
      this.close();
      onFitted();
    });
  }

  public showMesseVisit(
    options: { chargePlanned: boolean; chargerAvailable: boolean },
    onConfirm: (choice: { charge: boolean; eat: boolean }) => string,
    onResume: () => void
  ): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">🏛️</span>
          <div>
            <div class="er-modal-kicker">Hannover Messe · etwa 4 Stunden</div>
            <h3>Messebesuch</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <p class="er-modal-body">Der Termin dauert etwa 4 Stunden. Die Toilette ist automatisch dabei.</p>
        ${options.chargerAvailable ? `<label class="messe-opt"><input type="checkbox" id="messe-charge" ${options.chargePlanned ? 'checked' : ''} /> <span><strong>AC am Messeparkplatz</strong><br />${MESSE_CHARGE_MINUTES} Min Ladezeit, 6 Ladepunkte mit je 22 kW, 50 % Chance auf einen freien Platz.</span></label>` : ''}
        <label class="messe-opt"><input type="checkbox" id="messe-eat" /> <span><strong>In der Messe essen</strong><br />−50 €, Hunger sinkt deutlich.</span></label>
        <div id="messe-actions" class="er-modal-choices">
          <button type="button" class="er-primary-btn" id="messe-go">Vier Stunden bleiben</button>
        </div>
        <div id="messe-outcome" class="hidden"></div>
      </div>
    `;
    this.modalEl.querySelector('#messe-go')?.addEventListener('click', () => {
      SoundFX.click();
      const charge = !!(this.modalEl.querySelector('#messe-charge') as HTMLInputElement | null)?.checked;
      const eat = !!(this.modalEl.querySelector('#messe-eat') as HTMLInputElement | null)?.checked;
      const report = onConfirm({ charge, eat });
      const actions = this.modalEl.querySelector('#messe-actions');
      const opts = this.modalEl.querySelectorAll('.messe-opt');
      actions?.classList.add('hidden');
      opts.forEach(el => el.classList.add('hidden'));
      const out = this.modalEl.querySelector('#messe-outcome');
      if (out) {
        out.classList.remove('hidden');
        out.innerHTML = `
          <div class="messe-report">${report}</div>
          <button type="button" class="er-primary-btn" id="messe-next">Weiterfahren →</button>
        `;
        out.querySelector('#messe-next')?.addEventListener('click', () => {
          SoundFX.click();
          this.close();
          onResume();
        });
      }
    }, { once: true });
  }

  public showWifeStressDialogue(
    dlg: WifeDialogueDef,
    level: LevelConfig,
    run: RunState,
    onApplyRouteAction: (action: 'insert_stop' | 'eco_speed', stop?: { legIndex: number; station: ChargerStation }) => string,
    onSelectReply: (choice: WifeDialogueChoice, routeChanged: boolean) => void,
    onResume: () => void
  ): void {
    let routeChanged = false;
    let routeFeedback = '';
    const render = () => {
      const nearest = findReachableAdditionalStop(level, run);
      const stressColor = run.stress > 65 ? '#ef4444' : run.stress > 40 ? '#f59e0b' : '#22c55e';
      const pred = predictLiveTripSoc(level, run);
      this.modalEl.classList.remove('hidden');
      this.modalEl.innerHTML = `
        <div class="er-modal-card wife-card">
          <div class="er-modal-head">
            <span class="er-modal-icon">💬</span>
            <div>
              <div class="er-modal-kicker">Beifahrer- &amp; Stress-Dialog</div>
              <h3>${dlg.speaker}</h3>
            </div>
            <div class="wife-stress-badge" style="border-color:${stressColor}; color:${stressColor}">
              Stress: ${Math.round(run.stress)}%
            </div>
          </div>

          ${this.renderDriveStatus()}
          <blockquote class="wife-quote">${dlg.quote}</blockquote>
          <p class="wife-hint">${dlg.contextHint}</p>

          <div class="wife-map-eval">
            <div class="wme-head">
              <strong>🗺️ Alternativen live prüfen (während des Gesprächs)</strong>
              <span>Aktuell: ${displayLiveSoc(run.socPct)} SoC · Ankunft ${pred.nextStopName}: <b>${displaySoc(pred.predictedArrivalNextSocPct)}</b> · ${run.currentSpeedKmh} km/h</span>
            </div>
            ${pred.shortfall ? `<div class="wme-note">${htmlText(shortfallText(pred.shortfall, getVehicleById(run.plan.vehicleId).batteryKwh))}</div>` : ''}
            <div class="wme-actions">
              ${
                nearest
                  ? `<button type="button" class="er-mini-btn" id="btn-wife-add-stop" ${routeChanged ? 'disabled' : ''}>
                      ⚡ +${dlg.suggestedQuickStopMinutes} Min Zwischenstopp: ${nearest.station.name}
                     </button>`
                  : `<span class="wme-note">${NO_REACHABLE_CHARGER}</span>`
              }
              <button type="button" class="er-mini-btn" id="btn-wife-eco">
                🐢 Tempo auf 115 km/h senken (-22 % Verbrauch)
              </button>
            </div>
            ${routeFeedback ? `<div class="wme-feedback">✅ ${routeFeedback}</div>` : ''}
          </div>

          <div class="er-modal-choices" id="wife-choices">
            ${dlg.choices
              .map(
                c => `
              <button type="button" class="er-choice-btn" data-wid="${c.id}">
                <strong>${c.text}</strong>
                <span>Tonfall: ${c.tone === 'calming' ? 'Verständnisvoll & ruhig' : c.tone === 'confident' ? 'Souverän & faktenbasiert' : c.tone === 'risky' ? 'Riskant' : 'Gereizt'}</span>
              </button>`
              )
              .join('')}
          </div>
          <div id="wife-outcome" class="hidden"></div>
        </div>
      `;

      this.modalEl.querySelector('#btn-wife-add-stop')?.addEventListener('click', () => {
        SoundFX.click();
        routeChanged = true;
        routeFeedback = onApplyRouteAction('insert_stop', nearest ?? undefined);
        render();
      });

      this.modalEl.querySelector('#btn-wife-eco')?.addEventListener('click', () => {
        SoundFX.click();
        routeChanged = true;
        routeFeedback = onApplyRouteAction('eco_speed');
        render();
      });

      this.modalEl.querySelectorAll('[data-wid]').forEach(btn => {
        btn.addEventListener('click', () => {
          const wid = (btn as HTMLElement).dataset.wid;
          const choice = dlg.choices.find(c => c.id === wid);
          if (!choice) return;
          SoundFX.click();
          onSelectReply(choice, routeChanged);
          const chBox = this.modalEl.querySelector('#wife-choices');
          const outBox = this.modalEl.querySelector('#wife-outcome');
          if (chBox) chBox.classList.add('hidden');
          if (outBox) {
            outBox.classList.remove('hidden');
            outBox.innerHTML = `
              <div class="er-outcome-box">
                <div><strong>Antwort Partnerin:</strong> ${choice.replyText}</div>
                <div style="margin-top:6px;font-size:12.5px;opacity:0.9;">Aktueller Stresspegel: <strong>${Math.round(run.stress)}%</strong></div>
              </div>
              <button type="button" class="er-primary-btn" id="btn-wife-resume">Fahrt fortsetzen →</button>
            `;
            outBox.querySelector('#btn-wife-resume')?.addEventListener('click', () => {
              SoundFX.click();
              this.close();
              onResume();
            });
          }
        });
      });
    };

    render();
  }

  public showPropertyDamage(title: string, detail: string, gameOver: boolean, onClose: () => void): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.setAttribute('aria-labelledby', 'er-damage-title');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon" aria-hidden="true">💥</span>
          <h3 id="er-damage-title">${title}</h3>
        </div>
        <p class="er-modal-body">${detail}</p>
        <button type="button" class="er-primary-btn" id="er-damage-ok">
          ${gameOver ? 'Zur Auswertung' : 'Weiterfahren'} →
        </button>
      </div>
    `;
    const button = this.modalEl.querySelector<HTMLButtonElement>('#er-damage-ok');
    button?.addEventListener('click', () => {
      SoundFX.click();
      this.close();
      onClose();
    }, { once: true });
    button?.focus();
  }

  public showCollisionDialogue(
    info: CollisionInfo,
    onResolve: (
      costEur: number,
      timeMin: number,
      stressDelta: number,
      decisionPts: number,
      punishCollision: boolean,
      summary: string
    ) => void
  ): void {
    const labelMap = {
      car: 'Kollision im Stadtverkehr',
      pedestrian: 'Kontakt / Beinahe-Unfall mit Fußgänger',
      cyclist: 'Kontakt am Radweg mit Radfahrer',
      obstacle: 'Kontakt mit einem parkenden Fahrzeug'
    };

    this.modalEl.classList.remove('hidden');

    if (!info.playerAtFault) {
      this.modalEl.innerHTML = `
        <div class="er-modal-card">
          <div class="er-modal-head">
            <span class="er-modal-icon">🛡️</span>
            <div>
              <div class="er-modal-kicker">Stadtverkehr · Keine Schuld</div>
              <h3>${labelMap[info.kind]}</h3>
            </div>
          </div>
          ${this.renderDriveStatus()}
          <p class="er-modal-body">${info.reason}</p>
          <div class="er-outcome-box">
            <strong>✅ Keine Strafe!</strong> Du warst ordnungsgemäß gestoppt bzw. hattest Vorfahrt – die gegnerische Versicherung übernimmt alles (0 € · 0 Strafpunkte).
          </div>
          <button type="button" class="er-primary-btn" id="col-nofault-ok">Weiterfahren →</button>
        </div>
      `;
      this.modalEl.querySelector('#col-nofault-ok')?.addEventListener('click', () => {
        SoundFX.click();
        this.close();
        onResolve(0, 1, 2, 4, false, `Unverschuldeter Kontakt (${info.reason}) – 0 € Schaden.`);
      });
      return;
    }

    const baseDamage = info.kind === 'obstacle' ? 0 : 45;
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">💥</span>
          <div>
            <div class="er-modal-kicker">Stadtverkehr · Eigenverschulden</div>
            <h3>${labelMap[info.kind]}</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <p class="er-modal-body">${info.reason} Wähle deine Reaktion mit klarem Risiko/Nutzen-Verhältnis:</p>
        <div class="er-modal-choices" id="col-choices">
          <button type="button" class="er-choice-btn" id="col-polite">
            <strong>🤝 Ruhig aussteigen, entschuldigen &amp; sauber klären</strong>
            <span>Sicher · +10 Min Zeit · ${baseDamage} € Schaden · +5 Stress · +6 Entscheidungs-Punkte</span>
          </button>
          <button type="button" class="er-choice-btn" id="col-negotiate">
            <strong>📹 Mit E-Auto-Kamera ruhig auf Teilschuld verhandeln</strong>
            <span>50/50 Chance: 20 € (sonst 95 €) · +7 Min Zeit · +8 Stress · +4 Punkte</span>
          </button>
          <button type="button" class="er-choice-btn" id="col-cash">
            <strong>💶 Schnelle Bar-Einigung anbieten &amp; sofort weiter</strong>
            <span>Zeitsparend · nur +2 Min · 150 € Kosten · +4 Stress · 0 Punkte</span>
          </button>
          <button type="button" class="er-choice-btn" id="col-flee">
            <strong>💨 Hektisch abwimmeln &amp; einfach weiterfahren (Risiko!)</strong>
            <span>+1 Min, aber 70 % Risiko auf 240 € Anzeige (+15 Min Polizei, +22 Stress) · -10 Punkte</span>
          </button>
        </div>
        <div id="col-outcome" class="hidden"></div>
      </div>
    `;

    const finishWithOutcome = (
      cost: number,
      mins: number,
      stress: number,
      pts: number,
      summary: string
    ) => {
      const ch = this.modalEl.querySelector('#col-choices');
      const out = this.modalEl.querySelector('#col-outcome');
      if (ch) ch.classList.add('hidden');
      if (out) {
        out.classList.remove('hidden');
        out.innerHTML = `
          <div class="er-outcome-box">${summary}</div>
          <button type="button" class="er-primary-btn" id="col-done">Weiterfahren →</button>
        `;
        out.querySelector('#col-done')?.addEventListener('click', () => {
          SoundFX.click();
          this.close();
          onResolve(cost, mins, stress, pts, true, summary);
        });
      }
    };

    this.modalEl.querySelector('#col-polite')?.addEventListener('click', () => {
      SoundFX.click();
      finishWithOutcome(
        baseDamage,
        10,
        5,
        6,
        `${labelMap[info.kind]} ruhig & vorbildlich geklärt (${baseDamage} €, +10 Min).`
      );
    });

    this.modalEl.querySelector('#col-negotiate')?.addEventListener('click', () => {
      SoundFX.click();
      const won = Math.random() < 0.5;
      const cost = won ? 20 : 95;
      finishWithOutcome(
        cost,
        7,
        8,
        won ? 8 : 2,
        won
          ? 'Teilschuld anerkannt! Nur 20 € Bagatellbetrag (+7 Min).'
          : 'Gegner blieb hart – 95 € Regulierung nötig (+7 Min).'
      );
    });

    this.modalEl.querySelector('#col-cash')?.addEventListener('click', () => {
      SoundFX.click();
      finishWithOutcome(
        150,
        2,
        4,
        0,
        'Sofortige Bar-Einigung (150 €) – kaum Zeitverlust (+2 Min)!'
      );
    });

    this.modalEl.querySelector('#col-flee')?.addEventListener('click', () => {
      SoundFX.click();
      const caught = Math.random() < 0.7;
      if (caught) {
        finishWithOutcome(
          240,
          16,
          22,
          -10,
          '🚨 Kennzeichen notiert & Polizei gestoppt! +240 € Bußgeld, +16 Min, +22 Stress!'
        );
      } else {
        finishWithOutcome(
          0,
          1,
          12,
          -4,
          'Glück gehabt – der andere winkt ab und es bleibt bei +1 Min & +12 Stress.'
        );
      }
    });
  }

  public showPoliceViolationDialogue(
    kind: PoliceViolationKind,
    onResolve: (costEur: number, timeMin: number, stressDelta: number, decisionPts: number, summary: string) => void
  ): void {
    const isRed = kind === 'red_light';
    const title = isRed ? 'Rote Ampel überfahren!' : 'Zebrastreifen missachtet!';
    const desc = isRed
      ? 'Die Polizeistreife hat dein Rotlicht-Manöver gefilmt und winkt dich mit Blaulicht heraus!'
      : 'Du bist über einen Zebrastreifen gefahren, obwohl Fußgänger queren wollten – Polizei stoppt dich!';
    const stdFine = isRed ? 90 : 80;

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">🚓</span>
          <div>
            <div class="er-modal-kicker">Polizeikontrolle · Verkehrsregel</div>
            <h3>${title}</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <p class="er-modal-body">${desc}</p>
        <div class="er-modal-choices" id="pol-choices">
          <button type="button" class="er-choice-btn" id="pol-admit">
            <strong>📋 Fehler sofort einsehen &amp; Verwarnung akzeptieren</strong>
            <span>+8 Min · ${stdFine} € Bußgeld · +8 Stress · +4 Punkte</span>
          </button>
          <button type="button" class="er-choice-btn" id="pol-plead">
            <strong>🙏 Höflich um Nachsicht bitten (Ortsfremd / E-Navi-Ablenkung)</strong>
            <span>45 % Chance auf 35 € Verwarnung (sonst 110 €) · +10 Min · +10 Stress</span>
          </button>
          <button type="button" class="er-choice-btn" id="pol-argue">
            <strong>😤 Diskutieren („Die Ampel war doch noch Gelb!“)</strong>
            <span>75 % Risiko auf 165 € + +14 Min Kontrolle · +18 Stress · -8 Punkte</span>
          </button>
        </div>
        <div id="pol-outcome" class="hidden"></div>
      </div>
    `;

    const finish = (cost: number, mins: number, stress: number, pts: number, msg: string) => {
      const ch = this.modalEl.querySelector('#pol-choices');
      const out = this.modalEl.querySelector('#pol-outcome');
      if (ch) ch.classList.add('hidden');
      if (out) {
        out.classList.remove('hidden');
        out.innerHTML = `
          <div class="er-outcome-box">${msg}</div>
          <button type="button" class="er-primary-btn" id="pol-done">Weiterfahren →</button>
        `;
        out.querySelector('#pol-done')?.addEventListener('click', () => {
          SoundFX.click();
          this.close();
          onResolve(cost, mins, stress, pts, msg);
        });
      }
    };

    this.modalEl.querySelector('#pol-admit')?.addEventListener('click', () => {
      SoundFX.click();
      finish(stdFine, 8, 8, 4, `${title} Kooperativ geregelt: ${stdFine} € Bußgeld (+8 Min).`);
    });
    this.modalEl.querySelector('#pol-plead')?.addEventListener('click', () => {
      SoundFX.click();
      const mercy = Math.random() < 0.45;
      const cost = mercy ? 35 : 110;
      finish(
        cost,
        10,
        10,
        mercy ? 8 : 0,
        mercy
          ? 'Der Polizist drückt ein Auge zu: nur 35 € Verwarnungsgeld (+10 Min)!'
          : 'Leider kein Pardon – regulärer Bußgeldbescheid über 110 € (+10 Min).'
      );
    });
    this.modalEl.querySelector('#pol-argue')?.addEventListener('click', () => {
      SoundFX.click();
      const escalated = Math.random() < 0.75;
      finish(
        escalated ? 165 : 55,
        14,
        18,
        -8,
        escalated
          ? 'Das Video war eindeutig – volle Kontrolle & 165 € Bußgeld (+14 Min, +18 Stress)!'
          : 'Nach langer Diskussion bleibt es bei 55 € Verwarnung (+14 Min).'
      );
    });
  }

  public showChargingSession(
    station: ChargerStation,
    level: LevelConfig,
    run: RunState,
    targetSocPct: number,
    onComplete: (payload: ChargingCompletePayload) => void
  ): void {
    this.close();
    this.cleanCharging = renderChargingDialog(this.modalEl, station, level, run, targetSocPct, payload => {
      this.close();
      onComplete(payload);
    });
  }

  public showMapPeek(
    summaryHtml: string, onClose: () => void, heading = 'Aktuelle Etappen & Restakku', backLabel = 'Zurück ans Steuer'
  ): void {
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="er-modal-card">
        <div class="er-modal-head">
          <span class="er-modal-icon">🗺️</span>
          <div>
            <div class="er-modal-kicker">Routenstatus</div>
            <h3>${htmlText(heading)}</h3>
          </div>
        </div>
        ${this.renderDriveStatus()}
        <div class="er-modal-body">${summaryHtml}</div>
        <button type="button" class="er-primary-btn" id="btn-map-close">${htmlText(backLabel)} →</button>
      </div>
    `;
    this.modalEl.querySelector('#btn-map-close')?.addEventListener('click', () => {
      SoundFX.click();
      this.close();
      onClose();
    });
  }
}
