/**
 * Atelier › Laser : designs pour la découpe laser.
 * Planche (pièces placées, sélection, déplacement), modèles réglables, matériau et trait,
 * vérifications avant découpe, vue « Monté en 3D », export SVG / DXF, et continuité avec le reste
 * de Forge3D (croquis 2D, pièce 3D, fichiers SVG / DXF, images).
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LASER_OP_INFO, MATERIAL_IDS, MATERIALS, type LaserDesign, type LaserItem, type LaserOp, type LaserPiece, type MaterialId } from '../../shared/laser';
import type { FontId } from '../../shared/fonts';
import { AtelierModeSwitch } from '../components/AtelierModeSwitch';
import { StatusPill } from '../components/ChecksPanel';
import { NumberField, SliderField } from '../components/fields';
import { Icon, type IconName } from '../components/Icon';
import { LaserExportButton, useLaserExport } from '../components/LaserHeader';
import { LaserSheet } from '../components/LaserSheet';
import { FontSelect } from '../components/ObjectProperties';
import { TemplateFieldInput } from '../components/TemplateProperties';
import { toast } from '../components/Toast';
import { useSceneView } from '../editor/useSceneView';
import { useShortcuts } from '../editor/useShortcuts';
import { geometry } from '../geometry/client';
import type { CheckLevel } from '../geometry/types';
import { laserAssemblyScene } from '../laser/assembly';
import { contourPiece, imagePiece, shapePiece, sketchPiece, slicePieces, textPiece } from '../laser/continuity';
import { detachLaserTemplate, getLaserTemplate, laserTemplateChecks, normalizeLaserParams } from '../laser/templates';
import type { LaserFix, LaserPrepared } from '../laser/types';
import * as L from '../laser/useLaser';
import { degrees, formatNumber } from '../lib/format';
import { readImageFile } from '../lib/imageFile';
import { useIsDesktop } from '../lib/useMediaQuery';
import { emptyScene } from '../scene/factory';
import { importSketchFile } from '../sketch/importFile';
import { useSketchStore } from '../sketch/sketchStore';
import { useHistory, useSceneStore } from '../store/sceneStore';
import { usePrinter } from '../store/settingsStore';
import type { TemplateField } from '../templates/types';
import { Viewer3D } from '../viewer/Viewer3D';
import { UndoRedo } from './EditeurPage';

type View = 'planche' | 'monte';
type Params = Record<string, unknown>;

const LEVEL_ICON: Record<CheckLevel, IconName> = {
  ok: 'check',
  warn: 'warning',
  error: 'error',
  pending: 'dots',
};
const LEVEL_TEXT: Record<CheckLevel, string> = {
  ok: 'Validé',
  warn: 'À vérifier',
  error: 'Problème',
  pending: 'Calcul en cours',
};
const FIX_LABEL: Record<LaserFix, string> = {
  arrange: 'Agencer automatiquement',
  growSheet: 'Agrandir la planche',
  thickenText: 'Épaissir les textes',
};
const OP_OPTIONS: LaserOp[] = ['engrave', 'score', 'cut'];

function size(b: { min: [number, number]; max: [number, number] } | null | undefined): string {
  return b ? `${formatNumber(b.max[0] - b.min[0], 0)} × ${formatNumber(b.max[1] - b.min[1], 0)}` : '—';
}

/** État partagé par les mises en page ordinateur et téléphone. */
function useLaserController() {
  const design = L.useLaserDesign();
  const machine = L.useLaserMachine();
  const { prepared, busy } = L.useLaserPrepared(design, machine);
  const [params, setParams] = useSearchParams();
  const [incoming] = useState(() => ({
    modele: params.get('modele'),
    depuis: params.get('depuis'),
  }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visible, setVisible] = useState<Record<LaserOp, boolean>>({
    cut: true,
    score: true,
    engrave: true,
  });
  const [view, setView] = useState<View>('planche');
  const [zoom, setZoom] = useState(1);
  const [show3d, setShow3d] = useState(incoming.depuis === '3d');
  const [highlightImport] = useState(incoming.depuis === 'fichier');

  const selected = design?.pieces.find((p) => p.id === selectedId) ?? null;
  const status = L.laserStatus(prepared, design);

  const addFromSketch = () => {
    const sk = useSketchStore.getState();
    const piece = sketchPiece(sk.shapes, sk.name || 'Croquis');
    if (!piece) {
      toast('Croquis vide : dessinez d’abord dans Atelier › Croquis 2D.', 'info', 6000);
      return;
    }
    L.addLaserPiece(piece);
    setSelectedId(piece.id);
    toast('Croquis ajouté à la planche : ses contours seront découpés.', 'success');
  };

  // ouverture d'un modèle ou d'une source (liens de la galerie), une seule fois
  useEffect(() => {
    if (incoming.modele) L.openLaserTemplate(incoming.modele);
    else L.ensureLaserDesign();
    if (incoming.depuis === 'croquis') addFromSketch();
    if (incoming.modele || incoming.depuis) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const select = (id: string | null) => setSelectedId(id);
  const remove = () => {
    if (!selected) return;
    if (selected.origin !== 'user') {
      toast('Les pièces du modèle se règlent dans ses réglages (ou détachez le modèle).', 'info', 6000);
      return;
    }
    L.removePiece(selected.id);
    setSelectedId(null);
  };

  useShortcuts({
    hasSelection: () => !!selected,
    remove,
    deselect: () => setSelectedId(null),
    rotate: () => selected && L.rotatePiece(selected.id, prepared),
    // flèche haut : vers le haut de l'écran (Y du dessin vers le bas)
    nudge: (dx, dy) => selected && L.nudgePiece(selected.id, dx, -dy, prepared),
  });

  const onFix = (fix: LaserFix) => {
    if (fix === 'arrange') L.arrangeAll();
    else if (fix === 'growSheet') L.growSheet(prepared, machine);
    else L.thickenTexts();
  };

  return {
    design,
    prepared,
    busy,
    status,
    selected,
    selectedId,
    select,
    remove,
    visible,
    setVisible,
    view,
    setView,
    zoom,
    setZoom,
    show3d,
    setShow3d,
    highlightImport,
    addFromSketch,
    onFix,
  };
}

type Controller = ReturnType<typeof useLaserController>;

export function LaserPage() {
  const isDesktop = useIsDesktop();
  const c = useLaserController();
  if (!c.design)
    return (
      <div className="page-loading" role="status">
        Préparation de la planche…
      </div>
    );
  return isDesktop ? <DesktopLaser c={c} design={c.design} /> : <MobileLaser c={c} design={c.design} />;
}

function DesktopLaser({ c, design }: { c: Controller; design: LaserDesign }) {
  return (
    <div className="workspace">
      <aside className="panel panel--left" aria-label="Pièces et opérations">
        <ModelCard design={design} />
        <PiecesList design={design} prepared={c.prepared} selectedId={c.selectedId} onSelect={c.select} />
        <OpsLegend visible={c.visible} setVisible={c.setVisible} />
        <AddPanel c={c} />
      </aside>

      <section className="stage" aria-label="Planche">
        <div className="stage__toolbar">
          <ViewSwitch view={c.view} setView={c.setView} />
          <button type="button" className="btn btn--sm" onClick={L.arrangeAll}>
            <Icon name="grid" size={16} />
            Agencer automatiquement
          </button>
          <UndoRedo />
          <div className="stage__spacer" />
          <SheetSize design={design} />
          {c.view === 'planche' && <ZoomButtons zoom={c.zoom} setZoom={c.setZoom} />}
          <StatusPill level={c.status} okText="Prêt à découper" />
        </div>
        <div className="viewer-frame laser-frame">{c.view === 'planche' ? <SheetArea c={c} design={design} /> : <AssemblyView design={design} prepared={c.prepared} />}</div>
        <StatsBar prepared={c.prepared} />
      </section>

      <aside className="panel panel--right" aria-label="Réglages">
        {c.selected ? (
          <PieceProperties piece={c.selected} prepared={c.prepared} onClose={() => c.select(null)} onRemove={c.remove} onSelect={c.select} />
        ) : (
          <TemplateSettings design={design} />
        )}
        <MaterialSettings design={design} />
        <LaserChecks design={design} prepared={c.prepared} busy={c.busy} status={c.status} onFix={c.onFix} />
        <ExportSection />
      </aside>
    </div>
  );
}

function MobileLaser({ c, design }: { c: Controller; design: LaserDesign }) {
  const [tab, setTab] = useState<'pieces' | 'reglages' | 'verifs'>('reglages');
  const { canUndo, undo } = useHistory();
  const problems = (c.prepared?.checks ?? []).filter((x) => x.level === 'error' || x.level === 'warn').length;
  return (
    <div className="m-laser mobile-body">
      <header className="mobile-header">
        <span className="mobile-header__title">Atelier</span>
        <AtelierModeSwitch compact />
        <span className="stage__spacer" />
        <button type="button" className="icon-btn icon-btn--plain" aria-label="Annuler" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <LaserExportButton compact />
      </header>
      <div className="m-laser__sheet">{c.view === 'planche' ? <SheetArea c={c} design={design} /> : <AssemblyView design={design} prepared={c.prepared} />}</div>
      <div className="m-laser__bar">
        <ViewSwitch view={c.view} setView={c.setView} compact />
        <StatusPill level={c.status} compact okText="Prêt à découper" />
      </div>
      <section className="m-laser__panel" aria-label="Panneaux">
        <div role="tablist" aria-label="Panneaux" className="segmented segmented--grid segmented--inset">
          {(
            [
              ['pieces', 'Pièces'],
              ['reglages', 'Réglages'],
              ['verifs', problems ? `Vérifs (${problems})` : 'Vérifs'],
            ] as const
          ).map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} aria-controls={`laser-tab-${t}`} id={`laser-tabbtn-${t}`} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>
        <div className="m-laser__body" role="tabpanel" id={`laser-tab-${tab}`} aria-labelledby={`laser-tabbtn-${tab}`}>
          {tab === 'pieces' && (
            <>
              {c.selected && <PieceProperties piece={c.selected} prepared={c.prepared} onClose={() => c.select(null)} onRemove={c.remove} onSelect={c.select} />}
              <PiecesList design={design} prepared={c.prepared} selectedId={c.selectedId} onSelect={c.select} />
              <AddPanel c={c} />
              <OpsLegend visible={c.visible} setVisible={c.setVisible} />
            </>
          )}
          {tab === 'reglages' && (
            <>
              <ModelCard design={design} />
              <TemplateSettings design={design} />
              <SheetSize design={design} />
              <MaterialSettings design={design} />
            </>
          )}
          {tab === 'verifs' && (
            <>
              <LaserChecks design={design} prepared={c.prepared} busy={c.busy} status={c.status} onFix={c.onFix} />
              <StatsBar prepared={c.prepared} />
              <ExportSection />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function SheetArea({ c, design }: { c: Controller; design: LaserDesign }) {
  return (
    <LaserSheet
      design={design}
      prepared={c.prepared}
      selectedId={c.selectedId}
      onSelect={c.select}
      onMove={(id, position) => L.movePiece(id, position, c.prepared)}
      visible={c.visible}
      zoom={c.zoom}
      label={`Planche de ${MATERIALS[design.material].label.toLowerCase()} de ${formatNumber(design.sheet.width, 0)} × ${formatNumber(design.sheet.height, 0)} mm avec ${design.pieces.length} pièce${design.pieces.length > 1 ? 's' : ''}`}
    />
  );
}

function ViewSwitch({ view, setView, compact }: { view: View; setView: (v: View) => void; compact?: boolean }) {
  return (
    <div role="group" aria-label="Vue" className={`segmented segmented--inset ${compact ? 'segmented--compact' : ''}`}>
      <button type="button" aria-pressed={view === 'planche'} onClick={() => setView('planche')}>
        Planche
      </button>
      <button type="button" aria-pressed={view === 'monte'} onClick={() => setView('monte')}>
        Monté en 3D
      </button>
    </div>
  );
}

function ZoomButtons({ zoom, setZoom }: { zoom: number; setZoom: (z: number) => void }) {
  const steps = [1, 1.5, 2, 3, 4];
  const i = steps.indexOf(zoom);
  return (
    <div role="group" aria-label="Zoom" className="props__row">
      <button type="button" className="icon-btn" aria-label="Dézoomer" disabled={i <= 0} onClick={() => setZoom(steps[Math.max(0, i - 1)])}>
        <Icon name="minus" size={18} />
      </button>
      <button type="button" className="icon-btn" aria-label="Zoomer" disabled={i >= steps.length - 1} onClick={() => setZoom(steps[Math.min(steps.length - 1, i + 1)])}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

function SheetSize({ design }: { design: LaserDesign }) {
  const id = useId();
  const { width, height } = design.sheet;
  const preset = L.SHEET_PRESETS.find(([w, h]) => w === width && h === height);
  const [custom, setCustom] = useState(!preset);
  const value = custom || !preset ? 'custom' : `${width}x${height}`;
  return (
    <div className="laser-sheet-size">
      <label className="field__label" htmlFor={id}>
        Planche
      </label>
      <select
        id={id}
        className="select"
        value={value}
        onChange={(e) => {
          if (e.target.value === 'custom') {
            setCustom(true);
            return;
          }
          setCustom(false);
          const [w, h] = e.target.value.split('x').map(Number);
          L.setSheet(w, h);
        }}
      >
        {L.SHEET_PRESETS.map(([w, h]) => (
          <option key={`${w}x${h}`} value={`${w}x${h}`}>
            {w} × {h} mm
          </option>
        ))}
        <option value="custom">Personnalisée…</option>
      </select>
      {value === 'custom' && (
        <>
          <NumberField label="Largeur de la planche" compact value={width} min={20} max={3000} step={10} decimals={0} onChange={(v) => L.setSheet(v, height)} />
          <NumberField label="Hauteur de la planche" compact value={height} min={20} max={3000} step={10} decimals={0} onChange={(v) => L.setSheet(width, v)} />
        </>
      )}
    </div>
  );
}

function StatsBar({ prepared }: { prepared: LaserPrepared | null }) {
  if (!prepared) return <p className="laser-stats">Calcul de la planche…</p>;
  const s = prepared.stats;
  return (
    <p className="laser-stats">
      <span>
        {s.pieces} pièce{s.pieces > 1 ? 's' : ''}
      </span>
      <span>Découpe {formatNumber(s.cutLength / 1000, 2)} m</span>
      {s.scoreLength > 0 && <span>Gravure au trait {formatNumber(s.scoreLength / 1000, 2)} m</span>}
      {s.engraveArea > 0 && <span>Gravure {formatNumber(s.engraveArea / 100, 0)} cm²</span>}
      <span>Planche occupée à {formatNumber(s.usage * 100, 0)} %</span>
    </p>
  );
}

function AssemblyView({ design, prepared }: { design: LaserDesign; prepared: LaserPrepared | null }) {
  const printer = usePrinter();
  const scene = useMemo(() => (prepared ? laserAssemblyScene(design, prepared, printer) : null), [design, prepared, printer]);
  const fallback = useMemo(() => emptyScene(printer), [printer]);
  const view = useSceneView(scene ?? fallback, printer.bed);
  const bed: [number, number, number] = [design.sheet.width, design.sheet.height, Math.max(design.sheet.width, design.sheet.height) / 2];
  return <Viewer3D items={view.items} layout="assembly" bed={bed} view="iso" frameKey={`${design.template?.id ?? 'libre'}-${design.pieces.length}`} label="Aperçu 3D monté" />;
}

function ModelCard({ design }: { design: LaserDesign }) {
  const def = getLaserTemplate(design.template?.id);
  return (
    <div className="card laser-model">
      <span className="eyebrow">Modèle</span>
      <div className="row-between">
        <strong>{def?.name ?? 'Design libre'}</strong>
        <Link to="/modeles?fabrication=laser">Changer</Link>
      </div>
      <span className="props__hint">
        {design.pieces.length} pièce{design.pieces.length > 1 ? 's' : ''} · {MATERIALS[design.material].label.toLowerCase()} {formatNumber(design.thickness, 1)} mm
      </span>
    </div>
  );
}

function PiecesList({
  design,
  prepared,
  selectedId,
  onSelect,
}: {
  design: LaserDesign;
  prepared: LaserPrepared | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const titleId = useId();
  return (
    <section className="laser-section" aria-labelledby={titleId}>
      <h2 id={titleId} className="eyebrow">
        Pièces ({design.pieces.length})
      </h2>
      {design.pieces.length === 0 ? (
        <p className="props__hint">Planche vide : ajoutez une pièce ci-dessous ou choisissez un modèle.</p>
      ) : (
        <ul className="piece-list">
          {design.pieces.map((p) => (
            <li key={p.id}>
              <button type="button" className="piece-item" aria-pressed={p.id === selectedId} onClick={() => onSelect(p.id)}>
                <span className="piece-item__name">{p.name}</span>
                <span className="piece-item__size">{size(prepared?.pieces.find((x) => x.id === p.id)?.bounds)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OpsLegend({ visible, setVisible }: { visible: Record<LaserOp, boolean>; setVisible: (v: Record<LaserOp, boolean>) => void }) {
  const titleId = useId();
  return (
    <section className="laser-section" aria-labelledby={titleId}>
      <h2 id={titleId} className="eyebrow">
        Opérations laser
      </h2>
      {(['cut', 'score', 'engrave'] as LaserOp[]).map((op) => (
        <label key={op} className="check laser-op">
          <input type="checkbox" checked={visible[op]} onChange={(e) => setVisible({ ...visible, [op]: e.target.checked })} />
          <span className={`laser-swatch laser-swatch--${op}`} aria-hidden="true" />
          <span className="laser-op__label">{LASER_OP_INFO[op].label}</span>
          <span className="laser-op__color">{LASER_OP_INFO[op].short}</span>
        </label>
      ))}
    </section>
  );
}

function AddPanel({ c }: { c: Controller }) {
  const titleId = useId();
  const imageRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const add = (piece: ReturnType<typeof textPiece>) => {
    L.addLaserPiece(piece);
    c.select(piece.id);
  };
  const onImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      add(imagePiece(await readImageFile(file, 512), file.name.replace(/\.[^.]+$/, '') || 'Image gravée'));
      toast('Image ajoutée en gravure : réglez son seuil dans la pièce sélectionnée.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Image illisible', 'error');
    }
  };
  const onDrawing = async (file: File | undefined) => {
    if (!file) return;
    try {
      const res = await importSketchFile(file);
      const piece = sketchPiece(res.shapes, file.name.replace(/\.[^.]+$/, '') || 'Dessin importé');
      if (!piece) {
        toast('Aucun contour fermé dans ce fichier.', 'warning', 6000);
        return;
      }
      add(piece);
      toast(
        res.warnings.length ? `Dessin importé. ${res.warnings.join(' ')}` : 'Dessin importé : ses contours seront découpés.',
        res.warnings.length ? 'warning' : 'success',
        6000,
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Fichier illisible', 'error');
    }
  };
  const buttons: {
    label: string;
    icon: IconName;
    run: () => void;
    highlight?: boolean;
  }[] = [
    { label: 'Texte', icon: 'text', run: () => add(textPiece()) },
    { label: 'Rectangle', icon: 'rect', run: () => add(shapePiece('rect')) },
    { label: 'Cercle', icon: 'circle', run: () => add(shapePiece('ellipse')) },
    {
      label: 'Image à graver',
      icon: 'image',
      run: () => imageRef.current?.click(),
    },
    {
      label: 'SVG / DXF',
      icon: 'upload',
      run: () => fileRef.current?.click(),
      highlight: c.highlightImport,
    },
    { label: 'Mon croquis 2D', icon: 'sketch', run: c.addFromSketch },
    { label: 'Pièce 3D', icon: 'layers', run: () => c.setShow3d(true) },
  ];
  return (
    <section className="laser-section" aria-labelledby={titleId}>
      <h2 id={titleId} className="eyebrow">
        Ajouter à la planche
      </h2>
      <div className="tool-grid">
        {buttons.map((b) => (
          <button key={b.label} type="button" className={`btn btn--sm laser-add${b.highlight ? ' is-highlight' : ''}`} onClick={b.run}>
            <Icon name={b.icon} size={16} />
            {b.label}
          </button>
        ))}
      </div>
      <input
        ref={imageRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => onImage(e.target.files?.[0])}
      />
      <input ref={fileRef} type="file" accept=".svg,.dxf,image/svg+xml" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => onDrawing(e.target.files?.[0])} />
      {c.show3d && <From3DCard onClose={() => c.setShow3d(false)} onAdded={(id) => c.select(id)} />}
    </section>
  );
}

/** Passage d'une pièce 3D du projet au laser : contour vu de dessus, ou tranches à empiler. */
function From3DCard({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const allParts = useSceneStore((s) => s.scene.parts);
  const parts = useMemo(() => allParts.filter((p) => p.objects.length), [allParts]);
  const thickness = L.useLaserDesign()?.thickness ?? 3;
  const [partId, setPartId] = useState(parts[0]?.id ?? '');
  const [mode, setMode] = useState<'contour' | 'tranches'>('contour');
  const [busy, setBusy] = useState(false);
  const partSelId = useId();
  const run = async () => {
    const part = parts.find((p) => p.id === partId) ?? parts[0];
    if (!part) return;
    setBusy(true);
    try {
      const r = await geometry().outlinePart(part, mode, thickness);
      const pieces = !r ? [] : mode === 'contour' ? [contourPiece(r.contour, part.name)].filter((p) => p !== null) : slicePieces(r.slices, part.name);
      if (!pieces.length) {
        toast('Aucun contour à découper pour cette pièce.', 'warning');
        return;
      }
      L.addLaserPieces(pieces);
      onAdded(pieces[0].id);
      toast(
        mode === 'contour'
          ? 'Contour ajouté à la planche.'
          : `${pieces.length} tranches de ${formatNumber(thickness, 1)} mm ajoutées : collez-les dans l’ordre, en suivant le tracé gravé.`,
        'success',
        7000,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card laser-from3d" role="group" aria-label="Depuis une pièce 3D">
      <div className="row-between">
        <strong>Depuis une pièce 3D</strong>
        <button type="button" className="icon-btn icon-btn--plain" aria-label="Fermer" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {parts.length === 0 ? (
        <p className="props__hint">Aucune pièce 3D dans le projet : modélisez d’abord dans l’éditeur ou l’atelier.</p>
      ) : (
        <>
          <div className="field">
            <label className="field__label" htmlFor={partSelId}>
              Pièce
            </label>
            <select id={partSelId} className="select" value={partId} onChange={(e) => setPartId(e.target.value)}>
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div role="group" aria-label="Passage au laser" className="segmented segmented--inset segmented--grid">
            <button type="button" aria-pressed={mode === 'contour'} onClick={() => setMode('contour')}>
              Contour vu de dessus
            </button>
            <button type="button" aria-pressed={mode === 'tranches'} onClick={() => setMode('tranches')}>
              Tranches à empiler
            </button>
          </div>
          <p className="props__hint">
            {mode === 'contour'
              ? 'La silhouette de la pièce, à découper dans la planche.'
              : `Une tranche tous les ${formatNumber(thickness, 1)} mm (l’épaisseur du matériau), à coller les unes sur les autres.`}
          </p>
          <button type="button" className="btn btn--primary btn--sm" disabled={busy} aria-busy={busy} onClick={run}>
            Ajouter à la planche
          </button>
        </>
      )}
    </div>
  );
}

function PieceProperties({
  piece,
  prepared,
  onClose,
  onRemove,
  onSelect,
}: {
  piece: LaserPiece;
  prepared: LaserPrepared | null;
  onClose: () => void;
  onRemove: () => void;
  onSelect: (id: string) => void;
}) {
  const prep = prepared?.pieces.find((p) => p.id === piece.id);
  const user = piece.origin === 'user';
  const nameId = useId();
  return (
    <div className="props">
      <div className="panel__title">
        <span className="eyebrow">{user ? 'Pièce ajoutée' : 'Pièce du modèle'}</span>
        {user ? (
          <>
            <label className="sr-only" htmlFor={nameId}>
              Nom de la pièce
            </label>
            <input id={nameId} className="input" value={piece.name} maxLength={120} onChange={(e) => L.updatePiece(piece.id, (p) => ({ ...p, name: e.target.value }))} />
          </>
        ) : (
          <span className="panel__heading">{piece.name}</span>
        )}
        <span className="props__kind">
          {size(prep?.bounds)} mm · rotation {degrees(prep?.rotation ?? piece.rotation)}
        </span>
      </div>
      <div className="props__row">
        <button type="button" className="btn btn--sm" onClick={() => L.rotatePiece(piece.id, prepared)}>
          <Icon name="rotate" size={16} />
          Pivoter de 90°
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => {
            const id = L.duplicatePiece(piece.id);
            if (id) onSelect(id);
          }}
        >
          <Icon name="copy" size={16} />
          Dupliquer
        </button>
        {piece.position && (
          <button type="button" className="btn btn--sm" onClick={() => L.updatePiece(piece.id, (p) => ({ ...p, position: undefined }))}>
            <Icon name="grid" size={16} />
            Replacer automatiquement
          </button>
        )}
      </div>
      {user && piece.items.map((item) => <ItemFields key={item.id} pieceId={piece.id} item={item} />)}
      {user ? (
        <button type="button" className="btn btn--sm btn--danger" onClick={onRemove}>
          <Icon name="trash" size={16} />
          Supprimer la pièce
        </button>
      ) : (
        <p className="props__hint">Les pièces du modèle se règlent dans ses réglages : elles sont recréées quand ceux-ci changent.</p>
      )}
      <button type="button" className="btn btn--sm btn--ghost" onClick={onClose}>
        Retour aux réglages
      </button>
    </div>
  );
}

function OpSelect({ value, onChange, ops = OP_OPTIONS }: { value: LaserOp; onChange: (op: LaserOp) => void; ops?: LaserOp[] }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        Opération
      </label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value as LaserOp)}>
        {ops.map((op) => (
          <option key={op} value={op}>
            {LASER_OP_INFO[op].label} ({LASER_OP_INFO[op].short})
          </option>
        ))}
      </select>
    </div>
  );
}

function ItemFields({ pieceId, item }: { pieceId: string; item: LaserItem }) {
  const textId = useId();
  const patch = (p: Partial<LaserItem>) =>
    L.updatePiece(pieceId, (piece) => ({
      ...piece,
      items: piece.items.map((i) => (i.id === item.id ? ({ ...i, ...p } as LaserItem) : i)),
    }));
  if (item.kind === 'text') {
    return (
      <div className="laser-item">
        <div className="field">
          <label className="field__label" htmlFor={textId}>
            Texte
          </label>
          <textarea id={textId} className="textarea" rows={2} value={item.text} maxLength={300} onChange={(e) => patch({ text: e.target.value })} />
        </div>
        <FontSelect value={item.font as FontId} onChange={(font) => patch({ font })} />
        <NumberField label="Hauteur des lettres" value={item.height} min={1} max={500} step={0.5} decimals={1} onChange={(height) => patch({ height })} />
        <OpSelect value={item.op} onChange={(op) => patch({ op })} />
      </div>
    );
  }
  if (item.kind === 'shape') {
    return (
      <div className="laser-item">
        <NumberField label="Largeur" value={item.width} min={0.5} max={3000} step={1} decimals={1} onChange={(width) => patch({ width })} />
        <NumberField label="Hauteur" value={item.height} min={0.5} max={3000} step={1} decimals={1} onChange={(height) => patch({ height })} />
        {item.shape === 'rect' && <NumberField label="Coins arrondis" value={item.corner} min={0} max={500} step={0.5} decimals={1} onChange={(corner) => patch({ corner })} />}
        <OpSelect value={item.op} onChange={(op) => patch({ op })} />
      </div>
    );
  }
  return (
    <div className="laser-item">
      <NumberField label="Largeur de l’image" value={item.width} min={1} max={3000} step={1} decimals={0} onChange={(width) => patch({ width })} />
      <SliderField
        label="Seuil (noir / blanc)"
        min={0}
        max={255}
        step={1}
        value={item.threshold}
        display={formatNumber(item.threshold, 0)}
        onChange={(threshold) => patch({ threshold })}
      />
      <label className="check">
        <input type="checkbox" checked={item.invert} onChange={(e) => patch({ invert: e.target.checked })} />
        Inverser (graver le clair)
      </label>
      <OpSelect value={item.op} ops={['engrave', 'cut']} onChange={(op) => patch({ op: op as 'engrave' | 'cut' })} />
    </div>
  );
}

function TemplateSettings({ design }: { design: LaserDesign }) {
  const def = getLaserTemplate(design.template?.id);
  if (!def || !design.template) {
    return (
      <div className="card info-card">
        <span className="card__title">Design libre</span>
        <span>Ajoutez des pièces (texte, formes, croquis, fichiers) ou partez d’un modèle réglable.</span>
        <Link to="/modeles?fabrication=laser">Choisir un modèle laser</Link>
      </div>
    );
  }
  const params = normalizeLaserParams(def, design.template.params);
  return (
    <div className="props">
      <div className="panel__title">
        <span className="eyebrow">Réglages du modèle</span>
        <span className="panel__heading">{def.name}</span>
      </div>
      {def.sections.map((section) => {
        const fields = (def.fields as TemplateField<Params>[]).filter((f) => f.section === section.id && (!f.showIf || f.showIf(params)));
        if (!fields.length) return null;
        return (
          <details key={section.id} className="tpl-section" open>
            <summary>{section.label}</summary>
            <div className="tpl-section__body">
              {fields.map((f) => (
                <TemplateFieldInput key={f.key} field={f} value={params[f.key]} onSet={L.setTemplateParams} />
              ))}
            </div>
          </details>
        );
      })}
      <button
        type="button"
        className="btn btn--sm btn--ghost"
        onClick={() => {
          L.updateLaser(detachLaserTemplate);
          toast('Modèle détaché : chaque pièce se modifie maintenant librement.', 'info');
        }}
      >
        <Icon name="unlock" size={16} />
        Détacher du modèle (édition libre)
      </button>
    </div>
  );
}

function MaterialSettings({ design }: { design: LaserDesign }) {
  const titleId = useId();
  const matId = useId();
  const hasText = design.pieces.some((p) => p.items.some((i) => i.kind === 'text'));
  return (
    <section className="laser-section" aria-labelledby={titleId}>
      <h2 id={titleId} className="card__title">
        Matériau et laser
      </h2>
      <div className="field">
        <label className="field__label" htmlFor={matId}>
          Matériau
        </label>
        <select id={matId} className="select" value={design.material} onChange={(e) => L.setMaterial(e.target.value as MaterialId)}>
          {MATERIAL_IDS.map((m) => (
            <option key={m} value={m}>
              {MATERIALS[m].label}
            </option>
          ))}
        </select>
      </div>
      <NumberField label="Épaisseur du matériau" value={design.thickness} min={0.5} max={20} step={0.1} decimals={1} onChange={(thickness) => L.setLaserSettings({ thickness })} />
      <NumberField label="Largeur du trait laser" value={design.kerf} min={0} max={1} step={0.01} decimals={2} onChange={(kerf) => L.setLaserSettings({ kerf })} />
      <label className="check">
        <input type="checkbox" checked={design.kerfCompensation} onChange={(e) => L.setLaserSettings({ kerfCompensation: e.target.checked })} />
        Compenser le trait (assemblages serrés)
      </label>
      <NumberField label="Espace entre les pièces" value={design.spacing} min={0} max={30} step={1} decimals={1} onChange={(spacing) => L.setLaserSettings({ spacing })} />
      {hasText && (
        <NumberField
          label="Épaississement des textes"
          value={design.textThicken}
          min={0}
          max={1}
          step={0.05}
          decimals={2}
          onChange={(textThicken) => L.setLaserSettings({ textThicken })}
        />
      )}
    </section>
  );
}

function LaserChecks({
  design,
  prepared,
  busy,
  status,
  onFix,
}: {
  design: LaserDesign;
  prepared: LaserPrepared | null;
  busy: boolean;
  status: CheckLevel;
  onFix: (f: LaserFix) => void;
}) {
  const lines: {
    key: string;
    level: CheckLevel;
    message: string;
    detail?: string;
    fix?: LaserFix;
  }[] = [];
  if (!prepared)
    lines.push({
      key: 'pending',
      level: 'pending',
      message: 'Calcul de la planche…',
    });
  for (const c of prepared?.checks ?? [])
    lines.push({
      key: c.id + c.message,
      level: c.level,
      message: c.message,
      detail: c.detail,
      fix: c.fix,
    });
  laserTemplateChecks(design).forEach((e, i) => lines.push({ key: `tpl-${i}`, level: e.level, message: e.message }));
  (prepared?.warnings ?? []).forEach((w, i) => lines.push({ key: `w-${i}`, level: 'warn', message: w }));
  return (
    <section className="card checks" aria-label="Vérifications avant découpe" aria-busy={busy}>
      <div className="row-between">
        <h2 className="card__title" style={{ fontFamily: 'var(--font-ui)', fontSize: 14 }}>
          Vérifications avant découpe
        </h2>
        <StatusPill level={status} compact okText="Prêt à découper" />
      </div>
      <ul className="checks__list">
        {lines.map((l) => (
          <li key={l.key} className={`check-line check-line--${l.level}`}>
            <Icon name={LEVEL_ICON[l.level]} strokeWidth={2.2} />
            <span>
              <span className="sr-only">{LEVEL_TEXT[l.level]} : </span>
              {l.message}
              {l.detail && <span className="check-line__detail">{l.detail}</span>}
              {l.fix && (
                <button type="button" className="btn btn--sm check-line__fix" onClick={() => onFix(l.fix!)}>
                  {FIX_LABEL[l.fix]}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExportSection() {
  const { busy, run } = useLaserExport();
  return (
    <section className="laser-export" aria-label="Export">
      <button type="button" className="btn btn--primary btn--block btn--lg" disabled={busy} aria-busy={busy} onClick={() => run('svg')}>
        <Icon name="download" />
        Exporter le SVG (calques couleur)
      </button>
      <button type="button" className="btn btn--block" disabled={busy} onClick={() => run('dxf')}>
        <Icon name="file" />
        Exporter le DXF
      </button>
      <p className="props__hint">Rouge = découpe, bleu = gravure au trait, noir = gravure de surface : les couleurs reconnues par les logiciels laser (LightBurn…). Unités : mm.</p>
    </section>
  );
}
