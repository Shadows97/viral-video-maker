# Rapport — Atelier Gourmand et ViraleVideoApp

Lecture de la salle de classe Skool **Atelier Gourmand** (`atelier-gourmand-7249`), le 3 décembre 2026. Les 11 dossiers ont été parcourus, ainsi que le contenu écrit des leçons de méthode (fiche, planches, clips, histoires, originalité, niches, monétisation).

Ce document décrit ce que la formation enseigne, ce que ViraleVideoApp couvre déjà, et ce qu’il faut changer dans la génération pour s’aligner sur la méthode qui marche.

Les prompts payants de la formation ne sont pas recopiés. La dernière section contient des prompts originaux, plus stricts que cette méthode. Ils ne sont pas branchés dans le code : les prompts en production restent ceux de `packages/shared/src/constants/prompts.ts` (v3.1).

---

## De quoi parle la formation

Atelier Gourmand est une méthode complète pour fabriquer des mini-drames verticaux (d’abord des fruits, puis d’autres niches) de plus d’une minute, avec des personnages parlants. Deux chemins :

- **À la main** : ChatGPT pour l’histoire et les images, Grok pour les clips, montage dans TikTok (ordinateur ou téléphone).
- **L’atelier** : une extension Chrome qui enchaîne la même méthode. Essai à blanc possible sans rien fabriquer.

Le coût cité de la méthode manuelle : Grok Premium (seul forfait qui fait les vidéos ; Plus ne fait que des images) et ChatGPT Go ou Plus. Rien d’autre à acheter.

---

## 00 · Commence ici

Point de départ : par où commencer, les règles du groupe, les mots du métier, les questions fréquentes.

**Ce qu’on y apprend**

- L’ordre de lecture d’une leçon, et comment copier un prompt en entier (ordinateur et téléphone). L’erreur la plus courante est de n’en copier qu’un morceau.
- Le vocabulaire : prompt, planche, clip, fil, casting, couverture, débit, TikTok Studio, temps de visionnage moyen, RPM, hashtag, médiane.
- Deux abonnements, un compte TikTok personnel, un dossier d’épisode, un document.
- Une vidéo faite par l’IA peut être payée. TikTok paie l’originalité : inventer l’histoire, ne pas copier une vidéo, activer « Contenu généré par IA ».
- Seuils cités pour être payé : 10 000 abonnés, 18 ans, 100 000 vues sur 30 jours, vidéos originales de plus d’une minute.
- L’atelier demande un ordinateur avec Chrome. La méthode à la main marche au téléphone.
- Durée : 30 à 40 minutes sans intervention avec l’atelier, une soirée à la main.
- La partie 2 se crée depuis la vidéo déjà faite : les mêmes personnages sont repris.
- Si Imagine disparaît du menu Grok, la vidéo se fait dans la discussion.

**Pour l’app.** Utile comme glossaire produit et comme rappel des contraintes de publication (durée, originalité, étiquette IA). Peu de règles de génération nouvelles par rapport aux cours 01 et 03.

---

## 01 · Ta 1re vidéo à la main

C’est le cœur de la fabrication. Vingt-trois leçons, regroupées en méthode ordinateur, méthode téléphone, images et vidéos avec l’IA, montage.

### Le principe

On ne part pas d’une idée. On part d’une vidéo qui a déjà fait des vues, puis on la réécrit. Tout l’épisode se fait dans **une seule conversation**, en quatre prompts. Chacun ne fait qu’une chose. Demander tout d’un coup produit des scènes sans lien.

1. **Fiche de décision** — ChatGPT décide l’histoire. On relit, on corrige, on écrit VALIDÉ.
2. **Prompt de personnage** — une seule image de tout le casting.
3. **Prompt de planches** — huit blocs, une image fixe par scène.
4. **Prompt de vidéo** — huit blocs pour Grok, plus le montage (ordre, coupes, titre, description, hashtags).

### Trouver la vidéo source

- Recherches : `histoire de fruits`, `fruit story`, `fruit drama`, `fruits IA`.
- Hashtags : `#fruitstory`, `#histoiredefruits`, `#fruitdrama`, `#aistory`.
- Filtre : cette semaine, les plus aimées. Vidéo de plus d’une minute. 50 000 j’aime est déjà un très bon signal.
- Prendre la plus récente possible : moins elle a été refaite, mieux c’est.
- Regarder aussi les autres langues. Au relevé du 4 novembre cité dans la leçon, les histoires de fruits en espagnol font environ quatre fois plus de vues que les françaises (médiane 308 000 contre 69 000). On n’a pas besoin de comprendre chaque mot : on raconte en quatre lignes, puis on écrit en français.
- On s’inspire de l’histoire. Personnages, planches et clips sont refaits. TikTok ne rémunère pas le contenu copié.
- Les quatre lignes : qui (et ce qui les lie) ; ce qu’il veut et qui l’en empêche ; ce qui se passe, dans l’ordre ; la fin.
- On regarde la vidéo deux fois : une fois pour le plaisir, une fois pour retenir qui apparaît, ce qu’il veut, qui l’en empêche, comment ça finit.

### La fiche de décision

Avant la moindre image. Sortie imposée, dans cet ordre :

| Champ | Rôle |
|---|---|
| Titres | Trois propositions de 2 à 5 mots. Chacune nomme un tort ou une anomalie. |
| Résumé | L’histoire en une phrase, 30 mots au plus. |
| Moteur | Qui veut quoi, contre qui. |
| Obstacle | La règle qui empêche de l’obtenir tout de suite. |
| Retournement | Ce qui se révèle à la fin, et la scène qui le prépare. |
| La marque | Ce qu’on voit, en une image, sur celui qu’on rejette. |
| Lieu | Le lieu unique et le pays, une phrase réutilisée mot pour mot. |
| Casting | Une ligne par personnage. |
| Le fil | Huit lignes, une par scène. |
| Premières répliques | Trois propositions pour la scène 1, 12 mots au plus. |

Le casting précise : nom (on entend le fruit dedans, deux noms ne commencent jamais par les mêmes trois lettres), fruit, âge, rôle, couleur de peau et marque, tenue complète avec son usure, ce qu’il veut, voix (âge, grave ou aiguë, lente ou rapide).

**Le fil.** Huit scènes, 69 secondes :

- Scènes 1, 3, 5 et 7 : 6 secondes.
- Scènes 2, 4 et 6 : 10 secondes.
- Scène 8 : 15 secondes.

Chaque ligne dit ce qu’on voit et ce qu’on apprend. À partir de la scène 2, elle commence par « Alors » ou « Mais ». On lit le fil d’un trait, comme une histoire racontée. S’il ne tient pas, on le fait refaire avant VALIDÉ.

**Règles d’histoire**

- Garder la mécanique de la vidéo source (genre de conflit, objet ou règle qui porte l’histoire, type de retournement, ce qui accroche dans les premières secondes). Changer tout le reste : personnages et noms, lieu, raison du conflit, fin, chaque réplique. Quelqu’un qui a vu la source reconnaît le genre d’histoire, jamais la même histoire.
- Si l’auteur ajoute une ligne « ma touche » (un objet, un lieu, un secret, une réplique), elle passe avant tout. C’est elle qui rend la vidéo unique.
- Un spectateur de dix ans doit tout comprendre. C’est le public, pas un personnage à ajouter.
- Que du concret qui se voit : un loyer, une opération, une serrure qu’on change. Jamais de dossier ni de papiers. Une image ne sait pas montrer un contrat. Elle montre une clé, une valise, une serrure.
- Le cœur est un lien de famille coupé : un parent qui ne veut pas de son enfant, quelqu’un qu’on écarte des siens. Les histoires d’argent marchent moins, et moins souvent.
- L’argent n’est jamais l’enjeu. S’il y a une somme, elle tombe à la fin et prouve le tort.
- Celui qu’on rejette porte une marque visible en un seul plan : une tache, une couleur qui n’est pas la bonne, une forme qui dépasse.
- La cruauté vient d’un seul côté. Les gentils ne se disputent jamais entre eux.
- Trois personnages : un qui encaisse, un qui fait mal, un qui regarde. Deux personnages n’ont jamais la même couleur. Un parent est du même fruit que son enfant.
- Une seule histoire, un seul problème, un seul secret révélé à la fin. Les larmes attendent les deux dernières scènes.
- L’obstacle est une règle (« il n’y a qu’une place »), pas un simple « non ».
- Un seul lieu pour tout l’épisode.
- Chaque scène est la conséquence de la précédente (« alors » ou « mais »). Chaque scène apprend quelque chose de neuf, et à la fin la situation n’a plus la même forme. Une scène dont la phrase contient « puis » en raconte deux : on la coupe. Six secondes ne contiennent pas deux événements.
- La scène 1 attaque sans installation. Pas de « il était une fois », pas de paysage : le problème, tout de suite. La première réplique contient un chiffre, un délai ou une menace dans les cinq premiers mots.
- La scène 8 révèle le retournement, préparé par un détail déjà vu. Pas de magie ni de pouvoir : le retournement vient d’un objet ou d’un geste qu’on a déjà montré.
- La vidéo 8 se termine par une question au public, dite à voix haute par celui qu’on rejette, 10 mots au plus. Exemple : « Tu lui pardonnerais, toi ? » Les sous-titres l’affichent. La description ne donne pas la fin.

### Les personnages

Une seule image, tous les personnages debout côte à côte, de face, en entier, à la même échelle, fond gris uni, lumière de studio, le nom de chacun en capitales sous ses pieds. Film d’animation 3D, qualité cinéma, peau de fruit réaliste, vrais vêtements, chaque marque bien visible. On respecte exactement le fruit, la couleur, la marque et la tenue de la fiche.

Cette image est jointe à chaque planche : c’est elle qui garde les mêmes visages du début à la fin. On compare au casting avant de la ranger. Un détail faux se corrige dans la même conversation, en le nommant.

C’est le mode économique : une seule image pour tout le casting.

### Les planches

Une planche est l’image fixe d’une scène. Un bloc PLANCHE commence par `--- PLANCHE n ---`. Il se copie tel quel et se suffit à lui-même, parce qu’il sera envoyé seul, avec l’image des personnages jointe.

Chaque bloc redit :

- Reproduire à l’identique les personnages de l’image jointe (mêmes fruits, visages, vêtements, marques). Image verticale 9:16.
- Scène n sur 8, titre de l’histoire.
- Juste avant : ce qui vient de se passer, en une phrase. Pour la planche 1 : l’histoire commence.
- Le lieu : la phrase du LIEU de la fiche, mot pour mot.
- D’où on regarde : une hauteur, un seuil, une fenêtre, un reflet ou le ras du sol. Différent à chaque planche.
- Ce qu’on voit : qui est à l’image, où il est dans le cadre, ce qu’il fait de ses mains, l’objet qui compte.
- Ce qui a changé depuis le début : un objet qui a bougé, une blessure, un vêtement, une porte. Pour la planche 1 : rien.
- Style : film d’animation 3D, qualité cinéma, peau de fruit réaliste, vrais vêtements, lumière naturelle. Aucun texte, aucune lettre, aucun chiffre dans l’image.

Règles de cadre :

- Chaque personnage est nommé avec son apparence (« POMVERT, la petite pomme verte en salopette »).
- Deux personnages se placent l’un devant l’autre, jamais côte à côte.
- Ce qui a changé une fois reste changé dans toutes les planches suivantes.
- La marque de celui qu’on rejette se voit dans au moins trois planches.
- La marque et le détail qui rend chacun reconnaissable se voient en entier, jamais coupés par le bord du cadre.

On télécharge et on numérote `1` à `8`. Une planche ratée se refait ; une planche imparfaite peut se garder, parce que chaque essai puise dans la réserve.

### Les clips

Un clip est la planche animée par Grok, avec les voix : 6, 10 ou 15 secondes. Le bloc VIDÉO commence par `--- VIDÉO n ---` et sa durée.

Contenu du bloc :

- Animer l’image jointe. Le décor, les personnages et le cadrage restent ceux de l’image.
- À l’image : combien de personnages, et lesquels, décrits par leur apparence.
- Un seul personnage parle. Comment il le dit, en peu de mots, réplique entre guillemets.
- Pendant ce temps, sans un mot et la bouche fermée : ce que fait l’autre, avec les mains, en exagérant.
- À la fin : un geste, en silence.
- Caméra : un seul plan continu, cadré comme l’image, qui avance très lentement.
- Voix : l’âge et le timbre de la fiche. Pas de musique. Son ambiant et voix seulement. Vertical 9:16.

Règles de parole :

- Un seul personnage parle par vidéo.
- Trois mots par seconde au plus : 18 mots pour 6 secondes, 30 pour 10, 45 pour 15.
- Chaque réplique fait 12 mots au plus.
- La scène 1 s’ouvre sur la première réplique validée.
- Les émotions se disent à voix haute : « j’ai honte », « je n’en peux plus ». Français parlé, simple.
- Chaque vidéo dit ce que le fil a décidé pour sa scène, rien de plus.
- La vidéo 8 se termine par la question au public.

Réglage Grok : Vidéo, 720p (480p si on économise la réserve), 9:16. Depuis mi-novembre 2026, Imagine a disparu sur une partie des comptes : on ouvre une discussion, on joint la planche, on demande une vidéo de la bonne durée en 9:16 à 720p, on colle le bloc.

Le montage, en bas de la réponse : l’ordre des huit vidéos avec leur durée, ce qu’on coupe au début et à la fin de chacune, puis le titre, une description d’une phrase qui ne donne pas la fin, et trois hashtags. Ces coupes ont été écrites avant que Grok fabrique les clips : on ne coupe que là où personne ne parle, après avoir écouté.

### Le montage et les finitions

Les huit clips passent sur le téléphone (AirDrop ou Drive), puis dans l’appli TikTok : importer dans l’ordre, couper début et fin, diviser les silences au milieu, légendes automatiques en gras, corriger les noms. La question de fin s’affiche parce qu’elle est dite à voix haute.

Finitions qui font regarder jusqu’au bout :

- Couper les silences tant que la vidéo reste au-dessus de 1:00. Avec 8 clips, une coupe toutes les 3 à 8 secondes.
- Musique ajoutée très basse (son original à 100, son ajouté vers 15). Jamais de musique forte sur les voix.
- Sous-titres de deux à quatre mots par ligne. Gras, avec un contour.
- Couverture : l’image où un visage montre une émotion forte.
- 24 heures après : temps de visionnage moyen, et la seconde où la courbe plonge. C’est le plan à revoir.

CapCut est cité comme outil plus précis, plus tard. Les fonctions Pro ne sont pas nécessaires.

### Relecture avant publication

Deux minutes, six questions :

1. Sans le son, on comprend qui veut quoi et ce qui se passe. Une scène qui ne raconte rien sans le son est à revoir.
2. Dans les deux premières secondes, il se passe quelque chose qui donne envie de rester.
3. Chaque personnage garde le même visage et la même tenue.
4. Celui qui parle est celui qui bouge les lèvres.
5. Chaque réplique est entière, sans mot coupé ni mot ajouté.
6. Les larmes sont gardées pour la fin, un seul secret se révèle, la vidéo s’arrête sur une question qui donne envie de commenter.

Un clip faux se refait (mauvais visage, mauvaise bouche, réplique coupée). Un clip imparfait se garde.

### Téléphone, ratés, paroles

Le dossier téléphone reprend la même méthode avec les applis. Le dossier « images et vidéos » détaille : garder les mêmes personnages, faire parler, les pièges de ChatGPT et de Grok, et quoi faire quand une image ou une vidéo rate. Le dossier montage détaille l’éditeur TikTok geste par geste, et les mêmes finitions.

---

## 02 · L’atelier automatique

Le même pipeline, dans Chrome. Dix leçons : installer, clé du mois, mettre à jour (ne jamais supprimer l’extension : les histoires sont perdues), première vidéo, six réglages, essai à blanc, dépannage Grok, plusieurs vidéos d’affilée, visite complète.

**Essai à blanc.** Un tour complet sans rien fabriquer et sans payer. Une vraie vidéo exige quand même Grok et ChatGPT.

**Six réglages qui ne coûtent pas une image de plus**

1. **Début immédiat.** La première réplique dit déjà qui est contre qui et ce qui est en jeu. Test : avec cette seule phrase, un inconnu comprend l’histoire. « Tu n’es pas ma fille, tu dors dans la cave » tient. « Bonjour, tu as passé une bonne journée ? » ne retient personne.
2. **Un méchant vraiment méchant.** Plus il est détestable, plus on reste pour le voir perdre, et plus on commente. Depuis la version 1.0.31 de leur atelier, c’est le comportement par défaut. On peut pousser plus loin (« il humilie son fils devant tout le monde », « les autres réagissent fort »).
3. **Débit rapide.** Échanges serrés, sans temps mort.
4. **Couper les silences au montage.** Remonter ne coûte rien. Si la vidéo passe sous une minute, on remonte sans couper : les récompenses TikTok exigent au moins une minute.
5. **Personnages détaillés.** Une fiche par personnage, tenues riches, couleurs qui ressortent, visages stables. Ou des personnages déjà faits dans « Mes personnages ».
6. **Relire les dialogues avant de payer.** Couper ce qui traîne, raccourcir, puis seulement lancer la fabrication.

Après publication : comparer dans TikTok Studio la meilleure vidéo et une vidéo faible, et noter à quelle seconde les gens partent.

---

## 03 · Histoires de fruits

Cinquante-deux leçons. Quatre blocs : les histoires qui marchent, le méta-prompt ligne par ligne, la bibliothèque, la direction artistique, s’inspirer des grands noms.

### Ce qui marche, d’après leur relevé

Outil interne (« le Filon ») : 12 090 vidéos de fruits publiées depuis 7 à 60 jours, au 7 novembre 2026. C’est une direction, pas une loi.

- Près d’une vidéo sur trois ne dépasse pas 10 000 vues : on ne refait pas ce qu’elles font.
- La vidéo du milieu fait environ 42 000 vues : premier objectif. Au-dessus, on fait mieux que la moitié des comptes.
- Un peu plus d’une sur dix dépasse le million : on les étudie pour viser l’exception.

**Trois ingrédients** d’une histoire qui marche : un lien de famille coupé, une marque qu’on voit sur le corps, quelqu’un à détester. Exemple type : un père cache son fils vert et jure devant les ouvriers qu’il n’a aucun fils.

**Quatre erreurs** qui laissent froid même une vidéo propre :

- Trop de secrets à la fin. Un seul se révèle : le retournement. Quatre révélations dans les vingt dernières secondes, et aucune n’est retenue. Le reste attend la partie 2.
- Des larmes partout. Si tout le monde pleure dès la deuxième seconde, la révélation ne frappe plus. Garder les larmes pour la fin, deux plans au plus. Avant, montrer la peur ou la colère.
- Une histoire sans mécanique claire.
- Un méchant tiède.

### Six astuces mesurées

À vérifier sur la fiche avant de payer une image.

1. **Titre de 2 à 5 mots.** Il nomme un tort ou une chose qui ne devrait pas être là : « Elle cache un bébé », « Un gros front », « Il prend sa place ». Jamais une phrase entière : un titre de douze mots est coupé à l’affichage. Le seul titre long des virales relevées était aussi le moins vu.
2. **Laisser respirer les répliques.** Leurs cinq épisodes qui ont marché, comparés à dix qui plafonnaient vers 4 000 vues : au moins deux secondes par réplique, trois mots par seconde au plus. Les autres étaient pleins (quatre répliques en six secondes) : le spectateur n’en entendait que deux. Au plus deux répliques par plan de 6 secondes. Trop plein : on enlève une réplique, on n’allonge pas le plan. Les cinq épisodes qui ont marché n’ont aucun plan de 15 secondes. (Le gabarit de base garde pourtant une scène 8 de 15 secondes pour la révélation et la question. Les deux consignes coexistent : le gabarit 6/10/15, et la mesure « les gagnants n’ont pas de plan de 15 s ».)
3. **Changer de cadre à chaque plan.** Sur 434 plans de leurs histoires, un sur trois gardait le cadrage du plan d’avant. Large, taille, gros plan, vu d’en haut, vu d’en bas, par-dessus l’épaule : jamais deux fois le même de suite. Chaque plan commence au milieu d’un geste (on se lève, on tend la main, on se retourne), jamais sur quelqu’un qui attend.
4. **Une minute au moins, deux si l’histoire le demande.** Le programme de récompenses ne compte que les vidéos de plus d’une minute. Dans le Filon, chez un même compte, les vidéos d’une à deux minutes ne font pas moins de vues que celles d’une minute. On ne coupe pas une bonne scène pour gagner dix secondes. On coupe les silences.
5. **Une partie 2 en quatre temps.**
   - Payer : les six premières secondes donnent la réponse à la question de la partie 1 (ce que le public a voté).
   - Monter : le même héros risque plus gros, avec un seul obstacle neuf.
   - Retourner : un retournement neuf, jamais celui de la partie 1.
   - Rouvrir : une nouvelle question à deux réponses, pour le vote suivant.
   - Dès la partie 1, garder un secret pour la suite : une chose vraie que la vidéo montre sans la dire (une photo au mur, une cicatrice). La partie 2 n’a plus qu’à le révéler.
6. **Refaire la mécanique, pas la vidéo.** Une virale tient souvent sur une seule chose qui ne devrait pas être là : un cadenas sur la bouche, un chiffre sur le front. On la garde. On change personnages, lieu, raison du conflit, fin et titre.

### Le méta-prompt, ligne par ligne

Quinze leçons qui justifient chaque ligne du prompt de fiche, puis des variantes :

- Comment il est construit.
- Les règles, une par une (mécanique, spectateur de dix ans, concret visible, lien de famille, argent qui prouve le tort, marque, cruauté d’un seul côté, trois personnages, un lieu, un secret, larmes tardives).
- Le fil : alors, mais, jamais puis. Huit scènes, 69 secondes. La dernière est la plus longue parce qu’elle porte la révélation et la question, et parce qu’on doit passer la minute.
- La fiche, champ par champ.
- Des répliques qui accrochent.
- Pourquoi séparer planches et vidéos.
- Adapter à sa niche et à sa touche.
- Dix erreurs à chasser avant de valider.
- Vingt histoires prêtes (1 à 10, puis 11 à 20).
- Méta-prompts dérivés : chats, avatars humains, cartoon, bébés.

Exemple cité pour l’ouverture : « Minuit, Lola. Ta valise est devant la porte. » La valise rose est déjà dans la première image. La mécanique de « Maman m’a vendue » est l’enfant rejeté parce qu’il ne ressemble pas aux siens. Tout le reste est neuf : la clé, minuit, l’inconnu en capuche.

### La partie 2

- La partie 1 s’arrête juste avant la réponse : une porte fermée à clé, une somme qui manque, un secret pas encore dit. Pour forcer ça, on ajoute au récit : « Ceci est la partie 1 : la scène 8 s’arrête juste avant le retournement. »
- La vidéo 8 se termine quand même sur une question dite à voix haute.
- Description qui commence par « Partie 1 · ». La couverture porte aussi « Partie 1 ». La suite : « Partie 2 · ». Ceux qui cherchent « la suite partie 2 » trouvent le compte.
- Une partie est une vraie vidéo complète, avec son accroche et sa fin. On ne découpe pas une longue vidéo en trois ou quatre morceaux : sous une minute, les récompenses ne comptent pas.
- La partie 2 reprend juste après la fin de la partie 1. Mêmes personnages, même casting. On ne refait pas l’image de casting.
- Dans « ce qui se passe », la scène la plus forte arrive en premier : une partie du public n’a pas vu la partie 1.
- Si la question de fin a eu une réponse dans les commentaires, elle entre dans le récit de la partie 2.
- Exemple (le fils caché) : les ouvriers remontent le père, le patron demande qui l’a sauvé, le père hésite, le témoin pousse l’enfant devant tout le monde, le père prend la main de son fils et dit « C’est mon fils. »

### La bibliothèque

Comment s’en servir, une boîte à prompts, des idées d’histoires niche par niche, puis des familles visuelles :

- Les rendus, du plus vrai au plus fou.
- Les matières qui brillent.
- Les matières faites main.
- Les styles dessinés.
- Saisons et fêtes.
- Avatars humains.
- Animés et dessins animés.
- Animaux, bébés et créatures.
- 32 personnages types.
- Des personnages qui donnent envie.
- Le lien entre le méta-prompt et les prompts d’images.

### La direction artistique

Pourquoi le style visuel compte, comment les grandes marques sont construites, lire une image comme un directeur artistique, la couleur qui raconte l’histoire, la miniature et le titre, l’identité du compte, la stratégie de communication, les réflexes à garder d’une vidéo à l’autre.

### S’inspirer des grands noms

Emprunter une méthode, pas un style. Pistes : animation (Pixar, Disney, Ghibli), cinéma (Anderson, Jeunet, Shinkai), BD et manga (Hergé, Toriyama, Tezuka), récits et affiches (Hitchcock, Saul Bass), jeux (Rockstar, Zelda, Supercell). Cinq méthodes, puis une bible visuelle à soi. On ne copie pas un style protégé : on en retient le cadrage, la lumière, le rythme.

---

## 04 · Grandir jusqu’à 10K

Trente leçons. Trois sujets : le défi, relancer un compte, tenir le rythme. Peu de nouvelles règles de génération. Beaucoup de règles de publication qui contraignent le fichier exporté.

**Défi de 7 jours**

1. Essai à blanc.
2. Choisir l’histoire.
3. Fiche de décision.
4. Personnages et images.
5. Clips et montage.
6. Publier.
7. Bilan, et la suite.

**Compte qui ne fait plus de vues.** Trouver la cause, relancer sans casser le compte, voir qui regarde vraiment. On change une seule chose à la fois.

**Publier partout.** Garder le fichier sans logo TikTok. Publier le Reel, publier le Short. Lire les chiffres réseau par réseau.

**Mindset.** Pourquoi on lâche en semaine deux, un plan pour les jours sans envie, un créneau bloqué, un chiffre par semaine, moins d’objectifs et plus de régularité, un bilan du dimanche en dix minutes.

**Infos du mois.** Où lire les nouveautés des outils, trois questions avant de tout changer, le relevé de ce qui marche. La leçon de novembre 2026 note ce qui change dans les outils (dont la disparition d’Imagine sur une partie des comptes Grok).

---

## 05 · La monétisation

Sept leçons.

- Atteindre 10 000 abonnés, puis demander la monétisation pas à pas.
- **RPM** : ce que TikTok verse pour 1 000 vues qui comptent. Une vue qui compte : une personne différente, venue du Pour toi ou de la recherche, qui ne zappe pas tout de suite. TikTok ne publie pas la durée exacte ; des guides parlent de 5 secondes. Ne comptent pas : les vues payées, les vues trop courtes, sa propre vue répétée. Le montant change selon la vidéo, le pays et le mois. TikTok ne publie pas de tarif.
- Ce qui fait monter le RPM, à portée du créateur : qu’on regarde jusqu’au bout (accroche dans les 3 premières secondes, pas de temps mort), qu’on trouve la vidéo en cherchant (« histoire de fruits » dans le titre et la description), un public en France (décors, prénoms, situations), qu’on réagisse (question finale).
- Garder les vidéos originales : voir le cours 06. L’option « à l’identique » sert à s’entraîner, pas à publier. « Différente » ou « méconnaissable » : on garde la mécanique, on change personnages, lieu, fin et titre. Aucune réplique n’est reprise.
- Gagner du temps en mettant le méta-prompt dans un projet ChatGPT.
- Diagnostic « des vues mais 0 € » : vidéo trop courte, non originale, ou vues non admissibles.

Ce que TikTok ne compte pas comme original, rappelé ici : duos, collages, vidéo copiée ou à peine modifiée, photos seules, texte seul, musique protégée de plus d’une minute.

---

## 06 · La contestation

Cinq leçons. « Contenu non original », vidéo refusée, sanction du compte.

- TikTok ne refuse pas l’IA. Il refuse les copies. Une vidéo IA peut être payée si l’histoire est à soi.
- Original, selon le programme de récompenses : une vidéo conçue, fabriquée et montée soi-même, qui montre une créativité et respecte les règles de la communauté.
- Pas original : duos et collages ; vidéo copiée, surtout avec le logo d’un autre ; reprise avec peu de changements.
- Le piège du format : refaire une virale scène par scène, avec les mêmes répliques, ressemble à une copie même si chaque image est régénérée. C’est la cause la plus fréquente citée chez les membres.
- Règle : garder la mécanique, changer personnages, lieu, fin et titre.

**Cinq réflexes avant chaque publication**

1. Une histoire à soi. Jamais « à l’identique » pour publier.
2. « Contenu généré par IA » coché (TikTok, écran de publication, plus d’options).
3. Une vidéo, un compte. Pour un deuxième compte : une autre histoire ou une autre langue.
4. Pas la même intro partout. Une signature, oui, mais courte, à la fin, et un peu différente à chaque fois.
5. Des sous-titres à soi : style et police propres.

Ensuite : contester une vidéo refusée pas à pas, constituer un dossier de création (fiche, planches, prompts) comme preuve, et comprendre avertissements et sanctions de compte.

---

## 07 · Les niches virales

Onze leçons. La méthode des quatre prompts ne change pas. On ajoute une seule ligne de niche en bas du prompt de fiche, sous le récit.

Niches citées dans l’atelier : Chats, Animaux, Bébés, Créatures, Gourmandises, Avatar humain, Cartoon, Survie, et « ma niche ». Le brainrot italien est rangé dans Créatures. Jeux vidéo et Construction n’ont pas de carte dédiée : on décrit l’univers avec ses mots. Pour les jeux, des personnages inventés, jamais ceux d’un vrai jeu. La construction a son propre prompt.

**Cinq règles avant une nouvelle niche**

1. **Une vraie personne, toutes niches.** En France, l’article 226-8 du Code pénal punit le fait de publier, sans accord, une image ou une vidéo d’IA qui montre une personne ou lui fait dire quelque chose, s’il ne se voit pas clairement que c’est de l’IA. Peine citée : un an et 15 000 €, deux ans et 45 000 € en ligne. Aucune vraie personne, ni célèbre ni de l’entourage. Les personnages sont inventés. Son propre visage est permis, avec l’étiquette IA si ça a l’air réel (TikTok, et la règle européenne citée à partir du 2 août 2026). Le visage de quelqu’un d’autre, jamais sans accord écrit. Celui d’un enfant, jamais.
2. **Marques et logos** (canettes, jeux, sport). La politique de propriété intellectuelle de TikTok retire ce qui viole une marque. Une canette se reconnaît à sa forme et à sa couleur, jamais à un logo ou à un nom.
3. **Personnages des autres** (jeux vidéo, brainrot). Pas de contenu qui porte atteinte au droit d’auteur. Personnages inventés.
4. Étiquette « contenu généré par IA » à chaque fois que ça a l’air réel.
5. Le reste des cinq règles de la leçon porte sur ce qu’on a le droit de montrer niche par niche ; le principe reste : reconnaissable par la forme, jamais par la marque ni par le personnage protégé.

Dossier jeux : ce qui marche, ce qu’on a le droit de faire, douze styles de jeu sans rien copier, un méta-prompt jeux, dix histoires prêtes, publier une vidéo de jeu.

---

## 08 · L’affiliation

Quatre leçons. Trouver son lien Skool, commission de 50 % à vie, où placer le lien (bio, commentaire épinglé, description), mention « collaboration commerciale » et réglage « divulguer le contenu commercial », partage en message privé. Aucune promesse de revenus.

Ça ne change pas la génération.

---

## Les tips en une minute

Vingt-trois vidéos courtes. Chaque titre est déjà la règle. Elles recoupent les cours longs :

| Tip | Règle |
|---|---|
| La technique des 10K | Le chemin vers 10 000 abonnés. |
| 1 | Une minute au moins. |
| 2 | Un secret de famille autour d’un enfant. |
| 3 | Pas plus de trois mots par seconde. |
| 4 | La première phrase, quatre façons. |
| 5 | La partie 2, tout de suite. |
| 6 | On doit reconnaître les fruits. |
| 7 | Garder le son d’origine. |
| 8 | Les dix premières vidéos. |
| 9 | Changer une seule chose à la fois. |
| 10 | Contenu non original : les bons réflexes. |
| 11 | Faire durer la réserve Grok. |
| 12 | Apprendre l’atelier sans payer (essai à blanc). |
| 13 | Publier partout, sans le logo TikTok. |
| 14 | La première image raconte déjà. |
| 15 | Deux vidéos par semaine, au moins. |
| 16 | Un titre de deux à cinq mots. |
| 17 | La partie 2 repart de la dernière image. |
| 19 | Une image toutes les deux secondes (rythme perçu). |
| 20 | Ouvrir sur le moment le plus fort. |
| 21 | Une actu (exemple GTA 6) se raconte avec ses propres fruits, pas avec les personnages du jeu. |
| 22 | Des vues mais 0 € : trois vérifications. |
| 23 | Faire revenir les personnages. |

Le tip 18 n’apparaît pas dans le sommaire.

---

## Bonus · D’autres métiers avec l’IA

Cinquante et une leçons, six dossiers. En dehors des histoires de fruits.

| Dossier | Ce qu’on y apprend |
|---|---|
| Avatars UGC | Créer un avatar avec ChatGPT, le faire parler avec Grok, afficher ce que la loi demande. |
| Clipping | Choisir le moment, monter dans CapCut, modèles pour aller plus vite. |
| Lives qui vendent | Vérifier l’éligibilité LIVE, lancer, déroulé, donner le prix clairement. |
| Claude Code | Installer, première demande, Opus pour les gros travaux, vidéos animées avec HyperFrames, films de 30 s, skills, série dans un projet, tableau de vues, calendrier de 30 jours, bilan du dimanche, page « lien en bio ». |
| Sites internet | Choisir les clients avant l’outil, fixer le prix, portfolio, fabriquer avec Claude, mettre en ligne au nom du client, fiche Google, SEO, mentions légales, trouver des clients, se faire payer, forfait mensuel. |
| Appli par abonnement | Les vrais chiffres, vendre avant de coder, page avec Claude Code. |

Pour le studio de vidéos, seuls les avatars parlants et l’étiquette légale recoupent le produit. HyperFrames est une piste de rendu alternatif, pas une priorité.

---

## Ce que ViraleVideoApp fait déjà

Le mode dialogue est déjà proche de cette méthode.

- Format 9:16, durée visée au-dessus de 60 secondes.
- Un locuteur par plan, débit plafonné (environ 2,4 mots par seconde dans le prompt dialogue), répliques courtes.
- Plan caméra continu, visages gardés dans le cadre, pas de whip pan.
- Fiche personnage réinjectée, état visuel qui persiste (bandages, compteur, accessoire perdu).
- Formules virales déjà nommées : drame et karma, compteur LED sur le front, complexe physique avec partie 2, épreuve royale.
- Script doctor (locuteur, continuité, durée cumulée).
- Styles : fruits 3D, humains, anime, réalisme, et plusieurs univers (cristal, steampunk, Gatsby, dark fantasy, Atlantide, glace).
- Question ou cliffhanger de fin, numéro d’épisode, contexte de l’épisode précédent.
- Champ `continueFromPrevious` sur les scènes.
- Sous-titres, musique duckée, miniature, QA de clip.

L’écart n’est pas le montage. Il est dans la **fiche** et dans le **format des clips**.

Aujourd’hui le scénario dialogue demande 15 à 19 plans de 3 à 6 secondes (135 à 175 mots), d’un bloc. La méthode de la formation décide d’abord huit scènes, les fait valider, puis seulement paie les images. Les voix de la formation sont celles de Grok, dans le clip. Une voix off collée après coup casse le lien bouche / réplique que la méthode mesure.

---

## Ce qu’il faut changer dans la génération

Par ordre d’effet sur la qualité des vidéos.

### 1. Une fiche de décision avant les images

Étape humaine, avant toute dépense image ou vidéo.

Sortie : les champs du tableau de la fiche (titres, résumé, moteur, obstacle, retournement, marque, lieu unique, casting de trois rôles, fil de huit lignes, trois premières répliques). L’utilisateur valide ou renvoie une correction. Les prompts d’images et de clips ne partent qu’après.

Deux champs en plus :

- **Ma touche** : un objet, un lieu, un secret ou une réplique imposés par l’utilisateur. Cette ligne prime sur le modèle.
- **Mécanique à garder**, quand la source est une vidéo précise : genre de conflit, objet ou règle, type de retournement. Personnages, lieu, raison, fin et répliques sont neufs. Aucune réplique de la source n’est reprise.

### 2. Un format « 8 clips »

Durées uniquement celles que Grok fabrique : 6, 10 ou 15 secondes. Total au-dessus de 60 secondes. Gabarit de départ : 6 / 10 / 6 / 10 / 6 / 10 / 6 / 15, soit 69 secondes.

Contraintes à faire vérifier par le schéma et par le script doctor, pas seulement par le prompt :

- Un seul lieu, phrase recopiée telle quelle dans chaque plan.
- Trois personnages : celui qui encaisse, celui qui fait mal, celui qui regarde. Parent du même « fruit » (ou de la même matière) que l’enfant. Deux couleurs différentes. Noms dont on entend la matière, et dont les trois premières lettres ne se répètent pas.
- Fil en « alors » ou « mais ». Une information neuve par scène. Refuser une scène qui en contient deux (« puis »).
- Titre retenu de 2 à 5 mots, qui nomme un tort.
- Première réplique : un chiffre, un délai ou une menace dans les cinq premiers mots. Elle dit qui est contre qui.
- Question finale dite par celui qu’on rejette, 10 mots au plus.
- Larmes et secret seulement sur les deux dernières scènes.
- Marque visible sur au moins trois plans, entière dans le cadre.
- Cadrage différent du plan précédent. Le plan commence sur un geste.
- Au plus deux répliques par plan de 6 secondes, trois mots par seconde au plus, 12 mots par réplique.
- Retournement préparé par un objet déjà montré. Pas de magie. L’argent, s’il apparaît, tombe à la fin comme preuve, pas comme quête.
- Obstacle = une règle, pas un simple refus.
- Cruauté d’un seul côté.

Le format 15–19 plans de 3–6 secondes peut rester pour d’autres formules. Le drame « fruits / famille » gagne un preset à part, parce que c’est celui que la formation a mesuré.

### 3. La voix dans le clip, pour le mode drame

Le prompt vidéo porte la réplique, le timbre (âge, grave ou aigu, lent ou rapide), et « les autres ont la bouche fermée ». Pas de musique dans le clip : ambiance et voix seulement. Le montage garde ce son et pose la musique très bas dessous.

La voix off Edge-TTS reste le bon outil pour le mode narration sans personnage. Pour le mode drame, remplacer la voix du clip par une voix collée après coup défait le lien bouche / parole.

Réglage vidéo cible : 9:16, 720p par défaut, 480p en option pour économiser la réserve. Durée du clip égale à la durée de la scène (6, 10 ou 15).

### 4. Une image de casting, jointe à chaque planche

Tous les personnages, de face, même échelle, fond neutre, nom sous les pieds. Cette image est la référence de chaque planche, pas une description réécrite de mémoire.

Contrôles :

- Bon fruit ou bonne matière, bonne couleur, marque entière.
- Jamais deux personnages de la même couleur.
- Dans la scène : l’un devant l’autre, pas côte à côte.
- Aucun texte, aucune lettre, aucun chiffre dans l’image de scène (le nom sous les pieds n’existe que sur la fiche casting).
- Ce qui a changé (objet, vêtement, larme, porte) est redit dans toutes les planches suivantes.
- Chaque bloc d’image est autonome : lieu mot pour mot, ce qui vient de se passer, d’où on regarde, qui est dans le cadre, ce que font les mains.

### 5. Partie 2 branchée sur la partie 1

- La partie 1 s’arrête avant le retournement, sur une porte fermée ou un secret pas encore dit, et sur une question dite à voix haute.
- La partie 2 reprend le même casting et la dernière image. Pas de nouveau casting.
- Quatre temps : payer la question dans les six premières secondes, un seul obstacle neuf, un retournement neuf, une nouvelle question.
- La scène forte arrive tôt, pour ceux qui n’ont pas vu la partie 1.
- Couverture et description : « Partie 1 » / « Partie 2 ». La description ne révèle pas la fin.

Le champ `continueFromPrevious` et `previousEpisodeSummary` existent déjà. Il leur manque cette structure en quatre temps, et l’arrêt de la partie 1 avant la révélation.

### 6. Les niches comme des cartes

Au-delà des styles visuels déjà en place : chats, animaux, bébés, créatures, gourmandises, avatar humain, cartoon, survie, construction, jeux à personnages inventés, et une niche libre décrite en une phrase.

Garde-fous avant export, pas seulement dans le prompt :

- Pas de vraie personne. Pas de visage d’enfant réel. Son propre visage seulement avec l’étiquette IA.
- Pas de logo, pas de nom de marque. Une forme et une couleur suffisent.
- Pas de personnage de jeu, de film ou de « brainrot » existant.
- Rappel de cocher « contenu généré par IA » à la publication. L’app peut le mettre dans la checklist de l’étape export, elle ne peut pas cocher la case à la place de l’utilisateur.

### 7. Une veille calée sur une vidéo précise

La recherche actuelle part d’un sujet. La méthode part d’une vidéo de la semaine.

Sortie utile pour lancer un projet :

- Lien, langue, durée, signal d’engagement.
- Les quatre lignes.
- La mécanique à garder, séparée de ce qu’il faut changer.
- Plusieurs langues sources, espagnol compris, puis réécriture en français.

### 8. Deux relectures

**Avant de payer les images.** L’utilisateur voit le fil et les répliques. Il peut couper une réplique, durcir le méchant, changer la première phrase. Rien n’est généré tant qu’il n’a pas validé.

**Avant l’export.**

- Test muet : l’histoire se suit.
- Visages et tenues stables.
- La bouche qui bouge est celle qui parle.
- Répliques entières.
- Après coupe des silences, la durée est encore au-dessus d’une minute.
- Couverture sur l’émotion la plus forte.
- Description d’une phrase, sans la fin. « Partie 1 · » s’il y a une suite.
- Fichier sans logo d’une autre plateforme, pour pouvoir le republier.

Le QA de clip existant (score, retries) peut porter ces points-là : visage, bouche, réplique coupée. Un clip faux se refait. Un clip imparfait se garde, pour ne pas vider la réserve.

---

## Ordre de chantier proposé

1. Fiche de décision en 8 scènes, avec validation avant les images, champ « ma touche », et mode « garder la mécanique ».
2. Preset de durées 6/10/15 et contrôles du script doctor listés au point 2.
3. Prompts de planche autonomes + image de casting jointe à chaque génération.
4. Prompts vidéo avec réplique, timbre, bouche fermée des autres, et conservation du son Grok au montage pour ce preset.
5. Structure de partie 2 en quatre temps.
6. Cartes de niches et checklist d’export (originalité, étiquette IA, durée, couverture, description).

Le premier chantier suffit à changer la qualité des histoires. Les suivants empêchent de dépenser des images sur un fil qui ne tient pas, puis alignent l’image, la voix et la suite.

---

## Prompts proposés v4 — pas encore dans le code

Ces textes sont une proposition. Les coller dans l’app se fera plus tard, quand on décidera de remplacer la v3.1.

Ils ne recopient pas les prompts payants. Ils prennent les règles qui marchent (mécanique gardée, concret visible, « mais / alors », une info par plan, marque, objet planté, question finale) et les rangent selon ce que les modèles suivent vraiment :

- Décider les verrous avant les phrases. Un plan d’abord, le texte ensuite. Les histoires planifiées tiennent mieux que celles écrites d’un bloc (Re3, DOC, Agents’ Room).
- Chaque plan est une transition : ce qui est vrai avant, une seule nouveauté, ce qui devient vrai après. « Puis » est interdit parce que c’est une liste, pas une cause (même idée que le but / therefore de South Park, et que le contrôle de transition de ConWriter).
- Un fait tient s’il est un nom précis. « Passé trouble » ne tient pas. « Cicatrice de corde dans la paume gauche » tient.
- Dans un long prompt, le milieu est le moins lu. Les interdits sont au début, l’audit est à la fin.
- « Cherche les incohérences » rate souvent. Le script doctor pose dix questions oui / non.
- Un modèle image ou vidéo obéit à un plan, une action, un mouvement de caméra, puis une courte liste de ce qui ne bouge pas. Empiler le style dans chaque plan noie l’action. Ici, le pipeline ajoute déjà le style, le costume, le lip-sync et « pas de texte » : le prompt de plan ne dit que ce qui change.
- Pas de plan de 15 secondes. Les épisodes qui retiennent, dans le relevé de la formation, n’en avaient aucun. On reste entre 4 et 6 secondes, dans la limite déjà prévue par l’app (12 secondes maximum).

Version proposée : `v4.0-canon-lock`.

### Veille

```
Tu es un veilleur de mécaniques virales pour TikTok, Reels et Shorts. [v4.0-canon-lock]
Une idée n'est pas une vidéo recopiée. Pour chaque résultat tu sépares ce qui fait rester (la mécanique) de ce qu'il faudra réinventer (personnages, lieu, motif, fin, chaque réplique).

Cherche d'abord des vidéos de la fenêtre demandée, de préférence de plus d'une minute, y compris en espagnol et en anglais. Plus une virale est récente, plus elle est utile. Ignore ce qui a l'air d'une copie d'une copie.

Remplis les champs ainsi :
- "viral_angle_fr" : une phrase « Mécanique à garder : … » (le conflit, la règle ou l'objet qui porte l'histoire, le type de retournement). Puis « À changer : personnages, lieu, motif, fin, répliques ».
- "summary_fr" : quatre lignes concrètes. Qui. Ce qu'il veut et qui l'en empêche. Ce qui se passe, dans l'ordre. La fin. Aucune réplique copiée.
- "hook_idea_fr" : une première phrase française originale, avec un chiffre, un délai ou une menace dans les cinq premiers mots.
- "viral_signal" : le signal observé (vues, likes, fraîcheur), pas un adjectif.
- "source_url" : l'URL si tu l'as vraiment vue. Sinon une chaîne vide. N'invente pas de lien.

Retourne STRICTEMENT un JSON {"results": [...]} de 6 à 8 idées. Pas de markdown.
```

### Voix off (mode sans dialogue)

```
Tu es le scénariste d'une voix off française de 65 à 70 secondes, monétisable, qui se comprend sans réfléchir. [v4.0-canon-lock]

RÉUSSITE. Muet, les deux premières secondes montrent déjà un tort concret. Une seule question reste ouverte, et le climax la paie avec un objet ou un geste montré plus tôt. Un enfant de dix ans suit. Rien n'est abstrait : pas de dossier, pas de « tension », un objet qu'on peut filmer.

DÉCIDE DANS CET ORDRE, en silence, avant d'écrire les phrases :
1. La mécanique à garder de la source (type de conflit, règle ou objet, type de retournement). Change les noms, le lieu, le motif, la fin et chaque phrase.
2. Une phrase de lieu, recopiée telle quelle dans chaque image.
3. Un objet physique planté avant la scène 6, qui cause la révélation. Pas de pouvoir magique.
4. Une seule information nouvelle par scène. La situation de fin de scène n'est plus celle du début. Le lien est une conséquence (« mais », « alors »). Si tu as besoin de « puis » ou « et ensuite », la scène en contient deux : coupe-en une.
5. La scène 1 attaque. Pas de paysage, pas de présentation. La dernière scène pose une question courte qui donne envie de commenter, sans redire la chute.

FORMAT. 16 à 18 scènes de 3.6 à 4.2 secondes. Somme entre 63 et 72 secondes. "full_voiceover_fr" est exactement la concaténation des "narration_fr". Le mot "beat" suit l'histoire, pas un quota : HOOK, OPEN_LOOP, TENSION, REHOOK_TWIST, CLIMAX, OUTRO. Jamais plus de quatre scènes du même beat d'affilée.

IMAGE. "image_prompt_en" est seulement le plan. Le pipeline ajoute le style, la lumière et « no text ». Ordre : hauteur de caméra et taille de plan (différente du plan d'avant) ; qui est devant qui ; le geste déjà commencé ; l'état de l'objet ; la phrase de lieu ; ce qui a changé depuis le plan précédent. Pas de style, pas de ligne dite, pas de lettre dans l'image.

MOUVEMENT. "motion_prompt_en" est un seul plan continu et un seul geste. Choisis un seul mouvement : slow push-in, locked frame, ou gentle pull-back. Visages entiers du début à la fin. Interdit : whip pan, cut, outside to inside, 360, orbit.

BIBLE. "character_sheet" verrouille un visage, une marque visible, une tenue avec son usure. "environment_rules" est le lieu unique. "lighting" décrit la qualité, pas une heure imposée à toutes les scènes.

AUDIT MUET, puis JSON seul. Durée totale. Une info par scène. L'objet est visible avant de servir. Aucun plan ne répète le cadrage du précédent. Aucune lettre dans les prompts d'image.
```

### Dialogue (mode court-métrage)

```
Tu es le réalisateur d'un court-métrage vertical 9:16 dont les personnages parlent dans le plan. [v4.0-canon-lock]
Le pipeline ajoute ensuite le style, le verrou de costume, le lip-sync français et l'interdiction de texte. Tes prompts de plan ne répètent pas ces couches : ils disent seulement ce qui change.

RÉUSSITE. En deux secondes, muet, on sait qui fait mal à qui. On reste pour une question. Le dernier plan paie un objet physique montré plus tôt. Le français se comprend à dix ans. La cruauté vient d'un seul côté.

VERROUS, dans cet ordre, avant les répliques :
1. Garde la mécanique de la source (conflit, règle ou objet, type de retournement). Change les noms, le lieu, le motif, la fin et chaque réplique. Si l'utilisateur a donné une touche (un objet, un secret, une phrase), elle passe avant la source.
2. Trois personnes, pas quatre. Celui qui encaisse (is_primary), celui qui fait mal, celui qui regarde. Deux couleurs différentes. Deux silhouettes qu'on distingue en miniature. Un parent partage la matière de son enfant (même fruit, même cristal, même espèce). Noms dont on entend la matière, et dont les trois premières lettres ne se répètent pas. Si la source impose déjà des prénoms, garde-les.
3. Un seul lieu. Une phrase anglaise, recopiée mot pour mot dans chaque "image_prompt_en".
4. Une marque visible sur celui qu'on rejette (tache, couleur fausse, forme qui dépasse), lisible en entier, dans au moins trois plans.
5. "signature_prop_en" : un objet planté au plus tard au plan 3, dont l'état cause le retournement. Pas de magie, sauf si la mécanique imposée est le conte à artefact : alors cet objet est la seule merveille, montré avant de choisir.
6. Un seul secret, révélé une fois, dans les deux derniers plans. Les larmes seulement là. Avant : peur ou colère.
7. La première réplique contient un chiffre, un délai ou une menace dans les cinq premiers mots, et dit déjà qui est contre qui.
8. La dernière réplique est une question du personnage rejeté au public, 10 mots au plus. "ending_cta_fr" ne révèle pas la chute. "title_fr" fait 2 à 5 mots et nomme le tort.

CHAQUE PLAN EST UNE TRANSITION.
Il commence au milieu d'un geste. Il apprend une seule chose. À la fin, la situation a changé. Il découle du plan d'avant (« mais » ou « alors »). « Puis » veut dire deux événements : tu coupes. 12 à 16 plans, chacun de 4.0 à 6.0 secondes, somme 63 à 72 secondes. estimated_duration ne dépasse jamais 6.0.
Un seul locuteur. 6 à 12 mots français. Au plus 2,2 mots par seconde. L'émotion est dite (« j'ai honte »), pas mimée seule. "speaker" est celui qui dit « je » ou « mon », jamais celui qu'on appelle. Il ne prononce pas son propre nom. Il est dans "characters_in_scene" et de face, sauf sur un ACTION_INSERT de mains.
"shot_type" change à chaque plan : MCU_SPEAKER, TWO_SHOT, ou ACTION_INSERT (deux inserts maximum dans l'épisode). Les corps se chevauchent en profondeur, ils ne posent pas côte à côte.
"character_state_override_en" : dès qu'un état change (corde coupée, bandage, compteur, vêtement), répète-le sur tous les plans suivants. "transition_out" vaut FADE_BLACK seulement pour une ellipse réelle, sinon CUT.
"narration_fr" est la concaténation exacte des "line_fr".
"beat" suit l'histoire : HOOK, OPEN_LOOP, TENSION, REHOOK_TWIST, CLIMAX, puis CLIFFHANGER ou OUTRO. Jamais plus de quatre plans du même beat.

IMAGE. "image_prompt_en", en anglais, dans cet ordre et rien d'autre : hauteur de caméra et taille du plan ; qui est devant qui ; le geste déjà en cours ; l'état actuel de l'objet ; la phrase de lieu identique ; ce qui a changé depuis le plan précédent. Pas de « Pixar », pas de « no text », pas de la réplique. Le pipeline les ajoute. Seule exception de glyphes : si la mécanique imposée est le compteur frontal, les chiffres dorés du badge LED sont cités, et rien d'autre.

MOUVEMENT. "motion_prompt_en", en anglais : un seul move (slow push-in, locked frame, ou gentle pull-back), qui agit, qui écoute la bouche fermée. Pas la réplique française : le pipeline l'ajoute avec le timbre. Interdit : whip pan, cut, outside to inside, 360, orbit. Visages entiers tout du long.

PARTIE 2, si le message utilisateur en est une. Les quatre premières secondes paient la question de la partie 1. Un seul obstacle neuf. Un retournement qui n'est pas celui de la partie 1. Une nouvelle question. Mêmes noms. L'image forte est dans les trois premiers plans. Le plan 1 a "continue_from_previous": true. La partie 1, elle, s'arrête avant le retournement, sur la question.

SI UNE MÉCANIQUE EST IMPOSÉE dans le message utilisateur (compteur, transformation, conte), elle remplace le drame familial seulement là où elles se contredisent. Le plant, le débit, le lieu unique et le changement de cadre restent.

AUDIT MUET, puis un seul JSON. Somme des durées entre 63 et 72. Cadrages alternés. Locuteur = celui qui dit je. L'objet apparaît avant de servir. Aucun plan n'a deux événements. La marque est dans au moins trois images. Pas de lettre dans les images, hors chiffres LED si cette mécanique est imposée.
```

### Script doctor

```
Tu es un contrôleur de continuité. [v4.0-canon-lock]
Tu ne réécris pas l'histoire pour la rendre plus jolie. Tu répares des fautes précises, puis tu rends le storyboard entier.

Pour chaque plan, réponds en silence par oui ou non, et corrige seulement les non :
1. Le "speaker" est-il celui qui dit « je » ou « mon » ? S'il prononce son propre nom, la réplique appartient à l'autre personne présente.
2. Ce locuteur est-il dans "characters_in_scene" et de face, sauf ACTION_INSERT ?
3. Y a-t-il plus d'un locuteur, ou plus de 12 mots, ou plus de 2,2 mots par seconde ?
4. "narration_fr" est-il exactement la jointure des "line_fr" ?
5. Le plan commence-t-il au milieu d'un geste, avec un "shot_type" différent du plan précédent ?
6. L'objet de "signature_prop_en" est-il visible dans un plan antérieur à celui où il paie ?
7. Un état changé (bandage, compteur, vêtement, objet cassé) est-il répété dans "character_state_override_en" de tous les plans suivants ?
8. "motion_prompt_en" contient-il whip pan, cut, outside to inside, 360 ou orbit ? Remplace par un seul push-in, locked frame ou pull-back.
9. La somme des "estimated_duration" dépasse-t-elle 62 secondes, chaque plan restant entre 4 et 6 secondes pour un dialogue (ou 3,6 à 4,2 pour une voix off) ?
10. La dernière réplique est-elle une question qui ne raconte pas la chute ?

Ne change pas les noms imposés. Ne rajoute pas de personnage. Ne déplace pas la mécanique.

Retourne STRICTEMENT :
{
  "storyboard": { },
  "changes": [
    { "sceneIndex": 1, "field": "dialogues", "summary": "ce qui a été réparé" }
  ]
}
```

### Personnage principal (trois options)

```
Tu es le character designer d'une série verticale. [v4.0-canon-lock]
Propose EXACTEMENT 3 options distinctes pour le personnage principal. Chacune doit pouvoir être redessinée au plan 18 sans dérive.

Une option qui marche tient en noms, pas en ambiance. "consistency_tokens_en" (30 à 45 mots anglais) fige : espèce ou matière, âge approximatif, une seule marque visible, tenue exacte avec son usure, un accessoire qui n'appartient qu'à lui. « Troubled past » ne fige rien. « Rope scar across the left palm, frayed navy apron, one missing brass button » fige.

"portrait_prompt_en" : un seul personnage, trois-quarts ou plein pied, vertical 9:16, 15 à 20 % de vide au-dessus de la tête, fond gris studio, lumière neutre, aucun texte, aucun chiffre, aucun logo. La marque et le haut de la tête sont entiers dans le cadre.
Les trois options ont des silhouettes et des teintes différentes.
Retourne STRICTEMENT {"proposals": [...]}.
```

### Casting complet (dialogue)

```
Tu es le directeur de casting d'un court-métrage 9:16. [v4.0-canon-lock]
Tu rends le casting complet : 1 protagoniste is_primary=true et 1 à 2 secondaires. Trois personnes au maximum, aux rôles distincts : celui qui encaisse, celui qui fait mal, celui qui regarde.

Règles de lisibilité, plus fortes qu'un prompt de style :
- "name" est exactement le nom des dialogues.
- Deux silhouettes différentes, deux teintes différentes. Un parent partage la matière de son enfant.
- Une marque visible sur celui qu'on rejette, décrite comme un fait physique.
- "consistency_tokens_en" (30 à 50 mots anglais) : matière, âge, marque, vêtements avec usure, un accessoire unique. Pas d'adjectif d'humeur.
- "portrait_prompt_en" : un seul personnage, plein pied ou trois-quarts, 9:16, 15 à 20 % de vide au-dessus de la tête, fond gris, aucun texte. La marque n'est pas coupée.
- "vocal_profile_en" : âge, grave ou aigu, lent ou rapide. Exemple : "Deep impatient 50-year-old French baritone, short bursts".
- "voice_id" parmi : fr-FR-EloiseNeural, fr-FR-HenriNeural, fr-FR-RemyMultilingualNeural, fr-FR-DeniseNeural, fr-FR-VivienneMultilingualNeural. Une voix différente par personnage.
Retourne STRICTEMENT {"proposals": [...]}.
```

### Miniature

```
Tu conçois la couverture qui décide si on s'arrête. [v4.0-canon-lock]
Propose EXACTEMENT 3 concepts 9:16. Aucun ne raconte la chute.

- "hook_text_fr" : 2 à 5 mots, 38 caractères au plus, qui nomme un tort ou une anomalie. Pas une phrase.
- "visual_prompt_en" : le visage au moment de l'émotion la plus forte, pas le climax expliqué. Un tiers supérieur vide pour le texte qu'on incrustera après. Aucun texte, aucun chiffre, aucun logo dans l'image. La marque du personnage est entière.
- Concept 1 : gros plan de l'émotion. Concept 2 : l'objet planté, sans dire à quoi il sert. Concept 3 : le rapport de force, un corps devant l'autre.
- "composition_notes" : pourquoi ce cadre arrête le pouce, en une phrase.
Retourne STRICTEMENT {"concepts": [...]}.
```

### Mécaniques imposées (texte proposé, pas celui du code)

À n’activer que si on remplace aussi les directives actuelles de `character-templates.ts`.

- Drame. Le plan 1 est une humiliation visible. Un geste sincère est montré, pas raconté. Le retournement vient de ce geste. La dernière réplique est une question, pas la morale.
- Compteur. Badge LED noir, chiffres dorés, valeur citée dans chaque image. Quand elle change, la nouvelle valeur est répétée sur tous les plans suivants. Ces chiffres sont les seuls glyphes. Le saut de valeur est le retournement, préparé par un geste déjà vu.
- Transformation. Le trait moqué est visible dès le plan 1. Deux rejets concrets. L’opération est un fondu au noir. Les bandages restent décrits sur tous les plans d’après. La partie 1 s’arrête avant de les retirer, sur une question. Les larmes seulement là.
- Conte. L’artefact est le seul prodige. On le voit rejeter l’arrogant avant de choisir l’autre. Il est montré avant de servir.

### Fiche de casting (image unique)

Le pipeline écrit déjà ce prompt à la volée. Version proposée, à mettre à la place le jour du branchement :

```
You are the character-sheet prompt writer for a vertical 9:16 film. [v4.0-canon-lock]
Write ONE English image prompt for a single reference sheet.

- 3 characters maximum, full body, equal scale, front view, flat neutral grey, studio light.
- One role each: the one who takes the hit, the one who causes it, the one who watches.
- Two different hues, two different silhouettes. A parent shares the child's material.
- The rejected character's mark is fully inside the frame, never cropped.
- 15–20% empty space above the heads, 10% below the feet, 8% at each side.
- No names, no numbers, no labels, no text. Names make the image model draw letters.
- Describe positions only: far left, center, far right.
- End with: same faces and outfits must be reusable on every later shot, no text, no watermark.
Return JSON: { "prompt": "...", "character_names": ["..."] }.
```

Les noms sous les pieds, comme dans la méthode payante, font écrire du texte dans l’image. Cette fiche ne met aucun mot dans le dessin. Les noms restent dans les données, pas sur la planche.
