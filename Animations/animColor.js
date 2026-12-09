import { Animation } from "./animation.js";
import { Check } from "../check.js";

export class AnimColor extends Animation{
    static type = "AnimColor";
    static version = 1;

    #color = null;
    //faces : les trois teintes du volume (dessus, gauche, droite), calculées au premier dessin.
    #faces = null;
    //facesColor : la couleur dont viennent ces teintes ; si fromJSON la change, on recalcule.
    #facesColor = null;

    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimColor takes no arguments. Use FactoryWorld.instance.create");
    }
    get color(){ return this.#color; }

    /**
     * Dessine la couleur en volume dans le rectangle donné.
     * La base occupe le bas du rectangle (un losange de hauteur width/2) et le
     * reste de la hauteur devient le corps du volume. Un rectangle sans hauteur
     * de corps donne un simple losange : c'est le cas d'un sol.
     */
    draw(paint, x, y, width, height, state = null){
        if(this.#color === null) return;
        const faces = this.#shades();

        const size = width / 2;              // demi-largeur = taille d'une case
        const baseTop = y + height - size;   // sommet haut du losange de base
        const body = baseTop - y;            // hauteur verticale du volume

        if(body <= 0){
            paint.fillLosange(x + size, baseTop, size, faces.top);
            return;
        }

        const top = paint.losange(x + size, y, size);        // face du dessus
        const base = paint.losange(x + size, baseTop, size); // losange au sol

        // Faces latérales : on relie le dessus à la base, à gauche puis à droite.
        paint.fillPolygon([top[3], top[2], base[2], base[3]], faces.left);
        paint.fillPolygon([top[1], top[2], base[2], base[1]], faces.right);
        paint.fillPolygon(top, faces.top);
    }

    // Dessus éclairé, côté gauche moyen, côté droit sombre : suffit à donner du relief.
    #shades(){
        if(this.#faces !== null && this.#facesColor === this.#color) return this.#faces;
        this.#facesColor = this.#color;
        this.#faces = {
            top: AnimColor.#lighten(this.#color, 1),
            left: AnimColor.#lighten(this.#color, 0.75),
            right: AnimColor.#lighten(this.#color, 0.55)
        };
        return this.#faces;
    }

    static #lighten(color, factor){
        const rgb = AnimColor.#toRgb(color);
        if(rgb === null) return color;
        const clamp = (v) => Math.max(0, Math.min(255, Math.round(v * factor)));
        return `rgba(${clamp(rgb.r)}, ${clamp(rgb.g)}, ${clamp(rgb.b)}, ${rgb.a})`;
    }

    // Accepte #rgb, #rrggbb et #rrggbbaa. Toute autre écriture est utilisée telle quelle.
    static #toRgb(color){
        if(typeof color !== "string") return null;
        let hex = color.trim();
        if(hex[0] !== "#") return null;
        hex = hex.slice(1);
        if(hex.length === 3) hex = hex[0]+hex[0] + hex[1]+hex[1] + hex[2]+hex[2];
        if(hex.length !== 6 && hex.length !== 8) return null;
        return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16),
            a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
        };
    }

    toJSON(json){
        json = super.toJSON(json);
        json.color = this.#color;
        return json;
    }
    fromJSON(json){
        this.#check(json);
        super.fromJSON(json);
        if( json.color != null ) this.#color = json.color;
    }

    #check(json){
        Check.text(json.color, { label: this.label(json) + ' color' });
    }
}
