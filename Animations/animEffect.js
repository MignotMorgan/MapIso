import { Animation } from "./animation.js";

export class AnimEffect extends Animation{

    static type = "AnimEffect";
    static version = 1;

    constructor(){
        super();
        if(arguments.length > 0) throw new Error("AnimEffect takes no arguments. Use FactoryWorld.instance.create");
    }

    draw(paint, x, y, width, height, status = null){
        // à redéfinir dans les classes filles
    }

    toJSON(json){
        json = super.toJSON(json);
        return json;
    }
    fromJSON(json){
        super.fromJSON(json);
    }

}
