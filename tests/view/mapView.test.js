import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Cube } from '../../cube.js';
import { Room } from '../../room.js';
import { Stride } from '../../entityMove.js';
import { Location } from '../../point.js';
import { addWalker, flatMap, make } from '../helpers.js';
import { createView, paintNames } from './harness.js';

paintNames('sol', 'sol-haut', 'bloc-bas', 'bloc-haut', 'caisse-arriere', 'caisse-avant', 'heros', 'marche', 'sol-marche');

/** Une carte plate dont chaque sol porte la texture 'sol'. */
function groundMap(width, height, depth = 2){
    const map = flatMap(width, height, depth);
    for(let x = 0; x < width; x++)
        for(let y = 0; y < height; y++) map.findCube(x, y, 0).floors = ['sol'];
    return map;
}

/** Les positions, dans la liste peinte, des entrées de ce nom. */
function indexes(list, name){
    const found = [];
    list.forEach((entry, i) => { if(entry.name === name) found.push(i); });
    return found;
}

describe('Vue : ordre de peinture (points 1 et 2)', () => {
    it("peint un étage entier avant le suivant, même ce qui est devant", () => {
        const map = groundMap(6, 6, 3);
        map.findCube(4, 4, 0).volumes = ['bloc-bas'];
        map.addCube(make(Cube, { x: 1, y: 1, z: 1, floors: ['sol-haut'], volumes: ['bloc-haut'] }));
        const list = createView({ worldMap: map, maxZ: 2 }).frame();
        const low = [...indexes(list, 'sol'), ...indexes(list, 'bloc-bas')];
        const high = [...indexes(list, 'sol-haut'), ...indexes(list, 'bloc-haut')];
        assert.equal(indexes(list, 'bloc-bas').length, 1);
        assert.equal(high.length, 2);
        // Le bloc du bas est devant (rangée 8) et celui du haut derrière (rangée 2) : l'étage passe d'abord.
        assert.ok(Math.max(...low) < Math.min(...high), JSON.stringify(list.map(entry => entry.name)));
    });

    it("peint tous les sols d'un étage avant ce qui s'y dresse", () => {
        const map = groundMap(6, 6);
        map.findCube(3, 3, 0).volumes = ['caisse-avant'];
        const heros = addWalker(map, 'heros', 2, 3);
        heros.sprite = 'heros';
        const list = createView({ worldMap: map }).frame();
        const floors = indexes(list, 'sol');
        // Le sol de la case de devant ne recouvre pas les pieds du personnage.
        assert.ok(Math.max(...floors) < indexes(list, 'heros')[0]);
        assert.ok(Math.max(...floors) < indexes(list, 'caisse-avant')[0]);
    });

    it("peint de l'arrière vers l'avant : le personnage entre deux caisses", () => {
        const map = groundMap(6, 6);
        map.findCube(2, 2, 0).volumes = ['caisse-arriere'];
        map.findCube(3, 3, 0).volumes = ['caisse-avant'];
        const heros = addWalker(map, 'heros', 3, 2);
        heros.sprite = 'heros';
        const list = createView({ worldMap: map }).frame();
        const back = indexes(list, 'caisse-arriere')[0];
        const hero = indexes(list, 'heros')[0];
        const front = indexes(list, 'caisse-avant')[0];
        assert.ok(back < hero && hero < front, JSON.stringify({ back, hero, front }));
    });

    it("découpe un personnage haut en tranches, une par étage, chacune peinte avec son étage", () => {
        const map = groundMap(6, 6, 3);
        map.addCube(make(Cube, { x: 1, y: 1, z: 1, floors: ['sol-haut'] }));
        const heros = addWalker(map, 'heros', 3, 3);
        heros.sprite = 'heros';
        heros.height = 2;
        const list = createView({ worldMap: map, maxZ: 2 }).frame();
        const slices = indexes(list, 'heros');
        const upper = indexes(list, 'sol-haut')[0];
        assert.equal(slices.length, 2);
        assert.ok(slices.every(i => list[i].sliced));
        // Le bas avec l'étage 0, le haut avec l'étage 1 : après le sol de l'étage 1, même derrière.
        assert.ok(slices[0] < upper && upper < slices[1], JSON.stringify({ slices, upper }));
    });
});

/**
 * Une marche en (3, 3) : un volume à l'étage 0, et son dessus, un sol à l'étage 1.
 * Le héros est arrêté au milieu d'un pas, de 'from' vers 'to', à l'avancement 'ratio'.
 * Comme le modèle, sa case logique est déjà l'arrivée.
 */
function stepFrame(from, to, ratio){
    const map = groundMap(6, 6, 3);
    map.findCube(3, 3, 0).volumes = ['marche'];
    map.addCube(make(Cube, { x: 3, y: 3, z: 1, floors: ['sol-marche'], walkable: true }));
    const heros = addWalker(map, 'heros', ...to);
    heros.sprite = 'heros';
    if(ratio !== null) heros.stride = () => new Stride(new Location(...from), new Location(...to), ratio);
    const list = createView({ worldMap: map, maxZ: 2 }).frame();
    const hero = indexes(list, 'heros');
    return { hero, step: indexes(list, 'marche')[0], top: indexes(list, 'sol-marche')[0] };
}

describe('Vue : pendant un pas entre deux étages (point 3)', () => {
    it("en montée, la marche devant cache encore ses pieds au début du pas, comme à l'arrêt", () => {
        // De (2, 3, 0) vers (3, 3, 1) : la marche est en rangée 6, le héros en rangée 5.
        // Ses pieds sont la première tranche ; le haut du sprite, déjà à l'étage 1, peut venir après.
        const still = stepFrame(null, [2, 3, 0], null);
        assert.ok(still.hero[0] < still.step, 'à l\'arrêt : ' + JSON.stringify({ hero: still.hero, step: still.step }));
        for(const ratio of [0.05, 0.25]){
            const { hero, step, top } = stepFrame([2, 3, 0], [3, 3, 1], ratio);
            assert.ok(hero.length > 0 && hero[0] < step, 'avancement ' + ratio + ' : ' + JSON.stringify({ hero, step }));
            // Entre deux étages, le sprite en traverse un de plus : sa tête passe après le sol de la marche.
            assert.equal(hero.length, 2, 'avancement ' + ratio);
            assert.ok(top < hero[1], 'avancement ' + ratio + ' : ' + JSON.stringify({ hero, top }));
        }
    });

    it("en montée, une fois sur la marche, son sol ne le recouvre pas", () => {
        for(const ratio of [0.5, 0.75, 0.95]){
            const { hero, top } = stepFrame([2, 3, 0], [3, 3, 1], ratio);
            assert.ok(hero.length > 0 && top < Math.min(...hero), 'avancement ' + ratio + ' : ' + JSON.stringify({ hero, top }));
        }
    });

    it("en descente, la marche qu'il quitte ne le recouvre pas", () => {
        // De (3, 3, 1) vers (4, 3, 0), vers le spectateur.
        // Pendant la première moitié, il reste à l'étage 1. Ensuite il descend, en deux tranches :
        // ses pieds avec l'étage 0, après la marche ; sa tête avec l'étage 1, après le dessus de la marche.
        // Entre deux étages, il est rangé plus à l'avant que ses pieds ne le diraient.
        for(const ratio of [0.05, 0.25, 0.45, 0.6, 0.8]){
            const { hero, step, top } = stepFrame([3, 3, 1], [4, 3, 0], ratio);
            const label = 'avancement ' + ratio + ' : ' + JSON.stringify({ hero, step, top });
            assert.ok(hero.length > 0 && step < hero[0], label);
            assert.ok(top < hero[hero.length - 1], label);
        }
    });
});

describe('Vue : bord bas (points 6 et 28)', () => {
    it('couvre toute la vue de cases, quelle que soit sa forme et le zoom', () => {
        const map = groundMap(4, 4);
        const counts = {};
        for(const [width, height] of [[1000, 500], [1000, 700], [1000, 300], [600, 700]]){
            for(const zoom of [6, 12, 30, 45]){
                const { mapView, frame } = createView({ worldMap: map, width, height, caseCount: zoom });
                frame();
                const rect = mapView.rectangle.rectangleBackground();
                const holes = [];
                for(let y = rect.y; y < rect.y + rect.height; y += 8)
                    for(let x = rect.x; x < rect.x + rect.width; x += 8){
                        const c = mapView.caseFromScreen(x, y);
                        if(mapView.findCase(c.x, c.y) === null) holes.push([x - rect.x, y - rect.y]);
                    }
                const label = width + ' × ' + height + ', zoom ' + zoom;
                assert.equal(holes.length, 0, label + ' : points sans case, par exemple ' + JSON.stringify(holes.slice(0, 3)));
                // La rangée suivante reste invisible, même avec un volume (une case de haut)
                // et la grille remontée d'une demi-case par le pan.
                const size = mapView.sizeCase;
                assert.ok((mapView.lastRow + 1) * size / 2 - size - size / 2 >= rect.height, label + ' : la rangée suivante pourrait se voir');
                counts[label] = mapView.cases.length;
            }
        }
        // Une vue large et basse a moins de cases ; une vue haute en a plus.
        assert.ok(counts['1000 × 300, zoom 30'] < counts['1000 × 500, zoom 30']);
        assert.ok(counts['1000 × 700, zoom 30'] > counts['1000 × 500, zoom 30']);
    });

    it("refait la grille quand la taille change, même sans invalidate()", () => {
        const { mapView, frame } = createView({ worldMap: groundMap(4, 4) });
        frame();
        const before = mapView.lastRow;
        mapView.size.height = 700;
        frame();
        assert.ok(mapView.lastRow > before);
    });

    it('peint un personnage haut dont les pieds sont sous la grille mais le haut dans la vue', () => {
        const map = groundMap(30, 30, 4);
        const { mapView, frame } = createView({ worldMap: map, maxZ: 3 });
        frame();
        const below = mapView.lastRow + 2;
        const tall = addWalker(map, 'heros', Math.ceil(below / 2), Math.floor(below / 2));
        tall.sprite = 'heros';
        tall.height = 3;
        assert.ok(indexes(frame(), 'heros').length > 0, 'pieds en rangée ' + below + ', dernière rangée ' + mapView.lastRow);
        // Beaucoup plus bas, le haut du sprite ne touche plus la vue : rien n'est peint.
        map.removePlayer('heros');
        const far = addWalker(map, 'heros', 28, 28);
        far.sprite = 'heros';
        far.height = 3;
        assert.equal(indexes(frame(), 'heros').length, 0);
    });
});

describe('Vue : les murs d\'une pièce ouverte (keepWalls)', () => {
    /** Une pièce de 4 × 4 en (2, 2), sur deux étages, et la vue ouverte depuis son milieu. */
    function openRoom(){
        const map = groundMap(8, 8, 3);
        map.addRoom(make(Room, { id: 'salle', x: 2, y: 2, z: 0, width: 4, height: 4, depth: 2 }));
        const { mapView } = createView({ worldMap: map, maxZ: 2 });
        mapView.openRoomsFrom(3, 3, 0);
        return mapView;
    }

    it('retire par défaut le plafond et les murs du bord', () => {
        const mapView = openRoom();
        assert.equal(mapView.keepWalls, false);
        assert.equal(mapView.hidesCeiling(3, 3, 1), true);
        assert.equal(mapView.hidesCeiling(2, 3, 1), true);
        assert.equal(mapView.hidesCeiling(3, 2, 1), true);
    });

    it('garde les murs du bord visibles quand keepWalls est vrai', () => {
        const mapView = openRoom();
        mapView.keepWalls = true;
        assert.equal(mapView.hidesCeiling(3, 3, 1), true);
        assert.equal(mapView.hidesCeiling(2, 3, 1), false);
        assert.equal(mapView.hidesCeiling(3, 2, 1), false);
        // Le sol de la pièce n'est jamais caché.
        assert.equal(mapView.hidesCeiling(3, 3, 0), false);
    });
});
