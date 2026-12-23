import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Core } from 'Control/core.js';
import { Arranger } from 'Control/Editor/arranger.js';
import { flatMap } from '../helpers.js';
import { createView, loadRuntime } from './harness.js';

/** Où est la carte dans sa fenêtre, et où regarde-t-elle. */
function place(mapView){
    const a = mapView.panState.adjustment;
    return [mapView.absolute.x, mapView.absolute.y, mapView.location.x, mapView.location.y, Math.round(a.x), Math.round(a.y)].join(' ');
}

/** Une carte de 1000 × 500 en (50, 50), qui se déplace au bouton droit ; son centre est vers (550, 300). */
async function setup(){
    const send = await loadRuntime();
    const view = createView({ worldMap: flatMap(40, 40), caseCount: 20 });
    view.frame();
    view.mapView.following = false;
    view.mapView.canMove = true;
    new Arranger();
    return { ...view, send, center: { clientX: 550, clientY: 300 } };
}

describe('Souris : relâchement perdu (point 22, étape 6)', () => {
    it('un appui droit maintenu déplace toujours la carte', async () => {
        const { mapView, send, center } = await setup();
        const before = place(mapView);
        send('pointermove', center);
        send('pointerdown', { ...center, button: 2, buttons: 2 });
        send('pointermove', { clientX: 650, clientY: 350, buttons: 2 });
        assert.notEqual(place(mapView), before);
        send('pointerup', { clientX: 650, clientY: 350, button: 2 });
    });

    it('la page perd le focus pendant un appui droit : la carte ne suit plus la souris', async () => {
        const { mapView, send, center } = await setup();
        send('pointermove', center);
        send('pointerdown', { ...center, button: 2, buttons: 2 });
        send('blur');
        const before = place(mapView);
        send('pointermove', { clientX: 650, clientY: 350, buttons: 0 });
        assert.equal(place(mapView), before);
        assert.equal(Core.mouse.right, false);
        assert.equal(Core.transformation.control, null);
    });

    it('un mouvement sans bouton rattrape un relâchement droit perdu, sans perte de focus', async () => {
        const { mapView, send, center } = await setup();
        send('pointermove', center);
        send('pointerdown', { ...center, button: 2, buttons: 2 });
        const before = place(mapView);
        send('pointermove', { clientX: 650, clientY: 350, buttons: 0 });
        assert.equal(place(mapView), before);
        assert.equal(Core.mouse.right, false);
    });

    it('la page perd le focus pendant un appui du milieu : le pan s\'arrête', async () => {
        const { mapView, send, center } = await setup();
        send('pointermove', center);
        send('pointerdown', { ...center, button: 1, buttons: 4 });
        send('blur');
        const before = place(mapView);
        send('pointermove', { clientX: 650, clientY: 300, buttons: 0 });
        assert.equal(place(mapView), before);
        assert.equal(Core.mouse.middle, false);
        assert.equal(Core.mouse.middleControl, null);
    });

    it('un glisser-déposer au bouton gauche est abandonné quand le relâchement se perd', async () => {
        const { mapView, send, center } = await setup();
        mapView.canDrag = true;
        send('pointermove', center);
        send('pointerdown', { ...center, button: 0, buttons: 1 });
        assert.equal(Core.dragdrop.control, mapView);
        send('blur');
        assert.equal(Core.mouse.left, false);
        assert.equal(Core.dragdrop.control, null);
    });
});
