import { Core } from 'Control/core.js';
import { Draw } from 'Control/draw.js';
import { AnimCatalog } from '../../Animations/animCatalog.js';
import { AnimState } from '../../Animations/animState.js';

/**
 * Le peintre de la carte.
 *
 * Il ne decide de rien : il lit l'etat prepare par MapView (les cases, leurs
 * cubes, les sprites) et le pose a l'ecran, du fond vers l'avant.
 * Le Paint vient du FormView : un PaintFormView, déjà capable de losanges.
 */
// SELECTED_COLOR : la couleur du groupe choisi et du rectangle de sélection.
const SELECTED_COLOR = "#3cdc3c";

export class DrawMapView extends Draw {

    //showGrid / showCaseNumbers : repères de mise au point, à activer depuis l'éditeur.
    #showGrid = false;
    #showCaseNumbers = false;
    //showHover : losange rouge sur la case survolée.
    #showHover = true;
    //cubeState : state passé aux animations des cubes (temps du monde, vitesse du cube).
    //Un seul objet, réutilisé pour chaque case : rien n'est créé pendant le dessin.
    #cubeState = new AnimState();

    constructor(control){
        super(control);
    }

    get showGrid(){ return this.#showGrid; }
    set showGrid(value){ this.#showGrid = !!value; }
    get showCaseNumbers(){ return this.#showCaseNumbers; }
    set showCaseNumbers(value){ this.#showCaseNumbers = !!value; }
    get showHover(){ return this.#showHover; }
    set showHover(value){ this.#showHover = !!value; }

    draw(){
        const paint = this.paint;
        const rect = this.control.rectangle.rectangleBackground();
        paint.clipRectangle(rect.x, rect.y, rect.width, rect.height, () => {
            this.drawMap();
            if(this.#showGrid) this.drawGrid();
            if(this.#showCaseNumbers) this.drawCaseNumbers();
            this.drawSelected();
            this.drawSelectionRectangle();
            // Seulement quand la souris est sur la carte : sinon la dernière case survolée, ou (0, 0) au départ, resterait marquée.
            if(this.#showHover && Core.mousehover.control === this.control) this.drawHover(this.control.casePoint.x, this.control.casePoint.y);
        });
        super.draw();
    }

    /**
     * Le monde, du fond vers l'avant.
     *
     * On termine un étage partout avant de passer au suivant : ce qui est plus
     * haut est plus près de l'œil, donc peint après.
     * Dans un étage, tous les sols d'abord : un sol est à plat sous son étage,
     * il ne cache rien de ce qui s'y dresse, pas même un personnage qui déborde
     * de sa case. Puis les cases, déjà triées x+y puis x-y : un mur devant
     * cache ce qui est derrière au même z.
     */
    drawMap(){
        const mapview = this.control;
        if(mapview.worldMap === null) return;

        const paint = this.paint;
        const sizeCase = mapview.sizeCase;
        const cases = mapview.cases;
        const maxZ = mapview.maxZ;

        for(let z = 0; z <= maxZ; z++){
            for(let i = 0; i < cases.length; i++)
                this.drawFloorZ(paint, cases[i], z, sizeCase);
            for(let i = 0; i < cases.length; i++)
                this.drawCaseZ(paint, cases[i], z, sizeCase);
        }
    }

    /** Le sol de l'étage z sur cette case. */
    drawFloorZ(paint, c, z, sizeCase){
        const sx = c.screen.x;
        const sy = c.screen.y;
        const cubes = c.cubes;

        if(cubes.length === 0){
            if(z === 0) this.drawDefault(paint, sx, sy, sizeCase);
        } else {
            for(let i = 0; i < cubes.length; i++){
                const cube = cubes[i];
                if(cube != null && cube.z === z)
                    this.drawLayer(paint, cube.floors, cube.speed, sx, sy, sizeCase, false);
            }
        }
    }

    /** Ce qui se dresse à l'étage z sur cette case : murs, volumes, puis sprites. */
    drawCaseZ(paint, c, z, sizeCase){
        const sx = c.screen.x;
        const sy = c.screen.y;
        const cubes = c.cubes;

        for(let i = 0; i < cubes.length; i++){
            const cube = cubes[i];
            if(cube != null && cube.z === z)
                this.drawWalls(paint, cube, sx, sy, sizeCase);
        }
        for(let i = 0; i < cubes.length; i++){
            const cube = cubes[i];
            if(cube != null && cube.z === z)
                this.drawLayer(paint, cube.volumes, cube.speed, sx, sy, sizeCase, true);
        }
        this.drawEntities(paint, c, z);
    }

    drawEntities(paint, c, z){
        const slices = c.slices;
        for(let i = 0; i < slices.length; i++)
            if(slices[i].z === z)
                this.drawSlice(paint, slices[i]);
    }

    /** Sol de repère là où la carte est vide : indispensable pour éditer dans le vide. */
    drawDefault(paint, sx, sy, sizeCase){
        this.drawLayer(paint, this.control.floorsDefault, 0, sx, sy, sizeCase, false);
    }

    /**
     * Empile les animations d'une couche sur une case, du fond vers l'avant.
     * Chaque nom est une couche. speed : durée d'un cycle des planches animées
     * (cube.speed) ; toutes les cases lisent l'horloge du monde, donc battent
     * ensemble.
     */
    drawLayer(paint, names, speed, sx, sy, sizeCase, volume){
        if(names == null || names.length === 0) return;
        const state = this.#cubeOptions(speed);

        const rectY = volume ? sy - sizeCase : sy;
        const rectHeight = volume ? sizeCase * 2 : sizeCase;
        for(let i = 0; i < names.length; i++)
            this.drawAnimation(paint, names[i], sx - sizeCase, rectY, sizeCase * 2, rectHeight, state);
    }

    /**
     * Murs du fond du losange, une case au-dessus du sol.
     * west = face haut-gauche (vers x−1), north = face haut-droite (vers y−1).
     * Les images de murs sont dessinées déjà en forme de mur, dans un cadre
     * de 2 cases sur 2 : le mur ouest sur la moitié gauche, le mur nord sur
     * la moitié droite, le reste transparent. On les pose donc toutes les
     * deux dans le même rectangle, sans découpage.
     */
    drawWalls(paint, cube, sx, sy, sizeCase){
        const x = sx - sizeCase;
        const y = sy - sizeCase;
        const width = sizeCase * 2;
        const height = sizeCase * 2;
        const state = this.#cubeOptions(cube.speed);
        const west = cube.west;
        for(let i = 0; i < west.length; i++)
            this.drawAnimation(paint, west[i], x, y, width, height, state);
        const north = cube.north;
        for(let i = 0; i < north.length; i++)
            this.drawAnimation(paint, north[i], x, y, width, height, state);
    }

    // L'animation de marche pendant un trajet ; à l'arrêt, l'animation d'arrêt si l'entité en a une.
    #spriteOf(entity){
        if(entity.walking() || entity.spriteStand == null) return entity.sprite;
        return entity.spriteStand;
    }
    /** Prépare le state d'un cube : l'horloge du monde et la vitesse du cube. */
    #cubeOptions(speed){
        const world = this.control.worldMap;
        const state = this.#cubeState;
        state.time = world === null ? 0 : world.time;
        state.speed = speed;
        return state;
    }

    /**
     * Dessine l'animation nommée dans le rectangle donné. Un nom inconnu du
     * catalogue est sauté. state : direction, temps et vitesse (AnimState).
     */
    drawAnimation(paint, name, x, y, width, height, state){
        const animation = AnimCatalog.get(name);
        if(animation === null) return;
        animation.draw(paint, x, y, width, height, state);
    }

    /**
     * Une tranche de sprite : le sprite est dessiné entier, mais seules les
     * lignes de la tranche passent. Une image se découpe ainsi comme une couleur.
     */
    drawSlice(paint, slice){
        paint.clipRectangle(slice.x, slice.y, slice.width, slice.height,
            () => this.drawEntity(paint, slice.entityDraw));
    }

    /** Le rectangle du sprite est déjà calculé par EntityDraw : on le remplit. */
    drawEntity(paint, entityDraw){
        this.drawAnimation(paint, this.#spriteOf(entityDraw.entity),
            entityDraw.screen.x, entityDraw.screen.y,
            entityDraw.width, entityDraw.height,
            entityDraw.animState);
    }
    /**
     * Grille iso : le contour de chaque case de la vue. On parcourt les cases
     * de createCases, pour ne pas recopier leurs bornes (elles suivent la
     * hauteur de la vue).
     */
    drawGrid(){
        const paint = this.paint;
        const mapview = this.control;
        const sizeCase = mapview.sizeCase;
        const cases = mapview.cases;
        const color = "#043296ff";
        const lineWidth = 2;

        for(let i = 0; i < cases.length; i++)
            paint.strokeLosange(cases[i].screen.x, cases[i].screen.y, sizeCase, color, lineWidth);
    }
    drawCaseNumbers(){
        const mapview = this.control;
        const paint = this.paint;
        const sizeCase = mapview.sizeCase;
        const cases = mapview.cases;
        const font = { family: "Arial", size: 10, style: "bold", color: "#000" };

        for(let i = 0; i < cases.length; i++){
            const c = cases[i];
            paint.drawText(c.screen.x-sizeCase/4, c.screen.y+sizeCase/2, `${c.x},${c.y}`, font);
        }
    }
    /**
     * Un losange vert aux pieds de chaque personnage du groupe choisi, s'il est
     * peint à cette image. Il est tracé par-dessus la carte : on voit qui est
     * choisi même derrière un mur.
     */
    drawSelected(){
        const mapview = this.control;
        const ids = mapview.selected.multi;
        if(ids.length === 0) return;
        const paint = this.paint;
        const sizeCase = mapview.sizeCase;
        for(const draw of mapview.paintedDraws()){
            if(!ids.includes(draw.id)) continue;
            // Le sommet haut du losange de ses pieds, comme EntityDraw.toScreen l'a placé.
            const x = draw.screen.x + draw.width / 2;
            const y = draw.screen.y + draw.height - draw.width / 2;
            paint.strokeLosange(x, y, sizeCase * draw.entity.width, SELECTED_COLOR, 2);
        }
    }
    /** Le rectangle de sélection, pendant qu'on le trace. */
    drawSelectionRectangle(){
        const multi = this.control.selectedMulti;
        if(!multi.active) return;
        const paint = this.paint;
        const x = Math.min(multi.source.x, multi.destination.x);
        const y = Math.min(multi.source.y, multi.destination.y);
        const width = Math.abs(multi.destination.x - multi.source.x);
        const height = Math.abs(multi.destination.y - multi.source.y);
        paint.withAlpha(0.15, () => paint.fillRectangle(x, y, width, height, SELECTED_COLOR));
        paint.strokeRectangle(x, y, width, height, SELECTED_COLOR, 1);
    }
    /**
     * Surligne la case (cx, cy).
     * Le losange est tracé directement à partir de sa position ; l'ancienne
     * version testait chaque pixel de la fenêtre, soit plus d'un million de
     * conversions par image.
     */
    drawHover(cx, cy){
        const mapview = this.control;
        const paint = this.paint;
        const sizeCase = mapview.sizeCase;

        const c = mapview.findCase(cx, cy);
        const screen = c !== null ? c.screen : mapview.screenFromCase(cx, cy);

        paint.withAlpha(0.35, () => paint.fillLosange(screen.x, screen.y, sizeCase, "#ff0000"));
        paint.strokeLosange(screen.x, screen.y, sizeCase, "#ff0000", 2);
    }
}
