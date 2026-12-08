import { Direction } from "../entityMove.js";

/**
 * La lecture d'une animation par un élément du jeu : vers où il est tourné,
 * depuis combien de temps l'animation joue, et à quelle vitesse.
 *
 * Une Animation est partagée et figée ; tout ce qui change d'une image à
 * l'autre vit ici. C'est l'objet à passer en state à Animation.draw :
 *   state.direction = entity.direction;
 *   state.time = elapsed;
 *   animation.draw(paint, x, y, width, height, state);
 *
 * Un AnimState par élément dessiné, créé une fois et mis à jour à chaque image.
 * Les couches d'un même élément (corps, équipement, monture) reçoivent le même :
 * elles ont ainsi la même direction et la même image.
 */
export class AnimState{

    //direction : une valeur de Direction ; NONE = la ligne de face d'une planche.
    #direction = Direction.NONE;
    //time : millisecondes écoulées depuis le début de l'animation.
    #time = 0;
    //speed : durée d'un cycle complet en millisecondes ; 0 = sans mouvement.
    #speed = 0;
    //row, column : la case de la planche à dessiner (AnimTemplate). Une liste par
    //direction les calcule, puis chaque couche les lit : toutes dessinent la même case.
    #row = 0;
    #column = 0;

    get direction(){ return this.#direction; }
    set direction(value){ this.#direction = value; }
    get time(){ return this.#time; }
    set time(value){ this.#time = value; }
    get speed(){ return this.#speed; }
    set speed(value){ this.#speed = value; }
    get row(){ return this.#row; }
    set row(value){ this.#row = value; }
    get column(){ return this.#column; }
    set column(value){ this.#column = value; }
}
