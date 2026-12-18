import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { make } from '../helpers.js';
import { FactoryWorld } from '../../factoryWorld.js';
import { Direction } from '../../entityMove.js';
import { AnimCatalog } from '../../Animations/animCatalog.js';
import { AnimEffect } from '../../Animations/animEffect.js';
import { AnimImage } from '../../Animations/animImage.js';
import { AnimList } from '../../Animations/animList.js';
import { AnimListDirection } from '../../Animations/animListDirection.js';
import { AnimTemplate } from '../../Animations/animTemplate.js';

/**
 * Le dessin et le téléchargement des animations, sans navigateur.
 * Une fausse Image remplace celle du navigateur le temps d'un test ; un faux
 * peintre note ce qu'on lui demande de dessiner ; une fausse couche note
 * l'état (state) qu'elle reçoit.
 */

/** Une fausse Image : rien n'est téléchargé, le test dit quand elle est arrivée ou introuvable. */
class FakeImage{
    naturalWidth = 0;
    naturalHeight = 0;
    width = 0;
    height = 0;
    src = '';
    onload = null;
    onerror = null;
    /** L'image est arrivée, avec ces dimensions. */
    arrive(width, height){
        this.naturalWidth = width;
        this.naturalHeight = height;
        this.onload();
    }
}

/** Installe la fausse Image pour le temps d'un appel. */
function withImage(build){
    globalThis.Image = FakeImage;
    try { return build(); }
    finally { delete globalThis.Image; }
}

/** Un faux peintre : chaque dessin est noté, dans l'ordre. */
function recorder(){
    const calls = [];
    return {
        calls,
        drawImage: (image, ...rest) => calls.push(['drawImage', ...rest]),
        drawImagePart: (image, ...rest) => calls.push(['drawImagePart', ...rest])
    };
}

/** Une fausse couche, rangée dans le catalogue : elle note ce qu'elle reçoit. */
function layer(name, { ready = true, failed = false } = {}){
    const drawn = [];
    const animation = {
        name, ready, failed, drawn,
        draw: (paint, x, y, width, height, state) => drawn.push({ rect: [x, y, width, height], state: state && { ...state } }),
        toJSON: () => ({ type: 'Fake', name })
    };
    AnimCatalog.add(animation);
    return animation;
}

afterEach(() => AnimCatalog.clear());

describe('AnimCatalog : téléchargement et sauvegarde', () => {
    it('est prêt quand toutes les images sont arrivées, et dit lesquelles sont introuvables', () => {
        assert.equal(AnimCatalog.ready, true);
        assert.equal(AnimCatalog.loading, false);
        const herbe = layer('herbe', { ready: false });
        const eau = layer('eau', { ready: false });
        assert.equal(AnimCatalog.ready, false);
        assert.equal(AnimCatalog.loading, true);
        assert.equal(AnimCatalog.failed, false);
        herbe.ready = true;
        eau.failed = true;
        // Plus rien en cours : un écran de chargement s'arrête, puis regarde ce qui manque.
        assert.equal(AnimCatalog.loading, false);
        assert.equal(AnimCatalog.ready, false);
        assert.equal(AnimCatalog.failed, true);
        assert.deepEqual(AnimCatalog.failures(), ['eau']);
    });

    it('sauvegarde chaque animation, dans l\'ordre où elles ont été rangées', () => {
        layer('herbe');
        layer('eau');
        assert.deepEqual(AnimCatalog.toJSON(), [{ type: 'Fake', name: 'herbe' }, { type: 'Fake', name: 'eau' }]);
    });
});

describe('AnimImage : téléchargement', () => {
    it('est prête quand l\'image arrive, en échec si elle est introuvable', () => {
        const ok = withImage(() => make(AnimImage, { name: 'herbe', url: './herbe.png' }));
        assert.equal(ok.image.src, './herbe.png');
        assert.equal(ok.ready, false);
        ok.image.arrive(64, 64);
        assert.equal(ok.ready, true);
        assert.equal(ok.failed, false);

        const lost = withImage(() => make(AnimImage, { name: 'perdue', url: './perdue.png' }));
        lost.image.onerror();
        assert.equal(lost.ready, false);
        assert.equal(lost.failed, true);
    });

    it('oublie l\'ancienne image quand l\'adresse change avant son arrivée', () => {
        const animation = withImage(() => make(AnimImage, { name: 'herbe', url: './ancienne.png' }));
        const old = animation.image;
        withImage(() => animation.fromJSON({ url: './nouvelle.png' }));
        old.onerror();
        old.arrive(64, 64);
        assert.equal(animation.ready, false);
        assert.equal(animation.failed, false);
        animation.image.arrive(64, 64);
        assert.equal(animation.ready, true);
    });

    it('dessine l\'image entière dans le rectangle donné', () => {
        const animation = withImage(() => make(AnimImage, { name: 'herbe', url: './herbe.png' }));
        const paint = recorder();
        animation.draw(paint, 1, 2, 30, 40);
        assert.deepEqual(paint.calls, [['drawImage', 1, 2, 30, 40]]);
    });
});

describe('AnimTemplate : une case de la planche', () => {
    /** Une planche de 8 colonnes et 4 lignes, de 800 × 400 : des cases de 100 × 100. */
    function sheet(){
        const animation = withImage(() => make(AnimTemplate, { name: 'marche', url: './marche.png', column: 8, row: 4 }));
        animation.image.arrive(800, 400);
        return animation;
    }

    it('découpe la case que désigne state', () => {
        const paint = recorder();
        sheet().draw(paint, 10, 20, 50, 60, { column: 3, row: 2 });
        assert.deepEqual(paint.calls, [['drawImagePart', 300, 200, 100, 100, 10, 20, 50, 60]]);
    });

    it('prend la première case sans state, et reboucle une case hors de la planche', () => {
        const paint = recorder();
        const animation = sheet();
        animation.draw(paint, 0, 0, 50, 50);
        animation.draw(paint, 0, 0, 50, 50, { column: 9, row: -1 });
        assert.deepEqual(paint.calls.map(call => call.slice(1, 3)), [[0, 0], [100, 300]]);
    });

    it('ne dessine rien tant que l\'image n\'est pas arrivée', () => {
        const paint = recorder();
        const waiting = withImage(() => make(AnimTemplate, { name: 'marche', url: './marche.png', column: 8, row: 4 }));
        waiting.draw(paint, 0, 0, 50, 50);
        make(AnimTemplate, { name: 'sans-image', column: 8, row: 4 }).draw(paint, 0, 0, 50, 50);
        assert.deepEqual(paint.calls, []);
    });

    it('lit les dimensions width et height d\'une image qui n\'a pas de taille naturelle', () => {
        const animation = withImage(() => make(AnimTemplate, { name: 'marche', url: './marche.png', column: 2, row: 1 }));
        Object.assign(animation.image, { width: 200, height: 100 });
        const paint = recorder();
        animation.draw(paint, 0, 0, 50, 50, { column: 1 });
        assert.deepEqual(paint.calls, [['drawImagePart', 100, 0, 100, 100, 0, 0, 50, 50]]);
    });
});

describe('AnimList : les couches', () => {
    it('dessine chaque couche connue du fond vers l\'avant, avec le même state', () => {
        const corps = layer('corps');
        const cape = layer('cape');
        const list = make(AnimList, { name: 'heros', names: ['corps', 'inconnue', 'cape'] });
        const state = { direction: Direction.EAST };
        list.draw(null, 1, 2, 3, 4, state);
        assert.deepEqual(corps.drawn, [{ rect: [1, 2, 3, 4], state }]);
        assert.deepEqual(cape.drawn, [{ rect: [1, 2, 3, 4], state }]);
    });

    it('ajoute, retire et vide ses couches', () => {
        const list = make(AnimList, { name: 'heros' });
        list.add('corps');
        list.add(null);
        list.add('cape');
        assert.deepEqual(list.names, ['corps', 'cape']);
        assert.equal(list.has('cape'), true);
        assert.equal(list.remove('cape'), true);
        assert.equal(list.remove('cape'), false);
        assert.equal(list.has('cape'), false);
        list.clear();
        assert.deepEqual(list.names, []);
    });

    it('est prête quand ses couches le sont, et en échec si l\'une est introuvable', () => {
        const corps = layer('corps', { ready: false });
        layer('cape');
        const list = make(AnimList, { name: 'heros', names: ['corps', 'cape', 'inconnue'] });
        assert.equal(list.ready, false);
        corps.ready = true;
        assert.equal(list.ready, true);
        assert.equal(list.failed, false);
        corps.failed = true;
        assert.equal(list.failed, true);
    });

    it('se saute elle-même si elle se cite : le dessin ne tourne pas sans fin', () => {
        const corps = layer('corps');
        const list = make(AnimList, { name: 'heros', names: ['heros', 'corps'] });
        AnimCatalog.add(list);
        list.draw(null, 0, 0, 1, 1);
        assert.equal(corps.drawn.length, 1);
        assert.equal(list.ready, true);
        assert.equal(list.failed, false);
    });
});

describe('AnimListDirection : la case d\'après la direction et le temps', () => {
    /** Ce que la couche reçoit pour ce state. */
    function cell(list, state){
        const corps = AnimCatalog.get('corps');
        corps.drawn.length = 0;
        list.draw(null, 0, 0, 1, 1, state);
        return [corps.drawn[0].state.row, corps.drawn[0].state.column];
    }

    it('prend la ligne de la direction, et celle de face sans direction', () => {
        layer('corps');
        const list = make(AnimListDirection, { name: 'heros', names: ['corps'], column: 8, row: 8 });
        const rows = [Direction.SOUTH_EAST, Direction.SOUTH, Direction.SOUTH_WEST, Direction.WEST,
            Direction.NORTH_WEST, Direction.NORTH, Direction.NORTH_EAST, Direction.EAST, Direction.NONE, undefined]
            .map(direction => cell(list, { direction })[0]);
        assert.deepEqual(rows, [0, 1, 2, 3, 4, 5, 6, 7, 0, 0]);
    });

    it('avance d\'une colonne par huitième du cycle, et reste sur la première sans vitesse', () => {
        layer('corps');
        const list = make(AnimListDirection, { name: 'heros', names: ['corps'], column: 8, row: 8 });
        assert.equal(cell(list, { time: 250, speed: 1000 })[1], 2);
        assert.equal(cell(list, { time: 1999, speed: 1000 })[1], 7);
        assert.equal(cell(list, { time: 250, speed: 0 })[1], 0);
        assert.equal(cell(list, { time: 0, speed: 1000 })[1], 0);
    });

    it('reboucle une ligne au-delà de la planche, et suit les lignes données dans le JSON', () => {
        layer('corps');
        const list = make(AnimListDirection, { name: 'heros', names: ['corps'], column: 4, row: 4, east: 6, north: 2 });
        assert.equal(cell(list, { direction: Direction.EAST })[0], 2);
        assert.equal(cell(list, { direction: Direction.NORTH })[0], 2);
        list.east = 3;
        assert.equal(cell(list, { direction: Direction.EAST })[0], 3);
    });
});

describe('AnimEffect : le modèle des effets', () => {
    it('se crée par la fabrique, ne dessine rien, et relit sa sauvegarde', () => {
        const effect = FactoryWorld.instance.create({ type: 'AnimEffect', name: 'eclair' });
        assert.ok(effect instanceof AnimEffect);
        const paint = recorder();
        effect.draw(paint, 0, 0, 10, 10);
        assert.deepEqual(paint.calls, []);
        assert.deepEqual(effect.toJSON(), { type: 'AnimEffect', version: 1, name: 'eclair' });
        assert.deepEqual(make(AnimEffect, effect.toJSON()).toJSON(), effect.toJSON());
        assert.throws(() => new AnimEffect({ name: 'x' }), /AnimEffect takes no arguments/);
    });
});
