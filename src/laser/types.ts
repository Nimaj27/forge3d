/** Résultats du moteur laser (calculés dans le worker, affichés et exportés par l'interface). */
import type { Point2, Polyline } from '../../shared/laser';
import type { CheckLevel } from '../geometry/types';

export interface Bounds2 {
  min: Point2;
  max: Point2;
}

export interface PreparedPiece {
  id: string;
  name: string;
  origin: 'template' | 'user';
  /** Géométrie placée sur la planche (Y vers le bas), compensation du trait comprise : prête à exporter */
  cut: Point2[][];
  score: Polyline[];
  engrave: Point2[][];
  bounds: Bounds2 | null;
  /** Contour découpé nominal, dans le repère de la pièce (vue « Monté en 3D ») */
  localCut: Point2[][];
  /** Placement effectif : manuel, ou calculé par l'agencement automatique */
  position: Point2;
  rotation: number;
  autoPlaced: boolean;
}

export type LaserFix = 'thickenText' | 'arrange' | 'growSheet';

export interface LaserCheck {
  id: 'empty' | 'sheet' | 'overlap' | 'spacing' | 'thin' | 'thinEngrave' | 'machine' | 'emptyPiece';
  level: CheckLevel;
  message: string;
  detail?: string;
  fix?: LaserFix;
  pieceIds?: string[];
}

export interface LaserStats {
  pieces: number;
  /** Longueur de découpe, en mm */
  cutLength: number;
  /** Longueur de gravure au trait, en mm */
  scoreLength: number;
  /** Surface gravée, en mm² */
  engraveArea: number;
  /** Part de la planche occupée par les pièces (0 à 1) */
  usage: number;
}

export interface LaserPrepared {
  pieces: PreparedPiece[];
  checks: LaserCheck[];
  stats: LaserStats;
  warnings: string[];
}

/** Zone de travail de la machine (mm). */
export interface LaserMachine {
  name: string;
  width: number;
  height: number;
}
