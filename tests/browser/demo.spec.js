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

/**
 * Le rectangle du sprite de ces personnages, en pixels de la page. Le repère de la carte est mesuré :
 * la souris est posée en (1100, 500) et la carte dit où elle la voit.
 */
async function sprites(page, ids){
    await page.mouse.move(1100, 500);
    return page.evaluate(async ids => {
        const { Core } = await import('/Control/core.js');
        const carte = Core.controls.find(control => control.id === 'formView').find('mapView');
        const vu = carte.mouseFromScreen();
        return ids.map(id => {
            const draw = carte.paintedDraws().find(draw => draw.id === id);
            return { x: draw.screen.x - vu.x + 1100, y: draw.screen.y - vu.y + 500, width: draw.width, height: draw.height };
        });
    }, ids);
}

/** Un cadre qui entoure ces rectangles, avec une marge : [gauche, haut, droite, bas]. */
function cadre(rectangles){
    return [Math.min(...rectangles.map(r => r.x)) - 6, Math.min(...rectangles.map(r => r.y)) - 6,
        Math.max(...rectangles.map(r => r.x + r.width)) + 6, Math.max(...rectangles.map(r => r.y + r.height)) + 6];
}

/** Le groupe choisi, et la fin du trajet de chacun. */
function groupe(page){
    return page.evaluate(async () => {
        const { Core } = await import('/Control/core.js');
        const carte = Core.controls.find(control => control.id === 'formView').find('mapView');
        const fin = id => { const path = carte.worldMap.findEntity(id).entityMove.path; const e = path[path.length - 1]; return e ? [e.x, e.y, e.z].join(',') : null; };
        return { choisi: carte.selected.id, ids: [...carte.selected.multi], fins: carte.selected.multi.map(fin) };
    });
}

test('glisser le bouton gauche choisit un groupe ; un clic sur le sol envoie tout le groupe', async ({ page }) => {
    const erreurs = await ouvrir(page);
    // Le promeneur est en (23, 16), près du héros en (20, 20) : tous deux sont dans la vue au départ.
    await page.waitForTimeout(300);
    const [gauche, haut, droite, bas] = cadre(await sprites(page, ['heros', 'promeneur']));
    await page.mouse.move(gauche, haut);
    await page.mouse.down();
    await page.mouse.move(droite, bas, { steps: 8 });
    await page.mouse.up();
    expect(await groupe(page)).toMatchObject({ choisi: 'heros', ids: ['heros', 'promeneur'] });
    await page.mouse.click(...SOL);
    const { fins } = await groupe(page);
    expect(fins.every(fin => fin !== null)).toBe(true);
    expect(new Set(fins).size).toBe(2);
    expect(erreurs).toEqual([]);
});

test('au doigt, glisser choisit aussi un groupe', async ({ page }) => {
    const erreurs = await ouvrir(page);
    await page.waitForTimeout(300);
    const [gauche, haut, droite, bas] = cadre(await sprites(page, ['heros', 'promeneur']));
    // Un doigt : des événements pointer de type « touch », envoyés au canvas comme le ferait le navigateur.
    await page.evaluate(([gauche, haut, droite, bas]) => {
        const canvas = document.querySelector('canvas.control-canvas');
        const send = (type, x, y, buttons) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
            pointerId: 7, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons, clientX: x, clientY: y }));
        send('pointerdown', gauche, haut, 1);
        for(let i = 1; i <= 8; i++) send('pointermove', gauche + (droite - gauche) * i / 8, haut + (bas - haut) * i / 8, 1);
        send('pointerup', droite, bas, 0);
    }, [gauche, haut, droite, bas]);
    expect(await groupe(page)).toMatchObject({ choisi: 'heros', ids: ['heros', 'promeneur'] });
    expect(erreurs).toEqual([]);
});
