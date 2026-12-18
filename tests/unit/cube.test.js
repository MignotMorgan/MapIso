import { make } from '../helpers.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Cube } from '../../cube.js';

describe('Cube', () => {
    it('a des valeurs par défaut quand on ne lui dit rien', () => {
        const cube = make(Cube);
        assert.equal(cube.walkable, true);
        assert.equal(cube.floorOpen, true);
        assert.equal(cube.northOpen, true);
        assert.equal(cube.westOpen, true);
        assert.deepEqual(cube.floors, []);
        assert.equal(cube.speed, 0);
    });

    it('ignore les clés absentes ou null au chargement', () => {
        const cube = make(Cube, { x: 2, walkable: null, speed: undefined });
        assert.equal(cube.x, 2);
        assert.equal(cube.walkable, true);
        assert.equal(cube.speed, 0);
        cube.fromJSON({ y: 5 });
        assert.equal(cube.x, 2);
        assert.equal(cube.y, 5);
    });

    it('garde false et 0, qui ne sont pas des valeurs absentes', () => {
        const cube = make(Cube, { walkable: false, floorOpen: false, x: 0 });
        assert.equal(cube.walkable, false);
        assert.equal(cube.floorOpen, false);
        assert.equal(cube.x, 0);
    });

    it('fait l\'aller-retour JSON', () => {
        const cube = make(Cube, { x: 1, y: 2, z: 3, speed: 400, floors: ["eau"], north: ["mur"], walkable: false, northOpen: false });
        const json = JSON.parse(JSON.stringify(cube));
        assert.equal(json.type, 'Cube');
        assert.deepEqual(JSON.parse(JSON.stringify(make(Cube, json))), json);
    });
});
