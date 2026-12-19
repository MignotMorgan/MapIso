import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DemoWorld } from '../../demoWorld.js';

/**
 * La carte de la démo : ce qu'on y voit doit tenir debout.
 * Une marche sans rien dessous se dessine comme une dalle qui flotte.
 */
describe('Démo : la carte', () => {
    it("hors des maisons, toute case où l'on marche au-dessus du sol repose sur un volume", () => {
        const map = new DemoWorld().createWorldMap();
        const floating = [];
        for(let x = 0; x < map.width; x++)
            for(let y = 0; y < map.height; y++)
                for(let z = 1; z < map.depth; z++){
                    const cube = map.findCube(x, y, z);
                    if(cube === null || !cube.walkable || cube.floors.length === 0) continue;
                    // Dans une maison, le plancher d'un étage repose sur les murs : le vide dessous est la pièce.
                    if(map.rooms.some(room => room.contains(x, y, z))) continue;
                    const below = map.findCube(x, y, z - 1);
                    if(below === null || below.volumes.length === 0) floating.push(x + ',' + y + ',' + z);
                }
        assert.deepEqual(floating, []);
    });

    it("le héros atteint chaque étage de l'habitation et le haut de la colline", () => {
        // Le rez-de-chaussée, l'étage 2, l'étage 4, puis le sommet de la colline.
        for(const target of [[14, 30, 0], [12, 30, 2], [12, 30, 4], [34, 19, 5]]){
            const map = new DemoWorld().createWorldMap();
            assert.equal(map.goTo('heros', ...target), true, target.join(','));
            const path = map.findEntity('heros').entityMove.path;
            const end = path[path.length - 1];
            assert.deepEqual([end.x, end.y, end.z], target);
        }
    });
});
