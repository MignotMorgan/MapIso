import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Register } from '../../register.js';

class Arbre { static type = "Arbre"; }

describe('Register', () => {
    it('rend la classe enregistrée sous son type', () => {
        const register = new Register();
        register.set(Arbre);
        assert.equal(register.get("Arbre"), Arbre);
    });

    it('refuse un type enregistré deux fois', () => {
        const register = new Register();
        register.set(Arbre);
        assert.throws(() => register.set(Arbre), /Arbre already registered/);
    });

    it('refuse ce qui n\'est pas une classe avec un type', () => {
        const register = new Register();
        assert.throws(() => register.set(null), /null or undefined/);
        assert.throws(() => register.set(class SansType {}), /null or undefined/);
        assert.throws(() => register.set({ type: "Objet" }), /not a class/);
    });

    it('explique quoi faire quand un type est inconnu', () => {
        const register = new Register();
        assert.throws(() => register.get("Inconnu"), /Inconnu not registered.*register\(YourClass\)/);
    });
});
