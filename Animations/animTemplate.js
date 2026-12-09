import { AnimImage } from "./animImage.js";
import { Check } from "../check.js";

export class AnimTemplate extends AnimImage{
    static type = "AnimTemplate";
    static version = 1;

    #column = 1;
    #row = 1;



    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimTemplate takes no arguments. Use FactoryWorld.instance.create");
    }

    get column(){ return this.#column; }
    get row(){ return this.#row; }

    /**
     * Dessine une case de la planche dans le rectangle donné.
     * La planche compte column colonnes et row lignes de cases égales ; la case
     * est celle que désigne state (state.column, state.row), 0 si absente.
     * AnimTemplate ne choisit rien : les listes (AnimListDirection) calculent
     * la case, puis la passent ici.
     * Une case hors de la planche reboucle plutôt que de sortir de l'image.
     */
    draw(paint, x, y, width, height, state = null){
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
        const column = this.#wrap(state?.column ?? 0, columns);
        const row = this.#wrap(state?.row ?? 0, rows);

        context.drawImage(image,
            column * frameWidth, row * frameHeight, frameWidth, frameHeight,
            x, y, width, height);
    }
    toJSON(json){
        json = super.toJSON(json);
        json.column = this.#column;
        json.row = this.#row;
        return json;
    }
    fromJSON(json){
        this.#check(json);
        super.fromJSON(json);
        if( json.column != null ) this.#column = json.column;
        if( json.row != null ) this.#row = json.row;
    }

    #check(json){
        const label = this.label(json);
        Check.number(json.column, { integer: true, min: 1, label: label + ' column' });
        Check.number(json.row, { integer: true, min: 1, label: label + ' row' });
    }

    // Ramène une case dans la planche : 0 à count - 1, négatifs compris.
    #wrap(value, count){
        const index = Math.floor(value) % count;
        return index < 0 ? index + count : index;
    }
}