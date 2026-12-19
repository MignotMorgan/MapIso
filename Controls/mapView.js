import { Control } from 'Control/control.js';
import { Case } from '../case.js';
import { EntityDraw } from '../entityDraw.js';
import { Point, Location, CasePoint } from '../point.js';
import { Projector } from '../projector.js';
import { Selection } from '../selection.js';

export class MapView extends Control{
    //keepWalls : faux, les murs du bord d'une pièce partent avec son plafond ; vrai, ils restent visibles
    #keepWalls = false;
    //following : la caméra colle à l'entité sélectionnée (le pan milieu l'éteint)
    #following = true;

    // Carte voxel (cubes + joueurs + PNJ). Remplace l'ancien PageInfo.Map.
    #worldMap = null;
    //entities : PNJ / objets propres à cette vue (en plus de worldMap.entities). Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur.
    #entities = [];
    //entityDraws : Tableau optimisé des entités pour l'affichage
    #entityDraws = [];
    //playerDraws : vues écran des joueurs
    #playerDraws = [];
    //openRooms : pièces dont la vue a levé le toit
    #openRooms = [];
    //roomsFrom : la case d'où openRooms a été calculé
    #roomsFrom = new Location();
    //roomRevisionDrawn : révision des pièces au dernier calcul de openRooms
    #roomRevisionDrawn = NaN;
    //createCubes : Flag indiquant qu'il faut traiter de nouveaux cubes
    #createCubes = false;
    //rebuildEntityDraws : il faut recréer les EntityDraw (carte, zoom, sprites)
    #rebuildEntityDraws = true;
    //entityRevisionDrawn : révision des personnages et entités au dernier createEntityDraws
    #entityRevisionDrawn = -1;

    //casePoint : case survolée sur la grille isométrique
    #casePoint = new CasePoint();
    //strideCycle : nombre de cases parcourues pendant un cycle de l'animation de marche.
    #strideCycle = 2;
    //standCycle : durée d'un cycle de l'animation d'arrêt, en millisecondes.
    #standCycle = 2000;
    /**
     * location : point du monde affiché au coin HAUT-GAUCHE de la vue.
     * Le champ de vision s'ouvre ensuite vers la droite et vers le bas, en
     * losange. Utiliser moveTo() pour la déplacer, afin que la vue se recalcule.
     */
    #location = new Location();
    #panState = {adjustment: new Point()};
    #sizeCase = 0;
    #caseCount = 10;
    //caseCountMin, caseCountMax : les bornes du zoom (caseCount)
    #caseCountMin = 6;
    #caseCountMax = 45;
    #modified = false;
    //lastRow : la dernière rangée (x + y) de la grille, calculée d'après la hauteur de la vue
    #lastRow = 0;
    //built : la taille de la vue quand la grille a été faite ; si elle change, la grille est refaite
    #built = {width:NaN, height:NaN};
    //cases : Tableau des cases 3D visibles à l'écran
    #cases = [];
    //casesByKey : les mêmes cases, rangées par coordonnées pour que findCase réponde sans parcourir le tableau
    #casesByKey = new Map();
    //rowEnds : la dernière case de chaque rangée (x + y), celle après laquelle se peignent les sprites de la rangée
    #rowEnds = new Map();
    //maxZ : Niveau maximum d'affichage en profondeur (altitude)
    #maxZ = 10;
    //floorsDefault : textures dessinées sous les cases vides (repère de l'éditeur)
    #floorsDefault = [];
    //adjusted : si vrai, l'offset sous-case des entités décale leur sprite
    #adjusted = true;
    // Repères du dernier remplissage, pour ne recalculer les colonnes qu'en cas de changement.
    #drawn = {x:NaN, y:NaN, z:NaN, maxZ:-1, keepWalls:-1, revision:-1};
    // Dernière origine écran des cases : si le contrôle bouge, les sols doivent suivre.
    #placed = {x:NaN, y:NaN, sizeCase:0};
    #projector = null;
    #selection = null;

    constructor(){
        super();
        this.#projector = new Projector(this);
        this.#selection = new Selection(this);
    }

    initialize(){
        super.initialize();
        this.customTheme().background.color = "transparent";
        this.customTheme().background.rectangle.lineWidth = 0;
        this.rebuild();
    }
    /**
     * Un tour de boucle : on ne refait que ce qui a changé.
     * Les colonnes de cubes ne bougent que si la caméra ou la carte bouge ;
     * les entités, elles, sont replacées à chaque image puisqu'elles marchent.
     */
    tick(){
        super.tick();
        if(this.#modified || this.#resized())
            this.rebuild();

        this.#refreshRooms();

        // La caméra d'abord : sinon createCubes se fait sur l'ancienne
        // location, et l'image suivante recolle — un glitch d'une frame.
        if(this.#following) this.followSelected();

        if(this.viewChanged()) this.#createCubes = true;
        if(this.#createCubes){
            this.createCubes();
            this.#createCubes = false;
        }
        const entityRevision = this.#worldMap === null ? -1 : this.#worldMap.entityRevision;
        if(this.#rebuildEntityDraws || this.#entityRevisionDrawn !== entityRevision){
            this.createEntityDraws();
            this.#rebuildEntityDraws = false;
        }
        this.placeCases();
        this.placeEntityDraws();
    }
    /**
     * Le monde avance dans sa propre boucle : la vue constate elle-même qu'il
     * faut revoir les pièces (autre case, sélection disparue, pièces modifiées).
     */
    #refreshRooms(){
        const entity = this.selectedEntity();
        const revision = this.#worldMap === null ? -1 : this.#worldMap.roomRevision;
        const same = entity === null ? this.#openRooms.length === 0 : entity.location.equals(this.#roomsFrom);
        if(same && this.#roomRevisionDrawn === revision) return;
        this.#roomRevisionDrawn = revision;
        this.openRoomsFromSelected();
    }
    /** La caméra, le mode d'affichage ou la carte ont-ils changé depuis le dernier remplissage ? */
    viewChanged(){
        const drawn = this.#drawn;
        const location = this.#location;
        const revision = this.#worldMap === null ? -1 : this.#worldMap.revision;
        if(drawn.x === location.x && drawn.y === location.y && drawn.z === location.z
            && drawn.maxZ === this.#maxZ && drawn.keepWalls === this.#keepWalls
            && drawn.revision === revision) return false;
        drawn.x = location.x;
        drawn.y = location.y;
        drawn.z = location.z;
        drawn.maxZ = this.#maxZ;
        drawn.keepWalls = this.#keepWalls;
        drawn.revision = revision;
        return true;
    }
    /** Déplace la caméra. Le monde sous la vue est recalculé au prochain tour. */
    moveTo(wx, wy, wz = this.#location.z){
        this.#location.set(wx, wy, wz);
        this.#createCubes = true;
    }
    /**
     * Glisse la carte de (dx, dy) pixels. L'offset passe par panState
     * (le projecteur), puis se convertit en cases dès qu'il dépasse une maille.
     */
    pan(dx, dy){
        const adjustment = this.#panState.adjustment;
        adjustment.x += dx ?? 0;
        adjustment.y += dy ?? 0;
        this.#foldPan();
    }
    /** Place un point du monde au centre de la vue. Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur. */
    lookAt(wx, wy, wz = this.#location.z){
        this.#centerOn(this.screenFromLocation(wx, wy, wz));
    }
    /** Caméra sur l'entité choisie : le sprite interpolé, pas la case logique. */
    followSelected(){
        const entity = this.selectedEntity();
        if(entity === null) return;
        const stride = entity.stride();
        const screen = stride === null
            ? this.screenFromLocation(entity.x, entity.y, entity.z)
            : stride.between(
                this.screenFromLocation(stride.from.x, stride.from.y, stride.from.z),
                this.screenFromLocation(stride.to.x, stride.to.y, stride.to.z));
        this.#centerOn(screen);
    }
    /**
     * Recale pour que ce point écran tombe au centre du contrôle.
     * Le centre est le rectangle du MapView, pas origin() : sinon l'offset
     * de pan est déjà dans la cible, l'erreur revient chaque image et la
     * caméra tremble.
     */
    #centerOn(screen){
        const rect = this.rectangle.rectangleBackground();
        const dx = rect.x + rect.width / 2 - screen.x;
        const dy = rect.y + rect.height / 2 - screen.y;
        if(dx * dx + dy * dy < 1e-4) return;
        this.pan(dx, dy);
    }
    /**
     * Un décalage écran trop grand devient un déplacement de location :
     * les cubes hors vue se chargent, le reste (panState) reste un sous-case.
     */
    #foldPan(){
        const sizeCase = this.#sizeCase;
        if(!(sizeCase > 0)) return;
        const adjustment = this.#panState.adjustment;
        const shiftX = Math.round((-adjustment.x - 2 * adjustment.y) / (2 * sizeCase));
        const shiftY = Math.round((adjustment.x - 2 * adjustment.y) / (2 * sizeCase));
        if(shiftX === 0 && shiftY === 0) return;
        this.moveTo(this.#location.x + shiftX, this.#location.y + shiftY);
        adjustment.x -= sizeCase * (shiftY - shiftX);
        adjustment.y += (sizeCase / 2) * (shiftX + shiftY);
    }
    get casePoint(){ return this.#casePoint; }
    // On recopie dans le point existant : la vue garde le sien, personne ne
    // peut lui glisser un objet d'une autre forme à la place.
    set casePoint(value){ this.#casePoint.copy(value); }
    get location(){ return this.#location; }
    get projector(){ return this.#projector; }
    get selection(){ return this.#selection; }
    get panState(){ return this.#panState; }
    get sizeCase(){ return this.#sizeCase; }
    get caseCount(){ return this.#caseCount; }
    /** La dernière rangée (x + y) de la grille : assez pour couvrir toute la hauteur de la vue. */
    get lastRow(){ return this.#lastRow; }
    set caseCount(value){ this.#caseCount = this.#setCaseCount(value); }

    get cases(){ return this.#cases; }
    get maxZ(){ return this.#maxZ; }
    set maxZ(value){ this.#maxZ = value; }
    get floorsDefault(){ return this.#floorsDefault; }
    set floorsDefault(value){ this.#floorsDefault = value; }
    get adjusted(){ return this.#adjusted; }
    set adjusted(value){ this.#adjusted = !!value; this.#rebuildEntityDraws = true; }


    get following(){ return this.#following; }
    set following(value){ this.#following = !!value; }
    get keepWalls(){ return this.#keepWalls; }
    set keepWalls(value){ this.#keepWalls = !!value; }
    get selected(){ return this.#selection.selected; }
    get target(){ return this.#selection.target; }
    get selectedMulti(){ return this.#selection.selectedMulti; }
    get selectedMouse(){ return this.#selection.selectedMouse; }
    get worldMap(){ return this.#worldMap; }
    /** Brancher une carte suffit : la vue se remplit toute seule au tour suivant. */
    set worldMap(value){
        this.#worldMap = value;
        this.#openRooms = [];
        this.#roomRevisionDrawn = NaN;
        this.#createCubes = true;
        this.#rebuildEntityDraws = true;
    }
    get entities(){ return this.#entities; }
    get entityDraws(){ return this.#entityDraws; }
    get playerDraws(){ return this.#playerDraws; }
    get openRooms(){ return this.#openRooms; }
    get rebuildEntityDraws(){ return this.#rebuildEntityDraws; }

    invalidate(){ this.#modified = true; }
    rebuild(){
        const before = this.#sizeCase;
        this.#sizeCase = this.sizeCaseFrame();
        if(before > 0) this.#zoomOnCenter(before, this.#sizeCase);
        const origin = this.origin();
        this.#built.width = origin.width;
        this.#built.height = origin.height;
        this.createCases();
        this.#modified = false;
        this.#createCubes = true;
        this.#rebuildEntityDraws = true;   // la taille des sprites dépend de sizeCase
    }

    /**
     * Le zoom, borné entre caseCountMin et caseCountMax : au-delà, la grille
     * grossit comme le carré de caseCount et chaque image coûte d'autant.
     * Une valeur qui n'est pas un nombre fini garde le zoom actuel. La grille est
     * refaite au prochain tour.
     */
    #setCaseCount(value){
        this.invalidate();
        if(!Number.isFinite(value)) return this.#caseCount;
        return Math.min(this.#caseCountMax, Math.max(this.#caseCountMin, Math.round(value)));
    }
    /** Vrai si la vue a changé de taille depuis la dernière grille, même sans invalidate(). */
    #resized(){
        const origin = this.origin();
        return origin.width !== this.#built.width || origin.height !== this.#built.height;
    }
    /**
     * La dernière rangée qui peut encore se voir en bas de la vue. Une rangée
     * descend d'une demi-case : il en faut 2 × hauteur / sizeCase, plus deux.
     * Le pan replié remonte la grille d'une demi-case au plus (une rangée), et
     * un volume ou un mur dépasse d'une case au-dessus de son losange (deux
     * rangées, dont une déjà couverte par le losange lui-même).
     */
    #lastRowFor(height){
        if(!(this.#sizeCase > 0)) return 0;
        // - 1e-9 absorbe l'arrondi : 2 × 500 / (1000 / 60) ne doit pas donner 61.
        return Math.max(0, Math.ceil(2 * height / this.#sizeCase - 1e-9)) + 2;
    }
    /**
     * Garde au centre de la vue le point qu'on y voyait. Tout point de l'écran
     * est à origin() plus une distance proportionnelle à la taille d'une case :
     * changer de zoom, c'est multiplier par after / before la distance entre
     * le centre et l'origine, puis la ranger dans panState.
     */
    #zoomOnCenter(before, after){
        const rect = this.rectangle.rectangleBackground();
        const origin = this.origin();
        const centerX = rect.x + rect.width / 2;
        const centerY = rect.y + rect.height / 2;
        const ratio = after / before;
        const x = centerX - after - (centerX - origin.x - before) * ratio;
        const y = centerY - (centerY - origin.y) * ratio;
        this.#panState.adjustment.set(x - rect.x, y - rect.y);
        this.#foldPan();
    }

    newCase(cx, cy){
        const c = new Case(cx, cy);
        c.screen = this.screenFromCase(cx, cy);
        return c;
    }
    sizeCaseFrame(){
        return (this.origin().width / this.caseCount) / 2;
    }
    origin(){ return this.#projector.origin(); }
    mouseFromScreen(){ return this.#projector.mouseFromScreen(); }
    caseFromMouse(){ return this.#projector.caseFromMouse(); }
    caseFromScreen(sx, sy){ return this.#projector.caseFromScreen(sx, sy); }
    screenFromCase(cx, cy){ return this.#projector.screenFromCase(cx, cy); }
    caseFromLocation(wx, wy, wz){ return this.#projector.caseFromLocation(wx, wy, wz); }
    screenFromLocation(wx, wy, wz){ return this.#projector.screenFromLocation(wx, wy, wz); }
    /**
     * La grille des cases de la vue : les colonnes (x - y) vont de -2 à
     * 2 × caseCount et couvrent la largeur ; les rangées (x + y) vont de -2
     * à lastRow et couvrent la hauteur, quelle que soit la forme de la vue.
     */
    createCases(){
        const lastColumn = this.caseCount*2;
        const lastRow = this.#lastRowFor(this.origin().height);
        this.#lastRow = lastRow;
        const limit = Math.max(lastColumn, lastRow) + 2;
        this.#cases = [];
        for(let x = -limit; x <= limit; x++){
            for(let y = -limit; y <= limit; y++){
                if(x - y >= -2 && x + y >= -2 && x - y <= lastColumn && x + y <= lastRow){
                    const c = this.newCase(x, y);
                    this.cases.push(c);
                }
            }
        }
        // Fond → avant (x+y), puis gauche → droite (x-y) sur une même diagonale.
        this.cases.sort((a, b) => {
            const depth = (a.x + a.y) - (b.x + b.y);
            if(depth !== 0) return depth;
            return (a.x - a.y) - (b.x - b.y);
        });
        this.#casesByKey = new Map();
        for(let i = 0; i < this.cases.length; i++)
            this.#casesByKey.set(this.cases[i].x + "," + this.cases[i].y, this.cases[i]);
        // Le tableau est trié : la dernière case rencontrée d'une rangée est celle de droite.
        this.#rowEnds = new Map();
        for(let i = 0; i < this.cases.length; i++)
            this.#rowEnds.set(this.cases[i].x + this.cases[i].y, this.cases[i]);
        this.#placed.x = NaN;
        this.#placed.y = NaN;
    }

    /**
     * Recale chaque case sur le rectangle actuel du contrôle.
     * createCases ne le fait qu'une fois : un déplacement de MapView
     * change origin() sans recréer la grille, donc les sols resteraient
     * collés à l'ancienne origine alors que les entités, replacées
     * chaque image, suivraient le contrôle.
     */
    placeCases(){
        const origin = this.origin();
        const placed = this.#placed;
        if(placed.x === origin.x && placed.y === origin.y && placed.sizeCase === this.#sizeCase)
            return;
        placed.x = origin.x;
        placed.y = origin.y;
        placed.sizeCase = this.#sizeCase;

        for(let i = 0; i < this.#cases.length; i++){
            const c = this.#cases[i];
            c.screen = this.screenFromCase(c.x, c.y);
        }
    }


    
    /**
     * Remplit chaque case visible avec la colonne de cubes monde.
     * wx/wy : origine caméra + offset case, moins z caméra (parallaxe).
     * À z croissant on ajoute z à x et y : un étage « recule » en iso.
     */
    createCubes()
    {
        if(this.worldMap === null) return;
        for(let i = 0; i < this.cases.length; i++)
        {
            const c = this.cases[i];
            c.cubes = [];
            const wx = this.location.x + c.x - this.location.z;
            const wy = this.location.y + c.y - this.location.z;
            let cube;

            for (let z = 0; z <= this.maxZ; z++)
            {
                cube = this.findCube(wx + z, wy + z, z);
                if(cube !== null && !this.hidesCeiling(cube.x, cube.y, cube.z))
                        c.cubes[c.cubes.length] = cube;
            }

        }
    }

    /** PNJ et objets : ceux de la carte, plus ceux propres à cette vue. */
    npcs(){
        const npcs = this.worldMap === null ? [] : this.worldMap.entities;
        if(this.#entities.length === 0) return npcs;
        return npcs.concat(this.#entities);
    }

    /**
     * Construit la vue écran des entités (taille du sprite, ancrage).
     * Opération lourde : on ne la refait qu'au changement de carte ou de zoom,
     * pas à chaque image.
     */
    createEntityDraws(){
        this.#entityRevisionDrawn = this.worldMap === null ? -1 : this.worldMap.entityRevision;
        const sizeCase = this.sizeCase;
        const players = this.worldMap === null ? [] : this.worldMap.players;
        const npcs = this.npcs();

        this.#playerDraws = [];
        for(let i = 0; i < players.length; i++)
            if(players[i] != null)
                this.#playerDraws[this.#playerDraws.length] = new EntityDraw(players[i], sizeCase, this.#adjusted);

        this.#entityDraws = [];
        for(let i = 0; i < npcs.length; i++)
            if(npcs[i] != null)
                this.#entityDraws[this.#entityDraws.length] = new EntityDraw(npcs[i], sizeCase, this.#adjusted);
    }

    /**
     * Range chaque sprite, tranche par tranche, dans les cases où il se peint.
     * Le monde a déjà tick : ici on ne fait que l'écran.
     */
    placeEntityDraws(){
        for(let i = 0; i < this.#cases.length; i++)
            this.#cases[i].slices = [];

        const feet = [];
        this.placeDraws(this.#playerDraws, feet);
        this.placeDraws(this.#entityDraws, feet);
        // Entre sprites, l'ordre du peintre : fond → avant (x+y), puis gauche → droite (x-y).
        // Un étage de plus recule le sprite d'une case en x et en y : on compare à étage égal.
        feet.sort((a, b) => {
            const depth = (a.x + a.y + 2 * a.draw.z) - (b.x + b.y + 2 * b.draw.z);
            if(depth !== 0) return depth;
            return (a.x - a.y) - (b.x - b.y);
        });
        for(let i = 0; i < feet.length; i++)
            this.#placeSlices(feet[i].draw, feet[i].x, feet[i].y);
    }
    /** Place chaque sprite à l'écran et note où sont ses pieds, dans feet. */
    placeDraws(draws, feet){
        for(let i = 0; i < draws.length; i++){
            const draw = draws[i];
            const entity = draw.entity;
            // Hors de toute case, l'entité n'est ni peinte ni cliquable.
            if(this.hidesCeiling(entity.x, entity.y, entity.z)) continue;

            const stride = entity.stride();
            if(stride === null){
                draw.toScreen(this.screenFromLocation(entity.x, entity.y, entity.z));
                draw.z = entity.z;
                this.#animate(draw, entity, stride);
                feet[feet.length] = this.#foot(draw, this.caseFromLocation(entity.x, entity.y, entity.z));
            } else {
                // Pieds interpolés en x,y ; la hauteur du peintre suit le pas : voir #strideZ.
                draw.toScreen(stride.between(
                    this.screenFromLocation(stride.from.x, stride.from.y, stride.from.z),
                    this.screenFromLocation(stride.to.x, stride.to.y, stride.to.z)));
                draw.z = this.#strideZ(stride);
                this.#animate(draw, entity, stride);
                feet[feet.length] = this.#foot(draw, stride.between(
                    this.caseFromLocation(stride.from.x, stride.from.y, stride.from.z),
                    this.caseFromLocation(stride.to.x, stride.to.y, stride.to.z)));
            }
        }
    }
    /**
     * Remplit l'état d'animation du sprite depuis le modèle, à chaque image :
     * l'EntityDraw repart de zéro au zoom, rien n'y est accumulé.
     * En marche : la direction du pas, et le temps parcouru depuis le début du
     * trajet ; un cycle couvre #strideCycle cases.
     * À l'arrêt : la dernière direction, et l'horloge du monde pour l'animation
     * d'arrêt (spriteStand). Sans elle, l'animation de marche reste sur sa
     * première image.
     */
    #animate(draw, entity, stride){
        const state = draw.animState;
        if(stride === null){
            state.direction = entity.direction;
            state.time = this.worldMap === null ? 0 : this.worldMap.time;
            state.speed = entity.spriteStand == null ? 0 : this.#standCycle;
        } else {
            state.direction = stride.direction;
            state.time = entity.entityMove.walked();
            state.speed = entity.entityMove.speed * this.#strideCycle;
        }
    }
    /**
     * La hauteur à laquelle le peintre range le sprite pendant un pas.
     * À plat, c'est l'étage du pas. Entre deux étages, le sprite change de
     * hauteur pendant la moitié du pas qui se fait du côté de la case basse,
     * et reste à l'étage du haut pendant l'autre moitié. Le sol de la case
     * haute ne le recouvre donc jamais, et il passe sans à-coup derrière ou
     * devant la marche.
     */
    #strideZ(stride){
        const from = stride.from.z;
        const to = stride.to.z;
        if(from === to) return to;
        // low : l'avancement compté depuis la case basse, 0 en bas, 1 en haut.
        const low = to > from ? stride.ratio : 1 - stride.ratio;
        return Math.min(from, to) + Math.abs(to - from) * Math.min(1, 2 * low);
    }
    /**
     * Les pieds du sprite en unités de case, sans arrondi : le point c, plus le
     * décalage du sprite. Le décalage est en % de sizeCase à l'écran ; sur le
     * losange, 100 % en x comme 50 % en y valent une demi-case sur chaque axe.
     */
    #foot(draw, c){
        const foot = {draw: draw, x: c.x, y: c.y};
        if(draw.adjusted){
            const adjustment = draw.adjustment;
            foot.x += adjustment.x / 200 + adjustment.y / 100;
            foot.y += adjustment.y / 100 - adjustment.x / 200;
        }
        return foot;
    }
    /**
     * Range les tranches du sprite dans les cases où elles se peignent. Ses
     * pieds sont en (x, y), en unités de case. Il se peint à la fin de la rangée
     * (x + y) de la case la plus au fond qu'il touche : après tout ce qui est
     * derrière lui, avant tout ce qui est devant. L'étage du dessus se dessine
     * une case plus loin vers le fond, soit deux rangées.
     * Entre deux étages, les tranches partent de l'étage du dessous : le même
     * point de l'écran y est plus à l'avant, de la part d'étage déjà montée.
     */
    #placeSlices(draw, x, y){
        // Pieds hors de la vue : le sprite n'est ni peint ni cliquable, sauf
        // s'ils sont sous la grille et que le haut du sprite entre dans la vue.
        const c = this.findCase(Math.round(x), Math.round(y)) ?? this.#belowGrid(draw, x, y);
        if(c === null) return;

        const slices = draw.slices(this.#maxZ);
        // La marge rattrape l'arrondi des calculs : posé pile sur une case, le
        // sprite ne touche pas celle de derrière.
        const lift = draw.z - Math.floor(draw.z);
        const row = Math.floor(x + lift + 1e-9) + Math.floor(y + lift + 1e-9);
        let target = this.#rowEnds.get(c.x + c.y);
        for(let i = 0; i < slices.length; i++){
            // Au bord haut de la vue la rangée manque : la tranche reste avec celle du dessous.
            target = this.#rowEnds.get(row - 2 * i) ?? target;
            target.slices[target.slices.length] = slices[i];
        }
    }

    /**
     * La grille ne dépasse le bas de la vue que d'une rangée, mais un sprite
     * haut dont les pieds sont plus bas peut encore y entrer par le haut. Il
     * se range alors dans la dernière case de la grille, la plus à l'avant :
     * il se peint après tout ce qu'elle contient, car il est devant.
     */
    #belowGrid(draw, x, y){
        const last = this.#cases[this.#cases.length - 1];
        if(last === undefined || Math.round(x) + Math.round(y) <= last.x + last.y) return null;
        const view = this.rectangle.rectangleBackground();
        return draw.screen.y < view.y + view.height ? last : null;
    }

    select(id){
        const entity = this.#selection.select(id);
        if(entity !== null) this.#following = true;
        return entity;
    }
    moveSelectedTo(cube){ return this.#selection.moveSelectedTo(cube); }
    onTarget(){ this.#selection.onTarget(); }
    selectedEntity(){ return this.#selection.selectedEntity(); }
    // Le rectangle de multi-sélection : tracé au bouton gauche glissé (MouseMapView).
    selectedMultiDown(from = null){ this.#selection.selectedMultiDown(from); }
    selectedMultiUp(){ this.#selection.selectedMultiUp(); }
    selectedMultiMove(){ this.#selection.selectedMultiMove(); }
    paintedDraws(){ return this.#selection.paintedDraws(); }
    // Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur.
    // La visée à portée (onSelectedMouse), selectedTarget et containsEntity.
    onSelectedMouse(){ this.#selection.onSelectedMouse(); }
    selectedTarget(){ return this.#selection.selectedTarget(); }
    containsEntity(entity, wx, wy, wz){ return this.#selection.contains(entity, wx, wy, wz); }

    /**
     * Recalcule les pièces dont il faut masquer le plafond, d'après l'entité
     * sélectionnée. Aucune sélection = on remet tous les plafonds.
     */
    openRoomsFromSelected(){
        const entity = this.selectedEntity();
        if(entity === null){
            this.#openRooms = [];
            this.#createCubes = true;
        }
        else this.openRoomsFrom(entity.x, entity.y, entity.z);
    }
    /** Pièces contenant ce point : c'est la carte qui sait, on lui demande. */
    openRoomsFrom(wx, wy, wz){
        this.#openRooms = this.worldMap === null ? [] : this.worldMap.findRooms(wx, wy, wz);
        this.#roomsFrom.set(wx, wy, wz);
        this.#createCubes = true;
    }
    /** Ce cube fait-il partie d'un plafond à masquer ? keepWalls garde la rangée du bord, celle des murs. */
    hidesCeiling(wx, wy, wz){
        for(let i = 0; i < this.#openRooms.length; i++)
            if(this.#openRooms[i].hides(wx, wy, wz, this.#keepWalls ? 1 : 0)) return true;
        return false;
    }
    /**
     * Cube du monde. On demande à la carte au lieu de fouiller sa grille :
     * MapView ignore ainsi comment les cubes sont rangés, et pourra afficher
     * aussi bien une carte unique qu'un assemblage de cartes.
     */
    findCube(wx, wy, wz){
        if(this.worldMap === null) return null;
        return this.worldMap.findCube(wx, wy, wz);
    }
    /** Ce point fait-il partie du monde ? (différent de « la donnée est chargée »). Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur. */
    inWorld(wx, wy, wz, worldMap = this.worldMap){
        if(worldMap === null) return false;
        return worldMap.contains(wx, wy, wz);
    }
    /** Case du viewport (losange affiché), pas un cube monde. */
    findCase(cx, cy){
        return this.#casesByKey.get(cx + "," + cy) ?? null;
    }
    /** Monde → case visible, via le projecteur (même parallaxe que l'écran). */
    findCaseLocation(wx, wy, wz){
        const casePoint = this.#projector.caseFromLocation(wx, wy, wz);
        return this.findCase(casePoint.x, casePoint.y);
    }
    /** Habitants de la carte d'abord, puis les entités propres à cette vue. */
    findEntity(id){
        if(id == null || id === "") return null;

        if(this.worldMap !== null){
            const entity = this.worldMap.findEntity(id);
            if(entity !== null) return entity;
        }

        for(let i = 0; i < this.entities.length; i++)
            if(this.entities[i] !== null && this.entities[i].id === id)
                return this.entities[i];
    
        return null;
    }

}
