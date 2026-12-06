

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
     * à savoir laquelle il tient. Chaque classe lit dans options ce qui la
     * concerne et ignore le reste.
     *
     * options (toutes les clés sont facultatives) :
     *   - direction : une valeur de Direction, vers où l'élément est tourné ;
     *   - time : millisecondes écoulées depuis le début de l'animation ;
     *   - speed : durée d'un cycle complet en millisecondes ; 0 = sans mouvement.
     */
    draw(paint, x, y, width, height, options = {}){
        // à redéfinir dans les classes filles
    }

    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.constructor.version;
        json.name = this.name;
        return json;
    }

    fromJSON(json){
        if( json.name != null ) this.#name = json.name;
    }
}
