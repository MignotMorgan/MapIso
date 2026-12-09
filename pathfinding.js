import { Location } from './point.js';
import { Direction } from './entityMove.js';
import { Cube } from './cube.js';

/**
 * Un nœud de recherche : un cube atteint, plus le nœud d'où l'on vient.
 *
 * On ne stocke pas le chemin complet dans chaque nœud (c'était le cas avant, et
 * recopier le trajet à chaque case coûtait très cher) : on garde seulement le
 * parent, et on reconstruit le chemin une seule fois, à la fin, avec path().
 */
export class PathNode{

    #x = 0;
    #y = 0;
    #z = 0;
    #parent = null;
    #distance = 0;
    #cost = 0;

    constructor(x, y, z, parent = null, cost = 0){
        this.#x = x;
        this.#y = y;
        this.#z = z;
        this.#parent = parent;
        this.#distance = parent === null ? 0 : parent.distance + 1;
        this.#cost = cost;
    }

    get x(){ return this.#x; }
    get y(){ return this.#y; }
    get z(){ return this.#z; }
    get parent(){ return this.#parent; }
    /** Nombre de pas depuis le départ. Sert à limiter la portée de la recherche. */
    get distance(){ return this.#distance; }
    /** Coût cumulé depuis le départ : la somme des stepCost des pas. */
    get cost(){ return this.#cost; }

    /** Le coût de chaque pas du trajet, du départ jusqu'ici (un de moins que de cases). */
    costs(){
        const costs = [];
        let node = this;
        while(node.parent !== null){
            costs[costs.length] = node.cost - node.parent.cost;
            node = node.parent;
        }
        return costs.reverse();
    }

    /** Remonte les parents et renvoie le trajet complet, du départ jusqu'ici. */
    path(){
        const path = [];
        let node = this;
        while(node !== null){
            path[path.length] = new Location(node.x, node.y, node.z);
            node = node.parent;
        }
        return path.reverse();
    }
}

/**
 * La liste des nœuds à explorer, rangée pour rendre toujours le plus
 * prometteur d'abord : le plus petit coût cumulé + estimation restante, et à
 * égalité celui qui a déjà le plus avancé. C'est un tas binaire : ajouter et
 * retirer coûtent quelques comparaisons, quelle que soit la taille de la liste.
 */
class OpenList{

    #items = [];

    get size(){ return this.#items.length; }

    push(node, score){
        const items = this.#items;
        items[items.length] = { node, score };
        let i = items.length - 1;
        while(i > 0){
            const parent = (i - 1) >> 1;
            if(!this.#before(items[i], items[parent])) break;
            [items[i], items[parent]] = [items[parent], items[i]];
            i = parent;
        }
    }

    pop(){
        const items = this.#items;
        const top = items[0];
        const last = items.pop();
        if(items.length > 0){
            items[0] = last;
            let i = 0;
            for(;;){
                const left = 2 * i + 1, right = left + 1;
                let best = i;
                if(left < items.length && this.#before(items[left], items[best])) best = left;
                if(right < items.length && this.#before(items[right], items[best])) best = right;
                if(best === i) break;
                [items[i], items[best]] = [items[best], items[i]];
                i = best;
            }
        }
        return top.node;
    }

    #before(a, b){
        if(a.score !== b.score) return a.score < b.score;
        return a.node.cost > b.node.cost;
    }
}

/**
 * Recherche de chemin en 3D, algorithme A*.
 *
 * Chaque case a 26 voisins : 8 au même niveau, 9 au-dessus, 9 en dessous.
 * Chaque pas coûte sa durée relative (stepCost) : sa longueur, 1 tout droit et
 * √2 en diagonale, multipliée par la pénibilité du terrain. A* explore d'abord
 * les cases dont le coût déjà parcouru plus l'estimation du reste est le plus
 * petit. L'estimation (la distance sans obstacle, au coût de terrain minimal)
 * ne dépasse jamais la vraie durée : le trajet rendu est donc le plus rapide.
 * Une cible où l'on ne peut pas se tenir est refusée sans rien explorer.
 *
 * Usage : new Pathfinding(x, y, z, worldMap).moveTo(entity, destX, destY, destZ)
 * Le trajet est écrit dans entity.entityMove.path.
 *
 * worldMap doit exposer findCube(x, y, z) et entitiesAt(x, y, z) — c'est tout. Le moteur ignore donc
 * comment la carte range ses cubes, ce qui la rend remplaçable (une carte
 * unique aujourd'hui, un assemblage de cartes plus tard). La carte dit qui
 * est où ; c'est ici que l'on décide qui passe.
 *
 * Règle de passage entre deux entités (le marcheur et une autre) :
 * - si toutes deux ont un camp (faction), même camp : on passe ; camps différents : bloqué ;
 * - sinon, c'est le walkable de l'autre qui décide.
 * Plusieurs entités peuvent donc partager une case. Le marcheur occupe toute
 * sa hauteur : chaque étage de son volume est vérifié.
 */
export class Pathfinding{

    // Les 26 offsets, calculés une seule fois pour toutes les recherches.
    static #offsets = null;

    #x = 0;
    #y = 0;
    #z = 0;
    #worldMap = null;
    //maxDistance : portée en nombre de pas. Sans limite, une carte immense gèlerait le jeu.
    #maxDistance = 48;
    //maxNodes : garde-fou absolu sur le nombre de cases explorées.
    #maxNodes = 20000;
    //pathNodes : tous les nœuds visités, dans l'ordre de découverte.
    #pathNodes = [];
    //visited : index des cases déjà vues, pour ne jamais repasser au même endroit.
    #visited = new Set();

    constructor(x, y, z, worldMap, options = {}){
        this.#x = x;
        this.#y = y;
        this.#z = z;
        this.#worldMap = worldMap ?? null;
        this.#maxDistance = options.maxDistance ?? 48;
        this.#maxNodes = options.maxNodes ?? 20000;
    }

    get x(){ return this.#x; }
    get y(){ return this.#y; }
    get z(){ return this.#z; }
    get worldMap(){ return this.#worldMap; }
    set worldMap(value){ this.#worldMap = value ?? null; }
    get maxDistance(){ return this.#maxDistance; }
    set maxDistance(value){ this.#maxDistance = value ?? 48; }
    get maxNodes(){ return this.#maxNodes; }
    set maxNodes(value){ this.#maxNodes = value ?? 20000; }
    get pathNodes(){ return this.#pathNodes; }

    /** Cube du monde. On demande à la carte, on ne fouille jamais sa grille nous-même. */
    findCube(wx, wy, wz){
        if(this.#worldMap === null) return null;
        return this.#worldMap.findCube(wx, wy, wz);
    }

    /**
     * Une autre entité empêche-t-elle le marcheur d'occuper cette case ?
     * La carte dit qui s'y trouve, à chaque étage du volume du marcheur ;
     * la règle de passage décide.
     */
    blocked(wx, wy, wz, entity = null){
        if(this.#worldMap === null) return false;
        const height = entity === null ? 1 : entity.height;
        for(let z = wz; z < wz + height; z++){
            const others = this.#worldMap.entitiesAt(wx, wy, z);
            for(let i = 0; i < others.length; i++)
                if(others[i] !== entity && this.#blocks(entity, others[i])) return true;
        }
        return false;
    }

    /**
     * Le marcheur peut-il faire le pas de from à to ? C'est la même règle que
     * pour la recherche : le passage entre les deux cubes, aucune entité qui
     * barre la case, et la place pour la tête. La marche la redemande avant
     * chaque nouvelle case, car le monde a pu changer depuis le calcul.
     */
    canStep(entity, from, to){
        return this.#passable(from.x, from.y, from.z, to.x, to.y, to.z, entity);
    }

    // La règle de passage : le camp si les deux en ont un, sinon le walkable de l'autre.
    #blocks(mover, other){
        if(mover !== null && mover.faction !== "" && other.faction !== "")
            return mover.faction !== other.faction;
        return !other.walkable;
    }

    #passable(fx, fy, fz, nx, ny, nz, entity){
        const from = this.findCube(fx, fy, fz);
        const cube = this.findCube(nx, ny, nz);
        const cross = new Cross(from, cube, (x, y, z) => this.findCube(x, y, z));
        if(!cross.crossable()) return false;
        if(this.blocked(nx, ny, nz, entity)) return false;
        return this.#headroom(nx, ny, nz, entity);
    }

    /**
     * La place au-dessus de cette case suffit-elle à la hauteur de l'entité ?
     * Un plancher fermé ou un volume arrête la tête. walkable ne compte pas :
     * il dit seulement si l'on peut marcher sur le cube.
     */
    #headroom(wx, wy, wz, entity){
        if(entity === null) return true;
        for(let z = wz + 1; z < wz + entity.height; z++){
            const cube = this.findCube(wx, wy, z);
            if(cube !== null && (!cube.floorOpen || cube.volumes.length > 0)) return false;
        }
        return true;
    }

    /** Cette case a-t-elle déjà été explorée ? Réponse immédiate, quelle que soit la taille du monde. */
    visited(wx, wy, wz){
        return this.#visited.has(Pathfinding.#key(wx, wy, wz));
    }

    /**
     * Le coût d'un pas de from à to : sa longueur au sol (1 tout droit, √2 en
     * diagonale, 1 au moins) multipliée par la pénibilité du terrain, moyenne
     * des deux cases (on marche la moitié du pas sur chacune). C'est le seul
     * endroit où ce coût se calcule : la recherche s'en sert pour choisir, et
     * la marche pour durer (EntityMove.duration).
     */
    stepCost(from, to){
        const length = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
        return length * (this.#walkCost(from) + this.#walkCost(to)) / 2;
    }

    #walkCost(point){
        const cube = this.findCube(point.x, point.y, point.z);
        return cube === null ? 1 : cube.walkCost;
    }

    // L'estimation de la durée restante : le trajet sans obstacle, en pas droits
    // et diagonaux, au terrain le moins pénible permis. Elle ne dépasse jamais la
    // vraie durée, ce qui garantit à A* le trajet le plus rapide.
    #estimate(x, y, wx, wy){
        const dx = Math.abs(wx - x), dy = Math.abs(wy - y);
        const diagonal = Math.min(dx, dy);
        return (Math.max(dx, dy) - diagonal + Math.SQRT2 * diagonal) * Cube.minWalkCost;
    }

    // Peut-on seulement se tenir sur la cible ? Les mêmes tests que pour y
    // entrer, sans regarder d'où l'on vient. Sinon, inutile de chercher.
    #standable(wx, wy, wz, entity){
        const cube = this.findCube(wx, wy, wz);
        if(cube === null || !cube.walkable) return false;
        if(this.blocked(wx, wy, wz, entity)) return false;
        return this.#headroom(wx, wy, wz, entity);
    }

    /**
     * Explore jusqu'à atteindre (x,y,z), et s'arrête dès qu'on l'a trouvée.
     * Renvoie le nœud d'arrivée, ou null si la case est hors de portée / inaccessible.
     * Une cible où l'on ne peut pas se tenir (hors de la carte, dans l'eau, sur
     * un ennemi…) est refusée tout de suite, sans exploration.
     */
    search(wx, wy, wz, entity = null){
        this.#pathNodes = [];
        this.#visited = new Set();

        if(entity !== null && !entity.canMove) return null;

        const start = new PathNode(this.#x, this.#y, this.#z);
        this.#pathNodes[0] = start;
        if(start.x === wx && start.y === wy && start.z === wz){
            this.#visited.add(Pathfinding.#key(start.x, start.y, start.z));
            return start;
        }
        if(!this.#standable(wx, wy, wz, entity)) return null;

        const offsets = Pathfinding.offsets();
        // best : le plus petit coût connu pour atteindre chaque case. visited : les
        // cases déjà explorées, dont le coût ne peut plus baisser.
        const best = new Map([[Pathfinding.#key(start.x, start.y, start.z), 0]]);
        const open = new OpenList();
        open.push(start, this.#estimate(start.x, start.y, wx, wy));

        // Une boucle et une liste, sans récursion : une carte immense ferait déborder la pile.
        while(open.size > 0)
        {
            const node = open.pop();
            const key = Pathfinding.#key(node.x, node.y, node.z);
            if(this.#visited.has(key)) continue;
            this.#visited.add(key);
            if(node.x === wx && node.y === wy && node.z === wz) return node;
            if(node.distance >= this.#maxDistance) continue;

            for(let i = 0; i < offsets.length; i++)
            {
                const offset = offsets[i];
                const nx = node.x + offset.x;
                const ny = node.y + offset.y;
                const nz = node.z + offset.z;

                const nextKey = Pathfinding.#key(nx, ny, nz);
                if(this.#visited.has(nextKey)) continue;
                if(!this.#passable(node.x, node.y, node.z, nx, ny, nz, entity)) continue;

                const target = { x: nx, y: ny, z: nz };
                const cost = node.cost + this.stepCost(node, target);
                if(cost >= (best.get(nextKey) ?? Infinity)) continue;
                best.set(nextKey, cost);

                const next = new PathNode(nx, ny, nz, node, cost);
                this.#pathNodes[this.#pathNodes.length] = next;
                if(this.#pathNodes.length >= this.#maxNodes) return null;
                open.push(next, cost + this.#estimate(nx, ny, wx, wy));
            }
        }
        return null;
    }

    /**
     * Trajet vers (x,y,z), du départ à l'arrivée.
     * Tableau d'un seul point si la destination n'est pas atteignable :
     * l'appelant doit donc vérifier la longueur avant de faire bouger quoi que ce soit.
     */
    find(wx, wy, wz, entity = null){
        const node = this.search(wx, wy, wz, entity);
        if(node === null) return [new Location(wx, wy, wz)];
        return node.path();
    }

    /**
     * Donne l'ordre de marche à une entité.
     * Renvoie false si elle ne peut pas bouger ou si la destination est inaccessible ;
     * dans ce cas rien n'est modifié, l'entité reste sur place.
     * Un pas commencé se termine : le nouveau trajet part de sa case d'arrivée.
     * adjustment : le point visé dans la dernière case. S'il est dans la case
     * occupée, l'entité y glisse le temps d'un pas.
     */
    moveTo(entity, wx, wy, wz, adjustment = null){
        if(entity === null) return false;
        if(!entity.canMove) return false;
        if(entity.entityMove === null) return false;   // pas de buffer de déplacement

        const node = this.search(wx, wy, wz, entity);
        if(node === null) return false;

        const path = node.path();
        const costs = node.costs();
        const stride = entity.stride();
        if(stride === null){
            if(path.length === 1 && adjustment !== null && !entity.adjustment.equals(adjustment)){
                path[1] = path[0].clone();
                costs[0] = this.stepCost(path[0], path[1]);
            }
            return entity.walk(path, adjustment, costs);
        }
        // Le pas en cours garde son coût : son avancement (step) reste juste.
        const move = entity.entityMove;
        const current = move.duration(move.index) / move.speed;
        const step = move.step;
        entity.walk([stride.from, ...path], adjustment, [current, ...costs]);
        move.step = step;
        return true;
    }

    /** Les 26 offsets d'une case, construits une seule fois. */
    static offsets(){
        if(this.#offsets != null) return this.#offsets;
        const offsets = [];
        for(let n = 1; n < 27; n++){
            const offset = Pathfinding.offset(n);
            if(offset.x === 0 && offset.y === 0 && offset.z === 0) continue;
            offsets[offsets.length] = offset;
        }
        this.#offsets = offsets;
        return offsets;
    }

    /**
     * n 1..26 → Location (dx, dy, dz) ∈ {-1,0,1}.
     * n%9 = plan horizontal (0 = rester, 1 N … 8 S-W).
     * n>=18 monte, 9..17 descend.
     */
    static offset(n){
        let dx = 0;
        let dy = 0;
        let dz = 0;
        const n2 = n % 9;
        switch (n2){
        case 0: { dx = 0; dy = 0; break; }
        case 1: { dx = 0; dy = -1; break; }
        case 2: { dx = 1; dy = 0; break; }
        case 3: { dx = 0; dy = 1; break; }
        case 4: { dx = -1; dy = 0; break; }
        case 5: { dx = -1; dy = -1; break; }
        case 6: { dx = 1; dy = -1; break; }
        case 7: { dx = 1; dy = 1; break; }
        case 8: { dx = -1; dy = 1; break; }
        }
        if (n >= 18) dz = 1;
        else if (n >= 9) dz = -1;
        return new Location(dx, dy, dz);
    }

    static #key(x, y, z){ return x + "," + y + "," + z; }
}

export class Cross{
    #source = null; 
    #destination = null; 
    #findCube = null; 

    constructor(source, destination, findCube = null){
        this.#source = source; 
        this.#destination = destination; 
        this.#findCube = findCube; 
    }

    get source(){ return this.#source; } 
    get destination(){ return this.#destination; } 

    #cube(x, y, z){ return this.#findCube === null ? null : this.#findCube(x, y, z); } 

    #floorOpen(x, y, z){ 
        const cube = this.#cube(x, y, z);
        return cube === null ? true : cube.floorOpen;
    }
    #northOpen(x, y, z){ 
        const cube = this.#cube(x, y, z);
        return cube === null ? true : cube.northOpen; 
    }
    #westOpen(x, y, z){ 
        const cube = this.#cube(x, y, z);
        return cube === null ? true : cube.westOpen; 
    }

    crossable(){
        /* plus tard gere les ascenseurs. */
        if(this.#source === null || this.#destination === null || !this.#destination.walkable) return false;
        const direction = Direction.between(this.#source.x, this.#source.y, this.#destination.x, this.#destination.y);

        switch (direction) {
            case Direction.NORTH:
                return this.#crossNorth();
            case Direction.WEST:
                return this.#crossWest();
            case Direction.SOUTH:
                return this.#crossSouth();
            case Direction.EAST:
                return this.#crossEast();
            case Direction.NORTH_WEST:
                return this.#crossNorthWest();
            case Direction.SOUTH_WEST:
                return this.#crossSouthWest();
            case Direction.SOUTH_EAST:
                return this.#crossSouthEast();
            case Direction.NORTH_EAST:
                return this.#crossNorthEast();
            default:
                return false;
        }
    }
    //(x, y-1)
    #crossNorth(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
        }
        else if (this.#destination.z <this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
        }
        return true;
    }
    //(x+1, y)
    #crossEast(){
        if (this.#destination.z === this.#source.z){
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
        }
        return true;
    }
    //(x, y+1)
    #crossSouth(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
        }
        return true;
    }
    //(x-1, y)
    #crossWest(){
        if (this.#destination.z === this.#source.z){
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x-1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
        }
        return true;
    }
    // Diagonales. Quatre segments de mur se rejoignent au coin traversé : deux
    // touchent la case de départ, deux la case d'arrivée. Un seul segment fermé
    // laisse passer ; deux segments qui font barrière arrêtent. Chaque méthode
    // teste les quatre barrières possibles, dans cet ordre : le coin fermé côté
    // départ, le mur droit d'est en ouest, le mur droit du nord au sud, le coin
    // fermé côté arrivée.
    //(x+1, y-1)
    #crossNorthEast(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z+1)) return false;
        }
            else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x+1, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y-1, this.#source.z)) return false;
        }
        return true;
    }
    //(x+1, y+1)
    #crossSouthEast(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
        }       
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z+1) && !this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z+1) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x+1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x+1, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x+1, this.#source.y+1, this.#source.z)) return false;
        }
        return true;
    }
    //(x-1, y+1)
    #crossSouthWest(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z+1) && !this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x-1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y+1, this.#source.z) && !this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y+1, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y+1, this.#source.z)) return false;
        }
        return true;
    }
    //(x-1, y-1)
    #crossNorthWest(){
        if (this.#destination.z === this.#source.z){
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z)) return false;
        }
        else if (this.#destination.z > this.#source.z){
            if (!this.#floorOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z+1)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z+1)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z+1) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z+1)) return false;
        }
        else if (this.#destination.z < this.#source.z){
            if (!this.#floorOpen(this.#source.x-1, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z)) return false;
            if (!this.#westOpen(this.#source.x, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z)) return false;
            if (!this.#northOpen(this.#source.x-1, this.#source.y, this.#source.z) && !this.#westOpen(this.#source.x, this.#source.y-1, this.#source.z)) return false;
        }
        return true;
    }
}