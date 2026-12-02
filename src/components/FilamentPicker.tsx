/** Choix du filament (emplacement de l'AMS) d'un élément, dans ses propriétés. */
import type { SceneObject } from '../../shared/scene';
import { objectFilament } from '../lib/filaments';
import { useSceneStore } from '../store/sceneStore';
import { useSettings } from '../store/settingsStore';

export function FilamentPicker({ object }: { object: SceneObject }) {
  const ams = useSettings((s) => s.ams);
  const part = useSceneStore((s) => s.scene.parts.find((p) => p.objects.some((o) => o.id === object.id)));
  const updateObject = useSceneStore((s) => s.updateObject);
  const updatePart = useSceneStore((s) => s.updatePart);
  if (!ams.enabled || object.mode === 'hole') return null;

  if (!part) {
    return (
      <section className="filament-picker" aria-label="Filament">
        <h3 className="filament-picker__title">Filament</h3>
        <p className="props__hint">Le filament se choisit sur le groupe qui contient cet élément.</p>
      </section>
    );
  }
  if (part.colorMode !== 'objects') {
    return (
      <section className="filament-picker" aria-label="Filament">
        <h3 className="filament-picker__title">Filament</h3>
        <p className="props__hint">Cette pièce est colorée par hauteur.</p>
        <button type="button" className="btn btn--sm" onClick={() => updatePart(part.id, (p) => ({ ...p, colorMode: 'objects' }))}>
          Colorer par élément
        </button>
      </section>
    );
  }
  const current = objectFilament(object);
  return (
    <section className="filament-picker" aria-label="Filament">
      <h3 className="filament-picker__title">Filament</h3>
      <div role="group" aria-label={`Filament de ${object.name || 'l’élément'}`} className="filament-picker__grid">
        {ams.slots.map((slot, i) => (
          <button
            key={i}
            type="button"
            className="filament-option"
            aria-pressed={current === i + 1}
            onClick={() => updateObject(object.id, (o) => ({ ...o, filament: i + 1 }))}
          >
            <span className="swatch swatch--md" style={{ background: slot.color }} />
            <span className="filament-option__text">
              <span className="filament-option__num">{i + 1}</span>
              {slot.name}
            </span>
          </button>
        ))}
      </div>
      {current > ams.slots.length && <p className="props__hint">Emplacement {current} absent de l’AMS : choisissez-en un autre.</p>}
    </section>
  );
}
