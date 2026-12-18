import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FactoryWorld } from '../../factoryWorld.js';
import { WorldMap } from '../../worldMap.js';
import { registerWorld } from '../helpers.js';

/** Le document d'une petite carte : 3 × 3 × 2, 9 cubes, un joueur, une entité, une pièce. */
function documentOf(){
    const cubes = [];
    for(let x = 0; x < 3; x++)
        for(let y = 0; y < 3; y++)
            cubes[cubes.length] = { type: 'Cube', x, y, z: 0, walkable: true };
    return { type: WorldMap.type, width: 3, height: 3, depth: 2, cubes,
        players: [{ type: 'Entity', id: 'heros', x: 1, y: 1, z: 1 }],
        entities: [{ type: 'Entity', id: 'pnj', x: 2, y: 2, z: 1 }],
        rooms: [{ type: 'Room', id: 'salle', width: 2, height: 2, depth: 2 }] };
}

function loaded(){
    registerWorld();
    return FactoryWorld.instance.create(documentOf());
}

/** Tous les cubes de la grille, case par case (null pour une case vide). */
function allCubes(map){
    const list = [];
    for(let x = 0; x < map.width; x++)
        for(let y = 0; y < map.height; y++)
            for(let z = 0; z < map.depth; z++) list.push(map.findCube(x, y, z));
    return list;
}

/** Deux listes contiennent les mêmes objets, dans le même ordre. */
function sameItems(a, b){
    return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Ce qui doit rester identique quand un chargement échoue. */
function snapshot(map){
    return { json: JSON.stringify(map.toJSON()), cubes: allCubes(map), players: map.players,
        entities: map.entities, rooms: map.rooms, heros: map.players[0],
        revision: map.revision, entityRevision: map.entityRevision, roomRevision: map.roomRevision };
}

/** Le document fautif lève l'erreur attendue, et la carte reste exactement comme avant. */
function refused(change, message){
    const map = loaded();
    const before = snapshot(map);
    const json = documentOf();
    change(json);
    assert.throws(() => map.fromJSON(json), message);
    const after = snapshot(map);
    for(const key of Object.keys(before)){
        if(Array.isArray(before[key])) assert.ok(sameItems(after[key], before[key]), key + ' a changé');
        else assert.equal(after[key], before[key], key + ' a changé');
    }
}

describe('WorldMap : chargement tout ou rien', () => {
    it('refuse un type inconnu au milieu des cubes, sans vider la grille', () =>
        refused(json => { json.cubes[1].type = 'Inconnu'; }, /^Error: cubes\[1\]: Inconnu not registered/));

    it('refuse un id de joueur en double, sans remplacer le joueur', () =>
        refused(json => { json.players.push({ type: 'Entity', id: 'heros', x: 0, y: 0, z: 1 }); }, /entity id "heros" is empty or already used/));

    it('refuse une entité sans id, sans changer les dimensions', () =>
        refused(json => { json.width = 5; json.height = 5; json.entities = [{ type: 'Entity', x: 1, y: 1, z: 1 }]; }, /entity id "" is empty or already used/));

    it('refuse un id partagé entre un joueur et une entité', () =>
        refused(json => { json.entities[0].id = 'heros'; }, /entity id "heros"/));

    it('refuse un cube hors de la grille au lieu de le perdre', () =>
        refused(json => { json.cubes.push({ type: 'Cube', x: 7, y: 0, z: 0 }); }, /cubes\[9\] is outside the map: 7, 0, 0/));

    it('refuse deux cubes sur la même case', () =>
        refused(json => { json.cubes.push({ type: 'Cube', x: 1, y: 1, z: 0 }); }, /cubes\[9\] is on a cell already used: 1, 1, 0/));

    it('refuse une entité hors de la grille', () =>
        refused(json => { json.entities = [{ type: 'Entity', id: 'loin', x: -5, y: 999, z: 0 }]; }, /entities\[0\] is outside the map: -5, 999, 0/));

    it('refuse un objet du mauvais type dans une liste', () => {
        refused(json => { json.cubes[4] = { type: 'Room', id: 'r' }; }, /cubes\[4\] is not a Cube: Room/);
        refused(json => { json.players = [{ type: 'Cube', x: 0, y: 0, z: 0 }]; }, /players\[0\] is not an Entity: Cube/);
        refused(json => { json.rooms = [{ type: 'Entity', id: 'e' }]; }, /rooms\[0\] is not a Room: Entity/);
    });

    it('refuse un élément vide ou sans type, avec un message qui le nomme', () => {
        refused(json => { json.cubes[3] = null; }, /cubes\[3\] is empty/);
        refused(json => { json.cubes[3] = { x: 0, y: 0, z: 1 }; }, /cubes\[3\] has no type/);
    });

    it('refuse une liste qui n\'en est pas une', () => {
        refused(json => { json.cubes = 'herbe'; }, /cubes must be a list/);
        refused(json => { json.rooms = {}; }, /rooms must be a list/);
    });

    it('refuse une position qui n\'est pas une case entière', () =>
        refused(json => { json.cubes[2].z = 0.5; }, /cubes\[2\] must use whole numbers: 0, 2, 0.5/));

    it('refuse des dimensions qui ne sont pas des entiers d\'au moins 1', () => {
        refused(json => { json.width = 0; }, /WorldMap size must use whole numbers of at least 1: 0, 3, 2/);
        refused(json => { json.depth = 1.5; }, /WorldMap size must use whole numbers of at least 1: 3, 3, 1.5/);
    });

    it('refuse une pièce sans id ou en double', () =>
        refused(json => { json.rooms.push({ type: 'Room', id: 'salle' }); }, /room id "salle" is empty or already used/));

    it('remplace tout d\'un coup quand le document est bon', () => {
        const map = loaded();
        const json = documentOf();
        json.width = 4;
        json.cubes.push({ type: 'Cube', x: 3, y: 0, z: 0 });
        json.players = [{ type: 'Entity', id: 'autre', x: 3, y: 0, z: 1 }];
        const revision = map.entityRevision;
        map.fromJSON(json);
        assert.equal(map.width, 4);
        assert.notEqual(map.findCube(3, 0, 0), null);
        assert.deepEqual(map.players.map(p => p.id), ['autre']);
        assert.equal(map.players[0].worldMap, map);
        assert.ok(map.entityRevision > revision);
    });

    it('garde ce que le document ne donne pas', () => {
        const map = loaded();
        const cubes = allCubes(map), players = map.players, rooms = map.rooms;
        map.fromJSON({ name: 'renommée' });
        assert.equal(map.name, 'renommée');
        assert.ok(sameItems(allCubes(map), cubes));
        assert.ok(sameItems(map.players, players));
        assert.ok(sameItems(map.rooms, rooms));
    });
});
