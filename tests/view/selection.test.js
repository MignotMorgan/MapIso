import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addWalker, flatMap, make } from '../helpers.js';
import { Entity } from '../../entity.js';
import { createView, loadRuntime, paintNames } from './harness.js';

/**
 * La sélection du jeu (selection.js), à la souris, sur le faux canvas :
 * un clic sur le sol y envoie le personnage choisi ; un volume ou un mur
 * cache le sol de derrière ; un clic sur un personnage qui peut marcher le choisit.
 * La visée à portée n'est branchée nulle part : elle n'est pas testée ici.
 * Le rectangle de sélection et le groupe sont testés dans group.test.js.
 */

paintNames('sol', 'caisse', 'mur', 'heros', 'ami', 'statue');

/** Une carte plate de 8 × 8, un sol 'sol' partout, le héros en (2, 2) et choisi. */
async function setup(){
    const send = await loadRuntime();
    const map = flatMap(8, 8);
    for(let x = 0; x < 8; x++)
        for(let y = 0; y < 8; y++) map.findCube(x, y, 0).floors = ['sol'];
    const heros = addWalker(map, 'heros', 2, 2);
    heros.sprite = 'heros';
    const view = createView({ worldMap: map, caseCount: 10 });
    view.mapView.following = false;
    view.mapView.select('heros');
    view.frame();
    return { ...view, map, heros, send };
}

/** La case de la vue qui porte le cube (x, y, 0). */
function caseOf(mapView, x, y){
    return mapView.cases.find(c => c.cubes.some(cube => cube.x === x && cube.y === y && cube.z === 0));
}

/**
 * Un clic gauche au point (x, y) de la vue, dans le repère de case.screen et de
 * mouseFromScreen. Le décalage avec la page est mesuré, pas supposé.
 */
function click({ mapView, send }, x, y){
    send('pointermove', { clientX: 500, clientY: 300 });
    const seen = mapView.mouseFromScreen();
    const at = { clientX: 500 + x - seen.x, clientY: 300 + y - seen.y };
    send('pointermove', at);
    send('pointerdown', { ...at, button: 0, buttons: 1 });
    send('pointerup', { ...at, button: 0, buttons: 0 });
}

/** Un clic au milieu du losange de la case qui porte le cube (x, y, 0). */
function clickFloor(view, x, y, dx = 0, dy = 0){
    const c = caseOf(view.mapView, x, y);
    const size = view.mapView.sizeCase;
    click(view, c.screen.x + dx * size, c.screen.y + size / 2 + dy * size);
}

describe('Sélection : un clic sur le sol', () => {
    it('désigne le cube du sol et y envoie le personnage choisi', async () => {
        const view = await setup();
        clickFloor(view, 5, 3);
        const cube = view.mapView.target.cube;
        assert.deepEqual([cube.x, cube.y, cube.z], [5, 3, 0]);
        assert.equal(view.mapView.target.id, '');
        assert.equal(view.heros.walking(), true);
    });

    it('ne désigne pas un sol où l\'on ne marche pas, et n\'y envoie personne', async () => {
        const view = await setup();
        view.map.findCube(5, 3, 0).walkable = false;
        clickFloor(view, 5, 3);
        assert.equal(view.mapView.target.cube, null);
        assert.equal(view.heros.walking(), false);
    });

    it('n\'envoie personne quand rien n\'est choisi', async () => {
        const view = await setup();
        view.mapView.select(null);
        assert.equal(view.mapView.selected.id, '');
        clickFloor(view, 5, 3);
        assert.notEqual(view.mapView.target.cube, null);
        assert.equal(view.heros.walking(), false);
    });
});

describe('Sélection : ce qui cache le sol', () => {
    it('un volume cache le sol de sa case : on ne marche pas vers une caisse', async () => {
        const view = await setup();
        view.map.findCube(5, 3, 0).volumes = ['caisse'];
        view.frame();
        clickFloor(view, 5, 3);
        assert.equal(view.mapView.target.cube, null);
        assert.equal(view.heros.walking(), false);
    });

    for(const [side, dx] of [['nord', 0.25], ['ouest', -0.25]]){
        it(`le mur ${side} cache ce qui est derrière lui`, async () => {
            // Le point visé est au-dessus du losange de la case, contre le mur : sans mur, c'est le sol d'une case de derrière.
            const open = await setup();
            clickFloor(open, 5, 3, dx, -0.75);
            assert.notEqual(open.mapView.target.cube, null);

            const walled = await setup();
            walled.map.findCube(5, 3, 0)[side === 'nord' ? 'north' : 'west'] = ['mur'];
            walled.frame();
            clickFloor(walled, 5, 3, dx, -0.75);
            assert.equal(walled.mapView.target.cube, null);
        });
    }
});

describe('Sélection : un clic sur un personnage', () => {
    /** Clique au milieu de la tranche du sprite de ce personnage. */
    function clickSprite(view, id){
        const slice = view.mapView.cases.flatMap(c => c.slices).find(s => s.entityDraw.id === id);
        assert.ok(slice, 'pas de tranche pour ' + id);
        click(view, slice.x + slice.width / 2, slice.y + slice.height / 2);
    }

    it('choisit un personnage ciblable qui peut marcher, sans envoyer l\'ancien', async () => {
        const view = await setup();
        const ami = addWalker(view.map, 'ami', 5, 5);
        ami.sprite = 'ami';
        ami.canTarget = true;
        view.frame();
        clickSprite(view, 'ami');
        assert.equal(view.mapView.target.id, 'ami');
        assert.equal(view.mapView.selected.id, 'ami');
        assert.equal(view.heros.walking(), false);
    });

    it('vise un personnage ciblable qui ne marche pas, sans changer de choix', async () => {
        const view = await setup();
        const statue = make(Entity, { id: 'statue', x: 5, y: 5, z: 0, canTarget: true });
        statue.sprite = 'statue';
        view.map.addEntity(statue);
        view.frame();
        clickSprite(view, 'statue');
        assert.equal(view.mapView.target.id, 'statue');
        assert.equal(view.mapView.selected.id, 'heros');
    });

    it('passe à travers un personnage qui n\'est pas ciblable', async () => {
        const view = await setup();
        const ami = addWalker(view.map, 'ami', 5, 5);
        ami.sprite = 'ami';
        view.frame();
        clickSprite(view, 'ami');
        assert.equal(view.mapView.target.id, '');
        assert.equal(view.mapView.selected.id, 'heros');
    });
});

describe('Sélection : select et moveSelectedTo', () => {
    it('select renvoie le personnage choisi, ou null pour un nom inconnu', async () => {
        const { mapView, heros } = await setup();
        assert.equal(mapView.select('heros'), heros);
        assert.equal(mapView.select('personne'), null);
        assert.equal(mapView.selected.id, 'personne');
    });

    it('moveSelectedTo refuse sans cube et sans personnage choisi', async () => {
        const { mapView, map, heros } = await setup();
        assert.equal(mapView.moveSelectedTo(null), false);
        mapView.select('personne');
        assert.equal(mapView.moveSelectedTo(map.findCube(5, 3, 0)), false);
        assert.equal(heros.walking(), false);
    });
});
