import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flatMap } from '../helpers.js';
import { Core } from 'Control/core.js';
import { createView } from './harness.js';

describe('Vue : molette (point 22)', () => {
    it('zoome d\'un cran et dit au navigateur de ne pas faire défiler la page', () => {
        const { mapView } = createView({ worldMap: flatMap(4, 4), caseCount: 20 });
        assert.equal(mapView.mouse.wheel(0, -100), true);
        assert.equal(mapView.caseCount, 19);
        assert.equal(mapView.mouse.wheel(0, 100), true);
        assert.equal(mapView.mouse.wheel(0, 3), true);
        assert.equal(mapView.caseCount, 21);
    });

    it("ne zoome pas sur un glissement horizontal, et laisse la page défiler", () => {
        const { mapView } = createView({ worldMap: flatMap(4, 4), caseCount: 20 });
        assert.equal(mapView.mouse.wheel(80, 0), false);
        assert.equal(mapView.mouse.wheel(-80, 0), false);
        assert.equal(mapView.caseCount, 20);
    });

    it('reste dans les bornes du zoom', () => {
        const { mapView } = createView({ worldMap: flatMap(4, 4), caseCount: 45 });
        assert.equal(mapView.mouse.wheel(0, 100), true);
        assert.equal(mapView.caseCount, 45);
        mapView.caseCount = 6;
        mapView.mouse.wheel(0, -100);
        assert.equal(mapView.caseCount, 6);
    });
});

describe('Vue : la case survolée', () => {
    it("n'est marquée que quand la souris est sur la carte", () => {
        const { mapView, ctx, frame } = createView({ worldMap: flatMap(4, 4) });
        mapView.drawing.showHover = true;
        const red = () => ctx.fills.filter(fill => fill.color === '#ff0000').length;
        const before = Core.mousehover.control;
        try {
            Core.mousehover.control = null;
            frame();
            assert.equal(red(), 0, 'souris ailleurs : rien de marqué, pas même la case (0, 0)');
            Core.mousehover.control = mapView;
            frame();
            assert.ok(red() > 0, 'souris sur la carte : la case est marquée');
        } finally {
            Core.mousehover.control = before;
        }
    });
});
