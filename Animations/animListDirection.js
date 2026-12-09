import { AnimList } from "./animList.js";
import { Check } from "../check.js";
import { Direction } from "../entityMove.js";

/**
 * Les couches d'un personnage tourné vers une direction : corps, vêtements,
 * équipement, monture.
 *
 * La liste calcule elle-même la case des planches (la ligne d'après la
 * direction, la colonne d'après le temps), l'écrit dans state, puis dessine
 * ses couches. Chaque couche est une simple AnimTemplate : elle dessine la
 * case reçue. Aucune couche ne sert de référence, l'ordre des couches ne
 * change donc rien au calcul.
 *
 * column, row : la disposition commune à toutes les planches de la liste
 * (même nombre d'images par cycle, même ordre de lignes).
 */
export class AnimListDirection extends AnimList{
    static type = "AnimListDirection";
    static version = 1;

    #column = 1;
    #row = 1;
    // La ligne de la planche pour chaque direction. Par défaut, la première est
    // de face (vers le bas de l'écran), puis on tourne dans le sens horaire.
    // Chaque liste peut donner les siennes dans son JSON.
    #southEast = 0;   // de face
    #south     = 1;   // bas-gauche
    #southWest = 2;   // gauche
    #west      = 3;   // haut-gauche
    #northWest = 4;   // de dos
    #north     = 5;   // haut-droite
    #northEast = 6;   // droite
    #east      = 7;   // bas-droite
    
    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimListDirection takes no arguments. Use FactoryWorld.instance.create");
    }

    get column(){ return this.#column; }
    get row(){ return this.#row; }
    get southEast(){ return this.#southEast; }
    set southEast(value){ this.#southEast = value; }
    get south(){ return this.#south; }
    set south(value){ this.#south = value; }
    get southWest(){ return this.#southWest; }
    set southWest(value){ this.#southWest = value; }
    get west(){ return this.#west; }
    set west(value){ this.#west = value; }
    get northWest(){ return this.#northWest; }
    set northWest(value){ this.#northWest = value; }
    get north(){ return this.#north; }
    set north(value){ this.#north = value; }
    get northEast(){ return this.#northEast; }
    set northEast(value){ this.#northEast = value; }
    get east(){ return this.#east; }
    set east(value){ this.#east = value; }

    /**
     * Calcule la case, l'écrit dans state, puis dessine chaque couche du fond vers l'avant.
     * state.direction : sans elle (ou Direction.NONE), la ligne de face.
     * state.time : millisecondes écoulées depuis le début de l'animation.
     * state.speed : durée d'un cycle complet en millisecondes ; 0 = première image, sans mouvement.
     * Une planche qui a moins de lignes que de directions reboucle.
     */
    draw(paint, x, y, width, height, state = null){
        if(state != null){
            const rows = this.#row > 0 ? this.#row : 1;
            const columns = this.#column > 0 ? this.#column : 1;
            const time = state.time ?? 0;
            const speed = state.speed ?? 0;
            state.row = this.#rowOf(state.direction) % rows;
            state.column = speed > 0 && time > 0 ? Math.floor(columns * ((time % speed) / speed)) : 0;
        }
        super.draw(paint, x, y, width, height, state);
    }

    toJSON(json){
        json = super.toJSON(json);
        json.column = this.#column;
        json.row = this.#row;
        json.southEast = this.#southEast;
        json.south = this.#south;
        json.southWest = this.#southWest;
        json.west = this.#west;
        json.northWest = this.#northWest;
        json.north = this.#north;
        json.northEast = this.#northEast;
        json.east = this.#east;
        return json;
    }
    fromJSON(json){
        this.#check(json);
        super.fromJSON(json);
        if( json.column != null ) this.#column = json.column;
        if( json.row != null ) this.#row = json.row;
        if( json.southEast != null ) this.#southEast = json.southEast;
        if( json.south != null ) this.#south = json.south;
        if( json.southWest != null ) this.#southWest = json.southWest;
        if( json.west != null ) this.#west = json.west;
        if( json.northWest != null ) this.#northWest = json.northWest;
        if( json.north != null ) this.#north = json.north;
        if( json.northEast != null ) this.#northEast = json.northEast;
        if( json.east != null ) this.#east = json.east;
    }

    // Une ligne au-delà de la planche reste permise : elle reboucle au dessin.
    #check(json){
        const label = this.label(json);
        Check.number(json.column, { integer: true, min: 1, label: label + ' column' });
        Check.number(json.row, { integer: true, min: 1, label: label + ' row' });
        for(const key of ['southEast', 'south', 'southWest', 'west', 'northWest', 'north', 'northEast', 'east'])
            Check.number(json[key], { integer: true, min: 0, label: label + ' ' + key });
    }

    // La ligne de la direction donnée. Sans direction (ou Direction.NONE), la ligne de face.
    #rowOf(direction){
        switch(direction){
            case Direction.SOUTH:      return this.#south;
            case Direction.SOUTH_WEST: return this.#southWest;
            case Direction.WEST:       return this.#west;
            case Direction.NORTH_WEST: return this.#northWest;
            case Direction.NORTH:      return this.#north;
            case Direction.NORTH_EAST: return this.#northEast;
            case Direction.EAST:       return this.#east;
            default:                   return this.#southEast;
        }
    }
}
