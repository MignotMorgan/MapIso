import { FactoryWorld } from "../factoryWorld.js";
import { Check } from "../check.js";

/**
 * Le catalogue des animations du jeu, rangées par nom.
 *
 * Un cube ou une entité ne retient que des noms ("herbe", "heros.walk") : c'est
 * ce qui rend une carte légère à sauvegarder, et ce qui permet de changer tout
 * l'habillage d'un monde sans toucher à ses données. Chaque animation n'existe
 * qu'une fois ici, donc son image n'est téléchargée qu'une fois.
 *
 * Le catalogue se remplit au démarrage, puis ne change plus :
 *   AnimCatalog.fromJSON([
 *       { type:"AnimColor", name:"eau", color:"#2e7dd7" },
 *       { type:"AnimImage", name:"herbe", url:"./Images/herbe.png" }
 *   ]);
 * Les classes citées doivent être enregistrées dans FactoryWorld (factoryWorld.js enregistre celles du moteur).
 */
export class AnimCatalog{

    static #animations = new Map();

    /** Range une animation sous son nom. Un nom déjà pris est remplacé. */
    static add(animation){
        if(animation == null) return null;
        AnimCatalog.#animations.set(animation.name, animation);
        return animation;
    }
    /** null si le nom est inconnu : l'affichage saute simplement cette couche. */
    static get(name){
        if(name == null) return null;
        return AnimCatalog.#animations.get(name) ?? null;
    }
    static has(name){ return AnimCatalog.#animations.has(name); }
    static remove(name){ return AnimCatalog.#animations.delete(name); }
    static clear(){ AnimCatalog.#animations.clear(); }
    static get names(){ return AnimCatalog.#names(); }

    /** Toutes les images sont-elles téléchargées ? */
    static get ready(){ return AnimCatalog.#allReady(); }
    /** Au moins une image est-elle introuvable ? */
    static get failed(){ return AnimCatalog.#anyFailed(); }
    /**
     * Reste-t-il des images en cours de téléchargement ?
     * Un écran de chargement attend que ce soit faux, puis regarde failed.
     */
    static get loading(){ return AnimCatalog.#anyLoading(); }

    /** Les noms des animations dont l'image est introuvable, pour le signaler. */
    static failures(){
        const names = [];
        for(const animation of AnimCatalog.#animations.values())
            if(animation.failed) names[names.length] = animation.name;
        return names;
    }

    /** Le catalogue entier, sous forme d'un tableau de descriptions. */
    static toJSON(){
        const list = [];
        for(const animation of AnimCatalog.#animations.values())
            list[list.length] = animation.toJSON();
        return list;
    }

    /**
     * Ajoute au catalogue les animations décrites. Ne vide pas ce qui s'y trouve déjà.
     * Tout ou rien : toutes les animations sont construites d'abord, et une
     * description fautive lève une erreur sans rien ajouter au catalogue.
     */
    static fromJSON(list){
        if(!Array.isArray(list)) throw new Error('animations must be a list: ' + Check.show(list));
        const animations = list.map((item, i) => {
            try { return FactoryWorld.instance.create(item); }
            catch(error){ throw new Error('animations[' + i + ']: ' + error.message); }
        });
        for(const animation of animations) AnimCatalog.add(animation);
    }

    static #names(){ return Array.from(AnimCatalog.#animations.keys()); }

    static #allReady(){
        for(const animation of AnimCatalog.#animations.values())
            if(!animation.ready) return false;
        return true;
    }

    static #anyFailed(){
        for(const animation of AnimCatalog.#animations.values())
            if(animation.failed) return true;
        return false;
    }

    static #anyLoading(){
        for(const animation of AnimCatalog.#animations.values())
            if(!animation.ready && !animation.failed) return true;
        return false;
    }
}
