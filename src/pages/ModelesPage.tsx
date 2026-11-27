import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Icon, Logo, type IconName } from '../components/Icon';
import { LaserThumb } from '../components/LaserThumb';
import { PrinterSelect } from '../components/PrinterSelect';
import { LASER_TEMPLATE_CATALOG } from '../laser/templates';
import { TEMPLATE_CATALOG, type TemplateInfo } from '../templates/catalog';
import { ModelThumb } from '../components/ModelThumb';

type Fabrication = '3d' | 'laser';

/** Sources déjà présentes dans Forge3D qui passent au laser. */
const LASER_SOURCES: {
  to: string;
  icon: IconName;
  title: string;
  text: string;
}[] = [
  {
    to: '/atelier/laser?depuis=croquis',
    icon: 'sketch',
    title: 'Mon croquis 2D',
    text: 'Le croquis de l’atelier devient une pièce à découper, cotes comprises.',
  },
  {
    to: '/atelier/laser?depuis=3d',
    icon: 'layers',
    title: 'Une pièce 3D',
    text: 'Son contour vu de dessus, ou des tranches de l’épaisseur du bois à découper et empiler.',
  },
  {
    to: '/atelier/laser?depuis=fichier',
    icon: 'upload',
    title: 'Un fichier SVG ou DXF',
    text: 'Logo, dessin ou plan existant : ses contours fermés deviennent des découpes.',
  },
];

/** Galerie des modèles paramétriques (ordinateur et téléphone). */
export function ModelesPage() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fabrication: Fabrication = params.get('fabrication') === 'laser' ? 'laser' : '3d';
  const list = useMemo(() => {
    const q = normalize(query);
    if (!q) return TEMPLATE_CATALOG;
    return TEMPLATE_CATALOG.filter((t) => normalize(`${t.name} ${t.description} ${t.keywords}`).includes(q));
  }, [query]);
  const laserList = useMemo(() => {
    const q = normalize(query);
    if (!q) return LASER_TEMPLATE_CATALOG;
    return LASER_TEMPLATE_CATALOG.filter((t) => normalize(`${t.name} ${t.description} ${t.keywords} laser`).includes(q));
  }, [query]);

  const open = (t: TemplateInfo) => navigate(`/editeur?modele=${t.id}`);
  const setFabrication = (f: Fabrication) => setParams(f === 'laser' ? { fabrication: 'laser' } : {}, { replace: true });
  const switcher = (
    <div role="group" aria-label="Fabrication" className="segmented segmented--inset fab-switch">
      <button type="button" aria-pressed={fabrication === '3d'} onClick={() => setFabrication('3d')}>
        <Icon name="cube" size={18} />
        Impression 3D
      </button>
      <button type="button" aria-pressed={fabrication === 'laser'} onClick={() => setFabrication('laser')}>
        <Icon name="laser" size={18} />
        Découpe laser
      </button>
    </div>
  );

  return (
    <div className="page mobile-body gallery">
      <header className="gallery__mobile-head only-mobile">
        <Logo size={26} />
        <span className="brand__name">Forge3D</span>
        <span className="stage__spacer" />
        <PrinterSelect compact />
      </header>

      <div className="page__head only-desktop fab-head">
        <span>
          <h1 className="page__title">Modèles</h1>
          <span style={{ color: 'var(--text-3)' }}>Tous réglables, prêts à {fabrication === 'laser' ? 'découper' : 'imprimer'}</span>
        </span>
        {switcher}
      </div>
      <div className="only-mobile">{switcher}</div>

      <label className="search">
        <Icon name="search" />
        <span className="sr-only">Rechercher un modèle</span>
        <input type="search" placeholder="Rechercher un modèle" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      {fabrication === '3d' && (
        <Link to="/ia" className="ai-banner">
          <span className="ai-banner__icon">
            <Icon name="sparkle" size={24} />
          </span>
          <span className="ai-banner__text">
            <span className="ai-banner__title">Créer avec l’IA</span>
            <span className="ai-banner__sub">Décris ton objet en français, il est modélisé pour toi.</span>
          </span>
          <Icon name="chevronRight" className="only-desktop" />
        </Link>
      )}

      <div className="page__head only-mobile">
        <h1 className="page__title" style={{ fontSize: 20 }}>
          Modèles
        </h1>
        <span style={{ color: 'var(--text-3)', fontSize: 13 }}>tous réglables</span>
      </div>

      {fabrication === 'laser' ? (
        <>
          {laserList.length === 0 ? (
            <p style={{ color: 'var(--text-3)' }}>Aucun modèle ne correspond à « {query} ».</p>
          ) : (
            <ul className="gallery__grid" aria-label="Modèles pour la découpe laser">
              {laserList.map((t) => (
                <li key={t.id}>
                  <button type="button" className="model-card" onClick={() => navigate(`/atelier/laser?modele=${t.id}`)}>
                    <span className="model-card__thumb">
                      <LaserThumb id={t.id} />
                    </span>
                    <span className="model-card__name">{t.name}</span>
                    <span className="model-card__desc">{t.description}</span>
                    {t.also3d && <span className="model-card__badge">Aussi en impression 3D</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <section className="laser-sources" aria-labelledby="laser-sources-title">
            <h2 id="laser-sources-title" className="laser-sources__title">
              Continuer depuis Forge3D
            </h2>
            <p className="laser-sources__sub">Ce que vous avez déjà dessiné ou modélisé passe au laser en un clic.</p>
            <div className="laser-sources__grid">
              {LASER_SOURCES.map((s) => (
                <Link key={s.to} to={s.to} className="more-card">
                  <Icon name={s.icon} size={22} />
                  <span>
                    <strong>{s.title}</strong>
                    <span>{s.text}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : list.length === 0 ? (
        <p style={{ color: 'var(--text-3)' }}>Aucun modèle ne correspond à « {query} ».</p>
      ) : (
        <ul className="gallery__grid" aria-label="Modèles disponibles">
          {list.map((t) => (
            <li key={t.id}>
              <button type="button" className="model-card" onClick={() => open(t)}>
                <span className="model-card__thumb">
                  <ModelThumb id={t.id} />
                </span>
                <span className="model-card__name">{t.name}</span>
                <span className="model-card__desc">{t.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {fabrication === '3d' && (
        <section className="gallery__more only-desktop" aria-label="Autres façons de créer">
          <Link to="/atelier" className="more-card">
            <Icon name="compass" size={22} />
            <span>
              <strong>Atelier</strong>
              <span>Modélisation libre : formes, trous, croquis 2D</span>
            </span>
          </Link>
          <Link to="/projets" className="more-card">
            <Icon name="folder" size={22} />
            <span>
              <strong>Mes projets</strong>
              <span>Reprendre un projet enregistré ou importer un fichier .forge3d.json</span>
            </span>
          </Link>
        </section>
      )}
    </div>
  );
}

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
