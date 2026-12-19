import { Core } from 'Control/core.js';
import { Mouse } from 'Control/input.js';
import { Point } from '../../point.js';

// DRAG : de combien de pixels la souris doit bouger, bouton gauche tenu, pour tracer un rectangle et non cliquer.
const DRAG = 5;

/** La souris sur la carte : survol, sélection, ordre de marche, rectangle de sélection, zoom, pan. */
export class MouseMapView extends Mouse{

    #panFrom = new Point();
    //press : où le bouton gauche a été enfoncé sur la carte, en pixels ; null s'il ne l'a pas été.
    #press = null;

    constructor(control){
        super(control);
    }

    hover(){
        super.hover();
        const mapview = this.control;
        if(Core.mousehover.control !== mapview)return;
        mapview.casePoint = mapview.caseFromMouse();
    }

    /**
     * Bouton gauche : rien ne part à l'appui. Relâché sans avoir bougé, c'est
     * un clic (leftUp) ; glissé de DRAG pixels, c'est un rectangle (dragLeft).
     */
    leftDown(){
        super.leftDown();
        const mouse = this.control.mouseFromScreen();
        this.#press = {x: mouse.x, y: mouse.y};
    }
    /** Bouton gauche tenu : passé DRAG pixels, le rectangle part du point d'appui et suit la souris. */
    dragLeft(){
        const mapview = this.control;
        const press = this.#press;
        if(press === null) return;
        if(!mapview.selectedMulti.active){
            const mouse = mapview.mouseFromScreen();
            if(Math.hypot(mouse.x - press.x, mouse.y - press.y) < DRAG) return;
            mapview.selectedMultiDown(press);
        }
        mapview.selectedMultiMove();
    }
    /**
     * Relâché après un rectangle : les personnages touchés deviennent le groupe.
     * Relâché sans avoir bougé, un clic : on désigne un personnage pour le
     * sélectionner, on désigne le sol pour y envoyer le groupe. C'est la
     * boucle de jeu la plus courante d'un moteur isométrique.
     */
    leftUp(){
        super.leftUp();
        const mapview = this.control;
        const press = this.#press;
        this.#press = null;
        if(press === null) return;
        if(mapview.selectedMulti.active){
            mapview.selectedMultiUp();
            return;
        }
        mapview.casePoint = mapview.caseFromMouse();
        mapview.onTarget();

        const entity = mapview.findEntity(mapview.target.id);
        if(entity !== null && entity.canMove) mapview.select(mapview.target.id);
        else mapview.moveSelectedTo(mapview.target.cube);
    }
    /** Relâché hors de la carte : un rectangle en cours se termine là ; un clic, lui, est annulé. */
    leftUpOutside(){
        super.leftUpOutside();
        const mapview = this.control;
        this.#press = null;
        if(mapview.selectedMulti.active) mapview.selectedMultiUp();
    }

    /** Clic milieu : on saisit la carte. Le suivi caméra s'arrête. */
    middleDown(){
        const mapview = this.control;
        mapview.following = false;
        const mouse = mapview.mouseFromScreen();
        this.#panFrom.set(mouse.x, mouse.y);
    }
    dragMiddle(){
        const mapview = this.control;
        const mouse = mapview.mouseFromScreen();
        mapview.pan(mouse.x - this.#panFrom.x, mouse.y - this.#panFrom.y);
        this.#panFrom.set(mouse.x, mouse.y);
    }

    /**
     * La molette zoome : vers l'avant on rapproche, vers l'arrière on éloigne,
     * et la page ne défile pas en même temps. Un glissement horizontal
     * (deltaY à 0, sur un pavé tactile) ne zoome pas : la page peut défiler.
     */
    wheel(deltaX, deltaY){
        if(deltaY === 0) return false;
        const mapview = this.control;
        mapview.caseCount = mapview.caseCount + (deltaY < 0 ? -1 : 1);
        return true;
    }
}
