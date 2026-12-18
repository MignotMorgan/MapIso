import { FactoryWorld } from '../factoryWorld.js';
import { Cube } from '../cube.js';
import { Entity } from '../entity.js';
import { Room } from '../room.js';
import { WorldMap } from '../worldMap.js';
import { EntityMove } from '../entityMove.js';

let registered = false;

/** Construit une instance comme FactoryWorld : le JSON est lu après la construction. */
export function make(Class, json = {}){
    const instance = new Class();
    instance.fromJSON(json);
    return instance;
}

/** Enregistre les types du moteur, comme le fait main.js. Sans danger si on l'appelle plusieurs fois. */
export function registerWorld(){
    if(registered) return;
    registered = true;
}

/** Une carte au sol plat : width × height cubes marchables à z = 0, sur `depth` étages. */
export function flatMap(width, height, depth = 2){
    registerWorld();
    const map = FactoryWorld.instance.create({ type: WorldMap.type, width, height, depth, cubes: [] });
    for(let x = 0; x < width; x++)
        for(let y = 0; y < height; y++)
            map.addCube(make(Cube, { x, y, z: 0, walkable: true, floorOpen: false }));
    return map;
}

/** Un personnage qui peut marcher, ajouté à la carte comme joueur. */
export function addWalker(map, id, x, y, z = 0){
    const walker = make(Entity, { id, x, y, z, canMove: true });
    map.addPlayer(walker);
    return walker;
}

/** Les cases du trajet d'une entité, écrites "x,y,z". */
export function route(entity){
    return entity.entityMove.path.map(point => point.x + "," + point.y + "," + point.z);
}
