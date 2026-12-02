/**
 * Fenêtre d'import d'un fichier 3D (STL, 3MF) : résumé du fichier, réparation, unités, objets à garder,
 * couleurs du fichier → emplacements de l'AMS, et disposition. Ouverte par le bouton « Fichier 3D » ou
 * par un fichier déposé sur l'aperçu.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { create } from 'zustand';
import type { ImportSummary } from '../geometry/modelImport';
import { applyImport, defaultSlotFor, fileColors, IMPORT_ACCEPT, inspectFile, type ImportChoices } from '../editor/modelImport';
import { colorDistance, slotLabel } from '../lib/filaments';
import { dims, formatNumber } from '../lib/format';
import { usePrinter, useSettings } from '../store/settingsStore';
import { Icon } from './Icon';
import { toast } from './Toast';

export const useImportStore = create<{ file: File | null; open: (file: File) => void; close: () => void }>((set) => ({
  file: null,
  open: (file) => set({ file }),
  close: () => set({ file: null }),
}));

function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n, 0)} ${n > 1 ? many : one}`;
}

function repairText(r: ImportSummary['repair']): string | null {
  const parts: string[] = [];
  if (r.holes) parts.push(plural(r.holes, 'trou bouché', 'trous bouchés'));
  if (r.flipped) parts.push(plural(r.flipped, 'face retournée', 'faces retournées'));
  if (r.removed) parts.push(plural(r.removed, 'triangle en double retiré', 'triangles en double retirés'));
  return parts.length ? `Réparé : ${parts.join(', ')}` : null;
}

/** Bouton « Fichier 3D (STL, 3MF) » : choisit un fichier et ouvre la fenêtre d'import. */
export function ImportModelButton({ className = 'btn btn--dashed add-model', iconSize = 16, label = 'Fichier 3D (STL, 3MF)' }: { className?: string; iconSize?: number; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.click()}>
        <Icon name="upload" size={iconSize} />
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept={IMPORT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) useImportStore.getState().open(f);
        }}
      />
    </>
  );
}

export function ImportDialog() {
  const file = useImportStore((s) => s.file);
  const close = useImportStore((s) => s.close);
  const ref = useRef<HTMLDialogElement>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(1);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [mode, setMode] = useState<ImportChoices['mode']>('parts');
  const [slotMap, setSlotMap] = useState<Record<string, number>>({});
  const ams = useSettings((s) => s.ams);
  const printer = usePrinter();
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (file && !d.open) d.showModal();
    if (!file && d.open) d.close();
  }, [file]);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setSummary(null);
    setError(null);
    setScale(1);
    inspectFile(file)
      .then((s) => {
        if (cancelled) return;
        setSummary(s);
        setSelected(s.objects.map(() => true));
        setMode('parts');
        setSlotMap(Object.fromEntries(fileColors(s).map((c) => [c.key, defaultSlotFor(c, useSettings.getState().ams.slots)])));
      })
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : 'Fichier illisible'));
    return () => {
      cancelled = true;
    };
  }, [file]);

  const colors = summary ? fileColors(summary) : [];
  const chosen = summary ? summary.objects.filter((_, i) => selected[i]) : [];
  const size = summary ? (summary.size.map((v) => v * scale) as [number, number, number]) : null;
  const fits = size ? size.every((v, i) => v <= printer.bed[i] + 1e-6) : true;

  const doImport = async () => {
    if (!summary || !chosen.length) return;
    setBusy(true);
    try {
      const n = await applyImport(summary, { scale, selected, mode, slotMap: ams.enabled && colors.length ? slotMap : undefined });
      toast(`Importé : ${plural(n, 'élément', 'éléments')} de ${summary.fileName}`, 'success');
      close();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import impossible', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="dialog import-dialog" aria-labelledby={titleId} onClose={close}>
      <div className="dialog__body import-dialog__body">
        <div className="import-dialog__head">
          <h2 id={titleId} className="panel__heading">
            Importer un fichier 3D
          </h2>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="Fermer" onClick={close}>
            <Icon name="close" />
          </button>
        </div>

        {!summary && !error && (
          <p className="import-dialog__reading" role="status">
            <span className="spinner" aria-hidden="true" /> Lecture et réparation de {file?.name}…
          </p>
        )}
        {error && (
          <div className="notice notice--error" role="alert">
            <Icon name="error" size={18} />
            <span>{error}</span>
          </div>
        )}

        {summary && (
          <>
            <div className="import-file">
              <Icon name="cube" size={28} />
              <span className="import-file__text">
                <strong>{summary.fileName}</strong>
                <span className="props__hint">
                  {summary.format.toUpperCase()} · {plural(summary.objects.length, 'objet', 'objets')} ·{' '}
                  {plural(
                    summary.objects.reduce((n, o) => n + o.parts.length, 0),
                    'partie',
                    'parties',
                  )}
                </span>
                <span className="import-file__ok">
                  <Icon name="check" size={16} /> {repairText(summary.repair) ?? 'Maillage étanche, aucune réparation nécessaire'}
                </span>
              </span>
            </div>

            <section className="import-section" aria-label="Taille">
              <h3 className="eyebrow">Taille</h3>
              <dl className="stats">
                <dt>Unités</dt>
                <dd>{summary.unitNote}</dd>
                <dt>Ensemble</dt>
                <dd>{size && dims(size, 1)}</dd>
              </dl>
              {!fits && (
                <p className="notice notice--warning">
                  <Icon name="warning" size={18} />
                  <span>
                    Plus grand que le plateau de la {printer.name} ({dims(printer.bed, 0)}) : réduisez-le après l’import.
                  </span>
                </p>
              )}
              {summary.suggestions.length > 0 && (
                <div className="import-units notice notice--warning">
                  <span>
                    <strong>Très petit : {dims(summary.size, 1)}.</strong> Le fichier est sans doute en {summary.suggestions.map((s) => s.label).join(' ou en ')}.
                  </span>
                  <div role="group" aria-label="Unités du fichier" className="import-units__choices">
                    {summary.suggestions.map((s) => (
                      <button key={s.factor} type="button" className="btn btn--sm" aria-pressed={scale === s.factor} onClick={() => setScale(s.factor)}>
                        × {formatNumber(s.factor, 1)} ({s.label})
                      </button>
                    ))}
                    <button type="button" className="btn btn--sm" aria-pressed={scale === 1} onClick={() => setScale(1)}>
                      Garder tel quel
                    </button>
                  </div>
                </div>
              )}
            </section>

            {summary.objects.length > 1 && (
              <section className="import-section" aria-label="Objets du fichier">
                <h3 className="eyebrow">Objets du fichier</h3>
                {summary.objects.map((o, i) => (
                  <label key={i} className="import-row">
                    <input type="checkbox" checked={selected[i] ?? false} onChange={(e) => setSelected((s) => s.map((v, j) => (j === i ? e.target.checked : v)))} />
                    <span className="import-row__name">{o.name}</span>
                    <span className="props__hint">
                      {dims(
                        o.size.map((v) => v * scale),
                        1,
                      )}{' '}
                      · {plural(o.parts.length, 'partie', 'parties')}
                    </span>
                  </label>
                ))}
              </section>
            )}

            {colors.length > 0 &&
              (ams.enabled ? (
                <section className="import-section" aria-label="Couleurs du fichier">
                  <h3 className="eyebrow">Couleurs du fichier → emplacements de l’AMS</h3>
                  {colors.map((c) => {
                    const slot = slotMap[c.key] ?? 1;
                    const far = c.color && ams.slots[slot - 1] ? colorDistance(c.color, ams.slots[slot - 1].color) > 25 : false;
                    return (
                      <div key={c.key} className={`import-color ${far ? 'is-far' : ''}`}>
                        <span className="swatch swatch--md" style={{ background: c.color ?? '#9A9DA2' }} />
                        <span className="import-color__text">
                          <strong>{c.slot ? `Filament ${c.slot} du fichier` : 'Couleur du fichier'}</strong>
                          <span className="props__hint">
                            {c.parts.slice(0, 3).join(', ')}
                            {far ? ' · couleur absente de l’AMS' : ''}
                          </span>
                        </span>
                        <Icon name="chevronRight" size={16} />
                        <select
                          className="input"
                          aria-label={`Emplacement de l’AMS pour ${c.slot ? `le filament ${c.slot} du fichier` : 'cette couleur'}`}
                          value={slot}
                          onChange={(e) => setSlotMap((m) => ({ ...m, [c.key]: Number(e.target.value) }))}
                        >
                          {ams.slots.map((_, k) => (
                            <option key={k} value={k + 1}>
                              {slotLabel(ams.slots, k + 1)}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </section>
              ) : (
                <p className="props__hint">Ce fichier a plusieurs couleurs : activez le module multicolore (AMS) dans « Imprimante et filaments » pour les garder.</p>
              ))}

            {chosen.length > 1 && (
              <section className="import-section" aria-label="Placement">
                <h3 className="eyebrow">Placement</h3>
                <div role="group" aria-label="Pièces créées" className="segmented segmented--grid segmented--inset">
                  <button type="button" aria-pressed={mode === 'parts'} onClick={() => setMode('parts')}>
                    Une pièce par objet
                  </button>
                  <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>
                    Tout dans une pièce
                  </button>
                </div>
              </section>
            )}
            <p className="props__hint">Posé à plat et centré sur le plateau. Le modèle se modifie ensuite en entier : taille, rotation, couleur, trous et textes ajoutés.</p>
          </>
        )}

        <div className="dialog__actions">
          <button type="button" className="btn" onClick={close}>
            Annuler
          </button>
          <button type="button" className="btn btn--primary" disabled={!summary || !chosen.length || busy} aria-busy={busy} onClick={doImport}>
            <Icon name="check" size={18} />
            {chosen.length > 1 ? `Importer ${chosen.length} objets` : 'Importer'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
