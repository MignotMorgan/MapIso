/**
 * Harnais des tests de la vue, sous Node, sans navigateur.
 *
 * Tout est réel (FormView, MapView, DrawMapView, PaintFormView, AnimColor)
 * sauf le canvas : un faux contexte 2D enregistre chaque remplissage, avec
 * sa couleur et le rectangle de découpe en cours. Chaque nom de texture
 * reçoit une couleur unique ; la face du dessus d'un AnimColor est peinte
 * avec cette couleur exacte, en dernier. On retrouve donc, dans l'ordre,
 * quel nom a été peint, où, et dans quelle découpe.
 *
 * Il faut lancer Node avec le chargeur : node --experimental-loader ./tests/loader.mjs
 */
import { FactoryFormView } from '../../Controls/Base/factoryFormView.js';
import { FactoryMapView } from '../../Controls/Base/factoryMapView.js';
import { AnimCatalog } from '../../Animations/animCatalog.js';
import { AnimColor } from '../../Animations/animColor.js';
import { Core } from 'Control/core.js';
import { make } from '../helpers.js';

/** Un faux contexte 2D : il ne dessine rien, il note les remplissages. */
export class FakeContext{
    fills = [];
    // clips : une entrée par save() ; rect = la dernière découpe, depth = combien de découpes sont imbriquées.
    #clips = [{ rect: null, depth: 0 }];
    #path = [];

    constructor(){
        // Les propriétés du vrai contexte, avec des valeurs plausibles.
        Object.assign(this, { fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
            font: '10px sans-serif', textBaseline: 'alphabetic', textAlign: 'start', filter: 'none',
            globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, lineCap: 'butt',
            lineDashOffset: 0, lineJoin: 'miter', miterLimit: 10, shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)',
            shadowOffsetX: 0, shadowOffsetY: 0, direction: 'ltr' });
    }
    reset(){ this.fills = []; }
    save(){ this.#clips.push(this.#clips[this.#clips.length - 1]); }
    restore(){ if(this.#clips.length > 1) this.#clips.pop(); }
    beginPath(){ this.#path = []; }
    rect(x, y, width, height){ this.#path.push({ x, y, width, height }); }
    clip(){
        const top = this.#clips[this.#clips.length - 1];
        this.#clips[this.#clips.length - 1] = { rect: this.#path[this.#path.length - 1] ?? null, depth: top.depth + 1 };
    }
    moveTo(){} lineTo(){} closePath(){} stroke(){} arc(){} setLineDash(){} strokeRect(){} clearRect(){}
    fillText(){} strokeText(){} drawImage(){} setTransform(){} resetTransform(){} translate(){} scale(){}
    getLineDash(){ return []; }
    measureText(text){ return { width: String(text).length * 6 }; }
    fill(){ this.#record(); }
    fillRect(){ this.#record(); }
    #record(){
        const top = this.#clips[this.#clips.length - 1];
        this.fills.push({ color: this.fillStyle, clip: top.rect, depth: top.depth });
    }
}

let context = null;

// listeners : les écouteurs posés par runtime.js, par type d'événement.
const listeners = new Map();
function listen(type, listener){ listeners.set(type, listener); }

/**
 * Un faux document : PaintCanvas en demande un canvas et un body ; runtime.js
 * y pose ses écouteurs de souris et lit le défilement de la page (toujours 0 ici).
 */
function installDocument(){
    if(globalThis.document !== undefined) return;
    globalThis.document = {
        body: { appendChild(){}, style: {} },
        documentElement: { scrollLeft: 0, scrollTop: 0 },
        addEventListener: listen,
        createElement(){
            return { style: {}, width: 0, height: 0, getContext(){ return context; } };
        }
    };
}

/**
 * Charge runtime.js de Control avec un faux window, comme le ferait la page :
 * ses écouteurs sont recueillis, sans boucle d'affichage (les tests appellent
 * frame() eux-mêmes). Renvoie send(type, propriétés), qui envoie un faux
 * événement à l'écouteur de ce type (s'il y en a un) et renvoie l'événement.
 */
export async function loadRuntime(){
    installDocument();
    if(globalThis.window === undefined){
        globalThis.window = { document: globalThis.document, pageXOffset: 0, pageYOffset: 0,
            addEventListener: listen, requestAnimationFrame(){ return 1; } };
        await import('Control/runtime.js');
        listeners.get('load')();
    }
    return function send(type, properties = {}){
        // Un pointermove sans bouton qui change porte button = -1.
        const event = { clientX: 0, clientY: 0, button: type === 'pointermove' ? -1 : 0, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, defaultPrevented: false, ...properties };
        event.preventDefault = () => { event.defaultPrevented = true; };
        // Un type sans écouteur est ignoré, comme dans le navigateur.
        const listener = listeners.get(type);
        if(listener !== undefined) listener(event);
        return event;
    };
}

const colors = new Map();
const names = new Map();

/**
 * Range des AnimColor dans le catalogue, une couleur unique par nom.
 * La couleur est écrite comme AnimColor écrit sa face du dessus (rgba).
 */
export function paintNames(...list){
    for(const name of list){
        if(colors.has(name)) continue;
        const i = colors.size + 1;
        const r = i % 256, g = Math.floor(i / 256) % 256;
        const hex = '#' + [r, g, 7].map(v => v.toString(16).padStart(2, '0')).join('');
        colors.set(name, hex);
        names.set(`rgba(${r}, ${g}, 7, 1)`, name);
        AnimCatalog.add(make(AnimColor, { name, color: hex }));
    }
}

/**
 * Les noms peints, dans l'ordre : une entrée par face du dessus.
 * clip : la dernière découpe en cours ; sliced : vrai pour une tranche de
 * sprite, la seule découpe posée à l'intérieur de celle de la vue.
 */
export function painted(ctx){
    const list = [];
    for(const fill of ctx.fills){
        const name = names.get(fill.color);
        if(name !== undefined) list.push({ name, clip: fill.clip, depth: fill.depth });
    }
    const view = Math.min(...list.map(entry => entry.depth));
    return list.map(entry => ({ name: entry.name, clip: entry.clip, sliced: entry.depth > view }));
}

/**
 * Une fenêtre et sa carte, comme main.js, sur le faux canvas.
 * Rien n'est dessiné tant qu'on n'appelle pas frame().
 */
export function createView({ worldMap, width = 1000, height = 500, caseCount = 10, maxZ = 1, location = [0, 0, 0] }){
    installDocument();
    // Un appel que le faux contexte ne connaît pas ne fait rien, au lieu de lever une erreur.
    context = new Proxy(new FakeContext(), { get: (target, key) => key in target ? (typeof target[key] === 'function' ? target[key].bind(target) : target[key]) : () => undefined });
    const ctx = context;
    // Chaque test part d'une liste de contrôles vide : un formulaire s'y ajoute à sa création.
    Core.controls.length = 0;
    const form = new FactoryFormView().create(0, 0, width + 200, height + 200);
    const mapView = new FactoryMapView().create(50, 50, width, height);
    mapView.caseCount = caseCount;
    form.add(mapView);
    mapView.worldMap = worldMap;
    mapView.floorsDefault = [];
    mapView.maxZ = maxZ;
    mapView.moveTo(...location);
    mapView.drawing.showHover = false;
    /** Une image, comme la boucle de Control : effacer, mettre à jour, dessiner. */
    function frame(){
        ctx.reset();
        form.paint.clear();
        form.update();
        form.draw(undefined);
        return painted(ctx);
    }
    return { form, mapView, ctx, frame };
}
