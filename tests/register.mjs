/**
 * Lancé par npm test (--import) avant les tests : installe les crochets de
 * loader.mjs, qui font trouver Control à Node. registerHooks remplace
 * l'option --experimental-loader et module.register, que Node annonce comme
 * appelés à disparaître (il existe depuis Node 22.15).
 */
import { registerHooks } from 'node:module';
import { resolve, load } from './loader.mjs';

registerHooks({ resolve, load });
