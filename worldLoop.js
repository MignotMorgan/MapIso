/**
 * La boucle du monde : elle fait avancer une carte au rythme du temps réel,
 * que quelque chose l'affiche ou non.
 *
 * Elle ne dépend ni de la vue ni du navigateur : le même code peut tourner
 * dans une page ou sur un serveur.
 *
 * C'est le seul endroit qui lit l'horloge. Le temps réel écoulé s'accumule, et
 * la boucle fait autant de pas fixes (WorldMap.step, stepLength millisecondes)
 * qu'il en contient ; le reste attend l'appel suivant. Le monde avance donc
 * toujours par tranches identiques, quel que soit le rythme de l'ordinateur.
 *
 * interval : millisecondes entre deux réveils de la boucle. Un onglet caché
 * est réveillé moins souvent (environ une fois par seconde) : la boucle
 * rattrape alors son retard en plusieurs pas.
 * maxLate : retard maximal rattrapé d'un coup, en millisecondes. Au-delà
 * (ordinateur en veille), le temps est abandonné plutôt que de geler la page.
 */
export class WorldLoop{

    #worldMap = null;
    #interval = 16;
    #maxLate = 1000;
    #timer = null;
    // last : dernier relevé de l'horloge. late : temps réel pas encore converti en pas.
    #last = 0;
    #late = 0;

    constructor(worldMap, interval = 16){
        this.#worldMap = worldMap;
        this.#interval = interval;
    }

    start(){
        if(this.#timer !== null) return;
        this.#last = performance.now();
        this.#late = 0;
        this.#timer = setInterval(() => this.#run(), this.#interval);
    }

    stop(){
        clearInterval(this.#timer);
        this.#timer = null;
    }

    // performance.now ne recule jamais, contrairement à l'heure de l'ordinateur.
    #run(){
        const now = performance.now();
        // Seul le temps nouveau est plafonné : le reste d'un appel précédent n'est jamais perdu.
        this.#late += Math.min(now - this.#last, this.#maxLate);
        this.#last = now;
        const length = this.#worldMap.stepLength;
        while(this.#late >= length){
            this.#worldMap.step();
            this.#late -= length;
        }
    }
}
