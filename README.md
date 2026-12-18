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

Lancer un serveur depuis le dossier qui contient les deux, par exemple avec Python :

```
python -m http.server 5501
```

Puis ouvrir <http://localhost:5501/MapIso/>.

Ouvrir `index.html` directement ne fonctionne pas : le navigateur refuse de charger
des modules depuis un fichier local. Avec Live Server (VS Code), ouvrir le dossier
parent, et non `MapIso` seul.

## Commandes

- **Clic gauche sur le sol** : le personnage sélectionné y marche.
- **Clic gauche sur un personnage** : le sélectionner.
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
sauvegardes) et la vue de la carte, sans navigateur et sans rien installer.
Node ne lit pas la carte d'import de `index.html` : `tests/loader.mjs` lui fait
trouver Control par `Control/…`, comme le navigateur.

GitHub les lance à chaque envoi, chaque lundi matin et à la demande (« Run workflow »
sur la page Actions), sur Windows et Linux avec Node 22, 24 et 26, avec la dernière
version de Control : un changement de Control qui casse MapIso se voit en une semaine
au plus.

## État du projet

Version alpha : le code et le format des sauvegardes peuvent changer.
MapIso suit la dernière version de Control : mettre les deux à jour ensemble.
