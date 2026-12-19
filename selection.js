import { Point } from './point.js';

/**
 * La sélection sur la carte.
 *
 * Ce n'est pas la vue : un éditeur et un jeu partagent la même caméra,
 * pas les mêmes règles de clic. Cet objet tient qui est choisi, ce qui
 * est sous le curseur, le rectangle de multi-sélection, et la visée
 * à portée limitée. Il demande à la vue les cases, les sprites et
 * les habitants ; il ne les range pas lui-même.
 *
 * selected.id : l'entité choisie, celle dont on ouvre les pièces ;
 * selected.multi : le groupe choisi, selected.id compris. Un clic sur un
 * personnage fait un groupe de un ; le rectangle en fait un de plusieurs.
 */
export class Selection{

    #mapView = null;
    #selected = { id:"", multi:[], target:"" };
    #target = {id:"", case:null, cube:null};
    // ids : les entités que le rectangle touche pendant qu'on le trace ; elles ne forment le groupe qu'au relâchement.
    #selectedMulti = { source: new Point(), destination: new Point(), active:false, ids:[] };
    #selectedMouse = {power:null, target:"", x:0, y:0, z:0, range:3};

    constructor(mapView){
        this.#mapView = mapView;
    }

    get mapView(){ return this.#mapView; }
    get selected(){ return this.#selected; }
    get target(){ return this.#target; }
    get selectedMulti(){ return this.#selectedMulti; }
    get selectedMouse(){ return this.#selectedMouse; }

    selectedEntity(){ return this.#mapView.findEntity(this.#selected.id); }
    selectedTarget(){ return this.#mapView.findEntity(this.#selected.target); }

    /** Choisit une entité, seule dans son groupe. La vue met à jour les plafonds à masquer. */
    select(id){
        this.#selected.id = id ?? "";
        this.#selected.multi = this.#selected.id === "" ? [] : [this.#selected.id];
        this.#mapView.openRoomsFromSelected();
        return this.selectedEntity();
    }

    /**
     * Intention « aller ici » : la carte pathfind, pas la vue. Un groupe part
     * ensemble : l'entité choisie sur la case visée, les autres autour.
     */
    moveSelectedTo(cube){
        const mapView = this.#mapView;
        if(cube === null || mapView.worldMap === null) return false;
        const entity = this.selectedEntity();
        if(entity === null) return false;
        const adjustment = mapView.casePoint.adjustment;
        const others = this.#selected.multi.filter(id => id !== entity.id);
        if(others.length === 0) return mapView.worldMap.goTo(entity.id, cube.x, cube.y, cube.z, adjustment);
        return mapView.worldMap.goToGroup([entity.id, ...others], cube.x, cube.y, cube.z, adjustment) > 0;
    }

    /**
     * Clic : la case sous le curseur, puis ce que l'on y voit (#hitFront).
     */
    onTarget(){
        const mapView = this.#mapView;
        this.#target.case = mapView.findCase(mapView.casePoint.x, mapView.casePoint.y);
        this.#target.id = "";
        this.#target.cube = null;
        this.#hitFront();
    }

    /**
     * Visée à portée : cube (ou terrain) sous le curseur, borné à range
     * cases de l'entité choisie, puis cible 3D ou rectangle de sprite.
     * Pas encore utilisé par la démo : gardé pour un jeu ou un éditeur.
     */
    onSelectedMouse(){
        const mapView = this.#mapView;
        const pointed = mapView.caseFromMouse();
        const c = pointed === null ? null : mapView.findCase(pointed.x, pointed.y);
        let wx = 0;
        let wy = 0;
        let wz = 0;

        if(c !== null && c.cubes.length > 0){
            const top = c.cubes[c.cubes.length - 1];
            wx = top.x;
            wy = top.y;
            wz = top.z;
        } else {
            wx = mapView.location.x + mapView.casePoint.x;
            wy = mapView.location.y + mapView.casePoint.y;
            wz = mapView.location.z;
        }

        if(this.#selected.id !== "" && this.#selectedMouse.range > 0){
            const entity = this.selectedEntity();
            if(entity !== null){
                wx = Selection.#clamp(wx, entity.x, this.#selectedMouse.range);
                wy = Selection.#clamp(wy, entity.y, this.#selectedMouse.range);
                wz = Selection.#clamp(wz, entity.z, this.#selectedMouse.range);
            }
        }

        this.#selectedMouse.x = wx;
        this.#selectedMouse.y = wy;
        this.#selectedMouse.z = wz;

        if(mapView.worldMap === null) return;

        this.#selectedMouse.target = "";
        let target = this.#hitVolume(mapView.worldMap.players, wx, wy, wz);
        if(target === null) target = this.#hitVolume(mapView.npcs(), wx, wy, wz);

        this.#selectedMouse.target = target !== null ? target.id : this.#hitSprite(mapView.entityDraws);
    }

    /**
     * Le rectangle de multi-sélection commence en from (en pixels, comme
     * mouseFromScreen), ou sous la souris. Le groupe choisi ne change qu'au
     * relâchement (selectedMultiUp).
     */
    selectedMultiDown(from = null){
        const multi = this.#selectedMulti;
        const start = from ?? this.#mapView.mouseFromScreen();
        multi.active = true;
        multi.ids = [];
        multi.source.set(start.x, start.y);
        multi.destination.set(start.x, start.y);
    }

    /**
     * Fin du rectangle : les personnages qu'il touche deviennent le groupe.
     * L'entité choisie le reste si elle en fait partie ; sinon c'est le
     * premier touché. Un rectangle vide ne change rien.
     */
    selectedMultiUp(){
        const multi = this.#selectedMulti;
        multi.active = false;
        const ids = multi.ids;
        multi.ids = [];
        if(ids.length === 0) return;
        const main = ids.includes(this.#selected.id) ? this.#selected.id : ids[0];
        this.select(main);
        this.#selected.multi = [main, ...ids.filter(id => id !== main)];
    }

    /** Les personnages qui peuvent marcher et dont le sprite, peint à cette image, coupe le rectangle. */
    selectedMultiMove(){
        const multi = this.#selectedMulti;
        const inside = this.#mapView.mouseFromScreen();
        multi.destination.set(inside.x, inside.y);
        multi.ids = [];
        for(const draw of this.paintedDraws()){
            if(!draw.entity.canMove || !Selection.#overlaps(multi, draw)) continue;
            multi.ids[multi.ids.length] = draw.id;
        }
    }

    /**
     * Les sprites peints à cette image, une fois chacun. Un sprite caché (sous
     * un plafond, hors de la vue) n'est rangé dans aucune case : sa position
     * à l'écran n'est plus à jour.
     */
    paintedDraws(){
        const draws = new Set();
        for(const c of this.#mapView.cases)
            for(const slice of c.slices) draws.add(slice.entityDraw);
        return [...draws];
    }

    /**
     * Point 3D dans le volume d'une entité.
     * Délègue à Entity.contains.
     */
    contains(entity, wx, wy, wz){
        if(entity == null) return false;
        if(typeof entity.contains === "function") return entity.contains(wx, wy, wz);
        return false;
    }

    #hitVolume(list, wx, wy, wz){
        if(list == null) return null;
        let target = null;
        for(let i = 0; i < list.length; i++){
            const entity = list[i];
            if(entity != null && entity.canTarget && this.contains(entity, wx, wy, wz))
                target = entity;
        }
        return target;
    }

    /**
     * Ce que l'on voit sous le curseur : on remonte l'ordre de dessin de
     * DrawMapView, du dernier peint au premier.
     * target.id : le premier sprite ciblable rencontré, le plus en avant.
     * target.cube : le cube dont on voit le sol, s'il est marchable.
     * Le premier sol, volume ou mur rencontré arrête la recherche : il cache
     * tout ce qui a été peint avant lui, sprites compris. Un volume ou un mur
     * ne désigne aucun cube : on ne marche que vers un sol que l'on voit.
     * Un sol est peint sur le losange de sa case : celui que l'on voit est
     * donc toujours dans la colonne de target.case.
     */
    #hitFront(){
        const mapView = this.#mapView;
        const mouse = mapView.mouseFromScreen();
        const cases = mapView.cases;
        const target = this.#target;
        for(let z = mapView.maxZ; z >= 0; z--){
            // Ce qui se dresse à l'étage z : dans chaque case les sprites, puis le volume et les murs.
            for(let i = cases.length - 1; i >= 0; i--){
                if(target.id === "") target.id = this.#hitSlice(cases[i], z, mouse);
                if(this.#hitRaised(cases[i], z, mouse)) return;
            }
            // Le sol de l'étage z, peint avant tout ce qui s'y dresse.
            const cube = this.#floorCube(target.case, z);
            if(cube === null) continue;
            if(cube.walkable) target.cube = cube;
            return;
        }
    }

    /** Le sprite ciblable dont une tranche de l'étage z, rangée dans cette case, est sous le curseur. */
    #hitSlice(c, z, mouse){
        const slices = c.slices;
        for(let j = slices.length - 1; j >= 0; j--){
            const slice = slices[j];
            if(slice.z === z && slice.entityDraw.entity.canTarget
                && slice.x <= mouse.x && mouse.x < slice.x + slice.width
                && slice.y <= mouse.y && mouse.y < slice.y + slice.height)
                return slice.entityDraw.id;
        }
        return "";
    }

    /** Le volume ou un mur de cette case, à l'étage z, est-il sous le curseur ? */
    #hitRaised(c, z, mouse){
        const size = this.#mapView.sizeCase;
        const dx = mouse.x - c.screen.x;
        const dy = mouse.y - c.screen.y;
        // Volume et murs tiennent dans un carré de deux cases de côté, centré sur le sommet haut de la case.
        if(Math.abs(dx) > size || Math.abs(dy) > size) return false;
        const cubes = c.cubes;
        for(let i = 0; i < cubes.length; i++){
            const cube = cubes[i];
            if(cube == null || cube.z !== z) continue;
            if(cube.volumes.length > 0 && this.#inVolume(dx, dy, size)) return true;
            if(cube.north.length > 0 && this.#inNorth(dx, dy, size)) return true;
            if(cube.west.length > 0 && this.#inWest(dx, dy, size)) return true;
        }
        return false;
    }

    /** Le cube de cette case qui porte un sol à l'étage z. */
    #floorCube(c, z){
        if(c === null) return null;
        const cubes = c.cubes;
        for(let i = 0; i < cubes.length; i++){
            const cube = cubes[i];
            if(cube != null && cube.z === z && cube.floors.length > 0) return cube;
        }
        return null;
    }

    // Les formes peintes. dx, dy : le curseur vu depuis le sommet haut du losange
    // de la case ; size : la taille d'une case (voir PaintFormView).
    /** Le volume : le losange du dessus, une case plus haut, et les deux faces qui descendent jusqu'au sol. */
    #inVolume(dx, dy, size){
        return Math.abs(dx) <= size && Math.abs(dx) + 2 * Math.abs(dy) <= 2 * size;
    }
    /** Le mur ouest : haut d'une case, dressé sur le bord haut-gauche du losange. */
    #inWest(dx, dy, size){
        return -size <= dx && dx <= 0 && -2 * size <= 2 * dy + dx && 2 * dy + dx <= 0;
    }
    /** Le mur nord : haut d'une case, dressé sur le bord haut-droit du losange. */
    #inNorth(dx, dy, size){
        return 0 <= dx && dx <= size && -2 * size <= 2 * dy - dx && 2 * dy - dx <= 0;
    }

    #hitSprite(draws){
        const mouse = this.#mapView.mouseFromScreen();
        for(let i = 0; i < draws.length; i++){
            const draw = draws[i];
            if(draw.screen.x < mouse.x && mouse.x < draw.screen.x + draw.width
                && draw.screen.y < mouse.y && mouse.y < draw.screen.y + draw.height)
                return draw.id;
        }
        return "";
    }

    static #clamp(value, center, range){
        if(value - center > range) return center + range;
        if(value - center < -range) return center - range;
        return value;
    }

    static #overlaps(multi, draw){
        const left = Math.min(multi.source.x, multi.destination.x);
        const right = Math.max(multi.source.x, multi.destination.x);
        const top = Math.min(multi.source.y, multi.destination.y);
        const bottom = Math.max(multi.source.y, multi.destination.y);
        if(draw.screen.x > right) return false;
        if(draw.screen.x + draw.width < left) return false;
        if(draw.screen.y > bottom) return false;
        if(draw.screen.y + draw.height < top) return false;
        return true;
    }
}
