import { test, expect } from '@playwright/test';

/**
 * La démo de MapIso, ouverte dans un vrai navigateur avec le Control voisin.
 * Les tests de Node vérifient les morceaux un par un ; ceux-ci vérifient que tout s'assemble :
 * la page se charge sans erreur, la carte se dessine, et elle répond à la souris.
 * La fenêtre de la démo est placée en (40, 40) et la carte en (550, 200) dedans : (1290, 540) tombe sur le sol.
 */

const SOL = [1290, 540];

/** Ouvre la démo et garde les erreurs de la page, pour vérifier à la fin qu'il n'y en a pas eu. */
async function ouvrir(page){
    const erreurs = [];
    page.on('pageerror', erreur => erreurs.push(erreur.message));
    page.on('console', message => { if(message.type() === 'error') erreurs.push(message.text()); });
    await page.goto('/MapIso/index.html');
    await expect.poll(() => etat(page).then(e => e?.heros ?? null)).not.toBeNull();
    return erreurs;
}

/** Ce que la démo montre : lu dans Control et dans la carte, comme le ferait la page elle-même. */
function etat(page){
    return page.evaluate(async () => {
        const { Core } = await import('/Control/core.js');
        const form = Core.controls.find(control => control.id === 'formView');
        const carte = form?.find('mapView');
        if(!carte?.worldMap) return null;
        const heros = carte.worldMap.findEntity('heros');
        const info = form.find('infoMapView');
        return {
            heros: heros && [heros.x, heros.y, heros.z],
            cible: carte.target?.cube ? [carte.target.cube.x, carte.target.cube.y, carte.target.cube.z] : null,
            cases: carte.caseCount,
            suivi: carte.following,
            info: [info.absolute.x, info.absolute.y]
        };
    });
}

test('la démo s\'ouvre sans erreur et dessine la carte', async ({ page }) => {
    const erreurs = await ouvrir(page);
    // Les couleurs vues dans la zone de la carte.
    const couleurs = () => page.evaluate(() => {
        const canvas = document.querySelector('canvas.control-canvas');
        const pixels = canvas.getContext('2d').getImageData(610, 260, 980, 480).data;
        const vues = new Set();
        for(let i = 0; i < pixels.length; i += 4 * 97) vues.add(pixels[i] + ',' + pixels[i + 1] + ',' + pixels[i + 2]);
        return vues.size;
    });
    // Une carte vide serait d'une ou deux couleurs ; le sol, les cubes et le héros en donnent beaucoup.
    // Le dessin vient après le chargement de la page, plus ou moins vite selon la machine : on l'attend.
    await expect.poll(couleurs, { timeout: 10_000 }).toBeGreaterThan(20);
    expect(erreurs).toEqual([]);
});

test('un clic sur le sol envoie le héros, qui y marche', async ({ page }) => {
    const erreurs = await ouvrir(page);
    const depart = (await etat(page)).heros;
    await page.mouse.click(...SOL);
    const cible = (await etat(page)).cible;
    expect(cible).not.toBeNull();
    expect(cible).not.toEqual(depart);
    await expect.poll(() => etat(page).then(e => e.heros), { timeout: 20_000 }).toEqual(cible);
    expect(erreurs).toEqual([]);
});

test('la molette rapproche la carte ; le bouton du milieu la fait glisser et arrête le suivi du héros', async ({ page }) => {
    const erreurs = await ouvrir(page);
    const avant = await etat(page);
    expect(avant.suivi).toBe(true);
    await page.mouse.move(1100, 500);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => etat(page).then(e => e.cases)).toBeLessThan(avant.cases);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(1000, 450, { steps: 5 });
    await page.mouse.up({ button: 'middle' });
    expect((await etat(page)).suivi).toBe(false);
    expect(erreurs).toEqual([]);
});

test('le bouton droit déplace la fenêtre d\'informations', async ({ page }) => {
    const erreurs = await ouvrir(page);
    const avant = (await etat(page)).info;
    await page.mouse.move(270, 200);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(370, 500, { steps: 6 });
    await page.mouse.up({ button: 'right' });
    expect((await etat(page)).info).toEqual([avant[0] + 100, avant[1] + 300]);
    expect(erreurs).toEqual([]);
});
