import { Register } from './register.js';
import { Cube } from './cube.js';
import { Entity } from './entity.js';
import { Room } from './room.js';
import { WorldMap } from './worldMap.js';
import { EntityMove } from './entityMove.js';
import { Animation } from './Animations/animation.js';
import { AnimColor } from './Animations/animColor.js';
import { AnimImage } from './Animations/animImage.js';
import { AnimEffect } from './Animations/animEffect.js';
import { AnimTemplate } from './Animations/animTemplate.js';
import { AnimList } from './Animations/animList.js';
import { AnimListDirection } from './Animations/animListDirection.js';

export class FactoryWorld{

    static #instance = null;

    static get instance(){
        if (this.#instance === null){
            this.#instance = new FactoryWorld(); 
            this.#instance.baseClasses();
        }
        return this.#instance;
    }

    #register = new Register();

    register(Class){ this.#register.set(Class); }

    create(json){
        if(json == null || json.type == null) return null;
        const Class = this.#register.get(json.type);
        // Lu après la construction : les champs d'une sous-classe existent alors déjà.
        const instance = new Class();
        instance.fromJSON(json);
        return instance;
    }
    baseClasses(){
        // Les types du moteur. Un type propre au jeu s'ajoute ici avec FactoryWorld.instance.register(Classe).
        this.#register.set(Cube);
        this.#register.set(Entity);
        this.#register.set(Room);
        this.#register.set(WorldMap);
        this.#register.set(EntityMove);
        this.#register.set(Animation);
        this.#register.set(AnimColor);
        this.#register.set(AnimImage);
        this.#register.set(AnimEffect);
        this.#register.set(AnimTemplate);
        this.#register.set(AnimList);
        this.#register.set(AnimListDirection);
    }
}
