import { make } from '../helpers.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../room.js';

const room = () => make(Room, { id: 'salle', x: 2, y: 3, z: 0, width: 4, height: 3, depth: 2 });

describe('Room', () => {
    it('contient ses cubes, bord min inclus et bord max exclu', () => {
        const salle = room();
        assert.equal(salle.contains(2, 3, 0), true);
        assert.equal(salle.contains(5, 5, 1), true);
        assert.equal(salle.contains(6, 3, 0), false);
        assert.equal(salle.contains(2, 6, 0), false);
        assert.equal(salle.contains(2, 3, 2), false);
        assert.equal(salle.contains(1, 3, 0), false);
    });

    it('masque tout ce qui est strictement au-dessus du sol', () => {
        const salle = room();
        assert.equal(salle.hides(3, 4, 1), true);
        assert.equal(salle.hides(3, 4, 0), false);
        assert.equal(salle.hides(3, 4, 50), true);
    });

    it('inset recule le bord min pour garder les murs visibles', () => {
        const salle = room();
        assert.equal(salle.hides(2, 4, 1, 0), true);
        assert.equal(salle.hides(2, 4, 1, 1), false);
        assert.equal(salle.hides(3, 4, 1, 1), true);
    });

    it('n\'a qu\'un cube de côté tant qu\'on ne dit rien d\'autre', () => {
        const seule = make(Room, { id: 'a' });
        assert.equal(seule.contains(0, 0, 0), true);
        assert.equal(seule.contains(1, 0, 0), false);
    });

    it('fait l\'aller-retour JSON', () => {
        const salle = room();
        const json = JSON.parse(JSON.stringify(salle));
        assert.equal(json.type, 'Room');
        assert.deepEqual(JSON.parse(JSON.stringify(make(Room, json))), json);
    });
});
