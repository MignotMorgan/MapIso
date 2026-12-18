import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Entity } from '../../entity.js';
import { Location } from '../../point.js';
import { registerWorld, make } from '../helpers.js';

// Entity crée son carnet de route par la fabrique : les types du moteur doivent être enregistrés.
registerWorld();

const trip = (...cells) => cells.map(([x, y, z = 0]) => new Location(x, y, z));

describe('Entity : volume', () => {
    it('contient les points de son volume', () => {
        const arbre = make(Entity, { x: 5, y: 5, z: 0, width: 1, height: 2 });
        assert.equal(arbre.contains(5, 5, 0), true);
        assert.equal(arbre.contains(5, 5, 1), true);
        assert.equal(arbre.contains(5, 5, 2), false);
        assert.equal(arbre.contains(4, 5, 0), false);
        assert.equal(arbre.contains(6, 5, 0), false);
    });

    it('s\'étend vers x et y décroissants quand elle est plus large', () => {
        const large = make(Entity, { x: 5, y: 5, z: 0, width: 2, height: 1 });
        assert.equal(large.contains(4, 4, 0), true);
        assert.equal(large.contains(3, 5, 0), false);
    });
});

describe('Entity : canMove', () => {
    it('crée un carnet de route seulement si elle peut bouger', () => {
        assert.notEqual(make(Entity, { canMove: true }).entityMove, null);
        assert.equal(make(Entity, {}).entityMove, null);
    });

    it('garde son trajet quand canMove est réaffecté à true', () => {
        const entity = make(Entity, { canMove: true });
        entity.walk(trip([0, 0], [1, 0], [2, 0]));
        const move = entity.entityMove;
        entity.canMove = true;
        assert.equal(entity.entityMove, move);
        assert.equal(entity.entityMove.path.length, 3);
        assert.equal(entity.walking(), true);
    });

    it('détruit le carnet et coupe l\'animation quand canMove passe à false', () => {
        const entity = make(Entity, { canMove: true });
        entity.walk(trip([0, 0], [1, 0]));
        entity.canMove = false;
        assert.equal(entity.entityMove, null);
        assert.equal(entity.spriteAnimated, false);
        entity.canMove = true;
        assert.equal(entity.entityMove.path.length, 0);
    });
});

describe('Entity : marche', () => {
    it('refuse de marcher sans carnet de route', () => {
        assert.equal(make(Entity, {}).walk(trip([0, 0], [1, 0])), false);
    });

    it('lance puis arrête une marche', () => {
        const entity = make(Entity, { canMove: true });
        assert.equal(entity.walk(trip([0, 0], [1, 0])), true);
        assert.equal(entity.walking(), true);
        assert.equal(entity.spriteAnimated, true);
        entity.stop();
        assert.equal(entity.walking(), false);
        assert.equal(entity.spriteAnimated, false);
    });

    it('arrive à destination après tick et coupe l\'animation', () => {
        const entity = make(Entity, { canMove: true });
        entity.entityMove.speed = 100;
        entity.walk(trip([0, 0], [1, 0]));
        assert.equal(entity.tick(100), true);
        assert.equal(entity.x, 1);
        assert.equal(entity.walking(), false);
        assert.equal(entity.spriteAnimated, false);
    });

    it('ne fait rien au tick sans carnet de route', () => {
        assert.equal(make(Entity, {}).tick(100), false);
    });
});

describe('Entity : chargement', () => {
    it('ne touche pas aux champs que le JSON ne mentionne pas', () => {
        const entity = make(Entity, { id: 'a', width: 2 });
        entity.fromJSON({ height: 3 });
        assert.equal(entity.id, 'a');
        assert.equal(entity.width, 2);
        assert.equal(entity.height, 3);
    });
});
