

import { Check } from "../check.js";

export class Animation{
    static type = "Animation";
    static version = 1;

    #name = "";

    constructor(){
        if(arguments.length > 0) throw new Error("Animation takes no arguments. Use FactoryWorld.instance.create");
    }
    get name(){ return this.#name; }
    /** L'animation peut-elle être dessinée ? Sans image à télécharger, toujours. */
    get ready(){ return true; }
    /** Le téléchargement a-t-il échoué ? Sans image à télécharger, jamais. */
    get failed(){ return false; }

    /**
     * Dessine l'animation dans le rectangle donné.
     * La signature est la même pour toutes les animations : l'appelant n'a pas
     * à savoir laquelle il tient. Chaque classe lit dans state ce qui la
     * concerne et ignore le reste.
     *
     * state (toutes les clés sont facultatives) :
     *   - direction : une valeur de Direction, vers où l'élément est tourné ;
     *   - time : millisecondes écoulées depuis le début de l'animation ;
     *   - speed : durée d'un cycle complet en millisecondes ; 0 = sans mouvement.
     */
    draw(paint, x, y, width, height, state = null){
        // à redéfinir dans les classes filles
    }

    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.constructor.version;
        json.name = this.name;
        return json;
    }

    /**
     * Lit le JSON dans cette instance. Une classe fille vérifie ses propres
     * champs, puis appelle super.fromJSON(json), puis écrit ses champs : toutes
     * les vérifications passent donc avant la première écriture.
     */
    fromJSON(json){
        this.#check(json);
        if( json.name != null ) this.#name = json.name;
    }

    /** Le début des messages d'erreur : la classe et le nom de l'animation. */
    label(json){ return this.constructor.type + ' "' + (json.name ?? this.name) + '"'; }

    #check(json){
        Check.text(json.name, { label: this.label(json) + ' name' });
    }
}
