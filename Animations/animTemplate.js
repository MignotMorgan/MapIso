import { AnimImage } from "./animImage.js";
import { Direction } from "../entityMove.js";

export class AnimTemplate extends AnimImage{
    static type = "AnimTemplate";
    static version = 1;

    #column = 1;
    #row = 1;

    // Ordre des lignes d'une planche : la première est de face (vers le bas de
    // l'écran), puis on tourne dans le sens horaire.
    static #lines = new Map([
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
        if(arguments.length > 0) throw new Error("AnimTemplate takes no arguments. Use FactoryWorld.instance.create");
    }

    get column(){ return this.#column; }
    get row(){ return this.#row; }

    /**
     * Dessine une case de la planche dans le rectangle donné.
     * La planche compte column colonnes et row lignes de cases égales :
     *   - la ligne est choisie par la direction (une direction par ligne, la
     *     première de face) ;
     *   - la colonne est choisie par le temps (une image par colonne).
     * options.direction : sans elle (ou Direction.NONE), la ligne de face.
     * options.time : millisecondes écoulées depuis le début de l'animation.
     * options.speed : durée d'un cycle complet en millisecondes ; 0 = première image, sans mouvement.
     */
    draw(paint, x, y, width, height, options = {}){
        const image = this.image;
        if(image === null) return;
        // Une image pas encore téléchargée n'a aucune dimension : rien à découper.
        if(!(image.naturalWidth > 0) && !(image.width > 0)) return;
        const context = paint.context;
        if(context == null) return;

        // Une planche sans réglage (0 colonne, 0 ligne) se comporte comme une image fixe.
        const columns = this.#column > 0 ? this.#column : 1;
        const rows = this.#row > 0 ? this.#row : 1;
        const imageWidth = image.naturalWidth > 0 ? image.naturalWidth : image.width;
        const imageHeight = image.naturalHeight > 0 ? image.naturalHeight : image.height;
        const frameWidth = imageWidth / columns;
        const frameHeight = imageHeight / rows;

        // Direction.NONE ou inconnue : la ligne de face. Une planche qui a moins
        // de lignes que de directions reboucle plutôt que de sortir de l'image.
        const direction = options?.direction ?? Direction.NONE;
        const time = options?.time ?? 0;
        const speed = options?.speed ?? 0;
        const line = (AnimTemplate.#lines.get(direction) ?? 0) % rows;
        let frame = 0;
        if(speed > 0 && time > 0) frame = Math.floor(columns * ((time % speed) / speed));

        context.drawImage(image,
            frame * frameWidth, line * frameHeight, frameWidth, frameHeight,
            x, y, width, height);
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