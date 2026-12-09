import { Animation } from "./animation.js";
import { AnimCatalog } from "./animCatalog.js";
import { Check } from "../check.js";

/**
 * Les couches d'un élément du jeu : plusieurs animations dessinées l'une sur
 * l'autre dans le même rectangle (corps, équipement, monture).
 *
 * C'est une Animation comme les autres : celui qui dessine appelle draw sans
 * savoir s'il tient une image ou une pile. Toutes les couches reçoivent le
 * même state, donc la même direction et la même image.
 *
 * La liste ne retient que des noms ; chaque animation est cherchée dans
 * AnimCatalog au moment du dessin. Un nom inconnu est simplement sauté.
 *
 * Contrairement aux autres animations, une liste change en cours de jeu (on
 * s'équipe, on monte à cheval) : il en faut donc une par élément, elle ne se
 * partage pas.
 */
export class AnimList extends Animation{
    static type = "AnimList";
    static version = 1;

    //names : les noms des couches, de la plus au fond à la plus en avant.
    #names = [];

    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimList takes no arguments. Use FactoryWorld.instance.create");
    }

    get names(){ return this.#names; }
    /** Toutes les couches connues sont-elles téléchargées ? */
    get ready(){ return this.#allReady(); }
    /** Au moins une couche est-elle introuvable ? */
    get failed(){ return this.#anyFailed(); }

    /** Pose une couche par-dessus les autres. */
    add(name){
        if(name == null) return;
        this.#names[this.#names.length] = name;
    }
    /** Retire une couche. Renvoie false si elle n'y était pas. */
    remove(name){
        const index = this.#names.indexOf(name);
        if(index < 0) return false;
        this.#names.splice(index, 1);
        return true;
    }
    has(name){ return this.#names.indexOf(name) >= 0; }
    clear(){ this.#names.length = 0; }

    /** Dessine chaque couche dans le rectangle donné, du fond vers l'avant. */
    draw(paint, x, y, width, height, state = null){
        for(let i = 0; i < this.#names.length; i++){
            const animation = this.#layer(i);
            if(animation === null) continue;
            animation.draw(paint, x, y, width, height, state);
        }
    }

    toJSON(json){
        json = super.toJSON(json);
        json.names = this.#names.slice();
        return json;
    }
    fromJSON(json){
        this.#check(json);
        super.fromJSON(json);
        if( json.names != null ) this.#names = json.names.slice();
    }

    #check(json){
        Check.texts(json.names, { label: this.label(json) + ' names' });
    }

    // Une liste rangée dans le catalogue pourrait se citer elle-même : on la
    // saute, sinon le dessin tournerait sans fin.
    #layer(index){
        const animation = AnimCatalog.get(this.#names[index]);
        if(animation === this) return null;
        return animation;
    }

    #allReady(){
        for(let i = 0; i < this.#names.length; i++){
            const animation = this.#layer(i);
            if(animation !== null && !animation.ready) return false;
        }
        return true;
    }

    #anyFailed(){
        for(let i = 0; i < this.#names.length; i++){
            const animation = this.#layer(i);
            if(animation !== null && animation.failed) return true;
        }
        return false;
    }
}
