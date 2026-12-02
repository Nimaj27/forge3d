/** Propriétés d'un maillage importé : il se transforme en entier (taille, rotation), sans cotes internes. */
import { useState } from 'react';
import type { SceneObject, Vec3 } from '../../shared/scene';
import { geometry } from '../geometry/client';
import { useObjectEvaluation } from '../geometry/useEvaluation';
import { formatNumber } from '../lib/format';
import { useSceneStore } from '../store/sceneStore';
import { NumberField, SliderField } from './fields';
import { Icon } from './Icon';
import { toast } from './Toast';

export function MeshFields({ object }: { object: Extract<SceneObject, { kind: 'mesh' }> }) {
  const ev = useObjectEvaluation(object);
  const patchTransform = useSceneStore((s) => s.patchTransform);
  const [lock, setLock] = useState(true);
  const [busy, setBusy] = useState(false);
  const t = object.transform;
  const scale: Vec3 = t.scale ?? [1, 1, 1];
  const uniform = Math.abs(scale[0]) === Math.abs(scale[1]) && Math.abs(scale[1]) === Math.abs(scale[2]);
  const base: Vec3 | null = ev?.bounds ? [0, 1, 2].map((i) => ev.bounds!.max[i] - ev.bounds!.min[i]) as Vec3 : null;
  const sign = (i: number) => (scale[i] < 0 ? -1 : 1);
  const setUniform = (k: number) => patchTransform(object.id, { scale: [k * sign(0), k * sign(1), k * sign(2)] });
  const setDim = (i: number, v: number) => {
    if (!base || base[i] <= 0) return;
    const k = v / base[i];
    if (lock) setUniform(k);
    else patchTransform(object.id, { scale: scale.map((s, j) => (j === i ? k * sign(j) : s)) as Vec3 });
  };
  const layFlat = async () => {
    setBusy(true);
    try {
      const r = await geometry().layFlat(object);
      if (!r) return;
      patchTransform(object.id, { rotation: r.rotation, position: [t.position[0], t.position[1], Math.round(r.z * 1000) / 1000] });
      toast('Posé sur sa plus grande face.', 'success');
    } finally {
      setBusy(false);
    }
  };
  const labels = ['Largeur', 'Profondeur', 'Hauteur'];

  return (
    <>
      <p className="props__hint">Maillage importé{object.params.source ? ` · ${object.params.source}` : ''}</p>
      <section className="props__group" aria-label="Taille">
        {uniform && (
          <SliderField
            label="Échelle"
            min={10}
            max={400}
            step={1}
            value={Math.round(Math.abs(scale[0]) * 1000) / 10}
            display={`${formatNumber(Math.abs(scale[0]) * 100, 1)} %`}
            onChange={(pct) => setUniform(pct / 100)}
          />
        )}
        {base && (
          <div className="grid-3">
            {labels.map((label, i) => (
              <NumberField key={label} label={label} compact value={base[i] * Math.abs(scale[i])} min={0.1} max={5000} decimals={1} onChange={(v) => setDim(i, v)} />
            ))}
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
          Garder les proportions
        </label>
        <div className="grid-2">
          <button type="button" className="btn btn--sm" disabled={busy} onClick={layFlat}>
            <Icon name="layers" size={16} />
            Poser sur une face
          </button>
          <button type="button" className="btn btn--sm" onClick={() => patchTransform(object.id, { rotation: [t.rotation[0], t.rotation[1], (t.rotation[2] + 90) % 360] })}>
            <Icon name="rotate" size={16} />
            Pivoter de 90°
          </button>
        </div>
      </section>
      <p className="notice notice--info">
        <Icon name="info" size={18} />
        <span>Un modèle importé se modifie en entier : taille, position, couleur. Pour le personnaliser, ajoutez-lui du texte, des formes ou des trous.</span>
      </p>
    </>
  );
}
