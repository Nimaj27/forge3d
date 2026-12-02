/**
 * Bandeau « Couleurs » d'une pièce.
 * - Sans module multicolore : couleurs par couche, avec une pause pour changer le filament à la main.
 * - Avec un AMS : couleurs par élément (un filament par élément) ou par hauteur (changements
 *   automatiques), et filaments utilisés avec leur poids.
 */
import { useId, useState } from 'react';
import type { Part, Scene } from '../../shared/scene';
import type { PartColorRegions } from '../geometry/types';
import { filamentGrams, nearestSlot, objectFilament, slotLabel, type AmsSlot } from '../lib/filaments';
import { formatNumber, mm, parseNumber } from '../lib/format';
import { colorBands, pauseHeights } from '../lib/layers';
import { useSettings } from '../store/settingsStore';
import { Icon } from './Icon';

const COLOR_NAMES: Record<string, string> = {
  '#9a9da2': 'Gris',
  '#d6a838': 'Or',
  '#ffffff': 'Blanc',
  '#000000': 'Noir',
  '#1a1a1a': 'Noir',
  '#c0392b': 'Rouge',
  '#2e86de': 'Bleu',
  '#27ae60': 'Vert',
};

export function colorName(hex: string, index: number): string {
  return COLOR_NAMES[hex.toLowerCase()] ?? `Couleur ${index + 1}`;
}

interface ColorBarProps {
  scene: Scene;
  part: Part;
  /** Hauteur de la pièce dans l'orientation d'impression */
  height: number | null;
  onChange: (part: Part) => void;
  compact?: boolean;
  /** Volumes de chaque couleur (module multicolore) */
  regions?: PartColorRegions;
}

export function ColorBar(props: ColorBarProps) {
  const ams = useSettings((s) => s.ams);
  const { part, onChange, compact } = props;
  if (!ams.enabled) return <HeightColors {...props} />;
  const byObject = part.colorMode === 'objects';
  return (
    <div className={`colorbar colorbar--ams ${compact ? 'colorbar--compact' : ''}`}>
      <div className="colorbar__head">
        <span className="colorbar__title">Couleurs</span>
        <div role="group" aria-label="Façon de colorer" className="segmented segmented--inset segmented--compact">
          <button type="button" aria-pressed={byObject} onClick={() => onChange({ ...part, colorMode: 'objects' })}>
            Par élément
          </button>
          <button type="button" aria-pressed={!byObject} onClick={() => onChange({ ...part, colorMode: undefined })}>
            Par hauteur
          </button>
        </div>
        <span className="stage__spacer" />
        <span className="colorbar__hint">L’AMS change de filament tout seul : aucune pause à surveiller.</span>
      </div>
      {byObject ? <ObjectColors {...props} slots={ams.slots} /> : <HeightColors {...props} slots={ams.slots} />}
    </div>
  );
}

/** Filaments utilisés par élément, avec leur poids. */
function ObjectColors({ part, regions, slots }: ColorBarProps & { slots: AmsSlot[] }) {
  const used = new Map<number, string[]>();
  for (const o of part.objects) {
    if (o.hidden || o.mode === 'hole') continue;
    const f = objectFilament(o);
    used.set(f, [...(used.get(f) ?? []), o.name || 'élément']);
  }
  const volumes = new Map(regions?.status === 'ok' ? regions.regions.map((r) => [r.filament, r.volume]) : []);
  const list = [...used.keys()].sort((a, b) => a - b);
  if (!list.length) return <p className="props__hint">Ajoutez des éléments pour leur choisir un filament.</p>;
  return (
    <>
      <ul className="colorbar__chips" aria-label="Filaments utilisés">
        {list.map((f) => {
          const names = used.get(f)!;
          const slot = slots[f - 1];
          const v = volumes.get(f);
          return (
            <li key={f} className={`filament-chip ${slot ? '' : 'is-missing'}`}>
              <span className="swatch" style={{ background: slot?.color ?? '#9A9DA2' }} />
              <strong>{slotLabel(slots, f)}</strong>
              <span className="filament-chip__meta">
                {names.slice(0, 2).join(', ')}
                {names.length > 2 ? '…' : ''}
                {v !== undefined ? ` · ≈ ${formatNumber(filamentGrams(v, slot?.material), 0)} g` : ''}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="props__hint">Choisissez le filament de chaque élément dans ses propriétés. Là où deux éléments se touchent, le plus bas dans la liste garde sa couleur.</p>
    </>
  );
}

/** Couleurs par hauteur : pauses (sans AMS) ou changements automatiques (avec AMS). */
function HeightColors({ scene, part, height, onChange, compact, slots }: ColorBarProps & { slots?: AmsSlot[] }) {
  const filaments = useSettings((s) => s.filaments);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const auto = !!slots;
  const pauses = pauseHeights(part.colorChanges, scene.firstLayerHeight, scene.layerHeight);
  const bands = colorBands(pauses, scene.layerHeight, part.colors, slots ? slots.map((s) => s.color) : filaments);

  const setColor = (i: number, color: string) => {
    const colors = bands.map((b) => b.color);
    colors[i] = color;
    onChange({ ...part, colors });
  };
  const removePause = (i: number) => {
    // i = index de la tranche (≥ 1) ; on retire le changement correspondant
    const changes = [...(part.colorChanges ?? [])].sort((a, b) => a - b);
    changes.splice(i - 1, 1);
    const colors = bands.map((b) => b.color);
    colors.splice(i, 1);
    onChange({ ...part, colorChanges: changes.length ? changes : undefined, colors: changes.length ? colors : undefined });
  };
  const addPause = () => {
    const z = parseNumber(draft);
    if (!Number.isFinite(z) || z <= 0) return;
    const changes = [...(part.colorChanges ?? []), z].sort((a, b) => a - b);
    onChange({ ...part, colorChanges: changes, colors: undefined });
    setAdding(false);
    setDraft('');
  };
  const range = (b: (typeof bands)[number], i: number) =>
    i === 0 ? (pauses.length ? `0 → ${mm(b.to, 1)}` : 'sur toute la hauteur') : `à partir de ${mm(b.pauseAt ?? 0, 1)}`;

  const body = (
    <>
      {!auto && <span className="colorbar__title">Couleurs par couche</span>}
      {bands.map((b, i) => (
        <span key={i} className="colorbar__band">
          {slots ? (
            <>
              <span className="swatch" style={{ background: b.color }} />
              <label className="sr-only" htmlFor={`${inputId}-band-${i}`}>
                Filament de la tranche {i + 1}
              </label>
              <select id={`${inputId}-band-${i}`} className="input colorbar__slot" value={nearestSlot(slots, b.color)} onChange={(e) => setColor(i, slots[Number(e.target.value) - 1].color)}>
                {slots.map((_, k) => (
                  <option key={k} value={k + 1}>
                    {slotLabel(slots, k + 1)}
                  </option>
                ))}
              </select>
              <span>{range(b, i)}</span>
            </>
          ) : (
            <>
              <label className="colorbar__swatch" title="Changer la couleur">
                <span className="swatch" style={{ background: b.color }} />
                <input type="color" className="sr-only" value={b.color} onChange={(e) => setColor(i, e.target.value)} aria-label={`Couleur de la tranche ${i + 1}`} />
              </label>
              <span>
                {colorName(b.color, i)} {range(b, i)}
              </span>
            </>
          )}
          {i > 0 && (
            <button
              type="button"
              className="icon-btn icon-btn--plain colorbar__remove"
              aria-label={`Supprimer le changement de couleur à ${mm(b.pauseAt ?? 0, 1)}`}
              onClick={() => removePause(i)}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </span>
      ))}
      <span className="stage__spacer" />
      {adding ? (
        <form
          className="colorbar__add"
          onSubmit={(e) => {
            e.preventDefault();
            addPause();
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Hauteur du changement de couleur en millimètres
          </label>
          <input
            id={inputId}
            className="input input--num"
            style={{ width: 110, minHeight: 40 }}
            inputMode="decimal"
            placeholder={height ? `0 à ${Math.floor(height)}` : 'Z en mm'}
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn btn--sm btn--primary">
            Ajouter
          </button>
          <button type="button" className="btn btn--sm" onClick={() => setAdding(false)}>
            Annuler
          </button>
        </form>
      ) : (
        <button type="button" className="btn btn--sm" onClick={() => setAdding(true)}>
          <Icon name={auto ? 'palette' : 'pause'} size={16} />
          {auto ? 'Changer de couleur à une hauteur' : 'Ajouter une pause'}
        </button>
      )}
      {pauses.length > 0 && (
        <span className="colorbar__pauses">
          {pauses.map((p) => (
            <span key={p} className="pill pill--sm">
              {auto ? 'Changement' : 'Pause'} à {mm(p, 1)}
            </span>
          ))}
        </span>
      )}
    </>
  );
  return auto ? <div className="colorbar__bands">{body}</div> : <div className={`colorbar ${compact ? 'colorbar--compact' : ''}`}>{body}</div>;
}
