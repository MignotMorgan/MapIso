/**
 * Chargeur pour Node : MapIso importe Control par 'Control/…', que le
 * navigateur résout par la carte d'import de index.html (Control est le
 * dossier voisin de MapIso). Node ne lit pas cette carte : on fait la même
 * traduction ici. Control n'a pas de package.json, donc Node lirait ses
 * fichiers comme du CommonJS : on lui dit que ce sont des modules.
 */
const control = new URL('../../Control/', import.meta.url).href;

export function resolve(specifier, context, nextResolve){
    if(specifier.startsWith('Control/'))
        return nextResolve(control + specifier.slice('Control/'.length), context);
    return nextResolve(specifier, context);
}

export function load(url, context, nextLoad){
    if(url.startsWith(control)) return nextLoad(url, { ...context, format: 'module' });
    return nextLoad(url, context);
}
