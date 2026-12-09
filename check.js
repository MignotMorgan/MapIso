/**
 * Les vérifications des valeurs lues dans un JSON.
 *
 * Chaque fromJSON les appelle dans sa méthode privée #check, avant d'écrire
 * quoi que ce soit : une valeur fautive lève une erreur et l'objet reste tel
 * qu'il était. Les accesseurs, eux, ne vérifient rien.
 *
 * Une valeur absente (null ou undefined) est toujours permise : la clé garde
 * alors sa valeur par défaut, comme le veut le motif de fromJSON.
 * label : le nom de l'élément vérifié, repris au début du message.
 */
export class Check{

    /** Un vrai booléen : true ou false, et non "false" ou 0. */
    static boolean(value, { label = 'value' } = {}){
        if(value == null || typeof value === 'boolean') return;
        throw new Error(label + ' must be true or false: ' + Check.show(value));
    }

    /**
     * Un nombre fini, entier avec integer: true, entre min et max inclus quand
     * ils sont donnés. Un texte comme "5" est refusé.
     */
    static number(value, { integer = false, min = null, max = null, label = 'value' } = {}){
        if(value == null) return;
        if((integer ? Number.isInteger(value) : Number.isFinite(value))
            && (min == null || value >= min) && (max == null || value <= max)) return;
        const rule = (integer ? 'a whole number' : 'a finite number')
            + (min != null && max != null ? ' from ' + min + ' to ' + max
            : min != null ? ' of at least ' + min
            : max != null ? ' of at most ' + max : '');
        throw new Error(label + ' must be ' + rule + ': ' + Check.show(value));
    }

    /** Un texte. */
    static text(value, { label = 'value' } = {}){
        if(value == null || typeof value === 'string') return;
        throw new Error(label + ' must be a text: ' + Check.show(value));
    }

    /** Une liste de textes, comme les noms de textures d'un cube. Un texte seul est refusé. */
    static texts(value, { label = 'value' } = {}){
        if(value == null) return;
        if(!Array.isArray(value)) throw new Error(label + ' must be a list of texts: ' + Check.show(value));
        value.forEach((item, i) => {
            if(typeof item !== 'string') throw new Error(label + '[' + i + '] must be a text: ' + Check.show(item));
        });
    }

    /** Une valeur parmi celles permises, comme une direction. */
    static oneOf(value, values, { label = 'value' } = {}){
        if(value == null || values.includes(value)) return;
        throw new Error(label + ' must be one of ' + values.join(', ') + ': ' + Check.show(value));
    }

    /** La valeur telle qu'on l'écrit dans un message : un texte entre guillemets, une liste ou un objet en JSON. */
    static show(value){
        if(typeof value === 'string') return '"' + value + '"';
        if(typeof value === 'object') return JSON.stringify(value);
        return String(value);
    }
}
