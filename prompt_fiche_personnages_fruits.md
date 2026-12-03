# Prompt de fiche personnages (ChatGPT) — histoires de fruits

Prompt utilisé pour « Mon ex se marie aujourd'hui » (Les Fruits du Drame, 02/12/2026), qui a donné une fiche propre en un seul essai. À coller dans une NOUVELLE conversation ChatGPT (une conversation par histoire), puis à réutiliser dans la même conversation pour les images de départ des clips.

## 1. Prompt utilisé (version de cette histoire)

```
Create an image: a character reference sheet, vertical 9:16, plain light grey background, Pixar-style 3D, cute but expressive, full-body front view, 5 characters in two rows with equal proportions, no text. (1) Framboise: a young woman raspberry fruit character, red bumpy raspberry skin, white knitted bonnet with a pompom, midnight-blue winter coat, fur-lined boots, big determined eyes. (2) Piment: a polite red chili pepper man, slightly steaming, tight black suit with a bow tie, small orange glow around his hands, shy smile. (3) Cedric: a smug coconut man, brown hairy coconut head, white tuxedo, smirk. (4) Perle: a bride pear made of translucent ice crystal, pale green-blue, crystal wedding dress and tiara, kind eyes. (5) Maitre Glacon: a stiff butler made of clear ice cubes, silver livery, white gloves, stern face. Same characters must be reusable, clear distinct silhouettes, ice palace colour palette (glacier blue and white) with a warm orange accent only on Piment.
```

## 2. Modèle réutilisable (à remplir pour une nouvelle histoire)

```
Create an image: a character reference sheet, vertical 9:16, plain light grey background, Pixar-style 3D, cute but expressive, full-body front view, [N] characters in [une / deux] rows with equal proportions, no text. (1) [Nom]: [adjectif + fruit/objet], [peau : couleur et texture du fruit], [accessoire distinctif], [tenue], [expression des yeux]. (2) [Nom]: ... (3) [Nom]: ... Same characters must be reusable, clear distinct silhouettes, [décor] colour palette ([2 couleurs dominantes]) with a warm [couleur] accent only on [personnage clé].
```

Règles de la fiche :
- 3 à 5 personnages maximum par fiche, une silhouette et un accessoire distinctifs chacun.
- Visage expressif obligatoire (yeux, sourcils, nez, bouche), peau texturée comme le fruit ; jamais de fruit sans visage, jamais de peau humaine, jamais de personnage chauve.
- Une seule couleur d'accent chaude, réservée au personnage « source de problème » (ici Piment).
- Fond gris clair uni, pas de texte sur l'image.
- Nommer les personnages sans accents dans le prompt anglais (Cedric, Maitre Glacon) pour éviter les erreurs de rendu.

## 3. Prompt d'image de départ d'un clip (dans la même conversation)

```
Using the exact same [N] characters and identical designs as the reference sheet above, create scene image [n], vertical 9:16, Pixar-style 3D, no text. [Décor : lieu, lumière, ambiance]. [Cadrage : plan moyen / gros plan] at eye level: [Personnage A] [position, action, émotion]; [Personnage B] [position, action, émotion]. [Personnages secondaires : position, muets]. Warm [couleur] glow only from [personnage clé]. Sharp, bright, clear faces, full frame, no text.
```

Règles des images de départ :
- L'image montre le moment de tension du clip, pas une pose de conversation.
- L'image du dernier clip = celle du clip 1 (boucle fermée) : copier le fichier `start01.png` en `start05.png`.
- Seuls les personnages présents sur l'image peuvent apparaître dès le début du clip ; un personnage qui entre en cours de clip est décrit dans le brief Grok (« entre par la droite pendant la 1re réplique »).
- ChatGPT sort du 941×1672 (≈ 9:16) ; Grok recadre au centre si besoin.
- Prévoir 60 à 120 s par image.

## 4. Récupérer les images (navigateur intégré)

Le téléchargement par script est peu fiable (fichier qui arrive avec plusieurs minutes de retard). Méthode qui marche : cliquer l'image pour l'ouvrir en grand, puis le bouton de téléchargement en haut à droite de la visionneuse ; le fichier arrive en quelques secondes dans le dossier Téléchargements, sous un nom généré par ChatGPT (à renommer en `startNN.png`).

## 5. Miniature à partir de l'image du clip 1

Image du clip 1 en 3:4 (1080×1440) au centre d'un fond flou 1080×1920 (à y = 240), titre en Anton jaune/blanc à contour noir posé sur les corps (pas sur les visages), « PARTIE X » en bas.
