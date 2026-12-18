import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Core } from 'Control/core.js';
import { flatMap } from '../helpers.js';
import { createView, loadRuntime } from './harness.js';

/** Où regarde la carte : le coin haut-gauche et le décalage du pan. */
function camera(mapView){
    const a = mapView.panState.adjustment;
    return [mapView.location.x, mapView.location.y, Math.round(a.x), Math.round(a.y)].join(' ');
}

/** Fait défiler la page de (x, y) le temps de fn, puis la remet en haut. */
function scrolled(x, y, fn){
    const root = document.documentElement;
    root.scrollLeft = x;
    root.scrollTop = y;
    try { fn(); }
    finally { root.scrollLeft = 0; root.scrollTop = 0; }
}

async function setup(){
    const send = await loadRuntime();
    const view = createView({ worldMap: flatMap(40, 40), caseCount: 20 });
    view.frame();
    view.mapView.following = false;
    return { ...view, send };
}

describe('Souris : défilement de la page (point 22, étape 3)', () => {
    it('la position de la souris suit le défilement, sans mouvement', async () => {
        const { send } = await setup();
        send('pointermove', { clientX: 550, clientY: 300 });
        scrolled(30, 100, () => {
            send('scroll');
            assert.deepEqual([Core.mouse.x, Core.mouse.y], [580, 400]);
        });
    });

    it('le survol suit : la carte arrive sous la souris immobile', async () => {
        const { send, form, mapView } = await setup();
        send('pointermove', { clientX: 550, clientY: 20 });
        assert.equal(Core.mousehover.control, form);
        scrolled(0, 200, () => {
            send('scroll');
            assert.equal(Core.mousehover.control, mapView);
        });
    });

    it('un pan au bouton du milieu suit le défilement', async () => {
        const { send, mapView } = await setup();
        send('pointermove', { clientX: 550, clientY: 300 });
        send('pointerdown', { clientX: 550, clientY: 300, button: 1, buttons: 4 });
        const before = camera(mapView);
        scrolled(0, 120, () => {
            send('scroll');
            assert.notEqual(camera(mapView), before);
        });
        send('pointerup', { button: 1 });
    });
});
