import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Point, Location, CasePoint } from '../../point.js';

describe('Point', () => {
    it('vaut (0, 0) par défaut et remplace null par 0', () => {
        const point = new Point();
        assert.equal(point.x, 0);
        assert.equal(point.y, 0);
        const empty = new Point(null, undefined);
        assert.equal(empty.x, 0);
        assert.equal(empty.y, 0);
    });

    it('copy et clone donnent un point indépendant', () => {
        const source = new Point(1, 2);
        const copy = new Point().copy(source);
        assert.ok(copy.equals(source));
        const clone = source.clone();
        clone.x = 9;
        assert.equal(source.x, 1);
        assert.equal(new Point(4, 5).copy(null).x, 4);
    });

    it('equals refuse null', () => {
        assert.equal(new Point(1, 2).equals(null), false);
    });

    it('mesure la distance à vol d\'oiseau', () => {
        assert.equal(new Point(0, 0).distance(new Point(3, 4)), 5);
    });

    it('fait l\'aller-retour JSON, y compris avec des clés absentes', () => {
        assert.deepEqual(new Point(1, 2).toJSON(), { x: 1, y: 2 });
        assert.equal(JSON.stringify(new Point(1, 2)), '{"x":1,"y":2}');
        const partial = new Point().fromJSON({ x: 3 });
        assert.equal(partial.x, 3);
        assert.equal(partial.y, 0);
        assert.equal(new Point(7, 7).fromJSON(null).x, 0);
        assert.ok(new Point().fromJSON(new Point(4, 5)).equals(new Point(4, 5)));
    });
});

describe('Location', () => {
    it('mesure la longueur au sol sans compter l\'altitude', () => {
        assert.equal(new Location(0, 0, 0).ground(new Location(3, 4, 9)), 5);
    });

    it('compare aussi l\'altitude', () => {
        const place = new Location(1, 2, 3);
        assert.equal(place.equals(new Location(1, 2, 4)), false);
        assert.ok(place.equals(place.clone()));
    });

    it('fait l\'aller-retour JSON', () => {
        const json = JSON.parse(JSON.stringify(new Location(1, 2, 3)));
        assert.deepEqual(json, { x: 1, y: 2, z: 3 });
        assert.equal(new Location().fromJSON(json).z, 3);
        assert.equal(new Location().fromJSON({ x: 1 }).z, 0);
    });
});

describe('CasePoint', () => {
    it('garde son propre décalage dans la case', () => {
        const point = new CasePoint(1, 2, new Point(10, 20));
        const clone = point.clone();
        clone.adjustment.x = 99;
        assert.equal(point.adjustment.x, 10);
    });

    it('fait l\'aller-retour JSON avec son décalage', () => {
        const point = new CasePoint(1, 2, new Point(10, 20));
        const json = JSON.parse(JSON.stringify(point));
        assert.ok(new CasePoint().fromJSON(json).equals(point));
    });
});
