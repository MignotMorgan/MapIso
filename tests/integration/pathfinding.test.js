import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Cube } from '../../cube.js';
import { Entity } from '../../entity.js';
import { Pathfinding, Cross } from '../../pathfinding.js';
import { addWalker, flatMap, route, make } from '../helpers.js';

const ground = (x, y, options = {}) => make(Cube, { x, y, z: 0, walkable: true, floorOpen: false, ...options });

describe('Pathfinding : trajets', () => {
    it('va tout droit sur un sol libre', () => {
        const map = flatMap(5, 1);
        const walker = addWalker(map, 'a', 0, 0);
        assert.equal(map.goTo('a', 4, 0, 0), true);
        assert.deepEqual(route(walker), ['0,0,0', '1,0,0', '2,0,0', '3,0,0', '4,0,0']);
    });

    it('refuse une destination hors de la carte et laisse le trajet vide', () => {
        const map = flatMap(5, 1);
        const walker = addWalker(map, 'a', 0, 0);
        assert.equal(map.goTo('a', 9, 0, 0), false);
        assert.equal(walker.entityMove.path.length, 0);
    });

    it('ne garde rien d\'un ordre refusé à vitesse nulle (point 14)', () => {
        const map = flatMap(6, 1);
        const walker = addWalker(map, 'a', 0, 0);
        walker.entityMove.speed = 0;
        assert.equal(map.goTo('a', 4, 0, 0, { x: 50, y: 0 }), false);
        assert.equal(walker.entityMove.path.length, 0);
        assert.equal(walker.entityMove.adjustment.x, 0);
        walker.entityMove.speed = 100;
        for(let i = 0; i < 10; i++) walker.tick(100);
        assert.deepEqual([walker.x, walker.y, walker.z], [0, 0, 0]);
    });

    it('ne cherche pas au-delà de sa portée', () => {
        const map = flatMap(10, 1);
        const options = { maxDistance: 3 };
        assert.notEqual(new Pathfinding(0, 0, 0, map, options).search(3, 0, 0), null);
        assert.equal(new Pathfinding(0, 0, 0, map, options).search(4, 0, 0), null);
    });

    it('contourne un cube non marchable, ou renonce dans un couloir', () => {
        const open = flatMap(5, 3);
        const walker = addWalker(open, 'a', 0, 1);
        open.addCube(ground(2, 1, { walkable: false }));
        assert.equal(open.goTo('a', 4, 1, 0), true);
        assert.equal(route(walker).includes('2,1,0'), false);

        const corridor = flatMap(5, 1);
        addWalker(corridor, 'a', 0, 0);
        corridor.addCube(ground(2, 0, { walkable: false }));
        assert.equal(corridor.goTo('a', 4, 0, 0), false);
    });
});

describe('Pathfinding : entités', () => {
    it('contourne une entité non traversable', () => {
        const map = flatMap(5, 3);
        const walker = addWalker(map, 'a', 0, 1);
        map.addEntity(make(Entity, { id: 'baril', x: 2, y: 1 }));
        assert.equal(map.goTo('a', 4, 1, 0), true);
        assert.equal(route(walker).includes('2,1,0'), false);
    });

    it('renonce quand une entité barre un couloir', () => {
        const map = flatMap(5, 1);
        addWalker(map, 'a', 0, 0);
        map.addEntity(make(Entity, { id: 'baril', x: 2, y: 0 }));
        assert.equal(map.goTo('a', 4, 0, 0), false);
    });

    it('traverse une entité walkable', () => {
        const map = flatMap(5, 1);
        const walker = addWalker(map, 'a', 0, 0);
        map.addEntity(make(Entity, { id: 'tapis', x: 2, y: 0, walkable: true }));
        assert.equal(map.goTo('a', 4, 0, 0), true);
        assert.equal(route(walker).includes('2,0,0'), true);
    });

    it('refuse une case occupée mais accepte la case voisine', () => {
        const map = flatMap(5, 1);
        addWalker(map, 'a', 0, 0);
        addWalker(map, 'b', 4, 0);
        assert.equal(map.goTo('a', 4, 0, 0), false);
        assert.equal(map.goTo('a', 3, 0, 0), true);
    });
});

describe('Pathfinding : murs et diagonales', () => {
    it('un mur nord bloque le passage', () => {
        const map = flatMap(1, 2);
        addWalker(map, 'a', 0, 1);
        map.addCube(ground(0, 1, { northOpen: false }));
        assert.equal(map.goTo('a', 0, 0, 0), false);
    });

    it('un mur ouest bloque le passage dans les deux sens', () => {
        const map = flatMap(2, 1);
        map.addCube(ground(1, 0, { westOpen: false }));
        assert.equal(new Pathfinding(1, 0, 0, map).search(0, 0, 0), null);
        assert.equal(new Pathfinding(0, 0, 0, map).search(1, 0, 0), null);
    });

    it('deux murs qui ferment l\'angle bloquent la diagonale', () => {
        const map = flatMap(2, 2);
        addWalker(map, 'a', 0, 0);
        map.addCube(ground(0, 1, { northOpen: false }));
        map.addCube(ground(1, 0, { westOpen: false }));
        assert.equal(map.goTo('a', 1, 1, 0), false);
    });

    it('un seul mur laisse passer la diagonale', () => {
        const map = flatMap(2, 2);
        const walker = addWalker(map, 'a', 0, 0);
        map.addCube(ground(0, 1, { northOpen: false }));
        assert.equal(map.goTo('a', 1, 1, 0), true);
        assert.deepEqual(route(walker), ['0,0,0', '1,1,0']);
    });

    it('walkable false ne ferme pas une diagonale entre deux cubes', () => {
        const map = flatMap(2, 2);
        const walker = addWalker(map, 'a', 0, 0);
        map.addCube(ground(1, 0, { walkable: false }));
        map.addCube(ground(0, 1, { walkable: false }));
        assert.equal(map.goTo('a', 1, 1, 0), true);
        assert.deepEqual(route(walker), ['0,0,0', '1,1,0']);
    });
});

describe('Pathfinding : un passage vaut dans les deux sens', () => {
    const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
    // Les murs d'une case, tirés d'un nombre : un bit pour le mur nord, un pour le mur ouest.
    const walls = (bits, i) => ({ northOpen: (bits >> (2 * i) & 1) === 0, westOpen: (bits >> (2 * i + 1) & 1) === 0 });
    const crossable = (map, from, to) => new Cross(map.findCube(...from), map.findCube(...to), (x, y, z) => map.findCube(x, y, z)).crossable();

    it('au même niveau, pour toutes les combinaisons de murs d\'une carte 2×2', () => {
        for(let bits = 0; bits < 256; bits++){
            const map = flatMap(2, 2);
            cells.forEach(([x, y], i) => map.addCube(ground(x, y, walls(bits, i))));
            for(const a of cells)
                for(const b of cells){
                    if(a === b) continue;
                    assert.equal(crossable(map, [...a, 0], [...b, 0]), crossable(map, [...b, 0], [...a, 0]),
                        `murs ${bits} : ${a} vers ${b} et retour`);
                }
        }
    });

    it('entre deux niveaux : on monte de A vers B si et seulement si on descend de B vers A', () => {
        for(let bits = 0; bits < 256; bits++){
            for(const high of cells){
                const map = flatMap(2, 2);
                // À l'étage : une marche sur la case haute, de l'air ailleurs. Les murs sont ceux de l'étage.
                cells.forEach(([x, y], i) => map.addCube(make(Cube, {
                    x, y, z: 1, walkable: cells[i] === high, floorOpen: cells[i] !== high, ...walls(bits, i) })));
                for(const low of cells){
                    if(low === high) continue;
                    const up = crossable(map, [...low, 0], [...high, 1]);
                    assert.equal(up, crossable(map, [...high, 1], [...low, 0]), `murs ${bits} : ${low} vers ${high} et retour`);
                    if(bits === 0) assert.equal(up, true);
                }
            }
        }
    });

    it('on n\'entre pas dans une case murée sur ses quatre côtés, et on n\'en sort pas', () => {
        const map = flatMap(3, 3);
        map.addCube(ground(1, 1, { northOpen: false, westOpen: false }));
        map.addCube(ground(1, 2, { northOpen: false }));
        map.addCube(ground(2, 1, { westOpen: false }));
        for(let x = 0; x < 3; x++)
            for(let y = 0; y < 3; y++){
                if(x === 1 && y === 1) continue;
                assert.equal(new Pathfinding(x, y, 0, map).search(1, 1, 0), null, `entrée depuis ${x},${y}`);
                assert.equal(new Pathfinding(1, 1, 0, map).search(x, y, 0), null, `sortie vers ${x},${y}`);
            }
    });
});

describe('Pathfinding : étages', () => {
    const step = () => make(Cube, { x: 1, y: 0, z: 1, walkable: true, floorOpen: false });

    it('monte sur une marche voisine', () => {
        const map = flatMap(2, 1);
        const walker = addWalker(map, 'a', 0, 0);
        map.addCube(step());
        assert.equal(map.goTo('a', 1, 0, 1), true);
        assert.deepEqual(route(walker), ['0,0,0', '1,0,1']);
    });

    it('ne monte pas à travers un plafond fermé', () => {
        const map = flatMap(2, 1);
        addWalker(map, 'a', 0, 0);
        map.addCube(step());
        map.addCube(make(Cube, { x: 0, y: 0, z: 1, walkable: false, floorOpen: false }));
        assert.equal(map.goTo('a', 1, 0, 1), false);
    });
});

describe('Pathfinding : règle de passage entre entités', () => {
    // Un couloir d'une case de large : pour passer, il faut traverser celui qui s'y tient.
    const corridor = (other) => {
        const map = flatMap(5, 1);
        const walker = make(Entity, { id: 'a', x: 0, y: 0, z: 0, canMove: true, faction: 'village' });
        map.addPlayer(walker);
        map.addEntity(make(Entity, { id: 'b', x: 2, y: 0, z: 0, ...other }));
        return map;
    };

    it("traverse une entité du même camp", () => {
        assert.equal(corridor({ faction: 'village' }).goTo('a', 4, 0, 0), true);
    });

    it("est bloqué par une entité d'un autre camp, même traversable", () => {
        assert.equal(corridor({ faction: 'gobelins' }).goTo('a', 4, 0, 0), false);
        assert.equal(corridor({ faction: 'gobelins', walkable: true }).goTo('a', 4, 0, 0), false);
    });

    it("suit walkable quand l'autre n'a pas de camp", () => {
        assert.equal(corridor({}).goTo('a', 4, 0, 0), false);
        assert.equal(corridor({ walkable: true }).goTo('a', 4, 0, 0), true);
    });

    it("suit walkable quand le marcheur n'a pas de camp", () => {
        const map = flatMap(5, 1);
        map.addPlayer(make(Entity, { id: 'a', x: 0, y: 0, z: 0, canMove: true }));
        map.addEntity(make(Entity, { id: 'b', x: 2, y: 0, z: 0, faction: 'village' }));
        assert.equal(map.goTo('a', 4, 0, 0), false);
    });

    it("peut finir sur la case d'un allié", () => {
        assert.equal(corridor({ faction: 'village' }).goTo('a', 2, 0, 0), true);
    });

    it("compte toute la hauteur du marcheur face aux entités (point 12, preuve 5)", () => {
        const map = flatMap(5, 1);
        map.addPlayer(make(Entity, { id: 'grand', x: 0, y: 0, z: 0, height: 2, canMove: true }));
        map.addEntity(make(Entity, { id: 'lampe', x: 2, y: 0, z: 1 }));
        assert.equal(map.goTo('grand', 4, 0, 0), false);
        map.addPlayer(make(Entity, { id: 'petit', x: 0, y: 0, z: 0, canMove: true, walkable: true }));
        assert.equal(map.goTo('petit', 4, 0, 0), true);
    });

    it("canStep applique la même règle qu'une recherche", () => {
        const map = corridor({ faction: 'gobelins' });
        const walker = map.findEntity('a');
        const pathfinding = new Pathfinding(0, 0, 0, map);
        assert.equal(pathfinding.canStep(walker, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), true);
        assert.equal(pathfinding.canStep(walker, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }), false);
    });
});

describe("Pathfinding : la marche redemande chaque pas (point 12)", () => {
    const run = (walkers, ms = 4000) => { for(let t = 0; t < ms; t += 50) for(const w of walkers) w.tick(50); };
    const at = (entity) => [entity.x, entity.y, entity.z];

    it("s'arrête avant un sol retiré pendant la marche", () => {
        const map = flatMap(5, 1);
        const walker = addWalker(map, 'a', 0, 0);
        assert.equal(map.goTo('a', 4, 0, 0), true);
        walker.tick(100);
        map.removeCube(4, 0, 0);
        run([walker]);
        assert.deepEqual(at(walker), [3, 0, 0]);
        assert.equal(walker.walking(), false);
    });

    it("ne finit pas sur la case d'une entité arrivée avant", () => {
        const map = flatMap(5, 1);
        const a = addWalker(map, 'a', 0, 0), b = addWalker(map, 'b', 4, 0);
        assert.equal(map.goTo('a', 2, 0, 0), true);
        assert.equal(map.goTo('b', 2, 0, 0), true);
        run([a, b]);
        assert.notDeepEqual(at(a), at(b));
    });

    it("contourne un obstacle apparu sur le trajet", () => {
        const map = flatMap(5, 3);
        const walker = addWalker(map, 'a', 0, 1);
        assert.equal(map.goTo('a', 4, 1, 0), true);
        map.addEntity(make(Entity, { id: 'baril', x: 2, y: 1, z: 0 }));
        const cells = new Set();
        for(let t = 0; t < 4000; t += 50){ walker.tick(50); cells.add(at(walker).join(',')); }
        assert.equal(cells.has('2,1,0'), false, 'il a traversé le baril');
        assert.deepEqual(at(walker), [4, 1, 0]);
    });

    // Un couloir y = 0, avec une niche à chaque bout pour que les deux ordres soient acceptés.
    const corridor = (faction) => {
        const map = flatMap(6, 2);
        for(let x = 1; x < 5; x++) map.removeCube(x, 1, 0);
        const a = make(Entity, { id: 'a', x: 0, y: 1, z: 0, canMove: true, faction: 'village' });
        const b = make(Entity, { id: 'b', x: 5, y: 1, z: 0, canMove: true, faction });
        map.addPlayer(a);
        map.addPlayer(b);
        assert.equal(map.goTo('a', 5, 0, 0), true);
        assert.equal(map.goTo('b', 0, 0, 0), true);
        run([a, b]);
        return [a, b];
    };

    it("croise un allié dans un couloir", () => {
        const [a, b] = corridor('village');
        assert.deepEqual(at(a), [5, 0, 0]);
        assert.deepEqual(at(b), [0, 0, 0]);
    });

    it("s'arrête nez à nez avec un ennemi dans un couloir, sans le traverser", () => {
        const [a, b] = corridor('gobelins');
        assert.equal(Math.abs(a.x - b.x), 1);
        assert.ok(a.x < b.x);
    });
});

describe("Pathfinding : A* et coût des pas (point 13)", () => {
    const sum = (list) => list.reduce((a, b) => a + b, 0);

    it("refuse une cible impossible sans rien explorer", () => {
        const map = flatMap(10, 10);
        map.findCube(5, 5, 0).walkable = false;
        const walker = addWalker(map, 'a', 0, 0);
        for(const [x, y] of [[5, 5], [-3, 2], [20, 20]]){
            const pathfinding = new Pathfinding(0, 0, 0, map);
            assert.equal(pathfinding.search(x, y, 0, walker), null);
            assert.equal(pathfinding.pathNodes.length, 1, x + ',' + y);
        }
    });

    it("choisit le trajet le plus rapide, pas celui qui a le moins de pas", () => {
        // Sur des cartes semées d'obstacles (toujours les mêmes), la durée trouvée
        // est comparée à celle d'une recherche exhaustive écrite à part (Dijkstra).
        let seed = 7;
        const random = (n) => Math.floor((seed = (seed * 16807) % 2147483647) / 2147483647 * n);
        const length = (a, b) => Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        const duration = (path) => { let d = 0; for(let i = 0; i + 1 < path.length; i++) d += length(path[i], path[i + 1]); return d; };
        const best = (map, walker, from, to) => {
            const pathfinding = new Pathfinding(from.x, from.y, 0, map);
            const known = new Map([[from.x + ',' + from.y, 0]]);
            const open = [{ x: from.x, y: from.y, z: 0, d: 0 }];
            while(open.length > 0){
                open.sort((a, b) => a.d - b.d);
                const node = open.shift();
                if(node.x === to.x && node.y === to.y) return node.d;
                if(node.d > known.get(node.x + ',' + node.y)) continue;
                for(const offset of Pathfinding.offsets()){
                    const next = { x: node.x + offset.x, y: node.y + offset.y, z: node.z + offset.z };
                    if(!pathfinding.canStep(walker, node, next)) continue;
                    const d = node.d + length(node, next);
                    if(d < (known.get(next.x + ',' + next.y) ?? Infinity)){ known.set(next.x + ',' + next.y, d); open.push({ ...next, d }); }
                }
            }
            return null;
        };
        let compared = 0;
        for(let m = 0; m < 20; m++){
            const map = flatMap(12, 12);
            for(let i = 0; i < 30; i++) map.findCube(random(12), random(12), 0).walkable = false;
            const walker = make(Entity, { id: 'w', x: 0, y: 0, z: 0, canMove: true });
            for(let t = 0; t < 10; t++){
                const from = { x: random(12), y: random(12) }, to = { x: random(12), y: random(12) };
                if(!map.findCube(from.x, from.y, 0).walkable) continue;
                const node = new Pathfinding(from.x, from.y, 0, map).search(to.x, to.y, 0, walker);
                const expected = best(map, walker, from, to);
                assert.equal(node === null, expected === null);
                if(node === null) continue;
                assert.ok(Math.abs(duration(node.path()) - expected) < 1e-9, 'carte ' + m + ', ' + JSON.stringify([from, to]));
                compared++;
            }
        }
        assert.ok(compared > 100, compared + ' trajets comparés');
    });

    it("préfère une route plus longue à un chemin boueux", () => {
        const map = flatMap(7, 3);
        for(let x = 1; x < 6; x++) map.findCube(x, 1, 0).walkCost = 3;
        const walker = addWalker(map, 'a', 0, 1);
        assert.equal(map.goTo('a', 6, 1, 0), true);
        const muddy = walker.entityMove.path.filter(p => p.y === 1 && p.x > 0 && p.x < 6);
        assert.equal(muddy.length, 0, 'il a pris la boue');
    });

    it("marche plus lentement dans la boue, avec le coût qui a servi au choix", () => {
        const map = flatMap(3, 1);
        map.findCube(1, 0, 0).walkCost = 2;
        map.findCube(2, 0, 0).walkCost = 2;
        const walker = addWalker(map, 'a', 0, 0);
        walker.entityMove.speed = 100;
        assert.equal(map.goTo('a', 2, 0, 0), true);
        assert.deepEqual(walker.entityMove.costs, [1.5, 2]);
        assert.equal(walker.entityMove.duration(0), 150);
        assert.equal(walker.entityMove.remaining(), 350);
    });

    it("garde le coût du pas en cours quand un nouvel ordre arrive", () => {
        const map = flatMap(5, 1);
        map.findCube(1, 0, 0).walkCost = 3;
        const walker = addWalker(map, 'a', 0, 0);
        walker.entityMove.speed = 100;
        assert.equal(map.goTo('a', 4, 0, 0), true);
        walker.tick(50);
        const before = walker.entityMove.duration(walker.entityMove.index);
        assert.equal(map.goTo('a', 3, 0, 0), true);
        assert.equal(walker.entityMove.duration(0), before);
        assert.equal(walker.entityMove.step, 50);
    });
});
