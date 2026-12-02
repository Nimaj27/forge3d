import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900;

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

test('galerie → porte-clés → prêt à imprimer → STL téléchargé', async ({ page }) => {
  await page.goto('/modeles');
  await page.getByRole('button', { name: /Porte-clés/ }).click();
  await expect(page).toHaveURL(/\/editeur\?modele=porte-cles/);
  await expect(page.getByRole('status').filter({ hasText: /Prêt/ }).first()).toBeVisible();
  const download = page.waitForEvent('download');
  if (isPhone(page)) await page.locator('.m-actionbar__export').click();
  else await page.locator('.export-actions .btn--primary').click();
  expect((await download).suggestedFilename()).toMatch(/\.(stl|zip)$/);
  await noHorizontalScroll(page);
});

test('trophée : 2 pièces, pauses 7,8 / 8,2 / 58,2 mm', async ({ page }) => {
  test.skip(isPhone(page), 'vérifié sur ordinateur');
  await page.goto('/editeur?modele=trophee');
  await expect(page.getByText('Assemblé : 213,9 × 84 × 250 mm')).toBeVisible();
  await expect(page.getByText('Tenon / mortaise : jeu 0,25 mm')).toBeVisible();
  await expect(page.getByText('Pause à 7,8 mm')).toBeVisible();
  await page.getByRole('button', { name: 'Socle', exact: true }).click();
  await expect(page.getByText('Pause à 8,2 mm')).toBeVisible();
  await expect(page.getByText('Pause à 58,2 mm')).toBeVisible();
});

test('atelier : ajouter un cube et un cylindre « trou »', async ({ page }) => {
  await page.goto('/atelier');
  await page.locator('.shape-btn', { hasText: 'Cube' }).click();
  await page.locator('.shape-btn', { hasText: 'Cylindre' }).click();
  await page.getByRole('button', { name: 'Trou', exact: true }).click();
  await expect(page.getByLabel('Diamètre en millimètres')).toBeVisible();
  if (!isPhone(page)) await expect(page.locator('.tree__item', { hasText: 'cylindre · trou' }).first()).toBeVisible();
  await noHorizontalScroll(page);
});

test('croquis : rectangle exact → révolution → ajouté à la scène', async ({ page }) => {
  test.skip(isPhone(page), 'parcours détaillé sur ordinateur');
  await page.goto('/atelier/croquis');
  const left = page.locator('aside[aria-label="Outils de croquis"]');
  await left.getByRole('button', { name: 'Rectangle' }).click();
  for (const [label, v] of [['X en millimètres', 10], ['Y en millimètres', 0]] as const) {
    await left.getByLabel(label, { exact: true }).fill(String(v));
    await left.getByLabel(label, { exact: true }).press('Enter');
  }
  await left.getByRole('button', { name: 'Placer le point' }).click();
  await left.getByLabel('Longueur en millimètres', { exact: true }).fill('20');
  await left.getByLabel('Longueur en millimètres', { exact: true }).press('Enter');
  await left.getByLabel('Angle en °', { exact: true }).fill('45');
  await left.getByLabel('Angle en °', { exact: true }).press('Enter');
  await left.getByRole('button', { name: 'Valider' }).click();
  const right = page.locator('aside[aria-label="Transformer en 3D"]');
  await right.getByRole('button', { name: 'Révolution' }).click();
  await expect(right.getByRole('status')).toContainText('Résultat');
  await right.getByRole('button', { name: 'Ajouter à la scène' }).click();
  await expect(page).toHaveURL(/\/atelier$/);
});

test('IA : message « Mode IA non configuré » sans bloquer l’appli', async ({ page }) => {
  await page.goto('/ia');
  await expect(page.getByText('Mode IA non configuré.', { exact: false }).first()).toBeVisible();
  await noHorizontalScroll(page);
});

test('projets : export .forge3d.json', async ({ page }) => {
  await page.goto('/projets');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter .forge3d.json' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.forge3d\.json$/);
  await noHorizontalScroll(page);
});

test('multicolore : X2D + AMS → plaque colorée par élément → 3MF', async ({ page }) => {
  await page.goto('/editeur?modele=plaque');
  await expect(page.getByRole('status').filter({ hasText: /Prêt/ }).first()).toBeVisible();
  if (isPhone(page)) await page.getByRole('tab', { name: 'Impression' }).click();
  const panel = page.locator(isPhone(page) ? '.m-printer' : '.printer-menu');
  await panel.locator('summary').click();
  await panel.getByLabel('Imprimante', { exact: true }).selectOption('bambu-x2d');
  await panel.getByRole('switch', { name: /Module multicolore/ }).check();
  await expect(panel.getByText('235,5 × 256 × 256 mm')).toBeVisible();
  if (!isPhone(page)) await page.locator('.printer-menu > summary').click();
  await page.getByRole('button', { name: 'Par élément' }).click();
  await expect(page.getByRole('list', { name: 'Filaments utilisés' }).getByText('2 Rouge')).toBeVisible();
  await expect(page.getByText('2 couleurs, toutes dans l’AMS (emplacements 1 et 2)').first()).toBeVisible();
  const download = page.waitForEvent('download');
  if (isPhone(page)) await page.locator('.m-actionbar__export').click();
  else await page.locator('.export-actions .btn--primary').click();
  expect((await download).suggestedFilename()).toMatch(/\.3mf$/);
  await noHorizontalScroll(page);
  if (!isPhone(page)) {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id} : ${v.nodes.length} élément(s) — ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  }
});

/** Cube (12 triangles) de côté `s`, décalé de `o`, en STL binaire ou en soupe de triangles. */
function cubeTriangles(s: number, o: [number, number, number] = [0, 0, 0]): number[][][] {
  const v = (x: number, y: number, z: number) => [o[0] + x * s, o[1] + y * s, o[2] + z * s];
  const p = [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0), v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)];
  const q = (a: number, b: number, c: number, d: number) => [
    [p[a], p[b], p[c]],
    [p[a], p[c], p[d]],
  ];
  return [...q(0, 3, 2, 1), ...q(4, 5, 6, 7), ...q(0, 1, 5, 4), ...q(2, 3, 7, 6), ...q(1, 2, 6, 5), ...q(3, 0, 4, 7)];
}

function stlBuffer(tris: number[][][]): Buffer {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    let off = 84 + i * 50 + 12;
    for (const pt of t)
      for (const c of pt) {
        buf.writeFloatLE(c, off);
        off += 4;
      }
  });
  return buf;
}

async function towerThreeMf(): Promise<Buffer> {
  const object = (id: number, tris: number[][][]) =>
    `<object id="${id}" type="model"><mesh><vertices>${tris.flat().map((pt) => `<vertex x="${pt[0]}" y="${pt[1]}" z="${pt[2]}"/>`).join('')}</vertices><triangles>${tris.map((_, i) => `<triangle v1="${i * 3}" v2="${i * 3 + 1}" v3="${i * 3 + 2}"/>`).join('')}</triangles></mesh></object>`;
  const zip = new JSZip();
  zip.file('_rels/.rels', '<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel0"/></Relationships>');
  zip.file(
    '3D/3dmodel.model',
    `<model unit="millimeter"><resources>${object(1, cubeTriangles(30))}${object(2, cubeTriangles(10, [10, 10, 30]))}<object id="3"><components><component objectid="1"/><component objectid="2"/></components></object>${object(4, cubeTriangles(15))}</resources><build><item objectid="3"/><item objectid="4" transform="1 0 0 0 1 0 0 0 1 60 0 0"/></build></model>`,
  );
  zip.file(
    'Metadata/model_settings.config',
    '<config><object id="3"><metadata key="name" value="Tour"/><part id="1" subtype="normal_part"><metadata key="name" value="Corps"/><metadata key="extruder" value="1"/></part><part id="2" subtype="normal_part"><metadata key="name" value="Chapeau"/><metadata key="extruder" value="2"/></part></object><object id="4"><metadata key="name" value="Socle"/><metadata key="extruder" value="1"/></object></config>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('import : STL en pouces converti, puis modifiable en entier', async ({ page }) => {
  await page.goto('/editeur');
  if (isPhone(page)) await page.getByRole('tab', { name: 'Éléments' }).click();
  await page.locator('input[type=file][accept*=".stl"]').first().setInputFiles({ name: 'support.stl', mimeType: 'model/stl', buffer: stlBuffer(cubeTriangles(2)) });
  const dialog = page.getByRole('dialog', { name: 'Importer un fichier 3D' });
  await expect(dialog.getByText('Très petit')).toBeVisible();
  await dialog.getByRole('button', { name: /× 25,4/ }).click();
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  if (isPhone(page)) await page.getByRole('tab', { name: 'Propriétés' }).click();
  await expect(page.getByText('Maillage importé · support.stl')).toBeVisible();
  await expect(page.getByLabel('Largeur en millimètres', { exact: true })).toHaveValue('50,8');
  await noHorizontalScroll(page);
});

test('import : 3MF bicolore → deux pièces, couleurs reliées à l’AMS → export 3MF', async ({ page }) => {
  test.skip(isPhone(page), 'vérifié sur ordinateur');
  await page.addInitScript(() =>
    localStorage.setItem(
      'forge3d-settings',
      JSON.stringify({ state: { printerId: 'bambu-x2d', ams: { enabled: true, slots: [{ color: '#F2F2EE', name: 'Blanc', material: 'PLA' }, { color: '#D7263D', name: 'Rouge', material: 'PLA' }] } }, version: 1 }),
    ),
  );
  await page.goto('/editeur');
  await page.locator('input[type=file][accept*=".stl"]').first().setInputFiles({ name: 'tour.3mf', mimeType: 'model/3mf', buffer: await towerThreeMf() });
  const dialog = page.getByRole('dialog', { name: 'Importer un fichier 3D' });
  await expect(dialog.getByText('Couleurs du fichier → emplacements de l’AMS')).toBeVisible();
  const audit = await new AxeBuilder({ page }).include('.import-dialog').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(audit.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  await dialog.getByRole('button', { name: 'Importer 2 objets' }).click();
  await expect(page.getByRole('button', { name: 'Tour', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Socle', exact: true })).toBeVisible();
  await expect(page.getByText('2 couleurs, toutes dans l’AMS (emplacements 1 et 2)').first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.locator('.export-actions .btn--primary').click();
  expect((await download).suggestedFilename()).toMatch(/\.3mf$/);
});

test('laser : galerie → boîte à encoches → prêt à découper → SVG et DXF', async ({ page }) => {
  await page.goto('/modeles?fabrication=laser');
  await page.locator('.model-card', { hasText: 'Boîte à encoches' }).click();
  await expect(page).toHaveURL(/\/atelier\/laser/);
  await expect(page.getByRole('img', { name: /Planche de .* avec 7 pièces/ })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /Prêt/ }).first()).toBeVisible();
  if (isPhone(page)) await page.getByRole('tab', { name: /Vérifs/ }).click();
  for (const [button, ext] of [['Exporter le SVG (calques couleur)', /\.svg$/], ['Exporter le DXF', /\.dxf$/]] as const) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    expect((await download).suggestedFilename()).toMatch(ext);
  }
  await noHorizontalScroll(page);
});

test('laser : ajouter un texte à graver', async ({ page }) => {
  // sans projet laser, l'atelier s'ouvre sur la boîte à encoches (7 pièces)
  await page.goto('/atelier/laser');
  await expect(page.getByRole('img', { name: /avec 7 pièces$/ })).toBeVisible();
  if (isPhone(page)) await page.getByRole('tab', { name: 'Pièces' }).click();
  await page.getByRole('button', { name: 'Texte', exact: true }).click();
  await expect(page.getByRole('img', { name: /avec 8 pièces$/ })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /Prêt/ }).first()).toBeVisible();
  await noHorizontalScroll(page);
});

for (const path of ['/modeles', '/editeur', '/atelier', '/atelier/croquis', '/atelier/laser', '/modeles?fabrication=laser', '/ia', '/projets']) {
  test(`accessibilité ${path} : aucune violation grave (axe)`, async ({ page }) => {
    await page.goto(path);
    await page.waitForTimeout(1500);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id} : ${v.nodes.length} élément(s) — ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
}
