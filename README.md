# MapIso

Un moteur de carte isométrique en JavaScript, sans dépendance extérieure :
étages, pièces, personnages animés et recherche de chemin.
Les fenêtres et les contrôles viennent de [Control](https://github.com/MignotMorgan/Control).

## Lancer la démo

Les deux dépôts doivent être côte à côte, dans des dossiers nommés `Control` et `MapIso` :

```
git clone https://github.com/MignotMorgan/Control.git
git clone https://github.com/MignotMorgan/MapIso.git
```

MapIso est vérifié avec un commit précis de Control, noté dans `control.version`.
Pour prendre celui-là, dans le dossier `Control` :

```
git checkout <le commit de control.version>
```

Un Control plus récent marche souvent, mais ce n'est pas la combinaison vérifiée ;
`npm test` dit lequel est en place (voir « Tests »).

Lancer un serveur depuis le dossier qui contient les deux, par exemple avec Python :

```
python -m http.server 5501
```

Puis ouvrir <http://localhost:5501/MapIso/>.

Ouvrir `index.html` directement ne fonctionne pas : le navigateur refuse de charger
des modules depuis un fichier local. Avec Live Server (VS Code), ouvrir le dossier
parent, et non `MapIso` seul.

## Commandes

- **Clic gauche sur le sol** : le personnage sélectionné y marche ; un groupe y va ensemble, une case chacun.
- **Clic gauche sur un personnage** : le sélectionner.
- **Bouton gauche, glissé** : tracer un cadre ; les personnages qu'il touche forment un groupe. Au doigt, glisser fait de même.
- **Bouton du milieu, maintenu** : déplacer la vue.
- **Molette** : zoomer.
- **Bouton droit, maintenu** : déplacer une fenêtre ou un panneau, ou le redimensionner par son bord.

## Tests

Il faut Node 22.15 ou plus, et Control dans le dossier voisin, comme pour la démo.
Depuis le dossier `MapIso` :

```
npm test
```

Les tests vérifient le moteur (cubes, pièces, personnages, recherche de chemin,
sauvegardes), les animations, la vue de la carte et la sélection à la souris, sans
navigateur et sans rien installer.
Node ne lit pas la carte d'import de `index.html` : `tests/loader.mjs` lui fait
trouver Control par `Control/…`, comme le navigateur.

`npm test` dit aussi si le Control du dossier voisin est celui de `control.version`
(sans échouer pour cela).

GitHub les lance à chaque envoi, chaque lundi matin et à la demande (« Run workflow »
sur la page Actions), sur Windows et Linux avec Node 22, 24 et 26, avec le Control de
`control.version`. Le lundi et à la demande, « latest Control » essaie aussi le dernier
Control : s'il échoue, MapIso n'est pas cassé, mais il devra suivre Control avant que
`control.version` avance.

La démo est aussi ouverte dans de vrais navigateurs (Chromium, Firefox et WebKit, le
moteur de Safari) : elle se charge sans erreur, la carte se dessine, un clic sur le sol
y envoie le héros, la molette et le bouton du milieu déplacent la vue, le bouton droit
déplace une fenêtre. Il faut l'installer une fois, puis le lancer :

```
npm install
npx playwright install chromium firefox webkit
npm run test:browser
```

GitHub le fait aussi à chaque envoi et chaque lundi, avec le Control de `control.version`. Ces tests
prennent la démo telle qu'elle est dans le dossier : `demoWorld.js` compris.

## État du projet

Version alpha : le code et le format des sauvegardes peuvent changer.
MapIso suit Control : `control.version` avance quand MapIso a été vérifié avec un Control plus récent.
