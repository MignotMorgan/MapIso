import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { make, registerWorld, flatMap } from '../helpers.js';
import { Check } from '../../check.js';
import { Cube } from '../../cube.js';
import { Entity } from '../../entity.js';
import { EntityMove } from '../../entityMove.js';
import { Room } from '../../room.js';
import { AnimColor } from '../../Animations/animColor.js';
import { AnimImage } from '../../Animations/animImage.js';
import { AnimList } from '../../Animations/animList.js';
import { AnimTemplate } from '../../Animations/animTemplate.js';
import { AnimListDirection } from '../../Animations/animListDirection.js';
import { AnimCatalog } from '../../Animations/animCatalog.js';

/** Le JSON fautif lève l'erreur attendue, et l'objet reste exactement comme avant. */
function refused(object, json, message){
    const before = JSON.stringify(object.toJSON());
    assert.throws(() => object.fromJSON(json), message);
    assert.equal(JSON.stringify(object.toJSON()), before, 'l\'objet a changé');
}

describe('Check', () => {
    it('laisse passer une valeur absente', () => {
        for(const value of [null, undefined]){
            Check.boolean(value);
            Check.number(value, { integer: true, min: 1 });
            Check.text(value);
            Check.texts(value);
            Check.oneOf(value, [1, 2]);
        }
    });

    it('refuse un texte à la place d\'un booléen ou d\'un nombre', () => {
        assert.throws(() => Check.boolean('false', { label: 'a' }), /^Error: a must be true or false: "false"$/);
        assert.throws(() => Check.number('5', { label: 'a' }), /^Error: a must be a finite number: "5"$/);
    });

    it('décrit la règle des nombres dans le message', () => {
        assert.throws(() => Check.number(0, { integer: true, min: 1, label: 'a' }), /must be a whole number of at least 1: 0$/);
        assert.throws(() => Check.number(9, { max: 5, label: 'a' }), /must be a finite number of at most 5: 9$/);
        assert.throws(() => Check.number(1.5, { integer: true, min: 0, max: 3, label: 'a' }), /must be a whole number from 0 to 3: 1.5$/);
        Check.number(3, { integer: true, min: 0, max: 3 });
    });

    it('refuse un texte seul à la place d\'une liste de textes', () => {
        assert.throws(() => Check.texts('herbe', { label: 'a' }), /^Error: a must be a list of texts: "herbe"$/);
        assert.throws(() => Check.texts(['herbe', 2], { label: 'a' }), /^Error: a\[1\] must be a text: 2$/);
        Check.texts(['herbe', '']);
    });

    it('refuse une valeur hors de la liste permise', () => {
        assert.throws(() => Check.oneOf(42, [1, 2], { label: 'a' }), /^Error: a must be one of 1, 2: 42$/);
    });
});

describe('Cube.fromJSON', () => {
    it('refuse walkable "false", qui rendait le cube marchable', () => {
        refused(make(Cube, { walkable: false }), { walkable: 'false' }, /cube walkable must be true or false: "false"/);
    });

    it('refuse floors "herbe", qui devenait cinq textures d\'une lettre', () => {
        refused(make(Cube, { floors: ['sable'] }), { floors: 'herbe' }, /cube floors must be a list of texts: "herbe"/);
    });

    it('refuse une position non entière et une vitesse négative', () => {
        refused(make(Cube), { x: 1.5 }, /cube must use whole numbers: 1.5/);
        refused(make(Cube), { speed: -1 }, /cube speed must be a finite number of at least 0: -1/);
        refused(make(Cube), { volumes: [3] }, /cube volumes\[0\] must be a text: 3/);
    });

    it('n\'écrit rien si une valeur fautive suit des valeurs justes', () => {
        refused(make(Cube, { x: 1 }), { x: 2, floors: ['herbe'], northOpen: 1 }, /cube northOpen/);
    });
});

describe("Coûts de terrain et de pas", () => {
    it("refuse un terrain plus rapide qu'une route", () => {
        refused(make(Cube), { walkCost: 0.5 }, /cube walkCost must be a finite number of at least 1: 0.5/);
        assert.equal(make(Cube, JSON.parse(JSON.stringify(make(Cube, { walkCost: 2 }).toJSON()))).walkCost, 2);
    });

    it("refuse des coûts de pas qui ne sont pas une liste de nombres d'au moins 1", () => {
        refused(make(EntityMove), { costs: 'a' }, /entityMove costs must be a list: "a"/);
        refused(make(EntityMove), { costs: [1, 0] }, /entityMove costs\[1\] must be a finite number of at least 1: 0/);
        const move = make(EntityMove, { costs: [1.5, 2] });
        assert.deepEqual(make(EntityMove, JSON.parse(JSON.stringify(move.toJSON()))).costs, [1.5, 2]);
    });
});

describe('Entity.fromJSON', () => {
    it('refuse une largeur de -3, qui rendait l\'entité vide', () => {
        refused(make(Entity, { id: 'a' }), { width: -3 }, /entity "a" width must be a whole number of at least 1: -3/);
    });

    it('refuse canMove "false" sans créer de trajet', () => {
        const entity = make(Entity, { id: 'a' });
        refused(entity, { canMove: 'false' }, /entity "a" canMove must be true or false/);
        assert.equal(entity.entityMove, null);
    });

    it('refuse un id qui n\'est pas un texte et une direction inconnue', () => {
        refused(make(Entity, { id: 'a' }), { id: 5 }, /entity "5" id must be a text: 5/);
        refused(make(Entity, { id: 'a' }), { direction: 42 }, /entity "a" direction must be one of .*: 42/);
    });

    it('vérifie le trajet avant d\'écrire quoi que ce soit', () => {
        const entity = make(Entity, { id: 'a', canMove: true });
        refused(entity, { id: 'b', entityMove: { speed: -500 } }, /entity "b" entityMove speed must be a finite number of at least 0: -500/);
        assert.equal(entity.id, 'a');
    });

    it("refuse un camp qui n'est pas un texte, et relit un camp juste", () => {
        refused(make(Entity, { id: 'a' }), { faction: 3 }, /entity "a" faction must be a text: 3/);
        const entity = make(Entity, { id: 'a', faction: 'village' });
        assert.equal(make(Entity, JSON.parse(JSON.stringify(entity.toJSON()))).faction, 'village');
    });

    it('refuse un décalage hors de la case', () => {
        refused(make(Entity, { id: 'a' }), { adjustment: { x: 150, y: 0 } }, /entity "a" adjustment must stay inside the cell/);
    });
});

describe('EntityMove.fromJSON', () => {
    it('refuse une vitesse négative et un index non entier', () => {
        refused(make(EntityMove), { speed: -500 }, /entityMove speed must be a finite number of at least 0: -500/);
        refused(make(EntityMove), { index: 1.5 }, /entityMove index must be a whole number of at least 0: 1.5/);
    });

    it('refuse un trajet qui n\'est pas une liste de cases entières', () => {
        refused(make(EntityMove), { path: 'a' }, /entityMove path must be a list: "a"/);
        refused(make(EntityMove), { path: [{ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0, z: 0 }] }, /entityMove path\[1\] must use whole numbers/);
    });
});

describe('Room.fromJSON', () => {
    it('refuse une largeur de -1 et un id qui n\'est pas un texte', () => {
        refused(make(Room, { id: 'salle' }), { width: -1 }, /room "salle" width must be a whole number of at least 1: -1/);
        refused(make(Room, { id: 'salle' }), { id: 5 }, /room "5" id must be a text: 5/);
    });
});

describe('Valeurs justes', () => {
    it('accepte un JSON vide et relit sa propre sauvegarde', () => {
        registerWorld();
        for(const Class of [Cube, Entity, EntityMove, Room]){
            make(Class, {});
            const object = make(Class);
            const json = JSON.parse(JSON.stringify(object.toJSON()));
            assert.equal(JSON.stringify(make(Class, json).toJSON()), JSON.stringify(json), Class.type);
        }
    });

    it('refuse le chargement d\'une carte dont un cube est fautif, sans la changer', () => {
        const map = flatMap(3, 3);
        const before = JSON.stringify(map.toJSON());
        const json = JSON.parse(before);
        json.cubes[4].walkable = 'false';
        assert.throws(() => map.fromJSON(json), /^Error: cubes\[4\]: cube walkable must be true or false: "false"$/);
        assert.equal(JSON.stringify(map.toJSON()), before);
    });
});

describe('Animations.fromJSON', () => {
    it('refuse un nom, une adresse ou une couleur qui ne sont pas des textes', () => {
        refused(make(AnimColor, { name: 'eau' }), { name: 5 }, /^Error: AnimColor "5" name must be a text: 5$/);
        refused(make(AnimImage, { name: 'herbe' }), { url: 3 }, /^Error: AnimImage "herbe" url must be a text: 3$/);
        refused(make(AnimColor, { name: 'eau', color: '#2e7dd7' }), { color: 255 }, /^Error: AnimColor "eau" color must be a text: 255$/);
    });

    it('refuse names "arcane", qui devenait six couches d\'une lettre', () => {
        refused(make(AnimList, { name: 'a' }), { names: 'arcane' }, /^Error: AnimList "a" names must be a list of texts: "arcane"$/);
    });

    it('refuse une planche de taille nulle, négative ou non entière', () => {
        refused(make(AnimTemplate, { name: 't' }), { column: 0 }, /AnimTemplate "t" column must be a whole number of at least 1: 0/);
        refused(make(AnimTemplate, { name: 't' }), { row: -2 }, /AnimTemplate "t" row must be a whole number of at least 1: -2/);
        refused(make(AnimListDirection, { name: 'l' }), { column: 2.5 }, /AnimListDirection "l" column must be a whole number of at least 1: 2.5/);
    });

    it('refuse une ligne de direction négative', () => {
        refused(make(AnimListDirection, { name: 'l' }), { south: -1 }, /AnimListDirection "l" south must be a whole number of at least 0: -1/);
    });

    it('vérifie la classe fille avant d\'écrire les champs de la classe mère', () => {
        const template = make(AnimTemplate, { name: 't', column: 8, row: 8 });
        refused(template, { name: 'autre', column: 0 }, /AnimTemplate "autre" column/);
        assert.equal(template.name, 't');
        const list = make(AnimListDirection, { name: 'l', names: ['a'] });
        refused(list, { name: 'autre', names: ['b'], east: 'x' }, /AnimListDirection "autre" east/);
        assert.deepEqual(list.names, ['a']);
    });

    it('relit sa propre sauvegarde', () => {
        for(const Class of [AnimColor, AnimImage, AnimList, AnimTemplate, AnimListDirection]){
            const json = JSON.parse(JSON.stringify(make(Class, { name: 'n' }).toJSON()));
            assert.equal(JSON.stringify(make(Class, json).toJSON()), JSON.stringify(json), Class.type);
        }
    });

    it('n\'ajoute rien au catalogue si une description est fautive', () => {
        registerWorld();
        AnimCatalog.clear();
        assert.throws(() => AnimCatalog.fromJSON([
            { type: 'AnimColor', name: 'eau', color: '#2e7dd7' },
            { type: 'AnimTemplate', name: 'arcane', column: 0 }
        ]), /^Error: animations\[1\]: AnimTemplate "arcane" column must be a whole number of at least 1: 0$/);
        assert.deepEqual(AnimCatalog.names, []);
        assert.throws(() => AnimCatalog.fromJSON('eau'), /^Error: animations must be a list: "eau"$/);
        AnimCatalog.fromJSON([{ type: 'AnimColor', name: 'eau', color: '#2e7dd7' }]);
        assert.deepEqual(AnimCatalog.names, ['eau']);
        AnimCatalog.clear();
    });
});
