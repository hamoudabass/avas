# EcoCollect · AVAS — pilote du quartier Ali

La connexion ouvre directement l’espace correspondant au compte. Le site dans `public/` utilise HTML, CSS et JavaScript natifs. Le service Node.js dans `functions/` vérifie le jeton Firebase, le rôle, le secteur et les écritures financières. Les comptes sont nominatifs. La configuration Web de `ecocollect26` est intégrée. Aucune donnée d’habitant, aucun mot de passe et aucune clé privée ne doivent être publiés dans Git.

**Attention** — GitHub Pages ne sert que les fichiers statiques. Le navigateur doit atteindre le service privé sur la même origine au chemin `/api/avas`. Ouvrir le HTML seul ne suffit pas. Le fichier historique [demo.html](demo.html) contient une ancienne simulation indépendante.

## Essai sur les comptes Firebase existants

Ce mode utilise les comptes et profils réels de **ecocollect26**. Il ne crée aucun utilisateur. Les opérations de test restent dans `avasV2/essai-…` et les visites provisoires utilisent une file distincte sur cet appareil. Ne saisir que des données fictives. Ne pas utiliser de véritables sommes ni diffuser les reçus. Les journaux de connexion Firebase restent réels.

Depuis la racine du dépôt sur un environnement de confiance autorisé pour Firebase Admin, avec Node 22 et les identifiants par défaut Google disponibles, lancer les commandes suivantes.

```sh
npm ci --prefix functions --ignore-scripts
node functions/trial.cjs
```

Le serveur vérifie les profils actifs, leur correspondance avec Authentication et la présence des trois rôles. Il écoute sur 127.0.0.1:8081. En local ouvrir http://127.0.0.1:8081, ou utiliser l’aperçu Web du port 8081 dans Cloud Shell. Vérifier la bannière ESSAI et conserver le code affiché dans le terminal. Utiliser la même instance pour les trois rôles.

1. Administration — ouvrir une campagne à 500 FDJ fictifs.
2. Collecteur — sur la carte, choisir G0001 du secteur A. Créer un foyer fictif, enregistrer 500 FDJ et soumettre la caisse.
3. Comptable — comparer le reçu au bordereau et saisir 500 FDJ. Vérifier la validation et l’écart nul.
4. Administration — vérifier le rapport, le journal et l’absence d’opérations de test dans le registre du pilote.

Pour reprendre un essai, ajouter son identifiant complet à la commande node. Pour le bilan seul, ajouter ensuite `--bilan`. Un nouveau démarrage sans identifiant ouvre un nouvel essai. L’arrêt du serveur ne supprime rien. Le nettoyage doit cibler exclusivement le document d’essai identifié et ses sous-collections, après vérification. Ne jamais supprimer `avasV2/ali` ou les comptes Authentication.

## Essai local des trois espaces

Utiliser Node 22, Java 21, la CLI Firebase et un accès Internet pour télécharger les modules, les émulateurs et le SDK Auth. Depuis la racine du dépôt, sur un ordinateur de test, exécuter les commandes suivantes.

```sh
npm ci --prefix functions
npm test --prefix functions
firebase emulators:exec --only auth,firestore --project demo-avas "node functions/demo.cjs"
```

Ouvrir [l’application locale](http://127.0.0.1:8190). Le terminal affiche trois adresses et un mot de passe aléatoire valable pour cette simulation. Laisser la commande active. Les adresses sont admin@example.org, agent@example.org et comptable@example.org. Ne saisir aucune donnée personnelle réelle. Fermer avec Ctrl+C. Les données des émulateurs sont éphémères. Synchroniser les visites provisoires avant fermeture.

1. **Administration** — ouvrir Campagnes, saisir le mois et le tarif de test, par exemple 500 FDJ. Les secteurs A à D sont prédéfinis. Les comptes individuels se créent dans Équipe. Dans les émulateurs, les liens de définition de mot de passe s’affichent dans les journaux.
2. **Collecteur** — ouvrir Carte et choisir un bâtiment du secteur A (G0001 à G0214, dans la partie supérieure gauche du plan). Le premier toucher agrandit la zone, le second choisit le contour. Pour un bâtiment absent, centrer la carte puis vérifier les coordonnées du formulaire. Créer le foyer, imprimer son QR, enregistrer une absence, puis un versement partiel. Vérifier la fiche avant de créer une nouvelle inscription.
3. **Collecteur** — dans Caisse, demander une correction motivée avant toute remise si nécessaire.
4. **Comptabilité** — dans Anomalies, contrôler la demande. L’approbateur doit être distinct du demandeur et du collecteur. Le montant initial reste consultable.
5. **Collecteur** — synchroniser toutes les visites et soumettre la caisse. Elle regroupe les paiements non remis de toutes les campagnes.
6. **Comptabilité** — ouvrir Caisses, contrôler les lignes et compter les espèces. Une différence impose une justification et ouvre une anomalie. Recompter le total après régularisation. Seul un écart nul permet la validation. Imprimer le bordereau. Une remise validée reste verrouillée.
7. **Administration** — comparer les montants, vérifier le journal et imprimer le bilan sans détail. Les rapports s’exportent au format XML compatible Excel ou en PDF par la boîte de dialogue d’impression. Les dates sont celles de Djibouti.

## Activation dans ecocollect26

1. Dans la [console Firebase](https://console.firebase.google.com/project/ecocollect26/overview), vérifier le projet et les services existants. Activer Authentication par e-mail et mot de passe, définir le domaine autorisé et créer la base Firestore par défaut si nécessaire.
2. Créer le premier compte dans Authentication, avec une adresse contrôlée, et copier son UID. Dans Firestore, créer le document `avasV2/ali/users/UID` où UID désigne cette valeur. Ajouter les champs suivants.

| Champ | Type | Valeur |
|---|---|---|
| name | chaîne | Nom du responsable |
| email | chaîne | Adresse du compte |
| role | chaîne | admin |
| active | booléen | true |
| zone | chaîne | vide |

3. Vérifier les règles en place et sauvegarder les données existantes. Le fichier firestore.rules bloque tous les accès directs des navigateurs. Le SDK Admin gère les opérations. Sur un projet partagé, adapter les règles existantes et retirer toute autorisation générale couvrant avasV2. Ne jamais écraser les règles d’une autre application. La V2 ne migre aucune donnée V1.
4. Choisir un hébergement parmi les deux ci-dessous. Le service et le site doivent rester sur la même origine HTTPS. Utiliser un environnement de recette distinct avant d’accepter de l’argent réel.

### Hébergement Firebase

Cloud Functions nécessite le [forfait Blaze](https://firebase.google.com/docs/functions/get-started). Vérifier le budget et la facturation avant activation. Avec un compte déjà autorisé et un projet dédié, depuis la racine du dépôt, après vérification des règles, des fonctions et du site existants, les commandes de déploiement sont les suivantes.

```sh
npm ci --prefix functions
firebase deploy --only firestore:rules --project ecocollect26
firebase deploy --only functions:avas,hosting --project ecocollect26
```

### Hébergement sur un serveur administré par l’AVAS

Servir uniquement le répertoire public via un serveur HTTPS. Sur le serveur, fournir au processus Node une identité Google avec les permissions minimales pour Authentication et Firestore via les identifiants par défaut de l’application (ADC). Conserver tout fichier d’identification hors du dépôt et de la racine Web. Appliquer les règles Firestore après vérification. Démarrer le service via `npm start --prefix functions`. Le service écoute sur 127.0.0.1:8097. Dans le bloc HTTPS du serveur Nginx, ajouter le routage suivant.

```nginx
location = /api/avas {
    proxy_pass http://127.0.0.1:8097;
    proxy_set_header Authorization $http_authorization;
    proxy_set_header Host $host;
    client_max_body_size 16k;
}
```

La version autonome n’utilise pas Cloud Functions. Les quotas Firebase et les frais éventuels des autres services restent à surveiller.

## Choix de gestion à confirmer avec l’AVAS

- Montants en FDJ entiers et encaissements en espèces. Une campagne définit un tarif mensuel commun. Les paiements fractionnés sont acceptés dans la limite du solde. Une campagne antérieure doit être ouverte pour encaisser ses arriérés. Traiter un mois à la fois. Les exonérations, archives et affectations reflètent la situation actuelle du foyer. Le total attendu évolue avec le registre actif. Archiver le bilan à chaque clôture.
- Chaque agent voit les foyers non attribués de son secteur et ceux qui lui sont affectés. L’affectation nominative prévaut. En cas de mutation, vérifier les affectations et les remises en attente. Suspendre un profil coupe ses prochains accès au service. Révoquer aussi son accès dans Authentication lors du départ et récupérer l’appareil.
- Une visite est distincte d’un paiement. Le ramassage dispose de trois états indépendants. Les codes QR contiennent uniquement l’identifiant du foyer. Si la caméra ne prend pas en charge BarcodeDetector, saisir le code manuellement. Vérifier les appareils physiques et l’impression avant le pilote.
- La session est conservée en mémoire. Après connexion, seules les visites sur les foyers déjà chargés peuvent être mises en attente dans IndexedDB sur l’appareil. Pas de reçu avant confirmation. Le serveur vérifie l’identifiant d’opération et le solde. En cas de conflit, vérifier la fiche et la caisse avec le comptable avant de retirer une saisie provisoire. Ne jamais vider le stockage d’un téléphone avec des versements en attente. L’horodatage comptable correspond à la synchronisation. Verrouiller les appareils, limiter les notes personnelles et définir une politique de conservation.
- Un montant validé et remis ne peut plus être effacé. En cas de contestation après remise, enregistrer un signalement avec la référence et faire instruire une régularisation par l’AVAS. Aucune annulation automatique après remise. Le journal d’audit est visible par l’administration. Il ne protège pas des modifications manuelles par un propriétaire du projet.
- L’API est dimensionnée pour le pilote. Elle charge les collections en mémoire à froid, puis vérifie une révision transactionnelle. Utiliser l’application pour les écritures. Avant extension à la ville, prévoir pagination, revue des droits, sauvegardes et tests de charge. Les frais dépendent des volumes de lecture et du mode d’hébergement.

## Carte

[Google Research Open Buildings v3](https://sites.research.google/gr/open-buildings/) sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les 1 346 contours sont des constructions indicatives, pas des ménages recensés. Le fichier public/ali.json conserve les centres et les sommets. Longitude = 42.70 + x/100000. Latitude = 11.16 − y/100000. Identifiants A de G0001 à G0214, B de G0215 à G0566, C de G0567 à G0968 et D de G0969 à G1346. Les autres quartiers nécessitent encore une cartographie validée.
