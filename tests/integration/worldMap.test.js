import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Cube } from '../../cube.js';
import { Entity } from '../../entity.js';
import { Room } from '../../room.js';
import { WorldMap } from '../../worldMap.js';
import { addWalker, flatMap, make } from '../helpers.js';

describe('WorldMap : entités', () => {
    it('refuse une entité ou un joueur sans id', () => {
        const map = flatMap(3, 3);
        assert.throws(() => map.addEntity(make(Entity, {})), /empty or already used/);
        assert.throws(() => map.addPlayer(make(Entity, {})), /empty or already used/);
        assert.equal(map.entities.length, 0);
        assert.equal(map.players.length, 0);
    });

    it('refuse un id déjà pris, même entre un joueur et un PNJ', () => {
        const map = flatMap(3, 3);
        map.addEntity(make(Entity, { id: 'a' }));
        assert.throws(() => map.addEntity(make(Entity, { id: 'a' })), /"a" is empty or already used/);
        assert.throws(() => map.addPlayer(make(Entity, { id: 'a' })), /"a" is empty or already used/);
    });

    it('ignore null et ce qui n\'est pas une Entity', () => {
        const map = flatMap(3, 3);
        map.addEntity(null);
        map.addEntity({ id: 'faux' });
        assert.equal(map.entities.length, 0);
    });

    it('rattache l\'entité à la carte, puis l\'en détache au retrait', () => {
        const map = flatMap(3, 3);
        const entity = make(Entity, { id: 'a' });
        map.addEntity(entity);
        assert.equal(entity.worldMap, map);
        assert.equal(map.findEntity('a'), entity);
        assert.equal(map.removeEntity('a'), entity);
        assert.equal(entity.worldMap, null);
        assert.equal(map.findEntity('a'), null);
    });

    it('dit quelles entités occupent un point, traversables ou non', () => {
        const map = flatMap(3, 3);
        const baril = make(Entity, { id: 'baril', x: 1, y: 1, height: 2 });
        const tapis = make(Entity, { id: 'tapis', x: 2, y: 2, walkable: true });
        map.addEntity(baril);
        map.addEntity(tapis);
        assert.deepEqual(map.entitiesAt(1, 1, 0), [baril]);
        assert.deepEqual(map.entitiesAt(1, 1, 1), [baril]);
        assert.deepEqual(map.entitiesAt(1, 1, 2), []);
        assert.deepEqual(map.entitiesAt(2, 2, 0), [tapis]);
        assert.deepEqual(map.entitiesAt(0, 0, 0), []);
    });

    it('goTo refuse un id inconnu ou une entité immobile', () => {
        const map = flatMap(3, 1);
        map.addEntity(make(Entity, { id: 'arbre', x: 0, y: 0 }));
        assert.equal(map.goTo('inconnu', 1, 0, 0), false);
        assert.equal(map.goTo('arbre', 1, 0, 0), false);
    });

    it('goTo ne fait pas bouger l\'entité avant le tick', () => {
        const map = flatMap(3, 1);
        const walker = addWalker(map, 'a', 0, 0);
        assert.equal(map.goTo('a', 2, 0, 0), true);
        assert.equal(walker.walking(), true);
        assert.equal(walker.x, 0);
    });
});

describe('WorldMap : pièces', () => {
    it('refuse une pièce sans id ou déjà présente', () => {
        const map = flatMap(3, 3);
        map.addRoom(make(Room, { id: 'r' }));
        assert.throws(() => map.addRoom(make(Room, {})), /empty or already used/);
        assert.throws(() => map.addRoom(make(Room, { id: 'r' })), /"r" is empty or already used/);
        assert.equal(map.rooms.length, 1);
    });

    it('retrouve les pièces qui contiennent un point', () => {
        const map = flatMap(3, 3);
        const room = make(Room, { id: 'r', width: 2, height: 2 });
        map.addRoom(room);
        assert.deepEqual(map.findRooms(1, 1, 0), [room]);
        assert.deepEqual(map.findRooms(2, 2, 0), []);
    });
});

describe('WorldMap : grille', () => {
    it('range les cubes dans ses limites et ignore les autres', () => {
        const map = make(WorldMap, { width: 2, height: 2, depth: 1 });
        const cube = make(Cube, { x: 1, y: 1, z: 0 });
        map.addCube(cube);
        map.addCube(make(Cube, { x: 5, y: 0, z: 0 }));
        assert.equal(map.findCube(1, 1, 0), cube);
        assert.equal(map.findCube(5, 0, 0), null);
        assert.equal(map.findCube(0, 0, 0), null);
    });

    it('rend le cube retiré et libère sa place', () => {
        const map = make(WorldMap, { width: 2, height: 2, depth: 1 });
        const cube = make(Cube, { x: 1, y: 1, z: 0 });
        map.addCube(cube);
        assert.equal(map.removeCube(1, 1, 0), cube);
        assert.equal(map.findCube(1, 1, 0), null);
        assert.equal(map.removeCube(1, 1, 0), null);
    });

    it('garde ses cubes en s\'agrandissant, et perd ceux qui sortent en rétrécissant', () => {
        const map = make(WorldMap, { width: 3, height: 3, depth: 1 });
        const inside = make(Cube, { x: 0, y: 0, z: 0 });
        const edge = make(Cube, { x: 2, y: 0, z: 0 });
        map.addCube(inside);
        map.addCube(edge);

        map.fromJSON({ width: 5 });
        assert.equal(map.width, 5);
        assert.equal(map.findCube(2, 0, 0), edge);

        map.fromJSON({ width: 2 });
        assert.equal(map.findCube(2, 0, 0), null);
        assert.equal(map.findCube(0, 0, 0), inside);
    });
});

describe('WorldMap : listes en lecture seule (point 18)', () => {
    it("refuse qu'on modifie les listes de la carte par-derrière", () => {
        const map = flatMap(4, 4);
        addWalker(map, 'a', 0, 0);
        map.addEntity(make(Entity, { id: 'pnj', x: 1, y: 1, z: 0 }));
        map.addRoom(make(Room, { id: 'salle', width: 1, height: 1, depth: 1 }));
        const revision = map.entityRevision;
        const double = make(Entity, { id: 'a', x: 2, y: 2, z: 0 });
        assert.throws(() => map.entities.push(double), TypeError);
        assert.throws(() => map.players.push(double), TypeError);
        assert.throws(() => { map.entities.length = 0; }, TypeError);
        assert.throws(() => map.rooms.pop(), TypeError);
        assert.deepEqual(map.entitiesAt(2, 2, 0), []);
        assert.equal(map.entities.length, 1);
        assert.equal(map.rooms.length, 1);
        assert.equal(map.entityRevision, revision);
        assert.equal(map.cubes, undefined);
    });

    it('donne une copie qui suit les ajouts et les retraits', () => {
        const map = flatMap(4, 4);
        const before = map.entities;
        const pnj = make(Entity, { id: 'pnj', x: 1, y: 1, z: 0 });
        map.addEntity(pnj);
        assert.equal(before.length, 0);
        assert.equal(map.entities[0], pnj);
        map.removeEntity('pnj');
        assert.equal(map.entities.length, 0);
    });
});

describe('Cube : listes indépendantes du document (point 18)', () => {
    it('ne partage pas ses listes avec le JSON chargé ou sauvé', () => {
        const json = { x: 0, y: 0, z: 0, floors: ['herbe'], north: ['mur'], west: [], volumes: [] };
        const cube = make(Cube, json);
        json.floors.push('lave');
        json.north.length = 0;
        assert.deepEqual(cube.floors, ['herbe']);
        assert.deepEqual(cube.north, ['mur']);
        const saved = cube.toJSON();
        saved.floors.push(42);
        saved.volumes.push('caisse');
        assert.deepEqual(cube.floors, ['herbe']);
        assert.deepEqual(cube.volumes, []);
    });
});

describe('WorldMap : ordre de groupe (goToGroup)', () => {
    /** La dernière case du trajet, "x,y,z", ou null sans trajet. */
    const end = entity => { const path = entity.entityMove.path; const last = path[path.length - 1]; return last === undefined ? null : last.x + ',' + last.y + ',' + last.z; };
    const ring = (key, x, y) => { const [ex, ey] = key.split(',').map(Number); return Math.max(Math.abs(ex - x), Math.abs(ey - y)); };

    it('envoie le premier sur la case visée et chacun des autres sur une case voisine à lui', () => {
        const map = flatMap(9, 9);
        const ids = ['a', 'b', 'c', 'd'];
        ids.forEach((id, i) => addWalker(map, id, i, 0));
        assert.equal(map.goToGroup(ids, 5, 5, 0), 4);
        const ends = ids.map(id => end(map.findEntity(id)));
        assert.equal(ends[0], '5,5,0');
        assert.equal(new Set(ends).size, 4, 'une case chacun : ' + ends.join(' '));
        for(const key of ends.slice(1)) assert.equal(ring(key, 5, 5), 1, key);
    });

    it("passe les cases où l'on ne marche pas et celles d'un occupant qui bloque", () => {
        const map = flatMap(5, 5);
        addWalker(map, 'a', 0, 0);
        addWalker(map, 'b', 0, 1);
        // Autour de (2, 2), seule (3, 3) reste : les autres voisines sont fermées, (2, 3) est gardée.
        for(const [x, y] of [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [1, 3]]) map.findCube(x, y, 0).walkable = false;
        map.addEntity(make(Entity, { id: 'garde', x: 2, y: 3, z: 0, walkable: false }));
        assert.equal(map.goToGroup(['a', 'b'], 2, 2, 0), 2);
        assert.equal(end(map.findEntity('b')), '3,3,0');
    });

    it("compte seulement ceux qui partent : sans case libre à portée, l'entité reste", () => {
        const map = flatMap(3, 1);
        addWalker(map, 'a', 0, 0);
        addWalker(map, 'b', 2, 0);
        // Une rangée de 3 : (1, 0) est visée, (0, 0) et (2, 0) sont les seules voisines.
        map.findCube(0, 0, 0).walkable = false;
        map.findCube(2, 0, 0).walkable = false;
        assert.equal(map.goToGroup(['a', 'b'], 1, 0, 0), 1);
        assert.equal(map.goToGroup([], 1, 0, 0), 0);
    });
});
