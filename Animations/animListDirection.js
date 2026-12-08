import { AnimList } from "./animList.js";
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
    // Ordre des lignes d'une planche : la première est de face (vers le bas de
    // l'écran), puis on tourne dans le sens horaire.
    static #direction = new Map([
        [Direction.SOUTH_EAST, 0],   // de face
        [Direction.SOUTH,      1],   // bas-gauche
        [Direction.SOUTH_WEST, 2],   // gauche
        [Direction.WEST,       3],   // haut-gauche
        [Direction.NORTH_WEST, 4],   // de dos
        [Direction.NORTH,      5],   // haut-droite
        [Direction.NORTH_EAST, 6],   // droite
        [Direction.EAST,       7]    // bas-droite
    ]);
    
    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimListDirection takes no arguments. Use FactoryWorld.instance.create");
    }

    get column(){ return this.#column; }
    get row(){ return this.#row; }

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
            state.row = (AnimListDirection.#direction.get(state.direction ?? Direction.NONE) ?? 0) % rows;
            state.column = speed > 0 && time > 0 ? Math.floor(columns * ((time % speed) / speed)) : 0;
        }
        super.draw(paint, x, y, width, height, state);
    }

    toJSON(json){
        json = super.toJSON(json);
        json.column = this.#column;
        json.row = this.#row;
        return json;
    }
    fromJSON(json){
        super.fromJSON(json);
        if( json.column != null ) this.#column = json.column;
        if( json.row != null ) this.#row = json.row;
    }
}
