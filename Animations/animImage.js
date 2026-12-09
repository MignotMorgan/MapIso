import { Animation } from "./animation.js";
import { Check } from "../check.js";

export class AnimImage extends Animation{
    static type = "AnimImage";
    static version = 1;

    //url : l'adresse de l'image, seule chose écrite dans le JSON.
    #url = "";
    //image : l'objet du navigateur fabriqué à partir de l'adresse, jamais sauvegardé.
    #image = null;
    //ready : faux entre la demande de l'image et la fin de son téléchargement.
    #ready = true;
    //failed : vrai si l'image est introuvable ou illisible ; ready reste alors faux.
    #failed = false;

    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimImage takes no arguments. Use FactoryWorld.instance.create");
    }
    get url(){ return this.#url; }
    get image(){ return this.#image; }
    /** L'image est-elle téléchargée ? Utile pour un écran de chargement. */
    get ready(){ return this.#ready; }
    /** Le téléchargement a-t-il échoué ? Évite qu'un écran de chargement attende sans fin. */
    get failed(){ return this.#failed; }

    draw(paint, x, y, width, height, state = null){
        if(this.#image === null) return;
        paint.drawImage(this.#image, x, y, width, height);
    }

    toJSON(json){
        json = super.toJSON(json);
        json.url = this.#url;
        return json;
    }
    fromJSON(json){
        this.#check(json);
        super.fromJSON(json);
        if( json.url != null ){
            this.#url = json.url;
            this.#image = this.#load(this.#url);
        }
    }

    #check(json){
        Check.text(json.url, { label: this.label(json) + ' url' });
    }

    // Hors navigateur (tests, serveur) il n'y a pas d'Image : l'animation existe, elle ne dessine rien.
    #load(url){
        this.#ready = true;
        this.#failed = false;
        if(url === "" || typeof Image === "undefined") return null;
        this.#ready = false;
        const image = new Image();
        // Si fromJSON a changé d'adresse entre-temps, l'ancienne image ne compte plus.
        image.onload = () => { if(this.#image === image) this.#ready = true; };
        image.onerror = () => { if(this.#image === image) this.#failed = true; };
        image.src = url;
        return image;
    }
}
