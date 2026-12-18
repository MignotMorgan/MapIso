import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Entity } from '../../entity.js';
import { FactoryWorld } from '../../factoryWorld.js';
import { Room } from '../../room.js';
import { registerWorld, make } from '../helpers.js';

registerWorld();

describe('FactoryWorld', () => {
    it('est unique', () => {
        assert.equal(FactoryWorld.instance, FactoryWorld.instance);
    });

    it('construit la classe du type demandé', () => {
        const room = FactoryWorld.instance.create({ type: Room.type, id: 'r' });
        assert.ok(room instanceof Room);
        assert.equal(room.id, 'r');
    });

    it('ne construit rien sans type', () => {
        assert.equal(FactoryWorld.instance.create(null), null);
        assert.equal(FactoryWorld.instance.create({}), null);
    });

    it('refuse un type inconnu', () => {
        assert.throws(() => FactoryWorld.instance.create({ type: 'Inconnu' }), /Inconnu not registered/);
    });

    it('recharge une sous-classe enregistrée', () => {
        class Player extends Entity { static type = "Player"; }
        FactoryWorld.instance.register(Player);
        const json = JSON.parse(JSON.stringify(make(Player, { id: 'p' })));
        assert.equal(json.type, 'Player');
        assert.ok(FactoryWorld.instance.create(json) instanceof Player);
    });

    it('refuse un type enregistré deux fois', () => {
        assert.throws(() => FactoryWorld.instance.register(Entity), /Entity already registered/);
    });
});
