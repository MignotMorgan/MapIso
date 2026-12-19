import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addWalker, flatMap, make } from '../helpers.js';
import { Entity } from '../../entity.js';
import { createView, loadRuntime, paintNames } from './harness.js';

/**
 * Le rectangle de sélection et le groupe, à la souris, sur le faux canvas :
 * glisser le bouton gauche trace un rectangle ; au relâchement, les
 * personnages qui peuvent marcher et qu'il touche forment le groupe ; un clic
 * sur le sol envoie tout le groupe, une case chacun.
 */

paintNames('sol', 'heros', 'ami', 'arbre');

/** Une carte plate de 10 × 10, le héros en (3, 3) et choisi, un ami en (4, 3), un arbre en (3, 4). */
async function setup(){
    const send = await loadRuntime();
    const map = flatMap(10, 10);
    for(let x = 0; x < 10; x++)
        for(let y = 0; y < 10; y++) map.findCube(x, y, 0).floors = ['sol'];
    const heros = addWalker(map, 'heros', 3, 3);
    heros.sprite = 'heros';
    const ami = addWalker(map, 'ami', 4, 3);
    ami.sprite = 'ami';
    const arbre = make(Entity, { id: 'arbre', x: 3, y: 4, z: 0, sprite: 'arbre', canMove: false, canTarget: true });
    map.addEntity(arbre);
    const view = createView({ worldMap: map, caseCount: 10 });
    view.mapView.following = false;
    view.mapView.select('heros');
    view.frame();
    // L'écart entre la page et le repère de mouseFromScreen, mesuré.
    send('pointermove', { clientX: 500, clientY: 300 });
    const seen = view.mapView.mouseFromScreen();
    const page = (x, y) => ({ clientX: 500 + x - seen.x, clientY: 300 + y - seen.y });
    return { ...view, map, heros, ami, arbre, send, page };
}

/** Le rectangle du sprite de cette entité, à cette image. */
function spriteOf(mapView, id){
    const draw = mapView.paintedDraws().find(draw => draw.id === id);
    return { x: draw.screen.x, y: draw.screen.y, width: draw.width, height: draw.height };
}

/** Le bouton gauche enfoncé en from, glissé jusqu'à to en quelques pas, puis relâché là (ou en release). */
function drag({ send, page }, from, to, release = to){
    send('pointermove', page(...from));
    send('pointerdown', { ...page(...from), button: 0, buttons: 1 });
    for(let i = 1; i <= 4; i++)
        send('pointermove', { ...page(from[0] + (to[0] - from[0]) * i / 4, from[1] + (to[1] - from[1]) * i / 4), buttons: 1 });
    if(release !== to) send('pointermove', { ...page(...release), buttons: 1 });
    send('pointerup', { ...page(...release), button: 0, buttons: 0 });
}

/** Un clic au milieu du losange du cube (x, y, 0). */
function clickFloor({ mapView, send, page }, x, y){
    const c = mapView.cases.find(c => c.cubes.some(cube => cube.x === x && cube.y === y && cube.z === 0));
    const at = page(c.screen.x, c.screen.y + mapView.sizeCase / 2);
    send('pointermove', at);
    send('pointerdown', { ...at, button: 0, buttons: 1 });
    send('pointerup', { ...at, button: 0, buttons: 0 });
}

/** La dernière case du trajet de cette entité, "x,y,z", ou null sans trajet. */
function destination(entity){
    const path = entity.entityMove.path;
    const end = path[path.length - 1];
    return end === undefined ? null : end.x + ',' + end.y + ',' + end.z;
}

/** Un cadre qui entoure les sprites de ces entités, avec une marge. */
function around(mapView, ids){
    const boxes = ids.map(id => spriteOf(mapView, id));
    const left = Math.min(...boxes.map(b => b.x)) - 4, top = Math.min(...boxes.map(b => b.y)) - 4;
    const right = Math.max(...boxes.map(b => b.x + b.width)) + 4, bottom = Math.max(...boxes.map(b => b.y + b.height)) + 4;
    return [[left, top], [right, bottom]];
}

describe('Sélection : le rectangle', () => {
    it("prend les personnages qu'il touche, pas un arbre, et garde le héros comme choix", async () => {
        const view = await setup();
        const [from, to] = around(view.mapView, ['heros', 'ami', 'arbre']);
        drag(view, from, to);
        assert.deepEqual(view.mapView.selected.multi, ['heros', 'ami']);
        assert.equal(view.mapView.selected.id, 'heros');
        assert.equal(view.mapView.selectedMulti.active, false);
        // Rien n'est parti : tracer un rectangle n'est pas un ordre.
        assert.equal(destination(view.heros), null);
    });

    it("se dessine pendant qu'on le trace, et plus après", async () => {
        const view = await setup();
        const [from, to] = around(view.mapView, ['heros', 'ami']);
        view.send('pointermove', view.page(...from));
        view.send('pointerdown', { ...view.page(...from), button: 0, buttons: 1 });
        view.send('pointermove', { ...view.page(...to), buttons: 1 });
        const green = () => view.ctx.fills.filter(fill => fill.color === '#3cdc3c').length;
        view.frame();
        assert.equal(green(), 1, 'le fond du rectangle');
        view.send('pointerup', { ...view.page(...to), button: 0, buttons: 0 });
        view.frame();
        assert.equal(green(), 0);
    });

    it("un glissé de moins de 5 pixels reste un clic : le héros part", async () => {
        const view = await setup();
        const c = view.mapView.cases.find(c => c.cubes.some(cube => cube.x === 7 && cube.y === 3 && cube.z === 0));
        const at = [c.screen.x, c.screen.y + view.mapView.sizeCase / 2];
        drag(view, at, [at[0] + 3, at[1] + 2]);
        assert.equal(view.mapView.selectedMulti.active, false);
        assert.equal(destination(view.heros), '7,3,0');
    });

    it("un rectangle vide ne change pas le choix", async () => {
        const view = await setup();
        const box = spriteOf(view.mapView, 'heros');
        // Loin à droite des personnages.
        drag(view, [box.x + 200, box.y], [box.x + 260, box.y + 40]);
        assert.deepEqual(view.mapView.selected.multi, ['heros']);
        assert.equal(view.mapView.selected.id, 'heros');
    });

    it("relâché hors de la carte, le rectangle se termine quand même", async () => {
        const view = await setup();
        const [from, to] = around(view.mapView, ['heros', 'ami']);
        // La carte commence 50 pixels dans la fenêtre : (-30, -30) est hors d'elle.
        drag(view, to, from, [-30, -30]);
        assert.deepEqual(view.mapView.selected.multi, ['heros', 'ami']);
        assert.equal(view.mapView.selectedMulti.active, false);
    });
});

describe('Sélection : le groupe', () => {
    it("un clic sur le sol envoie tout le groupe, le héros sur la case, l'ami juste à côté", async () => {
        const view = await setup();
        const [from, to] = around(view.mapView, ['heros', 'ami']);
        drag(view, from, to);
        clickFloor(view, 7, 7);
        assert.equal(destination(view.heros), '7,7,0');
        const [x, y, z] = destination(view.ami).split(',').map(Number);
        assert.equal(z, 0);
        assert.ok(Math.max(Math.abs(x - 7), Math.abs(y - 7)) === 1, 'une case voisine : ' + destination(view.ami));
    });

    it("choisir un personnage refait un groupe de un", async () => {
        const view = await setup();
        const [from, to] = around(view.mapView, ['heros', 'ami']);
        drag(view, from, to);
        view.mapView.select('ami');
        assert.deepEqual(view.mapView.selected.multi, ['ami']);
        clickFloor(view, 7, 7);
        assert.equal(destination(view.ami), '7,7,0');
        assert.equal(destination(view.heros), null);
    });
});
