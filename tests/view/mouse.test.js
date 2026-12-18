import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flatMap } from '../helpers.js';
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
