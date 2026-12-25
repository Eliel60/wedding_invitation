# Invitation de mariage numérique

Une invitation de mariage en français, conçue d'abord pour le téléphone. L'invité touche une enveloppe scellée à la cire, elle s'ouvre, la musique démarre et l'invitation apparaît.

Tout le site tient dans un seul fichier, `index.html` : HTML, CSS, JavaScript, polices et illustrations. Il n'y a rien à installer ni à compiler, et il se réutilise pour un autre couple en changeant un seul bloc de texte.

## Contenu de la page

1. Ouverture : enveloppe animée et pétales bleus
2. Accueil : photo du couple, verset, vinyle pour la musique, date
3. Histoire du couple
4. Thème de la soirée
5. Menu : Programme, Cadeaux, Localisation, Contacts
6. R.S.V.P : formulaire de confirmation
7. Programme, première partie : civilité, brunch, tenue classe
8. Programme, deuxième partie : dot, réjouissances, tenue afritude, modèles inspirants
9. Localisation : lien Google Maps
10. Cadeaux et contacts : appel et WhatsApp

## Système d'administration

`index.html` sert de modèle à un système qui gère plusieurs couples. L'administrateur crée une invitation par couple dans un formulaire, et chaque couple reçoit son propre lien, par exemple `https://votre-adresse/grace-et-david`.

La page `/admin`, protégée par mot de passe, permet de :

- créer, modifier, mettre en ligne ou supprimer une invitation ;
- ajouter les photos, réduites automatiquement, et la musique ;
- choisir la couleur : bleu, rose, rouge ou vert ;
- copier le lien ou l'envoyer au client par WhatsApp ;
- lire les réponses au R.S.V.P et les télécharger pour Excel.

L'aperçu WhatsApp de chaque couple est créé automatiquement. Une partie laissée vide est masquée sur l'invitation.

Le système fonctionne sur [Cloudflare Workers](https://workers.cloudflare.com), avec une base D1 pour les clients et les réponses, et un espace KV pour les photos et la musique.

| Fichier | Rôle |
|---|---|
| `src/worker.js` | Serveur |
| `src/admin.html` | Page administrateur |
| `index.html` | Modèle de l'invitation |
| `wrangler.toml` | Réglages Cloudflare |

### Installer

Il faut [Node.js](https://nodejs.org) et un compte Cloudflare.

```
npm install
npx wrangler login
npm run deploy
npm run motdepasse
```

La troisième commande crée la base et l'espace de stockage, puis affiche l'adresse du site. La dernière demande le mot de passe administrateur : 10 caractères au minimum, et de préférence une longue phrase. Il n'est jamais écrit dans ce dépôt. Le changer déconnecte toutes les sessions ouvertes.

Après une modification du code ou du modèle, relancez `npm run deploy`.

### Essayer sur son ordinateur

Créez un fichier `.dev.vars` contenant `ADMIN_PASSWORD=un-mot-de-passe-de-test`, lancez `npm run dev`, puis ouvrez `http://localhost:8787/admin`.

## Utiliser le fichier seul

Les parties suivantes concernent l'usage de `index.html` sans le système d'administration, pour un seul couple.

### Voir la page

Téléchargez `index.html` et ouvrez-le dans un navigateur.

### Comparer les couleurs

Ajoutez `?couleur=rose`, `?couleur=rouge` ou `?couleur=vert` à la fin de l'adresse de la page d'exemple. Ces liens permettent aux mariés de choisir. Sur l'invitation d'un couple, seule la couleur choisie par l'administrateur s'applique.

### Personnaliser

Ouvrez `index.html` dans un éditeur de texte et cherchez `const CONFIG`. Tout ce qui change d'un couple à l'autre s'y trouve.

| Champ | Contenu |
|---|---|
| `mariee`, `marie`, `date` | Prénoms et date du mariage |
| `couleur` | `"bleu"`, `"rose"`, `"rouge"` ou `"vert"` |
| `musique` | Fichier audio, par exemple `"musique.mp3"` (moins de 3 Mo conseillé) |
| `photos` | Photos du couple, de la table, du tissu et des 8 tenues |
| `textes` | Phrase d'ouverture, verset, titre de l'histoire |
| `histoire` | Récit du couple |
| `theme` | Nom du thème et phrase courte |
| `rsvp` | Date limite, adresse du formulaire, relations, messages de remerciement |
| `programme1`, `programme2` | Événements et heures |
| `tenueJour`, `tenueSoir` | Codes vestimentaires et couleurs |
| `lieu` | Nom du lieu et lien Google Maps |
| `cadeaux` | Message et moyens de paiement |
| `contacts`, `messageWhatsApp` | Noms, numéros au format international, message prérempli |
| `partage` | Titre, description, adresse et image de l'aperçu WhatsApp |

Dans un texte, `\n` crée un retour à la ligne.

#### Photos

Placez les fichiers à côté de `index.html`, puis indiquez leur chemin, par exemple `"photos/couple.jpg"`. Une adresse `https` convient aussi. Si un champ reste vide ou si une photo ne se charge pas, un dessin provisoire s'affiche.

| Photo | Format conseillé |
|---|---|
| `couple` | Portrait, 960 × 1200 px |
| `coupleDetoure` | PNG ou WebP à fond transparent, 640 × 800 px |
| `table` | Paysage, 960 × 720 px |
| `tissu` | Carré ; laissé vide, un motif wax est dessiné |
| `modeles` | 8 portraits, 600 × 800 px |

Compressez les photos avant de les ajouter : beaucoup d'invités ouvriront la page avec leurs données mobiles.

### Recevoir les réponses

Le formulaire envoie ses réponses à l'adresse indiquée dans `rsvp.endpoint`. Il faut un service de formulaires, par exemple [Formspree](https://formspree.io) :

1. Créez un formulaire sur le service choisi.
2. Copiez son adresse dans `rsvp.endpoint`.
3. Envoyez une réponse d'essai et vérifiez qu'elle arrive.

Les champs envoyés sont `presence`, `nom`, `telephone` et `relation`. Sans adresse, l'invité voit un message d'erreur et rien n'est envoyé.

### Mettre en ligne avec GitHub Pages

1. Dans le dépôt GitHub, ouvrez **Settings**, puis **Pages**.
2. Choisissez la branche `main` et le dossier `/ (root)`, puis enregistrez.
3. Après quelques minutes, la page est disponible à l'adresse affichée par GitHub.

Avec un compte GitHub gratuit, le dépôt doit être public.

### Aperçu WhatsApp

WhatsApp ne lit pas `CONFIG`. Les balises d'aperçu doivent donc être recopiées en haut du fichier pour chaque couple :

1. Remplissez `partage` dans `CONFIG`. L'image doit avoir une adresse `https` complète ; visez un JPG de 1200 × 630 px, de moins de 300 Ko.
2. Ouvrez la page en ajoutant `#og` à la fin de son adresse. Les balises s'affichent.
3. Collez-les entre les repères `OG:DEBUT` et `OG:FIN`, à la place des anciennes, et supprimez l'ancienne balise `<title>` située juste au-dessus.
4. Mettez le fichier en ligne, puis envoyez-vous le lien pour vérifier.

## Vie privée

Dans un dépôt public, les numéros de téléphone, les coordonnées de paiement et les photos sont visibles par tous, et restent dans l'historique même après leur suppression. La page demande aux moteurs de recherche de ne pas la référencer, mais toute personne qui a le lien peut l'ouvrir.

## Accessibilité

Les animations sont désactivées pour les personnes qui ont choisi de réduire les mouvements sur leur appareil. Les boutons et le formulaire s'utilisent aussi au clavier.

## Polices

[Cinzel](https://fonts.google.com/specimen/Cinzel) et [Pinyon Script](https://fonts.google.com/specimen/Pinyon+Script), sous licence SIL Open Font License.
