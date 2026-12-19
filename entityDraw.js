import { Point } from './point.js';
import { AnimState } from './Animations/animState.js';

/**
 * Vue écran d'une Entity : le rectangle où son sprite est dessiné.
 * Aucune logique de monde ici — la position, l'orientation et le trajet
 * appartiennent à l'entité, ce dessin ne fait que les traduire en pixels.
 *
 * sizeCase : la hauteur d'un losange en pixels, la moitié de sa largeur (MapView.sizeCase).
 * width/height du dessin = taille du sprite, pas le volume voxel
 * (celui-là, c'est entity.width / entity.height).
 *
 * Appel type : new EntityDraw(entity, mapView.sizeCase, adjusted)
 * puis toScreen(...) avec le point renvoyé par mapView.screenFromLocation.
 */
export class EntityDraw{

    #entity = null;
    #width = 0;
    #height = 0;
    #sizeCase = 0;
    #adjusted = false;
    #screen = new Point();
    // z du peintre cette image : pieds interpolés, pas forcément entity.z.
    #z = 0;
    // Lecture des animations de cette entité : direction, temps, vitesse.
    #animState = new AnimState();

    constructor(entity, sizeCase, adjusted = false){
        this.#entity = entity;
        // Sprite iso 2:1 : largeur = 2 cubes × volume, hauteur = hauteur voxel + profondeur.
        this.#width = sizeCase * 2 * entity.width;
        this.#height = sizeCase * entity.height + sizeCase * entity.width;
        this.#sizeCase = sizeCase;
        this.#adjusted = !!adjusted;
        this.#z = entity.z;
        this.toScreen(new Point());
    }

    get entity(){ return this.#entity; }
    get id(){ return this.#entity.id; }
    get width(){ return this.#width; }
    get height(){ return this.#height; }
    get sizeCase(){ return this.#sizeCase; }
    get adjusted(){ return this.#adjusted; }
    get screen(){ return this.#screen; }
    get animState(){ return this.#animState; }
    set screen(value){ this.#screen.copy(value); }

    // On lit ces valeurs chez l'entité plutôt que d'en garder une copie, qui se
    // périmerait dès qu'elle bouge.
    get location(){ return this.#entity.location; }
    get x(){ return this.#entity.x; }
    get y(){ return this.#entity.y; }
    get z(){ return this.#z; }
    set z(value){ this.#z = value ?? 0; }
    get sprite(){ return this.#entity.sprite; }
    get canMove(){ return this.#entity.canMove; }
    get adjustment(){ return this.#entity.adjustment; }
    get direction(){ return this.#entity.direction; }
    set direction(value){ this.#entity.direction = value; }


    toScreen(screen){
        this.#screen.x = screen.x - (this.#width/2);
        this.#screen.y = screen.y - this.#height + (this.#width/2);
        if(this.#adjusted){
            const adjustment = this.#entity.adjustment;
            this.#screen.x += this.#sizeCase * (adjustment.x / 100);
            this.#screen.y += this.#sizeCase * (adjustment.y / 100);
        }
    }

    /**
     * Découpe le sprite en tranches, une par étage qu'il traverse, des pieds
     * vers la tête. Rien ne se peint au-dessus de maxZ : la dernière tranche
     * prend alors tout le haut du sprite.
     * Pendant une montée, z tombe entre deux étages : les tranches partent de
     * l'étage du dessous, et le sprite en traverse un de plus.
     * Les bords sont calés sur les pixels : une découpe à cheval sur un pixel
     * estomperait le contour du sprite.
     */
    slices(maxZ){
        // floor : l'étage du dessous ; lift : la part d'étage déjà montée, 0 à l'arrêt.
        const floor = Math.floor(this.#z);
        const lift = this.#z - floor;
        const levels = Math.max(1, Math.ceil(this.#entity.height + lift));
        const count = Math.min(levels, maxZ - floor + 1);
        const slices = [];
        const x = Math.floor(this.#screen.x);
        const width = Math.ceil(this.#screen.x + this.#width) - x;
        let bottom = Math.ceil(this.#screen.y + this.#height);
        for(let level = 0; level < count; level++){
            const top = level === count - 1 ? Math.floor(this.#screen.y) : this.#cut(level + 1, lift);
            slices[level] = new EntitySlice(this, floor + level, x, top, width, bottom - top);
            bottom = top;
        }
        return slices;
    }

    /**
     * Ligne de l'écran où le sprite passe de l'étage level - 1 à l'étage level.
     * Les pieds sont au centre du losange de base, à un quart de largeur du bas
     * du rectangle ; chaque étage monte ensuite d'une case.
     * lift : la part d'étage déjà montée. Les lignes descendent d'autant. La
     * première descend plus vite : la tranche du bas va jusqu'au bas du losange,
     * sous les pieds, et doit avoir disparu quand ils atteignent l'étage du dessus.
     */
    #cut(level, lift){
        const feet = this.#screen.y + this.#height - this.#width / 4;
        const drop = level === 1 ? this.#sizeCase + this.#width / 4 : this.#sizeCase;
        return Math.round(feet - level * this.#sizeCase + lift * drop);
    }
}

/**
 * Une tranche d'un sprite : la part qui se peint avec un étage du monde.
 *
 * Un sprite plus haut qu'un cube traverse plusieurs étages. Peint d'un seul
 * bloc, il passerait tout entier devant, ou tout entier derrière, les cubes de
 * ces étages. Découpé, chaque morceau se peint au tour de son étage.
 *
 * z : l'étage avec lequel la tranche se peint.
 * x, y, width, height : le rectangle de l'écran où le sprite se voit.
 */
export class EntitySlice{

    #entityDraw = null;
    #z = 0;
    #x = 0;
    #y = 0;
    #width = 0;
    #height = 0;

    constructor(entityDraw, z, x, y, width, height){
        this.#entityDraw = entityDraw;
        this.#z = z;
        this.#x = x;
        this.#y = y;
        this.#width = width;
        this.#height = height;
    }

    get entityDraw(){ return this.#entityDraw; }
    get z(){ return this.#z; }
    get x(){ return this.#x; }
    get y(){ return this.#y; }
    get width(){ return this.#width; }
    get height(){ return this.#height; }
}