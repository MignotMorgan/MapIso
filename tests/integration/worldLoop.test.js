import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WorldLoop } from '../../worldLoop.js';
import { addWalker, flatMap } from '../helpers.js';

/** La scène du point 19 : a et b vont vers la même case, b un peu plus rapide. */
function scene(){
    const map = flatMap(9, 1);
    const a = addWalker(map, 'a', 0, 0), b = addWalker(map, 'b', 8, 0);
    b.entityMove.speed = 480;
    map.goTo('a', 4, 0, 0);
    map.goTo('b', 4, 0, 0);
    return { map, a, b };
}

/**
 * Fait tourner une WorldLoop avec une fausse horloge : chaque valeur de slices
 * est le temps réel écoulé avant un réveil de la boucle.
 */
function runLoop(map, slices){
    const realNow = performance.now, realSet = globalThis.setInterval, realClear = globalThis.clearInterval;
    let now = 1000, wake = null;
    Object.defineProperty(performance, 'now', { value: () => now, configurable: true, writable: true });
    globalThis.setInterval = (callback) => { wake = callback; return 1; };
    globalThis.clearInterval = () => {};
    try {
        const loop = new WorldLoop(map);
        loop.start();
        for(const slice of slices){ now += slice; wake(); }
        loop.stop();
    } finally {
        Object.defineProperty(performance, 'now', { value: realNow, configurable: true, writable: true });
        globalThis.setInterval = realSet;
        globalThis.clearInterval = realClear;
    }
}

describe('WorldMap : pas fixes (point 19)', () => {
    it('avance le temps du monde de stepLength à chaque pas', () => {
        const map = flatMap(2, 2);
        assert.equal(map.time, 0);
        assert.equal(map.elapsed, 0);
        map.step();
        map.step();
        assert.equal(map.elapsed, 16);
        assert.equal(map.time, 32);
        map.stepLength = 50;
        map.step();
        assert.equal(map.time, 82);
    });

    it('donne le même monde quel que soit le découpage du temps réel', () => {
        const results = [];
        for(const slices of [[16], [50], [100], [16, 33, 17, 250], [7, 400, 3, 90]]){
            const { map, a, b } = scene();
            const list = [];
            for(let t = 0; t < 4000; t += slices[list.length % slices.length]) list[list.length] = slices[list.length % slices.length];
            runLoop(map, list);
            results[results.length] = [a.x, b.x, map.time];
        }
        // Le temps réel total diffère un peu d'une liste à l'autre : on compare donc les positions.
        for(const result of results) assert.deepEqual(result.slice(0, 2), results[0].slice(0, 2), JSON.stringify(results));
    });

    it("rattrape le retard d'un onglet caché, sans dépasser une seconde d'un coup", () => {
        const hidden = flatMap(2, 2);
        runLoop(hidden, [1000, 1000, 1000]);
        assert.equal(hidden.time, Math.floor(3000 / 16) * 16);
        const asleep = flatMap(2, 2);
        runLoop(asleep, [60000]);
        assert.equal(asleep.time, Math.floor(1000 / 16) * 16);
    });
});

describe('WorldMap : signal après chaque pas (point 19)', () => {
    it('prévient chaque auditeur avec les entités qui ont changé de case', () => {
        const { map, a } = scene();
        const calls = [];
        const listener = (moved, world) => calls.push({ moved: moved.map(e => e.id), world });
        map.addListener(listener);
        map.addListener(listener);
        for(let i = 0; i < 40; i++) map.step();
        assert.equal(calls.length, 40);
        assert.equal(calls[0].world, map);
        assert.ok(calls.some(call => call.moved.includes(a.id)));
        assert.equal(map.removeListener(listener), true);
        assert.equal(map.removeListener(listener), false);
        map.step();
        assert.equal(calls.length, 40);
    });
});
