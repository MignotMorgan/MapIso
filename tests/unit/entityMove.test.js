import { make } from '../helpers.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Direction, EntityMove } from '../../entityMove.js';
import { Location, Point } from '../../point.js';

const trip = (...cells) => cells.map(([x, y, z = 0]) => new Location(x, y, z));
const walker = () => ({ location: new Location(0, 0, 0), adjustment: new Point(), direction: Direction.NONE });

describe('Direction.between', () => {
    it('donne l\'orientation vers chacune des huit cases voisines', () => {
        const from = [5, 5];
        const expected = [
            [[5, 4], Direction.NORTH], [[6, 5], Direction.EAST],
            [[5, 6], Direction.SOUTH], [[4, 5], Direction.WEST],
            [[4, 4], Direction.NORTH_WEST], [[6, 4], Direction.NORTH_EAST],
            [[6, 6], Direction.SOUTH_EAST], [[4, 6], Direction.SOUTH_WEST]
        ];
        for(const [to, direction] of expected)
            assert.equal(Direction.between(...from, ...to), direction, 'vers ' + to);
    });

    it('ne se tourne vers rien quand on ne bouge pas', () => {
        assert.equal(Direction.between(5, 5, 5, 5), Direction.NONE);
    });
});

describe('EntityMove', () => {
    it('ne marche pas sans trajet d\'au moins deux cases', () => {
        const move = make(EntityMove);
        assert.equal(move.walking(), false);
        assert.equal(move.start(trip([0, 0])), false);
        assert.equal(move.start(trip([0, 0], [1, 0])), true);
    });

    it('ne touche pas au carnet quand il refuse un trajet', () => {
        const move = make(EntityMove);
        move.start(trip([0, 0], [1, 0], [2, 0]));
        move.step = 120;
        assert.equal(move.start(trip([5, 5])), false);
        move.speed = 0;
        assert.equal(move.start(trip([0, 0], [3, 0])), false);
        assert.equal(move.path.length, 3);
        assert.equal(move.step, 120);
    });

    it('met √2 fois plus de temps à franchir une diagonale', () => {
        const move = make(EntityMove, { speed: 100 });
        move.start(trip([0, 0], [1, 0], [2, 1]));
        assert.equal(move.duration(0), 100);
        assert.ok(Math.abs(move.duration(1) - 100 * Math.SQRT2) < 1e-9);
        assert.equal(move.duration(2), 0);
        assert.equal(move.duration(-1), 0);
    });

    it('place l\'entité sur la case visée et finit par la destination', () => {
        const move = make(EntityMove, { speed: 100 });
        const entity = walker();
        move.start(trip([0, 0], [1, 0], [2, 0]));

        assert.equal(move.progress(50, entity), true);
        assert.equal(entity.location.x, 1);
        assert.equal(entity.direction, Direction.EAST);
        assert.equal(move.stride().ratio, 0.5);

        assert.equal(move.progress(10, entity), false);

        assert.equal(move.progress(90, entity), true);
        assert.equal(entity.location.x, 2);

        assert.equal(move.progress(100, entity), true);
        assert.equal(move.walking(), false);
        assert.equal(move.path.length, 0);
    });

    it('franchit plusieurs cases quand l\'image a pris du retard', () => {
        const move = make(EntityMove, { speed: 100 });
        const entity = walker();
        move.start(trip([0, 0], [1, 0], [2, 0], [3, 0]));
        assert.equal(move.progress(250, entity), true);
        assert.equal(entity.location.x, 3);
        assert.equal(move.index, 2);
    });

    it('clear range le carnet', () => {
        const move = make(EntityMove);
        move.start(trip([0, 0], [1, 0]));
        move.clear();
        assert.equal(move.path.length, 0);
        assert.equal(move.walking(), false);
        assert.equal(move.stride(), null);
    });

    it('fait l\'aller-retour JSON avec son trajet', () => {
        const move = make(EntityMove, { speed: 250 });
        move.start(trip([0, 0], [1, 0], [2, 1, 1]));
        move.progress(300, walker());
        const json = JSON.parse(JSON.stringify(move));
        assert.equal(json.type, 'EntityMove');
        assert.deepEqual(JSON.parse(JSON.stringify(make(EntityMove, json))), json);
    });
});
