import { Point, Adjustment, Location } from './point.js';
import { Check } from './check.js';
import { Cube } from './cube.js';

/**
 * Les huit orientations du voisinage d'une case, dans l'ordre qu'attendent les
 * planches de sprites : 0 nord, 1 est, 2 sud, 3 ouest, puis les diagonales
 * 4 nord-ouest, 5 nord-est, 6 sud-est, 7 sud-ouest.
 *
 * NONE (-1) : aucune orientation, la valeur d'un objet posé qui ne se tourne
 * vers rien. Distinct de SOUTH_EAST (6).
 */
export class Direction{

    static NONE = -1;
    static NORTH = 0;
    static EAST = 1;
    static SOUTH = 2;
    static WEST = 3;
    static NORTH_WEST = 4;
    static NORTH_EAST = 5;
    static SOUTH_EAST = 6;
    static SOUTH_WEST = 7;

    /** Vers où se tourner pour aller d'une case à une autre. */
    static between(wx, wy, wxTo, wyTo){
        if(wx === wxTo && wy === wyTo) return Direction.NONE;
        if(wx === wxTo) return wy > wyTo ? Direction.NORTH : Direction.SOUTH;
        if(wy === wyTo) return wx < wxTo ? Direction.EAST : Direction.WEST;
        if(wx > wxTo) return wy > wyTo ? Direction.NORTH_WEST : Direction.SOUTH_WEST;
        return wy > wyTo ? Direction.NORTH_EAST : Direction.SOUTH_EAST;
    }
}

/**
 * Le pas en cours d'une entité : la case qu'elle quitte, celle où elle va, et
 * l'avancement entre les deux — 0 au moment où elle s'élance, 1 quand elle
 * arrive.
 *
 * C'est le seul objet dont la vue a besoin pour dessiner un personnage en
 * train de marcher : elle demande la position écran des deux cases et laisse
 * le pas placer le sprite entre les deux.
 */
export class Stride{

    #from = null;
    #to = null;
    #ratio = 0;

    constructor(from, to, ratio = 0){
        this.#from = from;
        this.#to = to;
        this.#ratio = ratio;
    }

    get from(){ return this.#from; }
    get to(){ return this.#to; }
    get ratio(){ return this.#ratio; }

    /** Longueur du pas au sol : une diagonale vaut √2, un pas droit vaut 1. */
    get length(){ return this.#from.ground(this.#to); }
    /** Vers où l'entité se tourne pendant ce pas. */
    get direction(){
        return Direction.between(this.#from.x, this.#from.y, this.#to.x, this.#to.y);
    }
    /** Position intermédiaire entre deux points, au prorata de l'avancement. */
    between(from, to){
        return new Point(from.x + (to.x - from.x) * this.#ratio,
                         from.y + (to.y - from.y) * this.#ratio);
    }
    /**
     * Pied dans le monde au prorata du pas.
     * La case logique est déjà l'arrivée ; le peintre accroche le sprite ici.
     */
    at(){
        const from = this.#from;
        const to = this.#to;
        const ratio = this.#ratio;
        return new Location(
            from.x + (to.x - from.x) * ratio,
            from.y + (to.y - from.y) * ratio,
            from.z + (to.z - from.z) * ratio
        );
    }
}

/**
 * Le carnet de route d'une entité : le trajet qu'elle suit, à quelle allure,
 * et où elle en est.
 *
 * path : les cases traversées, du départ à l'arrivée.
 * speed  : durée d'un pas d'une case, en millisecondes.
 * index  : le pas en cours, 0 étant le premier.
 * step   : millisecondes déjà écoulées dans ce pas-là.
 * adjustment : le point visé dans la dernière case, en % de sizeCase.
 *
 * progress(elapsed, entity) consomme le temps et pose la case, la direction,
 * le décalage et la fin de trajet sur l'entité. Entity.tick lui délègue tout le déplacement.
 */
export class EntityMove{

    static type = "EntityMove";
    static version = 1;

    #id = 0;
    #path = [];
    #speed = 500;
    #index = 0;
    #step = 0;
    #sprite = null;
    #adjustment = new Adjustment();
    //costs : le coût de chaque pas (longueur × terrain), joint au trajet par Pathfinding. Vide : la longueur seule.
    #costs = [];

    constructor(){
        if(arguments.length > 0) throw new Error('EntityMove takes no options: use FactoryWorld.instance.create');
    }

    get id(){ return this.#id; }
    set id(value){ this.#id = value; }
    get path(){ return this.#path; }
    set path(value){ this.#path = value; }
    get speed(){ return this.#speed; }
    set speed(value){ this.#speed = value; }
    get index(){ return this.#index; }
    set index(value){ this.#index = value; }
    get step(){ return this.#step; }
    set step(value){ this.#step = value; }
    get sprite(){ return this.#sprite; }
    set sprite(value){ this.#sprite = value; }
    get adjustment(){ return this.#adjustment; }
    set adjustment(value){ this.#adjustment = value; }
    get costs(){ return this.#costs; }
    set costs(value){ this.#costs = value; }

    /** Y a-t-il un trajet en cours ? Un trajet d'une seule case n'en est pas un. */
    walking(){ return this.path.length > 1 && this.speed > 0; }
    /** La dernière case du trajet, ou null si le carnet est vide. */
    get destination(){ return this.path.length === 0 ? null : this.path[this.path.length - 1]; }

    /**
     * Prend un nouveau trajet, depuis le début.
     * Renvoie false s'il n'y a rien à parcourir (moins de deux cases, ou une
     * vitesse nulle) ; le carnet n'est alors pas touché.
     * costs : le coût de chaque pas, calculé par Pathfinding ; sans lui, la longueur du pas.
     */
    start(path, costs = null){
        if(!(path.length > 1 && this.speed > 0)) return false;
        this.path = path;
        this.costs = costs ?? [];
        this.index = 0;
        this.step = 0;
        return this.walking();
    }
    /** Range le carnet : plus de trajet en cours. */
    clear(){
        this.path = [];
        this.costs = [];
        this.index = 0;
        this.step = 0;
    }

    /**
     * Durée d'un pas, en millisecondes : la vitesse fois le coût du pas.
     * Le coût vient de Pathfinding (longueur du pas × terrain), le même que
     * celui qui a servi à choisir le chemin. Sans coût joint, la longueur
     * réelle du pas : une diagonale mesure √2 case, elle prend donc √2 fois
     * plus de temps. Sans cela un personnage accélère visiblement dès qu'il
     * marche en biais.
     */
    duration(index){
        if(index < 0 || index >= this.path.length - 1) return 0;
        const cost = this.costs[index] ?? Math.max(1, this.path[index].ground(this.path[index + 1]));
        return this.speed * cost;
    }

    /**
     * Millisecondes parcourues depuis le début du trajet.
     * Un pas en diagonale dure déjà √2 fois plus : ce temps suit la distance
     * parcourue, et une animation de marche qui le lit reste calée sur le sol.
     */
    walked(){
        let walked = this.step;
        for(let i = 0; i < this.index && i < this.path.length - 1; i++)
            walked += this.duration(i);
        return walked;
    }

    /** Millisecondes restantes jusqu'à la destination. */
    remaining(){
        let remaining = -this.step;
        for(let i = this.index; i < this.path.length - 1; i++)
            remaining += this.duration(i);
        return Math.max(0, remaining);
    }

    /** Le pas en cours, ou null si le trajet est fini ou inexistant. */
    stride(){
        if(!this.walking()) return null;
        if(this.index >= this.path.length - 1) return null;
        const duration = this.duration(this.index);
        return new Stride(this.path[this.index],
                          this.path[this.index + 1],
                          duration <= 0 ? 0 : this.step / duration);
    }

    /**
     * Fait progresser le trajet de elapsed millisecondes.
     * Pose la case logique et la direction sur l'entité (l'entité occupe déjà
     * la case visée ; le sprite rattrape via stride()).
     * Renvoie true si la case logique vient de changer, ou si le trajet finit.
     *
     * canStep(from, to) : facultatif, redemandé avant d'entrer dans chaque
     * nouvelle case, car le monde a pu changer depuis le calcul du trajet. S'il
     * répond non, l'entité s'arrête sur la case où elle se trouve et le carnet
     * est rangé ; c'est à l'appelant de chercher un autre chemin.
     */
    progress(elapsed, entity, canStep = null){
        if(!this.walking()) return false;
        if(!this.#allowed(entity, canStep)) return this.#halt(entity);

        const remaining = this.remaining();
        this.step += elapsed;

        // Une image lente peut franchir plusieurs cases d'un coup.
        let duration = this.duration(this.index);
        while(duration > 0 && this.step >= duration){
            this.step -= duration;
            this.index++;
            duration = this.duration(this.index);
            if(duration > 0 && !this.#allowed(entity, canStep)) return this.#halt(entity);
        }
        this.#glide(entity, remaining > 0 ? this.remaining() / remaining : 0);

        if(this.index >= this.path.length - 1){
            if(entity != null && this.destination !== null)
                entity.location.copy(this.destination);
            this.clear();
            return true;
        }

        const stride = this.stride();
        if(stride === null){
            if(entity != null && this.destination !== null)
                entity.location.copy(this.destination);
            this.clear();
            return true;
        }
        if(entity == null || entity.location.equals(stride.to)) return false;
        entity.direction = stride.direction;
        entity.location.copy(stride.to);
        return true;
    }

    // Le pas en cours peut-il commencer ? Une case où l'entité est déjà entrée
    // ne se redemande pas : la question ne se pose qu'une fois par case.
    #allowed(entity, canStep){
        if(canStep === null || entity == null) return true;
        const to = this.path[this.index + 1];
        if(entity.location.equals(to)) return true;
        return canStep(this.path[this.index], to);
    }

    // Arrêt sur la case atteinte : le pas refusé ne commence pas.
    #halt(entity){
        if(entity != null) entity.location.copy(this.path[this.index]);
        this.clear();
        return true;
    }

    /** Rapproche le décalage de l'entité du point visé. kept : la part d'écart qui reste. */
    #glide(entity, kept){
        if(entity == null) return;
        const target = this.adjustment;
        const adjustment = entity.adjustment;
        adjustment.set(target.x + (adjustment.x - target.x) * kept,
                       target.y + (adjustment.y - target.y) * kept);
    }

    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.constructor.version;
        json.id = this.id;
        json.path = this.path.map(point => point.toJSON());
        json.speed = this.speed;
        json.index = this.index;
        json.step = this.step;
        json.sprite = this.sprite;
        json.adjustment = this.adjustment.toJSON();
        json.costs = this.costs.slice();
        return json;
    }

    /** Carnet vierge : une allure par défaut, et aucun trajet. Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur. */
    static empty(){ return new EntityMove(); }

    fromJSON(json){
        this.#check(json);
        if( json.id != null ) this.id = json.id;
        if( json.path != null ) this.path = json.path.map(point => new Location().fromJSON(point));
        if( json.speed != null ) this.speed = json.speed;
        if( json.index != null ) this.index = json.index;
        if( json.step != null ) this.step = json.step;
        if( json.sprite != null ) this.sprite = json.sprite;
        if( json.adjustment != null ) this.adjustment = new Adjustment().fromJSON(json.adjustment);
        if( json.costs != null ) this.costs = json.costs.slice();
    }

    /** Vérifie tout le JSON avant d'écrire : une valeur fautive laisse le trajet intact. */
    #check(json){
        const label = 'entityMove';
        Check.number(json.id, { label: label + ' id' });
        if( json.path != null ){
            if(!Array.isArray(json.path)) throw new Error(label + ' path must be a list: ' + Check.show(json.path));
            json.path.forEach((point, i) => Location.check(point, { integer: true, label: label + ' path[' + i + ']' }));
        }
        Check.number(json.speed, { min: 0, label: label + ' speed' });
        Check.number(json.index, { integer: true, min: 0, label: label + ' index' });
        Check.number(json.step, { min: 0, label: label + ' step' });
        Check.text(json.sprite, { label: label + ' sprite' });
        if( json.costs != null ){
            if(!Array.isArray(json.costs)) throw new Error(label + ' costs must be a list: ' + Check.show(json.costs));
            json.costs.forEach((cost, i) => Check.number(cost, { min: Cube.minWalkCost, label: label + ' costs[' + i + ']' }));
        }
        if( json.adjustment != null ) Adjustment.check(json.adjustment, { label: label + ' adjustment' });
    }
}
