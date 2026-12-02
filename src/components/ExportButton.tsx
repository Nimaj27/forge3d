/**
 * Boutons et actions d'export : STL (avertissement si le maillage n'est pas imprimable) ou, avec un module
 * multicolore activé, 3MF pour Bambu Studio (une partie par couleur, reliée à son emplacement de l'AMS).
 */
import { useState } from 'react';
import { export3mf, exportColorStls, exportProjectZip, exportStl, stlFileName } from '../lib/exporter';
import { resolvePrinter } from '../lib/printers';
import { useIsDesktop } from '../lib/useMediaQuery';
import { useSceneStore } from '../store/sceneStore';
import { useSettings } from '../store/settingsStore';
import { Icon } from './Icon';
import { toast } from './Toast';

type ExportKind = 'stl' | 'project' | '3mf' | 'color-stl';

export function useExport() {
  const [busy, setBusy] = useState(false);
  const isDesktop = useIsDesktop();

  const run = async (kind: ExportKind) => {
    if (busy) return;
    const scene = useSceneStore.getState().scene;
    const settings = useSettings.getState();
    setBusy(true);
    try {
      if (kind === '3mf') {
        const bed = resolvePrinter(settings.printerId, settings.customBed).bed;
        const res = await export3mf(scene, settings.ams, bed);
        if (res.warnings.length) toast(`Exporté : ${res.fileName}. ${res.warnings.join(' ')}`, 'warning', 8000);
        else toast(`Exporté : ${res.fileName} (emplacement${res.slots.length > 1 ? 's' : ''} ${res.slots.join(', ')} de l’AMS)`, 'success');
        return;
      }
      if (kind === 'color-stl') {
        const res = await exportColorStls(scene, settings.ams);
        if (res.warnings.length) toast(`Exporté : ${res.fileName}. ${res.warnings.join(' ')}`, 'warning', 8000);
        else toast(`Exporté : ${res.fileName} (${res.count} STL, un par couleur)`, 'success');
        return;
      }
      const res = kind === 'stl' ? await exportStl(scene, { zip: !isDesktop }) : await exportProjectZip(scene);
      if (res.warnings.length) {
        toast(`Exporté, mais le maillage n’est pas parfait : ${res.warnings.join(' ')}`, 'warning', 8000);
      } else {
        const names = res.files.map((f) => f.fileName).join(' + ');
        toast(kind === 'stl' ? `Exporté : ${names} (maillage vérifié)` : 'Projet téléchargé (.zip)', 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export impossible', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    exportStl: () => run('stl'),
    exportProject: () => run('project'),
    export3mf: () => run('3mf'),
    exportColorStls: () => run('color-stl'),
  };
}

/** Libellé « Exporter bouclier.stl + socle.stl » selon les pièces (ou le 3MF avec un AMS). */
export function useExportLabel(): string {
  const scene = useSceneStore((s) => s.scene);
  const ams = useSettings((s) => s.ams.enabled);
  if (ams) return 'Exporter le 3MF pour Bambu Studio';
  const parts = scene.parts.filter((p) => p.objects.length);
  if (parts.length === 0) return 'Exporter le STL';
  if (parts.length > 3) return `Exporter ${parts.length} STL`;
  return `Exporter ${parts.map((p) => stlFileName(scene, p)).join(' + ')}`;
}

/** Action principale : 3MF si un module multicolore est activé, sinon STL. */
export function ExportButton({ label, size = 'md', className = '' }: { label?: string; size?: 'md' | 'lg'; className?: string }) {
  const { busy, exportStl, export3mf } = useExport();
  const ams = useSettings((s) => s.ams.enabled);
  const parts = useSceneStore((s) => s.scene.parts.filter((p) => p.objects.length).length);
  const text = ams ? (label && label.includes('3MF') ? label : 'Exporter le 3MF') : (label ?? (parts > 1 ? 'Exporter les STL' : 'Exporter le STL'));
  return (
    <button
      type="button"
      className={`btn btn--primary ${size === 'lg' ? 'btn--lg' : ''} ${className}`}
      onClick={ams ? export3mf : exportStl}
      disabled={busy || parts === 0}
      aria-busy={busy}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="download" />}
      {busy ? 'Export…' : text}
    </button>
  );
}

/** Exports secondaires avec un AMS : un STL par couleur, et le projet. */
export function ColorExportExtras() {
  const { busy, exportColorStls } = useExport();
  const ams = useSettings((s) => s.ams.enabled);
  if (!ams) return null;
  return (
    <>
      <button type="button" className="btn btn--block" onClick={exportColorStls} disabled={busy}>
        <Icon name="layers" />
        STL par couleur (.zip)
      </button>
      <p className="props__hint">Le 3MF est un seul fichier : chaque couleur y est déjà reliée à son emplacement de l’AMS. Ouvrez-le dans Bambu Studio, tranchez, imprimez.</p>
    </>
  );
}
