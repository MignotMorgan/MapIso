/**
 * Sert la démo aux tests de navigateur, sur cet ordinateur seulement.
 * La démo prend Control dans le dossier voisin (« ../Control/ ») : le serveur part donc du dossier
 * qui contient MapIso et Control, mais ne donne que ces deux dossiers-là.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const allowed = [join(root, 'MapIso') + sep, join(root, 'Control') + sep];
const types = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

createServer(async (request, response) => {
    try{
        // new URL retire les « .. » : on ne peut pas sortir des deux dossiers.
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const file = join(root, path.endsWith('/') ? path + 'index.html' : path);
        if(!allowed.some(folder => file.startsWith(folder))) throw new Error('hors de MapIso et de Control');
        const body = await readFile(file);
        response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
        response.writeHead(404).end();
    }
}).listen(5503, '127.0.0.1');
