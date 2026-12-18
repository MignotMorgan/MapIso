import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flatMap } from '../helpers.js';
import { createView } from './harness.js';

/**
 * Le peintre de la fenêtre (PaintFormView) et le redimensionnement de la carte
 * (ResizeMapView), sur le faux canvas du harnais.
 */

/** Note les traits et les images que le faux contexte reçoit. */
function spy(ctx){
    const calls = [];
    ctx.moveTo = (x, y) => calls.push(['moveTo', x, y]);
    ctx.lineTo = (x, y) => calls.push(['lineTo', x, y]);
    ctx.stroke = () => calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth]);
    ctx.drawImage = (image, ...rest) => calls.push(['drawImage', ...rest]);
    return calls;
}

describe('PaintFormView : losanges et images', () => {
    it('donne les quatre sommets d\'un losange, depuis le haut dans le sens horaire', () => {
        const { form } = createView({ worldMap: flatMap(2, 2) });
        const points = form.paint.losange(100, 50, 20).map(point => [point.x, point.y]);
        assert.deepEqual(points, [[100, 50], [120, 60], [100, 70], [80, 60]]);
    });

    it('trace le contour d\'un losange, de la couleur et de l\'épaisseur données', () => {
        const { form, ctx } = createView({ worldMap: flatMap(2, 2) });
        const calls = spy(ctx);
        form.paint.strokeLosange(100, 50, 20, '#ff0000', 2);
        assert.deepEqual(calls, [['moveTo', 100, 50], ['lineTo', 120, 60], ['lineTo', 100, 70], ['lineTo', 80, 60], ['stroke', '#ff0000', 2]]);
    });

    it('ne trace rien avec moins de deux points, et ne remplit rien avec moins de trois', () => {
        const { form, ctx } = createView({ worldMap: flatMap(2, 2) });
        const calls = spy(ctx);
        const before = ctx.fills.length;
        form.paint.strokePolygon([form.paint.losange(0, 0, 10)[0]], '#000000');
        form.paint.strokePolygon(null, '#000000');
        form.paint.fillPolygon(form.paint.losange(0, 0, 10).slice(0, 2), '#000000');
        assert.deepEqual(calls, []);
        assert.equal(ctx.fills.length, before);
    });

    it('dessine une image arrivée, et saute une image absente ou pas encore téléchargée', () => {
        const { form, ctx } = createView({ worldMap: flatMap(2, 2) });
        const calls = spy(ctx);
        form.paint.drawImage(null, 0, 0, 10, 10);
        form.paint.drawImage({ naturalWidth: 0, width: 0 }, 0, 0, 10, 10);
        assert.deepEqual(calls, []);
        form.paint.drawImage({ naturalWidth: 64, naturalHeight: 64 }, 1, 2, 30, 40);
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].slice(-4), [1, 2, 30, 40]);
    });
});

describe('ResizeMapView : la hauteur suit la largeur', () => {
    it('garde une vue deux fois plus large que haute, bords compris, quelle que soit la hauteur demandée', () => {
        const { mapView } = createView({ worldMap: flatMap(4, 4) });
        const border = mapView.border;
        mapView.resize.to(600, 900);
        assert.equal(mapView.size.width, 600);
        assert.equal(mapView.size.height, (600 - border.left - border.right) / 2 + border.top + border.bottom);
        mapView.resize.to(800);
        assert.equal(mapView.size.height, (800 - border.left - border.right) / 2 + border.top + border.bottom);
    });

    it('recalcule la taille des cases à l\'image suivante', () => {
        const { mapView, frame } = createView({ worldMap: flatMap(4, 4), caseCount: 10 });
        frame();
        const before = mapView.sizeCase;
        mapView.resize.to(mapView.size.width / 2);
        frame();
        assert.ok(mapView.sizeCase < before, before + ' -> ' + mapView.sizeCase);
    });
});
