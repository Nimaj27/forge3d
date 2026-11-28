/** Atelier laser : profil de la machine (zone de travail) et export du SVG. */
import { useId, useState } from 'react';
import { exportLaser, useLaserMachine } from '../laser/useLaser';
import { formatNumber } from '../lib/format';
import { useSettings } from '../store/settingsStore';
import { NumberField } from './fields';
import { Icon } from './Icon';
import { toast } from './Toast';

export function LaserMachineSelect() {
  const machine = useLaserMachine();
  const setMachine = useSettings((s) => s.setLaserMachine);
  const nameId = useId();
  return (
    <details className="machine-select">
      <summary className="btn machine-select__button">
        <Icon name="laser" size={18} />
        <span className="machine-select__text">
          <span className="machine-select__label">{machine.name}</span>
          <span className="machine-select__value">
            {formatNumber(machine.width, 0)} × {formatNumber(machine.height, 0)} mm
          </span>
        </span>
      </summary>
      <div className="machine-select__panel card">
        <div className="field">
          <label className="field__label" htmlFor={nameId}>
            Nom de la machine
          </label>
          <input id={nameId} className="input" value={machine.name} maxLength={60} onChange={(e) => setMachine({ name: e.target.value })} />
        </div>
        <NumberField label="Largeur de la zone de travail" value={machine.width} min={50} max={3000} step={10} decimals={0} onChange={(v) => setMachine({ width: v })} />
        <NumberField label="Hauteur de la zone de travail" value={machine.height} min={50} max={3000} step={10} decimals={0} onChange={(v) => setMachine({ height: v })} />
        <p className="props__hint">Zone notée sur la plaque de la machine, ou demandée au fablab.</p>
      </div>
    </details>
  );
}

export function useLaserExport() {
  const machine = useLaserMachine();
  const [busy, setBusy] = useState(false);
  const run = async (format: 'svg' | 'dxf') => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await exportLaser(format, machine);
      if (r.errors) toast(`Exporté : ${r.fileName}, mais ${r.errors} problème${r.errors > 1 ? 's' : ''} reste${r.errors > 1 ? 'nt' : ''} à corriger.`, 'warning', 7000);
      else toast(`Exporté : ${r.fileName}`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export impossible', 'error', 7000);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function LaserExportButton({ compact }: { compact?: boolean }) {
  const { busy, run } = useLaserExport();
  return compact ? (
    <button type="button" className="icon-btn icon-btn--accent" aria-label="Exporter le SVG" disabled={busy} onClick={() => run('svg')}>
      <Icon name="download" />
    </button>
  ) : (
    <button type="button" className="btn btn--primary" disabled={busy} aria-busy={busy} onClick={() => run('svg')}>
      <Icon name="download" />
      Exporter le SVG
    </button>
  );
}
