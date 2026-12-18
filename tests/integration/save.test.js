import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Cube } from '../../cube.js';
import { Entity } from '../../entity.js';
import { FactoryWorld } from '../../factoryWorld.js';
import { Room } from '../../room.js';
import { WorldMap } from '../../worldMap.js';
import { addWalker, flatMap, make } from '../helpers.js';

function populated(){
    const map = flatMap(4, 4);
    map.name = "essai";
    map.addCube(make(Cube, { x: 1, y: 1, z: 1, floors: ["pierre"], walkable: true, floorOpen: false }));
    map.addRoom(make(Room, { id: 'salle', width: 2, height: 2, depth: 2 }));
    map.addEntity(make(Entity, { id: 'arbre', x: 2, y: 0, height: 3, canTarget: true, sprite: "arbre" }));
    addWalker(map, 'heros', 3, 3);
    map.goTo('heros', 0, 0, 0);
    return map;
}

describe('Sauvegarde', () => {
    it('une carte passée par JSON redonne exactement le même document', () => {
        const json = JSON.parse(JSON.stringify(populated()));
        const copy = FactoryWorld.instance.create(json);
        assert.deepEqual(JSON.parse(JSON.stringify(copy)), json);
    });

    it('recrée de vrais objets, rattachés à la nouvelle carte', () => {
        const map = populated();
        const copy = FactoryWorld.instance.create(JSON.parse(JSON.stringify(map)));
        const hero = copy.findEntity('heros');
        assert.ok(copy instanceof WorldMap);
        assert.equal(copy.name, "essai");
        assert.ok(copy.findCube(1, 1, 1) instanceof Cube);
        assert.ok(copy.findRoom('salle') instanceof Room);
        assert.ok(hero instanceof Entity);
        assert.equal(hero.worldMap, copy);
        assert.notEqual(hero, map.findEntity('heros'));
    });

    it('conserve une marche en cours', () => {
        const map = populated();
        const copy = FactoryWorld.instance.create(JSON.parse(JSON.stringify(map)));
        const before = map.findEntity('heros');
        const after = copy.findEntity('heros');
        assert.equal(after.walking(), true);
        assert.equal(after.spriteAnimated, true);
        assert.deepEqual(after.entityMove.path.map(String), before.entityMove.path.map(String));
    });

    it('n\'écrit pas la carte dans l\'entité', () => {
        const json = JSON.parse(JSON.stringify(populated()));
        assert.equal('worldMap' in json.players[0], false);
    });
});
