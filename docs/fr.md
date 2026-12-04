# Irigo Angers

## Présentation

Cette intégration amène le **réseau Irigo** dans Gladys : les trois lignes de tramway (A, B et C) et les bus d’Angers Loire Métropole. Elle donne les **prochains départs, corrigés en temps réel, avec leur retard**, aux arrêts que vous choisissez (trois dans le formulaire, jusqu’à 10 de plus avec un bouton), filtrés par ligne et par direction. Elle suit aussi le **trafic** de six lignes au plus (normal, info trafic, perturbé, très perturbé), d’après les alertes d’Irigo : déviations, stations non desservies, travaux, manifestations. Chaque arrêt et chaque ligne devient un appareil à afficher sur un tableau de bord et à utiliser dans des scènes.

Les données viennent de l’**open data officiel du réseau Irigo**, publié sur `transport.data.gouv.fr` sous Licence Ouverte 2.0 (Etalab) : ni compte ni clé. Les **horaires** (GTFS) sont téléchargés une fois par jour s’ils ont changé, et gardés par l’intégration. Le **temps réel** (GTFS-RT) de tout le réseau est lu en **une seule requête pour tous les arrêts suivis**, chaque minute par défaut (toutes les 10 minutes quand aucun arrêt n’annonce rien dans la demi-heure, la nuit). Les alertes sont lues toutes les 5 minutes.

Irigo envoie ses **estimations pour l’heure qui vient** : un départ de la prochaine heure a son heure estimée et son retard. Au-delà, ce sont les **horaires théoriques**, marqués « (théorique) ». Les **courses supprimées** et les **arrêts non desservis** (déviations) sont signalés ; un tram ou un bus déjà passé n’est plus annoncé, même s’il était en avance.

C’est une intégration **cloud** : elle contacte `www.data.gouv.fr` et `chouette.enroute.mobi` (horaires), `ara-api.enroute.mobi` (temps réel, le serveur qui publie celui d’Irigo) et `notify.ratpdev.com` (alertes, le serveur de RATP Dev, dont RD Angers exploite le réseau). Rien d’autre ne quitte votre réseau.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Rien d’autre : l’open data d’Irigo ne demande ni compte ni clé.

## Configuration

| Champ                 | Quoi saisir                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Arrêt 1, 2, 3         | Le nom de l’arrêt tel qu’écrit dessus (« Foch-Haras », « Gares Papin ») ou l’identifiant d’un quai (« 1HARA »).   |
| Ligne                 | Seulement cette ligne : « A », « tram B », « 1 » ou « E20 ». Vide : toutes les lignes de l’arrêt.                 |
| Direction             | Seulement les destinations qui contiennent ces mots : « Roseraie », « Avrillé \| Verneau ». Vide : les deux sens. |
| Lignes suivies        | Les lignes dont vous suivez le trafic, six au plus : « A, B, C, 1 ».                                              |
| Lecture du temps réel | Toutes les 30 secondes, chaque minute, toutes les 2 minutes ou toutes les 5 minutes.                              |
| Langue des textes     | Noms des appareils, résumés et sorties des scènes. Les noms d’arrêts et les messages trafic restent en français.  |

Un arrêt réunit les quais d’un même nom au même endroit : « Foch-Haras » donne les deux sens des trams et des bus qui y passent. Si le même nom existe à deux endroits (« Chevallerie », « Petite Lande »), cela fait deux arrêts : saisissez alors l’identifiant d’un de ses quais. Le bouton **Chercher un arrêt** donne les arrêts qui contiennent quelques mots, avec les identifiants de leurs quais et leurs lignes (« Foch-Haras [1HARA, 2HARA, HARAS, HARAS-E] → A, C, 1, 2, 3, 4, 6, 8, 9, 10, 11, 301 »). Quelques mots suffisent quand un seul arrêt les contient. Les stations de tram ont leurs propres quais (« 1HARA », « 2HARA »). **Tester la connexion** redemande les horaires et lit aussitôt chaque arrêt et chaque ligne.

Une ligne s’écrit comme sur le véhicule : « A », « B », « C » (« tram A » marche aussi), « 1 » (ou « 01 »), « E20 » (ou « 20 »), « N1 », « NavM »… Les lignes scolaires (« 101 »…) sont gardées, comme les lignes 301 et 302, réservées aux usagers des ESAT et MFR.

Plus d’arrêts que les trois du formulaire (domicile, travail, école…) : **Ajouter un arrêt** prend les trois mêmes champs — arrêt, ligne, direction — et suit jusqu’à 10 arrêts de plus. **Lister les arrêts** montre tous les arrêts suivis, numérotés ; **Retirer un arrêt** prend ce numéro (ou le nom). Les arrêts ajoutés sont gardés dans la configuration de Gladys, donc dans ses sauvegardes.

## Utilisation

### Appareils

Dans l’onglet **Découvrir**, créez les appareils voulus :

- **Irigo \<arrêt\>** : le prochain départ en texte (« A → Roseraie · 3 min (+2 min de retard) »), l’attente du prochain départ et du suivant (minutes), et le retard du prochain (minutes, publié seulement quand il est suivi en temps réel) ;
- **Irigo tram A**, **Irigo ligne 8**, **Irigo ligne E20**… : le trafic en texte (« Trafic perturbé : Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé ») et le nombre de messages trafic en cours.

La nuit, sans départ dans les trois heures, l’appareil donne le premier départ du matin.

### Trafic

Irigo publie des **alertes** : un titre, un texte, les lignes concernées, leurs périodes et souvent le plan de la déviation (un PDF sur irigo.fr). Les émojis des titres sont retirés ; ceux du texte restent (⚠ la cause, ⛔ les arrêts non desservis, ▶ la consigne). L’état d’une ligne vient de sa plus forte alerte en cours : **très perturbé** pour une interruption ou une fermeture, **perturbé** pour une déviation, des stations non desservies, une manifestation ou des retards, **info trafic** sinon (horaires de fêtes, ligne réservée) ; **normal** sans alerte. Une alerte qui commence dans les trois jours est affichée « à venir ». Les périodes sont celles qu’Irigo publie : une déviation « du 09/11 au 18/12 » compte sur toute sa durée.

### Widgets du tableau de bord

![Le widget des départs Irigo à Foch-Haras et le widget du trafic Irigo des trams et de lignes de bus (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-irigo-angers/main/docs/assets/widgets.fr.png)

- **Départs Irigo** : les prochains départs d’un arrêt, en compact. Une ligne par ligne et destination, avec ses deux prochains départs, chacun avec son unité (« 2 min · 17 min » ; l’heure au-delà d’une heure d’attente : « 23:55 · 00:05 »). Un départ d’un autre jour donne son jour (« demain 05:30 ») et s’affiche alors seul. Les courses supprimées dans l’heure et les arrêts non desservis sont affichés (« 7 min · supprimé 18:58 · 22 min ») et passent la ligne en orange, comme un retard de 5 minutes ou plus. Quand une ligne est trop longue, le départ d’après part en premier, puis les suppressions : le prochain départ reste toujours. Le réglage **Trajets affichés** fixe le nombre de lignes. Choisissez un arrêt suivi, ou saisissez n’importe quel arrêt (et une ligne) dans les réglages du widget. Avec **Plusieurs arrêts**, un widget montre plusieurs appareils d’arrêt : ceux d’un même arrêt sont réunis sous son nom ; pour des arrêts différents, chaque arrêt commence par une ligne à son nom.
- **Trafic Irigo** : l’état de chaque ligne, puis les alertes en cours et celles des trois prochains jours, avec leur période. Touchez une carte pour le texte complet. Les lignes suivies, celles saisies dans les réglages, ou les trams A, B et C si vous n’en suivez aucune.

### Scènes

Déclencheurs, une fois par changement (la première lecture sert seulement de référence) :

- **Irigo : départ bientôt** : un départ d’un arrêt suivi part dans 2, 3, 5, 10, 15 ou 20 minutes, compté sur son estimation en temps réel.
- **Irigo : départ supprimé** : une course de l’heure à venir d’un arrêt suivi est supprimée, ou ne dessert pas l’arrêt.
- **Irigo : ligne perturbée** : une ligne suivie devient perturbée ou très perturbée.
- **Irigo : fin de perturbation** : plus aucune perturbation en cours sur la ligne.
- **Irigo : nouveau message trafic** : Irigo publie une alerte sur une ligne suivie, en cours ou à venir.

Chacun donne une phrase toute prête, `{{triggerEvent.data.summary}}`, et ses valeurs (ligne, destination, heure, retard, titre, texte, début et fin…). Les actions **Irigo : prochains départs** et **Irigo : trafic d’une ligne** renvoient le même genre de valeurs, à mettre dans un message ou à tester dans une condition.

Exemples :

- Quand le tram A vers Roseraie part de Foch-Haras dans 10 minutes → passer la lampe de l’entrée en vert.
- Quand un départ de votre arrêt est supprimé, ou que la ligne 8 est déviée → envoyer le résumé sur votre téléphone avant de partir.
- Chaque jour de semaine à 7 h 30 → lire les prochains départs de votre arrêt et les faire annoncer par l’enceinte de la cuisine.

### Transport

Cloud uniquement : les données viennent d’internet. Les horaires une fois par jour, le temps réel de tout le réseau en une requête, les alertes toutes les 5 minutes.

## Dépannage

- **« Inconnu ou ambigu »** : utilisez **Chercher un arrêt**, puis copiez le nom exact ou un identifiant de quai (un nom présent à deux endroits demande un identifiant de quai) ; pour une ligne, son nom comme sur le véhicule (« A », « 1 », « E20 », « N1 »).
- **« (théorique) » après un départ** : le départ est à plus d’une heure (Irigo n’envoie d’estimations que pour l’heure qui vient), ou la course n’est pas encore suivie en temps réel ; l’heure est celle des horaires.
- **Aucun départ dans la direction saisie** : les destinations sont celles écrites sur les véhicules (« Roseraie », « Avrillé-Ardenne », « ANGERS Lorraine », « TRÉLAZÉ Quantinière ») ; videz la direction pour toutes les voir.
- **« L’open data du réseau Irigo ne répond pas »** : l’intégration réessaie à chaque lecture ; en attendant, les départs viennent des horaires gardés.
- **Pour signaler un problème** : appuyez sur **Diagnostic**, puis copiez les lignes commençant par « Irigo diagnostic » de l’onglet Journaux dans une issue GitHub ou une réponse sur le forum, avec les versions de Gladys et de l’intégration.
