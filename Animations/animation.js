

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

    draw(paint, x, y, width, height){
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
