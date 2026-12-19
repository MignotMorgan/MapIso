import { FactoryWorld } from './factoryWorld.js';
import { Cube } from './cube.js';
import { Entity } from './entity.js';
import { Pathfinding } from './pathfinding.js';
import { Room } from './room.js';
import { Adjustment, Location } from './point.js';

// GROUP_REACH : à combien de cases de la case visée les autres membres d'un groupe cherchent la leur.
const GROUP_REACH = 3;

export class WorldMap{

    static type = "WorldMap";
    static version = 1;
    // Nombre maximal de cases de la grille : au-delà, sa création gèlerait la page.
    static maxCells = 4000000;

    #name = "";
    #width = 0;
    #height = 0;
    #depth = 0;
    #version = WorldMap.version;
    #cubes = [];
    #players = [];
    #entities = [];
    #rooms = [];
    // Le temps du monde avance par pas fixes : time est la somme des pas faits.
    #time = 0;
    #elapsed = 0;
    #stepLength = 16;
    // listeners : prévenus après chaque pas (la vue, plus tard le serveur).
    #listeners = [];
    #revision = 0;
    #entityRevision = 0;
    #roomRevision = 0;

    constructor(){
        if(arguments.length > 0) throw new Error('WorldMap takes no options: use FactoryWorld.instance.create');
    }

    /**
     * fromJSON lit : width, height, depth, name, version, cubes, players, entities, rooms.
     * width/height = taille du sol, depth = nombre d'étages.
     */
    get name(){ return this.#name; }
    set name(value){ this.#name = value; }
    /** Version du document dont cette carte est issue, ou la version courante si elle est neuve. */
    get version(){ return this.#version; }
    get width(){ return this.#width; }
    get height(){ return this.#height; }
    get depth(){ return this.#depth; }
    // Des copies figées : on lit les listes, on ne les modifie que par addPlayer, removeEntity, addRoom...
    // Les cubes se lisent par findCube.
    get players(){ return this.#readOnly(this.#players); }
    get entities(){ return this.#readOnly(this.#entities); }
    get rooms(){ return this.#readOnly(this.#rooms); }
    /** Millisecondes du dernier pas (stepLength, ou 0 avant le premier). La vue les lit, elle ne les calcule pas. */
    get elapsed(){ return this.#elapsed; }
    /** Millisecondes du monde depuis le premier pas : la somme des pas. Animations de textures, pas Date.now(). */
    get time(){ return this.#time; }
    /** Durée fixe d'un pas du monde, en millisecondes. 16 suit l'écran ; un serveur pourra choisir plus. */
    get stepLength(){ return this.#stepLength; }
    set stepLength(value){ this.#stepLength = value; }
    /** Compteur qui change à chaque modification de la grille de cubes. La vue s'en sert pour la relire. */
    get revision(){ return this.#revision; }
    /** Compteur qui change à chaque ajout, retrait ou remplacement des personnages et des entités. */
    get entityRevision(){ return this.#entityRevision; }
    /** Compteur qui change à chaque ajout, retrait ou remplacement des pièces. */
    get roomRevision(){ return this.#roomRevision; }

    // === TEMPS ===
    /**
     * Un pas du monde : exactement stepLength millisecondes, pour les joueurs
     * puis les PNJ et objets. La durée ne dépend jamais de l'horloge : les
     * mêmes ordres donnent le même monde, sur n'importe quelle machine. C'est
     * WorldLoop (ou demain le serveur) qui mesure le temps réel et décide
     * combien de pas faire.
     * Renvoie les entités dont la case logique a changé (toits, following…),
     * et les donne aussi à chaque auditeur : listener(moved, worldMap).
     */
    step(){
        const elapsed = this.#stepLength;
        this.#elapsed = elapsed;
        this.#time += elapsed;
        const moved = [];
        this.#tickPlayer(elapsed, moved);
        this.#tickEntities(elapsed, moved);
        // Une copie : un auditeur peut se retirer pendant qu'on prévient les autres.
        for(const listener of this.#listeners.slice()) listener(moved, this);
        return moved;
    }

    /** Ajoute une fonction prévenue après chaque pas : listener(moved, worldMap). */
    addListener(listener){
        if(listener == null || this.#listeners.includes(listener)) return;
        this.#listeners[this.#listeners.length] = listener;
    }
    /** Retire une fonction ajoutée par addListener. Renvoie false si elle n'y était pas. */
    removeListener(listener){
        const index = this.#listeners.indexOf(listener);
        if(index < 0) return false;
        this.#listeners.splice(index, 1);
        return true;
    }

    #tickPlayer(elapsed, moved){
        for(let i = 0; i < this.#players.length; i++){
            const entity = this.#players[i];
            if(entity == null) continue;
            if(entity.tick(elapsed)) moved[moved.length] = entity;
        }
    }
    #tickEntities(elapsed, moved){
        for(let i = 0; i < this.#entities.length; i++){
            const entity = this.#entities[i];
            if(entity == null) continue;
            if(entity.tick(elapsed)) moved[moved.length] = entity;
        }
    }
    /**
     * Intention « aller ici ». Seule la carte pathfind et lance la marche :
     * la vue et le futur client n'ont qu'à envoyer l'id, la case et le point visé dedans.
     */
    goTo(id, wx, wy, wz, adjustment = null){
        const entity = this.findEntity(id);
        if(entity === null || !entity.canMove) return false;
        if(!this.contains(wx, wy, wz)) return false;
        if(adjustment !== null && !(Number.isFinite(adjustment.x) && Number.isFinite(adjustment.y)
            && Adjustment.inside(adjustment.x, adjustment.y))) return false;
        return new Pathfinding(entity.x, entity.y, entity.z, this).moveTo(entity, wx, wy, wz, adjustment);
    }
    /**
     * Intention « allez ici » pour un groupe. Le premier va sur la case visée,
     * au point visé dedans ; chacun des autres sur la case libre la plus
     * proche autour, au plus à GROUP_REACH cases, une case par entité.
     * Une case est libre si l'on peut y marcher et si son occupant ne bloque
     * pas le marcheur (voir Pathfinding). Renvoie le nombre d'entités parties.
     */
    goToGroup(ids, wx, wy, wz, adjustment = null){
        if(ids.length === 0) return 0;
        let moved = this.goTo(ids[0], wx, wy, wz, adjustment) ? 1 : 0;
        // taken : les cases déjà promises, "x,y,z" ; la case visée l'est toujours, même si le premier n'a pas pu partir.
        const taken = new Set([wx + "," + wy + "," + wz]);
        const around = this.#around(wx, wy, wz);
        for(let i = 1; i < ids.length; i++)
            for(const [x, y, z] of around){
                const key = x + "," + y + "," + z;
                if(taken.has(key) || !this.goTo(ids[i], x, y, z)) continue;
                taken.add(key);
                moved++;
                break;
            }
        return moved;
    }
    /** Les cases où l'on marche autour de (wx, wy), au même étage, de la plus proche à la plus lointaine. */
    #around(wx, wy, wz){
        const cells = [];
        for(let dx = -GROUP_REACH; dx <= GROUP_REACH; dx++)
            for(let dy = -GROUP_REACH; dy <= GROUP_REACH; dy++){
                if(dx === 0 && dy === 0) continue;
                const cube = this.findCube(wx + dx, wy + dy, wz);
                if(cube !== null && cube.walkable) cells.push([wx + dx, wy + dy, wz]);
            }
        const distance = ([x, y]) => (x - wx) * (x - wx) + (y - wy) * (y - wy);
        return cells.sort((a, b) => distance(a) - distance(b));
    }

    // === GRILLE ===
    contains(x, y, z){
        return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)
            && 0 <= x && x < this.width
            && 0 <= y && y < this.height
            && 0 <= z && z < this.depth;
    }
    findCube(x, y, z){
        if(!this.contains(x, y, z)) return null;
        return this.#cubes[x][y][z] ?? null;
    }
    addCube(cube){
        if(cube !== null && (cube instanceof Cube) && this.contains(cube.x, cube.y, cube.z)){
            this.#cubes[cube.x][cube.y][cube.z] = cube;
            this.#revision++;
        }
    }
    removeCube(x, y, z){
        const cube = this.findCube(x, y, z);
        if(cube !== null){
            this.#cubes[x][y][z] = null;
            this.#revision++;
        }
        return cube;
    }

    // === ENTITÉS ===
    addPlayer(entity){
        if (entity !== null && (entity instanceof Entity)){
            if (entity.id === "" || this.findEntity(entity.id) !== null) throw new Error('entity id "' + entity.id + '" is empty or already used');
            Location.check(entity, { integer: true, label: 'entity "' + entity.id + '"' });
            entity.worldMap = this;
            this.#players[this.#players.length] = entity;
            this.#entityRevision++;
        }
    }
    addEntity(entity){
        if (entity !== null && (entity instanceof Entity)){
            if (entity.id === "" || this.findEntity(entity.id) !== null) throw new Error('entity id "' + entity.id + '" is empty or already used');
            Location.check(entity, { integer: true, label: 'entity "' + entity.id + '"' });
            entity.worldMap = this;
            this.#entities[this.#entities.length] = entity;
            this.#entityRevision++;
        }
    }
    findEntity(id){
        for(let i = 0; i < this.#players.length; i++)
            if(this.#players[i] != null && this.#players[i].id === id)
                return this.#players[i];

        for(let i = 0; i < this.#entities.length; i++)
            if(this.#entities[i] != null && this.#entities[i].id === id)
                return this.#entities[i];

        return null;
    }
    /**
     * Les joueurs et entités dont le volume contient ce point, traversables ou non.
     * La carte dit seulement qui est là : Pathfinding décide qui passe.
     */
    entitiesAt(x, y, z){
        const found = [];
        for(const list of [this.#players, this.#entities])
            for(let i = 0; i < list.length; i++)
                if(list[i] != null && list[i].contains(x, y, z)) found[found.length] = list[i];
        return found;
    }
    indexPlayer(id){
        for(let i = 0; i < this.#players.length; i++)
            if(this.#players[i] !== null && this.#players[i].id === id)
                return i;
        return -1;
    }
    indexEntity(id){
        for(let i = 0; i < this.#entities.length; i++)
            if(this.#entities[i] !== null && this.#entities[i].id === id)
                return i;
        return -1;
    }
    removePlayer(id){
        const index = this.indexPlayer(id);
        let entity = null
        if (index !== -1){
            entity = this.#players[index];
            entity.worldMap = null;
            this.#players.splice(index, 1);
            this.#entityRevision++;
        }
        return entity;
    }
    removeEntity(id){
        const index = this.indexEntity(id);
        let entity = null
        if (index !== -1){
            entity = this.#entities[index];
            entity.worldMap = null;
            this.#entities.splice(index, 1);
            this.#entityRevision++;
        }
        return entity;
    }

    // === PIÈCES ===
    addRoom(room){
        if (room !== null && (room instanceof Room)){
            if (room.id === "" || this.findRoom(room.id) !== null) throw new Error('room id "' + room.id + '" is empty or already used');
            this.#rooms[this.#rooms.length] = room;
            this.#roomRevision++;
        }
    }
    findRooms(wx, wy, wz){
        const list = [];
        for(let i = 0; i < this.#rooms.length; i++)
            if(this.#rooms[i] !== null && this.#rooms[i].contains(wx, wy, wz))
                list[list.length] = this.#rooms[i];
        return list;
    } 
    findRoom(id){
        for(let i = 0; i < this.#rooms.length; i++)
            if(this.#rooms[i] !== null && this.#rooms[i].id === id)
                return this.#rooms[i];
        return null;
    }
    indexRoom(id){
        for(let i = 0; i < this.#rooms.length; i++)
            if(this.#rooms[i] !== null && this.#rooms[i].id === id)
                return i;
        return -1;
    }
    removeRoom(id){
        const index = this.indexRoom(id);
        let room = null
        if (index !== -1){
            room = this.#rooms[index];
            this.#rooms.splice(index, 1);
            this.#roomRevision++;
        }
        return room;
    }

    // === INTERNE ===
    /** Une copie figée de la liste : un push dessus lève une erreur au lieu de contourner la carte. */
    #readOnly(list){
        return Object.freeze(list.slice());
    }

    /** Une grille vide aux dimensions données, sans toucher à la carte. */
    #newGrid(width, height, depth){
        const grid = new Array(width);
        for(let x = 0; x < width; x++){
            grid[x] = new Array(height);
            for(let y = 0; y < height; y++)
                grid[x][y] = new Array(depth).fill(null);
        }
        return grid;
    }

    /** Comme contains, pour des dimensions qui ne sont pas encore celles de la carte. */
    #inside(x, y, z, width, height, depth){
        return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)
            && 0 <= x && x < width
            && 0 <= y && y < height
            && 0 <= z && z < depth;
    }

    // === SAUVEGARDE ===
    toJSON(json){
        if(json == null || typeof json !== "object" || Array.isArray(json)) json = {};
        json.type = this.constructor.type;
        json.version = this.version;
        json.name = this.name;
        json.width = this.width;
        json.height = this.height;
        json.depth = this.depth;
        json.cubes = [];
        for(let x = 0; x < this.width; x++)
            for(let y = 0; y < this.height; y++)
                for(let z = 0; z < this.depth; z++){
                    const cube = this.#cubes[x][y][z];
                    if(cube !== null)
                        json.cubes[json.cubes.length] = cube.toJSON();
                    }
        json.players = this.#toJsonList(this.#players);
        json.entities = this.#toJsonList(this.#entities);
        json.rooms = this.#toJsonList(this.#rooms);
        return json;
    }

    /**
     * Charge tout ou rien, en trois temps :
     *   1. vérifier ce qui se lit sans rien construire ;
     *   2. construire la grille et les listes à part, sans toucher à la carte ;
     *   3. tout est bon : remplacer d'un coup.
     * Une erreur, à n'importe quelle étape, laisse la carte telle qu'elle était.
     * Ce qui sort de la grille, ou n'a pas le bon type, est refusé avec un
     * message qui nomme l'élément fautif (cubes[3], players[0]...).
     * Réduire les dimensions sans donner de cubes écarte ceux qui sortent.
     */
    fromJSON(json){
        // 1. Vérifier.
        Location.check({ x: json.width, y: json.height, z: json.depth }, { integer: true, min: 1, label: 'WorldMap size' });
        const width = json.width ?? this.width;
        const height = json.height ?? this.height;
        const depth = json.depth ?? this.depth;
        const cells = width * height * depth;
        if(cells > WorldMap.maxCells) throw new Error('WorldMap has too many cells: ' + cells + ' (maximum ' + WorldMap.maxCells + ')');
        this.#checkPositions('cubes', json.cubes);
        this.#checkPositions('players', json.players);
        this.#checkPositions('entities', json.entities);
        if(json.rooms != null && !Array.isArray(json.rooms)) throw new Error('rooms must be a list');

        // 2. Construire à part.
        const resized = width !== this.width || height !== this.height || depth !== this.depth;
        let cubes = this.#cubes;
        if(json.cubes != null) cubes = this.#readCubes(json.cubes, width, height, depth);
        else if(resized) cubes = this.#keepCubes(width, height, depth);
        const players = json.players != null ? this.#readEntities('players', json.players, width, height, depth) : this.#players;
        const entities = json.entities != null ? this.#readEntities('entities', json.entities, width, height, depth) : this.#entities;
        const rooms = json.rooms != null ? this.#readRooms(json.rooms) : this.#rooms;
        this.#checkIds(players, entities);

        // 3. Remplacer d'un coup.
        if( json.version != null ) this.#version = json.version;
        if( json.name != null ) this.name = json.name;
        this.#width = width;
        this.#height = height;
        this.#depth = depth;
        if(cubes !== this.#cubes){
            this.#cubes = cubes;
            this.#revision++;
        }
        if(players !== this.#players || entities !== this.#entities){
            this.#players = players;
            this.#entities = entities;
            for(let i = 0; i < players.length; i++) players[i].worldMap = this;
            for(let i = 0; i < entities.length; i++) entities[i].worldMap = this;
            this.#entityRevision++;
        }
        if(rooms !== this.#rooms){
            this.#rooms = rooms;
            this.#roomRevision++;
        }
    }

    /** Crée un objet du document ; une erreur dit quel élément l'a causée. */
    #create(item, label){
        let created = null;
        try { created = FactoryWorld.instance.create(item); }
        catch(error){ throw new Error(label + ': ' + error.message, { cause: error }); }
        if(created === null) throw new Error(label + ' has no type');
        return created;
    }

    /** Les cubes du document dans une grille neuve : hors de la grille, mauvais type ou case déjà prise sont refusés. */
    #readCubes(list, width, height, depth){
        const grid = this.#newGrid(width, height, depth);
        for(let i = 0; i < list.length; i++){
            const label = 'cubes[' + i + ']';
            const cube = this.#create(list[i], label);
            if(!(cube instanceof Cube)) throw new Error(label + ' is not a Cube: ' + list[i].type);
            const where = cube.x + ', ' + cube.y + ', ' + cube.z;
            if(!this.#inside(cube.x, cube.y, cube.z, width, height, depth)) throw new Error(label + ' is outside the map: ' + where);
            if(grid[cube.x][cube.y][cube.z] !== null) throw new Error(label + ' is on a cell already used: ' + where);
            grid[cube.x][cube.y][cube.z] = cube;
        }
        return grid;
    }

    /** Les cubes actuels dans une grille aux nouvelles dimensions ; ceux qui sortent sont écartés. */
    #keepCubes(width, height, depth){
        const grid = this.#newGrid(width, height, depth);
        const cubes = this.#cubes;
        for(let x = 0; x < cubes.length; x++)
            for(let y = 0; y < cubes[x].length; y++)
                for(let z = 0; z < cubes[x][y].length; z++){
                    const cube = cubes[x][y][z];
                    if(cube != null && this.#inside(cube.x, cube.y, cube.z, width, height, depth))
                        grid[cube.x][cube.y][cube.z] = cube;
                }
        return grid;
    }

    /** Les joueurs ou les entités du document : il faut une Entity, dans la grille. */
    #readEntities(name, list, width, height, depth){
        const read = [];
        for(let i = 0; i < list.length; i++){
            const label = name + '[' + i + ']';
            const entity = this.#create(list[i], label);
            if(!(entity instanceof Entity)) throw new Error(label + ' is not an Entity: ' + list[i].type);
            if(!this.#inside(entity.x, entity.y, entity.z, width, height, depth))
                throw new Error(label + ' is outside the map: ' + entity.x + ', ' + entity.y + ', ' + entity.z);
            read[read.length] = entity;
        }
        return read;
    }

    /** Les ids des joueurs et des entités : non vides, et uniques entre les deux listes. */
    #checkIds(players, entities){
        const ids = new Set();
        const all = players.concat(entities);
        for(let i = 0; i < all.length; i++){
            const id = all[i].id;
            if(id === "" || ids.has(id)) throw new Error('entity id "' + id + '" is empty or already used');
            ids.add(id);
        }
    }

    /** Les pièces du document : il faut une Room, avec un id non vide et unique. */
    #readRooms(list){
        const read = [];
        const ids = new Set();
        for(let i = 0; i < list.length; i++){
            const label = 'rooms[' + i + ']';
            const room = this.#create(list[i], label);
            if(!(room instanceof Room)) throw new Error(label + ' is not a Room: ' + list[i].type);
            if(room.id === "" || ids.has(room.id)) throw new Error('room id "' + room.id + '" is empty or already used');
            ids.add(room.id);
            read[read.length] = room;
        }
        return read;
    }
    
    /** Une liste du document : chaque élément présent, en cases entières. */
    #checkPositions(name, list){
        if(list == null) return;
        if(!Array.isArray(list)) throw new Error(name + ' must be a list');
        for(let i = 0; i < list.length; i++) Location.check(list[i], { integer: true, label: name + '[' + i + ']' });
    }

    #toJsonList(list){
        const json = [];
        for(let i = 0; i < list.length; i++)
            if(list[i] != null) json[json.length] = list[i].toJSON();
        return json;
    }

}
