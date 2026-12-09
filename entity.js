import { FactoryWorld } from './factoryWorld.js';
import { Adjustment, Location } from './point.js';
import { Check } from './check.js';
import { EntityMove, Direction } from './entityMove.js';
import { Pathfinding } from './pathfinding.js';

/**
 * Modèle monde d'un personnage / objet.
 * Distinct de EntityDraw (sprite à l'écran) et de Cube (voxel de terrain).
 *
 * Position (x,y,z) : coin supérieur-droit-arrière du volume.
 * Le volume va vers x/y décroissants et z croissant : base width×width, hauteur height.
 *
 * FactoryWorld le crée sans argument, puis lit le JSON (x, y, z, id, canMove, sprite…) avec fromJSON.
 * 
 * info pour la documentation :
 * - Si this.canMove = true, EntityMove est créé et initialisé avec un constructeur vide, s'il n'existe pas déjà.
 * - Si this.canMove = false, EntityMove est détruit et mis à null.
*/
export class Entity{

    static type = "Entity";
    static version = 1;

    #id = "";
    #location = new Location(); // position dans le monde voxel
    #adjustment = new Adjustment(); // décalage depuis le centre de la case, en % de sizeCase : -100..100 en x, -50..50 en y, dans le losange
    #width = 1;
    #height = 1;
    #direction = Direction.NONE;
    #canMove = false;
    #canTarget = false;
    #walkable = false;         // d'autres entités peuvent traverser ce volume
    #faction = "";             // le camp : même camp, on se traverse ; camps différents, on se bloque. Vide : walkable décide
    #worldMap = null;          // carte d'appartenance (pathfinding, collisions)
    #entityMove = null;
    #sprite = null;            // sprite / animation courante
    #spriteStand = null;       // sprite idle, repris quand l'anim se termine
    #spriteAnimated = false;

    constructor(){
        if(arguments.length > 0) throw new Error('Entity takes no options: use FactoryWorld.instance.create');
    }

    get id(){ return this.#id; }
    set id(value){ this.#id = value; }
    /** La position dans le monde. x, y et z en sont les raccourcis de lecture. */
    get location(){ return this.#location; }
    get adjustment(){ return this.#adjustment; }
    get x(){ return this.#location.x; }
    set x(value){ this.#location.x = value; }
    get y(){ return this.#location.y; }
    set y(value){ this.#location.y = value; }
    get z(){ return this.#location.z; }
    set z(value){ this.#location.z = value; }
    get width(){ return this.#width; }
    set width(value){ this.#width = value; }
    get height(){ return this.#height; }
    set height(value){ this.#height = value; }
    get direction(){ return this.#direction; }
    set direction(value){ this.#direction = value; }
    get canMove(){ return this.#canMove; }
    set canMove(value){ this.#canMove = this.#setCanMove(value); }
    get canTarget(){ return this.#canTarget; }
    set canTarget(value){ this.#canTarget = value; }
    get walkable(){ return this.#walkable; }
    set walkable(value){ this.#walkable = value; }
    get faction(){ return this.#faction; }
    set faction(value){ this.#faction = value; }
    get worldMap(){ return this.#worldMap; }
    set worldMap(value){ this.#worldMap = value; }
    get entityMove(){ return this.#entityMove; }
    //set entityMove(value){ this.#entityMove = value ?? null; }
    get sprite(){ return this.#sprite; }
    set sprite(value){ this.#sprite = value; }
    get spriteStand(){ return this.#spriteStand; }
    set spriteStand(value){ this.#spriteStand = value; }
    get spriteAnimated(){ return this.#spriteAnimated; }
    set spriteAnimated(value){ this.#spriteAnimated = value; }

    #setCanMove(value){
        if( value ){
            if (this.#entityMove === null) this.#entityMove = FactoryWorld.instance.create({ type: EntityMove.type });
        }
        else {
            this.#entityMove = null;
            this.spriteAnimated = false;
        }
        return value;
    }

    /** L'entité est-elle en train de parcourir un trajet ? */
    walking(){ return this.entityMove !== null && this.entityMove.walking(); }

    /**
     * Du temps a passé. Aujourd'hui : le déplacement (délégué à EntityMove).
     * Plus tard : dégâts, événements, IA — toujours ici, jamais dans la vue.
     * Renvoie true si la case logique a changé.
     *
     * Avant chaque nouvelle case, la marche redemande à Pathfinding si le pas
     * est encore possible. S'il ne l'est plus, l'entité s'arrête et cherche un
     * autre chemin vers la même destination ; sans chemin, elle reste arrêtée.
     */
    tick(elapsed){
        if(this.entityMove === null) return false;
        const destination = this.entityMove.destination;
        let refused = false;
        const canStep = this.worldMap === null ? null : (from, to) => {
            if(new Pathfinding(from.x, from.y, from.z, this.worldMap).canStep(this, from, to)) return true;
            refused = true;
            return false;
        };
        const changed = this.entityMove.progress(elapsed, this, canStep);
        if(refused) this.#reroute(destination);
        if(!this.walking()) this.spriteAnimated = false;
        return changed;
    }

    // Un pas refusé : un autre chemin vers la même case, depuis la case atteinte, avec le même point visé.
    #reroute(destination){
        const adjustment = this.entityMove.adjustment.clone();
        new Pathfinding(this.x, this.y, this.z, this.worldMap)
            .moveTo(this, destination.x, destination.y, destination.z, adjustment);
    }

    /**
     * Le pas en cours, ou null à l'arrêt.
     * C'est ce que la vue utilise pour placer le sprite entre deux cases.
     */
    stride(){ return this.entityMove === null ? null : this.entityMove.stride(); }

    /** Interrompt le trajet : on se pose et on range le carnet. */
    stop(){
        if(this.entityMove === null) return;
        this.entityMove.clear();
        this.spriteAnimated = false;
    }

    /**
     * Lance l'entité sur un trajet déjà calculé, depuis le début.
     * adjustment : le point visé dans la dernière case. Par défaut, le décalage ne change pas.
     * costs : le coût de chaque pas, donné par Pathfinding ; sans lui, la longueur des pas.
     */
    walk(path, adjustment = null, costs = null){
        if(this.entityMove === null) return false;
        // Le point visé n'est écrit qu'une fois le trajet accepté : un refus ne change rien.
        if(!this.entityMove.start(path, costs)) return false;
        this.entityMove.adjustment.copy(adjustment ?? this.adjustment);
        this.spriteAnimated = true;
        return true;
    }

    /**
     * Collision point ↔ volume 3D.
     * Utilisé pour savoir si un clic / un cube vise cette entité.
     */
    contains(wx, wy, wz){
        const location = this.location;
        return (wx <= location.x) && (wx > location.x - this.width)
            && (wy <= location.y) && (wy > location.y - this.width)
            && (wz >= location.z) && (wz < location.z + this.height);
    }

    /**
     * Écrit dans l'objet json. Un héritier appelle super.toJSON(json) puis ajoute
     * ses champs. type/version : classe réelle (this.constructor).
     * worldMap est omis : c'est la carte qui contient l'entité, pas l'inverse.
     */
    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.constructor.version;
        json.id = this.id;
        json.x = this.location.x;
        json.y = this.location.y;
        json.z = this.location.z;
        json.width = this.width;
        json.height = this.height;
        json.adjustment = this.adjustment.toJSON();
        json.direction = this.direction;
        json.canMove = this.canMove;
        json.canTarget = this.canTarget;
        json.walkable = this.walkable;
        json.faction = this.faction;
        json.sprite = this.sprite;
        json.spriteStand = this.spriteStand;
        json.spriteAnimated = this.spriteAnimated;
        json.entityMove = this.canMove ? this.entityMove.toJSON() : null;
        return json;
    }

    /**
     * Lit le JSON dans cette instance. Un héritier appelle super.fromJSON(json)
     * puis ses champs.
     */
    fromJSON(json){
        this.#check(json);
        if( json.id != null ) this.id = json.id;
        if( json.x != null ) this.location.x = json.x;
        if( json.y != null ) this.location.y = json.y;
        if( json.z != null ) this.location.z = json.z;
        if( json.width != null ) this.width = json.width;
        if( json.height != null ) this.height = json.height;
        if( json.adjustment != null ) this.adjustment.fromJSON(json.adjustment);
        if( json.direction != null ) this.direction = json.direction;
        if( json.canMove != null ) this.canMove = json.canMove;
        if( json.canTarget != null ) this.canTarget = json.canTarget;
        if( json.walkable != null ) this.walkable = json.walkable;
        if( json.faction != null ) this.faction = json.faction;
        if( json.sprite != null ) this.sprite = json.sprite;
        if( json.spriteStand != null ) this.spriteStand = json.spriteStand;
        if( json.spriteAnimated != null ) this.spriteAnimated = json.spriteAnimated;
        if( this.canMove && json.entityMove != null ) this.entityMove.fromJSON(json.entityMove);
    }

    /**
     * Vérifie tout le JSON avant d'écrire : une valeur fautive laisse l'entité intacte.
     * Le trajet est lu à blanc dans un EntityMove neuf, qui fait ses propres vérifications.
     */
    #check(json){
        const label = 'entity "' + (json.id ?? this.id) + '"';
        Check.text(json.id, { label: label + ' id' });
        Location.check({ x: json.x, y: json.y, z: json.z }, { integer: true, label });
        Check.number(json.width, { integer: true, min: 1, label: label + ' width' });
        Check.number(json.height, { integer: true, min: 1, label: label + ' height' });
        if( json.adjustment != null ) Adjustment.check(json.adjustment, { label: label + ' adjustment' });
        Check.oneOf(json.direction, Object.values(Direction), { label: label + ' direction' });
        Check.boolean(json.canMove, { label: label + ' canMove' });
        Check.boolean(json.canTarget, { label: label + ' canTarget' });
        Check.boolean(json.walkable, { label: label + ' walkable' });
        Check.text(json.faction, { label: label + ' faction' });
        Check.text(json.sprite, { label: label + ' sprite' });
        Check.text(json.spriteStand, { label: label + ' spriteStand' });
        Check.boolean(json.spriteAnimated, { label: label + ' spriteAnimated' });
        if( json.entityMove != null ){
            try { FactoryWorld.instance.create({ type: EntityMove.type }).fromJSON(json.entityMove); }
            catch(error){ throw new Error(label + ' ' + error.message); }
        }
    }
}
