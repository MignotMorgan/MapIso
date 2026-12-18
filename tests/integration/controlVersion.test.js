/**
 * control.version note le commit de Control avec lequel MapIso est vérifié
 * (GitHub prend ce commit-là). Ici, on dit seulement si le Control du dossier
 * voisin est celui-là : un autre peut marcher, mais ce n'est pas la
 * combinaison vérifiée. Ce test n'échoue pas pour cela.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const noted = readFileSync(new URL('../../control.version', import.meta.url), 'utf8').trim();
const control = fileURLToPath(new URL('../../../Control/', import.meta.url));

test('control.version nomme un commit de Control ; dit si le Control voisin est celui-là', t => {
    assert.match(noted, /^[0-9a-f]{40}$/, 'control.version contient le commit complet de Control');
    let top = null, here = null;
    try {
        [top, here] = execFileSync('git', ['-C', control, 'rev-parse', '--show-toplevel', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(/\r?\n/);
    } catch {}
    // Un dossier Control sans git, placé dans un autre dépôt, donnerait le commit de ce dépôt-là.
    const same = path => realpathSync(resolve(path)).toLowerCase();
    if(top === null || same(top) !== same(control)){
        t.diagnostic('Le dossier Control voisin n\'est pas un dépôt git : impossible de dire son commit (control.version : ' + noted.slice(0, 7) + ').');
        return;
    }
    if(here !== noted)
        t.diagnostic('Le Control voisin est au commit ' + here.slice(0, 7) + ', pas à ' + noted.slice(0, 7)
            + ' (control.version), celui avec lequel MapIso est vérifié : « git checkout ' + noted.slice(0, 7) + ' » dans le dossier Control.');
});
