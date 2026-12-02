/**
 * Panneau « Imprimante et filaments » (en-tête, onglet Impression du téléphone) : imprimante (mémorisée),
 * volume d'impression, module multicolore (AMS) et bobines chargées dans chaque emplacement.
 */
import { useId, useRef, useState } from 'react';
import type { Vec3 } from '../../shared/scene';
import { FILAMENT_MATERIALS, MAX_SLOTS, SLOTS_PER_UNIT, type AmsSlot, type FilamentMaterial } from '../lib/filaments';
import { dims, formatNumber, parseNumber } from '../lib/format';
import { CUSTOM_PRINTER_ID, PRINTERS } from '../lib/printers';
import { usePrinter, useSettings } from '../store/settingsStore';
import { Icon } from './Icon';

/** Pastilles de couleur des bobines de l'AMS. */
export function AmsDots({ slots, max = 8 }: { slots: readonly AmsSlot[]; max?: number }) {
  return (
    <span className="ams-dots" aria-hidden="true">
      {slots.slice(0, max).map((s, i) => (
        <span key={i} className="ams-dot" style={{ background: s.color }} />
      ))}
    </span>
  );
}

/** Bouton d'en-tête qui ouvre le panneau. */
export function PrinterSelect({ compact = false }: { compact?: boolean }) {
  const printer = usePrinter();
  const ams = useSettings((s) => s.ams);
  return (
    <details className="machine-select printer-menu">
      <summary className="btn machine-select__button" aria-label={`Imprimante et filaments : ${printer.name}${ams.enabled ? ', module multicolore activé' : ''}`}>
        <Icon name="printer" size={18} />
        <span className="machine-select__text">
          <span className="machine-select__value">{compact ? printer.shortName : printer.name}</span>
          <span className="printer-menu__sub">
            {ams.enabled ? (
              <>
                AMS <AmsDots slots={ams.slots} />
              </>
            ) : (
              dims(printer.bed, 0)
            )}
          </span>
        </span>
        <Icon name="chevronDown" size={16} />
      </summary>
      <div className="machine-select__panel card printer-menu__panel">
        <PrinterSettings />
      </div>
    </details>
  );
}

/** Contenu du panneau (aussi affiché tel quel dans l'onglet Impression du téléphone). */
export function PrinterSettings({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const printerId = useSettings((s) => s.printerId);
  const customBed = useSettings((s) => s.customBed);
  const setPrinter = useSettings((s) => s.setPrinter);
  const ams = useSettings((s) => s.ams);
  const setAmsEnabled = useSettings((s) => s.setAmsEnabled);
  const changeAmsUnits = useSettings((s) => s.changeAmsUnits);
  const printer = usePrinter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selectId = useId();
  const titleId = useId();
  const Heading = `h${headingLevel}` as const;

  return (
    <section className="printer-settings" aria-labelledby={titleId}>
      <Heading id={titleId} className="panel__heading">
        Imprimante et filaments
      </Heading>
      <div className="field">
        <label htmlFor={selectId} className="field__label">
          Imprimante
        </label>
        <div className="props__row">
          <select
            id={selectId}
            className="input"
            value={printerId}
            onChange={(e) => {
              setPrinter(e.target.value);
              if (e.target.value === CUSTOM_PRINTER_ID) dialogRef.current?.showModal();
            }}
          >
            {PRINTERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={CUSTOM_PRINTER_ID}>Personnalisée</option>
          </select>
          {printer.id === CUSTOM_PRINTER_ID && (
            <button type="button" className="icon-btn" aria-label="Modifier le volume de l’imprimante personnalisée" onClick={() => dialogRef.current?.showModal()}>
              <Icon name="settings" />
            </button>
          )}
        </div>
        <dl className="stats printer-settings__dims">
          <dt>Volume</dt>
          <dd>{dims(printer.id === CUSTOM_PRINTER_ID ? customBed : printer.bed, 1)}</dd>
          {printer.dualNozzleBed && (
            <>
              <dt>Deux buses</dt>
              <dd>{dims(printer.dualNozzleBed, 1)}</dd>
            </>
          )}
        </dl>
      </div>

      <label className="switch-row">
        <span className="switch-row__text">
          <span className="switch-row__title">Module multicolore (AMS)</span>
          <span className="switch-row__hint">{ams.enabled ? 'Les changements de couleur se font tout seuls' : 'Couleurs par hauteur avec des pauses'}</span>
        </span>
        <input type="checkbox" role="switch" checked={ams.enabled} onChange={(e) => setAmsEnabled(e.target.checked)} />
      </label>

      {ams.enabled && (
        <div className="ams-slots" role="group" aria-label="Emplacements de l’AMS">
          <div className="ams-slots__head">
            <span className="eyebrow">Emplacements de l’AMS</span>
            <span className="props__hint">{ams.slots.length}</span>
          </div>
          {ams.slots.map((slot, i) => (
            <AmsSlotRow key={i} index={i} slot={slot} />
          ))}
          <div className="props__row">
            {ams.slots.length + SLOTS_PER_UNIT <= MAX_SLOTS && (
              <button type="button" className="btn btn--sm btn--dashed" onClick={() => changeAmsUnits(1)}>
                <Icon name="plus" size={16} />
                Ajouter un AMS
              </button>
            )}
            {ams.slots.length > SLOTS_PER_UNIT && (
              <button type="button" className="btn btn--sm" onClick={() => changeAmsUnits(-1)}>
                <Icon name="minus" size={16} />
                Retirer le dernier AMS
              </button>
            )}
          </div>
          <p className="props__hint">
            Indiquez les bobines chargées : l’aperçu prend leurs couleurs et le 3MF relie chaque élément à son emplacement. Réglage mémorisé sur cet appareil.
          </p>
        </div>
      )}
      <CustomBedDialog dialogRef={dialogRef} />
    </section>
  );
}

function AmsSlotRow({ index, slot }: { index: number; slot: AmsSlot }) {
  const setAmsSlot = useSettings((s) => s.setAmsSlot);
  const n = index + 1;
  return (
    <div className="ams-slot">
      <span className="ams-slot__num">{n}</span>
      <label className="ams-slot__color" title="Couleur de la bobine">
        <span className="swatch swatch--lg" style={{ background: slot.color }} />
        <input type="color" className="sr-only" value={slot.color} onChange={(e) => setAmsSlot(index, { color: e.target.value })} aria-label={`Couleur de l’emplacement ${n}`} />
      </label>
      <input className="input" aria-label={`Nom du filament ${n}`} value={slot.name} maxLength={30} onChange={(e) => setAmsSlot(index, { name: e.target.value })} />
      <select className="input" aria-label={`Matière du filament ${n}`} value={slot.material} onChange={(e) => setAmsSlot(index, { material: e.target.value as FilamentMaterial })}>
        {FILAMENT_MATERIALS.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

function CustomBedDialog({ dialogRef }: { dialogRef: React.RefObject<HTMLDialogElement | null> }) {
  const customBed = useSettings((s) => s.customBed);
  const setCustomBed = useSettings((s) => s.setCustomBed);
  const [draft, setDraft] = useState<string[]>(() => customBed.map((v) => formatNumber(v, 1)));
  const axes = ['X (largeur)', 'Y (profondeur)', 'Z (hauteur)'];

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="custom-bed-title"
      onClose={() => setDraft(customBed.map((v) => formatNumber(v, 1)))}
    >
      <form
        method="dialog"
        className="dialog__body"
        onSubmit={() => {
          const values = draft.map(parseNumber);
          if (values.every((v) => Number.isFinite(v) && v > 0)) setCustomBed(values as Vec3);
        }}
      >
        <h2 id="custom-bed-title" className="panel__heading">
          Imprimante personnalisée
        </h2>
        <p style={{ color: 'var(--text-3)' }}>Volume d’impression en millimètres.</p>
        <div className="grid-3">
          {axes.map((axis, i) => (
            <label key={axis} className="field">
              <span className="field__label">{axis}</span>
              <input
                className="input input--num"
                inputMode="decimal"
                value={draft[i]}
                onChange={(e) => setDraft((d) => d.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
        </div>
        <div className="dialog__actions">
          <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
            Annuler
          </button>
          <button type="submit" className="btn btn--primary">
            Enregistrer
          </button>
        </div>
      </form>
    </dialog>
  );
}
