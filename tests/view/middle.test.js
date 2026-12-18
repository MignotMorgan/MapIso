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

// Pendant un glisser, un vrai navigateur donne les boutons enfoncés : buttons = 4 pour le milieu.

/** Une carte de 1000 × 500 posée en (50, 50) dans sa fenêtre ; son centre est vers (550, 300). */
async function setup(){
    const send = await loadRuntime();
    const view = createView({ worldMap: flatMap(40, 40), caseCount: 20 });
    view.frame();
    view.mapView.following = false;
    const center = { clientX: 550, clientY: 300 };
    const away = { clientX: 5000, clientY: 5000 };   // hors de tout contrôle
    return { ...view, send, center, away };
}

describe('Souris : bouton du milieu (point 22, étape 5)', () => {
    it('fait glisser la carte quand on la saisit', async () => {
        const { mapView, send, center } = await setup();
        const before = camera(mapView);
        send('pointermove', center);
        send('pointerdown', { ...center, button: 1 });
        send('pointermove', { clientX: 590, clientY: 300, buttons: 4 });
        send('pointerup', { clientX: 590, clientY: 300, button: 1 });
        assert.notEqual(camera(mapView), before);
        assert.equal(Core.mouse.middleControl, null);
    });

    it("ne fait rien glisser quand l'appui est hors de tout contrôle, même si la carte a le focus", async () => {
        const { mapView, send, center, away } = await setup();
        // Un pan normal d'abord : la carte a le focus et garde la dernière position de la souris.
        send('pointermove', center);
        send('pointerdown', { ...center, button: 1 });
        send('pointermove', { clientX: 590, clientY: 300, buttons: 4 });
        send('pointerup', { clientX: 590, clientY: 300, button: 1 });
        assert.equal(Core.focus, mapView);
        const before = camera(mapView);
        send('pointermove', away);
        send('pointerdown', { ...away, button: 1 });
        send('pointermove', { clientX: 5010, clientY: 5000, buttons: 4 });
        send('pointerup', { clientX: 5010, clientY: 5000, button: 1 });
        assert.equal(camera(mapView), before);
    });

    it('continue de faire glisser la carte quand la souris sort du canvas pendant le glisser', async () => {
        const { mapView, send, center, away } = await setup();
        send('pointermove', center);
        send('pointerdown', { ...center, button: 1 });
        const before = camera(mapView);
        send('pointermove', { ...away, buttons: 4 });
        assert.notEqual(camera(mapView), before);
        send('pointerup', { ...away, button: 1 });
    });

    it('envoie le relâchement au contrôle saisi, même si le focus a changé entre-temps', async () => {
        const { form, mapView, send, center } = await setup();
        let released = 0;
        mapView.mouse.middleUp = () => { released++; };
        send('pointermove', center);
        send('pointerdown', { ...center, button: 1 });
        Core.focus = form;
        send('pointerup', { ...center, button: 1 });
        assert.equal(released, 1);
    });
});
