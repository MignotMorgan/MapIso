import { Check } from './check.js';
import { Location } from './point.js';

export class Cube{

    static type = "Cube";
    static version = 1;
    /**
     * Le plus petit coût de terrain permis. La route vaut 1 : aucun terrain
     * n'est plus rapide. Pathfinding s'en sert pour estimer la durée restante,
     * qui ne doit jamais dépasser la vraie, sinon A* peut manquer le meilleur chemin.
     */
    static minWalkCost = 1;

    #x = 0;
    #y = 0;
    #z = 0;
    #speed = 0;
    #floors = [];
    #north = [];
    #west = [];
    #volumes = [];
    #floorOpen = true;
    #northOpen = true;
    #westOpen = true;
    #walkable = true;
    //walkCost : la pénibilité du terrain. 1 = route, 2 = deux fois plus lent (boue).
    #walkCost = 1;

    constructor(){
        if(arguments.length > 0) throw new Error('Cube takes no options: use FactoryWorld.instance.create');
    }

    get x(){ return this.#x; }
    set x(value){ this.#x = value; }
    get y(){ return this.#y; }
    set y(value){ this.#y = value; }
    get z(){ return this.#z; }
    set z(value){ this.#z = value; }
    get speed(){ return this.#speed; }
    set speed(value){ this.#speed = value; }
    get floors(){ return this.#floors; }
    set floors(value){ this.#floors = value; }
    get north(){ return this.#north; }
    set north(value){ this.#north = value; }
    get west(){ return this.#west; }
    set west(value){ this.#west = value; }
    get volumes(){ return this.#volumes; }
    set volumes(value){ this.#volumes = value; }
    get walkable(){ return this.#walkable; }
    set walkable(value){ this.#walkable = value; }
    get floorOpen(){ return this.#floorOpen; }
    set floorOpen(value){ this.#floorOpen = value; }
    get northOpen(){ return this.#northOpen; }
    set northOpen(value){ this.#northOpen = value; }
    get westOpen(){ return this.#westOpen; }
    set westOpen(value){ this.#westOpen = value; }
    get walkCost(){ return this.#walkCost; }
    set walkCost(value){ this.#walkCost = value; }

    /**
     * Écrit dans l'objet json. type/version viennent de la classe réelle
     * (une sous-classe écrit le sien via this.constructor).
     */
    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.constructor.version;
        json.x = this.x;
        json.y = this.y;
        json.z = this.z;
        json.speed = this.speed;
        json.floors = this.floors.slice();
        json.north = this.north.slice();
        json.west = this.west.slice();
        json.volumes = this.volumes.slice();
        json.northOpen = this.northOpen;
        json.westOpen = this.westOpen;
        json.floorOpen = this.floorOpen;
        json.walkable = this.walkable;
        json.walkCost = this.walkCost;
        return json;
    }

    fromJSON(json){
        this.#check(json);
        if( json.x != null ) this.x = json.x;
        if( json.y != null ) this.y = json.y;
        if( json.z != null ) this.z = json.z;
        if( json.speed != null ) this.speed = json.speed;
        if( json.floors != null ) this.floors = json.floors.slice();
        if( json.north != null ) this.north = json.north.slice();
        if( json.west != null ) this.west = json.west.slice();
        if( json.volumes != null ) this.volumes = json.volumes.slice();
        if( json.northOpen != null ) this.northOpen = json.northOpen;
        if( json.westOpen != null ) this.westOpen = json.westOpen;
        if( json.floorOpen != null ) this.floorOpen = json.floorOpen;
        if( json.walkable != null ) this.walkable = json.walkable;
        if( json.walkCost != null ) this.walkCost = json.walkCost;
    }

    /** Vérifie tout le JSON avant d'écrire : une valeur fautive laisse le cube intact. */
    #check(json){
        const label = 'cube';
        Location.check({ x: json.x, y: json.y, z: json.z }, { integer: true, label });
        Check.number(json.speed, { min: 0, label: label + ' speed' });
        Check.texts(json.floors, { label: label + ' floors' });
        Check.texts(json.north, { label: label + ' north' });
        Check.texts(json.west, { label: label + ' west' });
        Check.texts(json.volumes, { label: label + ' volumes' });
        Check.boolean(json.northOpen, { label: label + ' northOpen' });
        Check.boolean(json.westOpen, { label: label + ' westOpen' });
        Check.boolean(json.floorOpen, { label: label + ' floorOpen' });
        Check.boolean(json.walkable, { label: label + ' walkable' });
        Check.number(json.walkCost, { min: Cube.minWalkCost, label: label + ' walkCost' });
    }
}