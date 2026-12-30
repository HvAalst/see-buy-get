import type { TrainingWords } from '../training.types';

/** The Store app's lesson for somebody who sells in a chat, in French: a translation of store-selling.en.ts, key for key. */
export const fr: TrainingWords = {
  title: 'Vendre dans une discussion : de votre lien à votre argent',
  summary: 'Vous vendez sur Telegram, TikTok, Instagram ou WhatsApp. Apprenez à créer un lien de commande, à déposer le colis, à voir d’abord votre argent, et à récupérer la marchandise qu’un acheteur n’a pas voulue.',
  pages: {
    ready: {
      title: 'Avant votre première commande',
      body: 'Deux choses sont nécessaires une seule fois. Les acheteurs doivent savoir où vous payer : ils vous paient directement, et SeeBuyGet ne détient jamais cet argent. Et notre équipe regarde une seule fois une photo de votre pièce d’identité, car vos acheteurs vous confient leur argent.',
      steps: [
        'Ouvrez “Ma boutique en ligne” et touchez “Où les acheteurs vous paient”.',
        'Tapez le numéro sur lequel vous êtes payé ou votre IBAN, ou ajoutez votre code QR : “Comment être payé avec un code QR” vous montre comment. Touchez “Enregistrer”. Payez-y une petite somme une fois, pour être sûr que c’est bon.',
        'Touchez “Votre pièce d’identité”. Prenez une photo d’une carte d’identité, d’un passeport ou d’un permis de conduire. Vous pouvez cacher les numéros. Touchez “L’envoyer”.',
      ],
      remember: 'Personne chez SeeBuyGet ne demande jamais le code PIN ni le mot de passe de votre banque ou de votre portefeuille.',
    },
    link: {
      title: 'Créer un lien de commande',
      body: 'Un lien de commande est une petite page pour un article que vous vendez : une photo, votre prix, et les points relais où l’acheteur peut le retirer. L’acheteur n’a besoin d’aucune application. Vous pouvez créer un lien pendant que nous regardons votre pièce d’identité ; il accepte les commandes ensuite.',
      steps: [
        'Touchez “Nouveau lien”. Ajoutez une photo de l’article lui-même, dites ce que c’est, et tapez votre prix.',
        'Choisissez la plus petite taille où il tient une fois emballé. Touchez “Suite : comment ça marche”.',
        'Choisissez le point relais où vous le déposez, qui paie la livraison, si l’acheteur peut regarder d’abord, et qui peut le voir : tout le monde sur votre page, ou seulement qui reçoit le lien.',
        'Touchez “Créer mon lien”, puis “Copier le message”. Collez-le dans votre discussion ou sous votre vidéo. Pour un statut, touchez “Faire une image pour mon statut”.',
      ],
      remember: 'Davantage de personnes commandent quand elles peuvent regarder d’abord et payer ensuite.',
    },
    handin: {
      title: 'Quelqu’un a commandé : déposez le colis',
      body: 'Votre téléphone vous prévient pour chaque commande. Emballez la marchandise et apportez-la au point relais que vous avez choisi, dans les 7 jours. Après, la commande est annulée toute seule. Vous payez la livraison au comptoir, même si c’est l’acheteur qui la paie au bout du compte : il vous la verse avec votre prix.',
      steps: [
        'Dans “Commandes”, ouvrez la commande. Elle affiche un code.',
        'Montrez ce code au comptoir et payez-y la livraison.',
        'Vous ne pouvez finalement pas l’envoyer ? Touchez “Je ne peux pas envoyer celui-ci”, et dites à votre acheteur pourquoi, dans la discussion.',
      ],
      remember: 'Déposez-le dans les 7 jours, avec le code de cette commande.',
    },
    tell: {
      title: 'Il est au point relais : prévenez votre acheteur',
      body: 'Nous vous disons quand le colis est au point relais de l’acheteur. Nous n’envoyons pas de SMS à votre acheteur. Vous le faites, dans la discussion où vous parlez déjà.',
      steps: [
        'Ouvrez la commande et touchez “Copier le message”.',
        'Collez-le dans votre discussion. Il dit de quel point relais il s’agit, et il contient le lien vers la page de l’acheteur.',
        'L’acheteur va au point relais, regarde l’article si vous l’avez permis, et vous paie là.',
      ],
      remember: 'Votre acheteur l’apprend de vous, dans votre propre discussion.',
    },
    money: {
      title: 'Regardez d’abord sur votre propre compte',
      body: 'L’acheteur est au comptoir et dit avoir payé. Le point relais garde le colis jusqu’à ce que vous disiez que l’argent est là. Regardez donc maintenant, et au bon endroit : votre propre banque ou votre portefeuille. Une photo de paiement se fabrique facilement, et un message peut être faux.',
      steps: [
        'Ouvrez la commande. Lisez combien l’acheteur doit vous payer.',
        'Ouvrez votre propre banque ou votre portefeuille et cherchez ce montant.',
        'Il est là ? Touchez “L’argent est là”. L’acheteur reçoit le colis, et cela ne peut pas être annulé.',
        'Il n’est pas là ? Touchez “Je ne le vois pas encore”. L’acheteur le lit, et peut regarder de son côté.',
      ],
      remember: 'Dites que c’est là seulement quand vous le voyez sur votre propre compte, jamais à cause d’une photo.',
    },
    back: {
      title: 'L’acheteur n’en a pas voulu',
      body: 'Un acheteur peut dire non au comptoir, et ne paie alors rien. Ou personne ne vient à temps. La marchandise vous appartient toujours, et elle attend dans ce point relais jusqu’à ce que vous choisissiez comment la récupérer.',
      steps: [
        'Ouvrez la commande. Elle dit pourquoi l’acheteur n’en voulait pas.',
        'Choisissez “Le renvoyer à …”, avec le prix à côté, ou “Je le retire à …”.',
        'Vous recevez un code. Montrez-le au comptoir où vous retirez la marchandise.',
      ],
      remember: 'Choisissez vite : un point relais ne garde pas la marchandise indéfiniment.',
    },
  },
  scenes: {
    picture: {
      situation: 'Marta a vendu une robe. L’acheteur est au comptoir et envoie une photo dans la discussion : un paiement du bon montant. L’application demande à Marta si l’argent est là. Des gens attendent derrière l’acheteur.',
      options: {
        here: {
          say: 'Toucher “L’argent est là” : la photo montre le bon montant.',
          then: 'L’acheteur repart avec la robe. La photo était fausse : aucun argent n’arrive, et cela ne peut pas être annulé.',
        },
        look: {
          say: 'Ouvrir sa propre banque ou son portefeuille, chercher le montant, puis répondre.',
          then: 'Cela prend une minute. Marta voit si l’argent est vraiment là, et le dit dans l’application. Un acheteur honnête reçoit son colis tout de suite.',
        },
        leave: {
          say: 'Ne rien faire. Le point relais saura quoi faire.',
          then: 'Le point relais ne peut pas voir le compte de Marta. L’acheteur continue d’attendre, et au bout d’une demi-heure, notre équipe doit regarder.',
        },
      },
      rule: 'Vous seul pouvez voir votre compte. Regardez-y d’abord, puis répondez tout de suite : quelqu’un attend.',
    },
    quiet: {
      situation: 'Les chaussures pour Yonas sont au point relais depuis hier. Yonas n’est pas encore venu.',
      options: {
        tell: {
          say: 'Ouvrir la commande, copier le message et le coller dans la discussion avec Yonas.',
          then: 'Yonas ne savait pas que les chaussures étaient là. Le message dit quel point relais, et Yonas vient le jour même.',
        },
        wait: {
          say: 'Attendre. SeeBuyGet a prévenu Yonas par SMS.',
          then: 'Nous n’envoyons pas de SMS aux acheteurs. Yonas regarde sa page seulement quand il y pense, et les jours passent.',
        },
        fetch: {
          say: 'Aller au point relais et reprendre les chaussures aujourd’hui.',
          then: 'Le point relais ne peut pas les rendre pour l’instant : elles sont gardées pour Yonas jusqu’à la fin du délai de retrait.',
        },
      },
      rule: 'Prévenez votre acheteur vous-même, dans la discussion. Relancez-le s’il ne vient pas.',
    },
    caller: {
      situation: 'Quelqu’un appelle Marta : “Je viens de SeeBuyGet. Un paiement pour vous est bloqué. Donnez-moi le code PIN de votre portefeuille, puis je le débloque.”',
      options: {
        pin: {
          say: 'Donner le code PIN, pour que l’argent arrive.',
          then: 'L’appelant vide le portefeuille de Marta. Il n’y avait aucun paiement bloqué : les acheteurs paient Marta directement.',
        },
        ask: {
          say: 'Donner seulement les deux premiers chiffres, pour voir si l’appelant est honnête.',
          then: 'Chaque chiffre aide un voleur. Un appelant honnête ne demande jamais le moindre chiffre.',
        },
        end: {
          say: 'Raccrocher, et écrire à SeeBuyGet par Aide, dans l’application.',
          then: 'L’argent de Marta est en sécurité, et nous pouvons prévenir les autres. Nous ne détenons jamais l’argent d’un vendeur, donc il ne peut jamais être bloqué chez nous.',
        },
      },
      rule: 'SeeBuyGet ne demande jamais un code PIN, un mot de passe ou un code. Celui qui en demande un n’est pas de chez nous.',
    },
    unwanted: {
      situation: 'Un acheteur a regardé un sac au comptoir et a dit que ce n’est pas comme sur la photo. Marta n’est pas d’accord. Le sac est toujours au point relais.',
      options: {
        force: {
          say: 'Demander au point relais de ne donner le sac qu’après le paiement de l’acheteur.',
          then: 'L’acheteur peut dire non au comptoir, puisque Marta a permis de regarder d’abord. Le point relais ne peut forcer personne à payer.',
        },
        choose: {
          say: 'Ouvrir la commande, lire pourquoi, et choisir comment le sac revient.',
          then: 'Le sac revient au point relais où elle l’a déposé, ou elle va le retirer là où il est. Elle prend une meilleure photo pour le prochain lien, et le vend de nouveau.',
        },
        leave: {
          say: 'Laisser le sac au point relais jusqu’à ce qu’un autre acheteur vienne.',
          then: 'Un point relais ne vend pas pour Marta, et ne garde pas la marchandise indéfiniment. Plus on attend, plus il est difficile de récupérer le sac.',
        },
      },
      rule: 'La marchandise qu’un acheteur n’a pas prise vous appartient toujours. Ouvrez la commande et choisissez comment elle revient.',
    },
  },
  questions: {
    who: {
      ask: 'L’acheteur paie la marchandise. Qui reçoit cet argent ?',
      options: {
        sbg: 'SeeBuyGet le garde pour vous jusqu’au retrait du colis.',
        you: 'Vous, directement, sur votre propre numéro.',
        shop: 'Le point relais, qui vous paie plus tard.',
      },
      why: 'Les acheteurs vous paient directement. SeeBuyGet et le point relais ne détiennent jamais l’argent de la marchandise.',
    },
    delivery: {
      ask: 'Vous déposez un colis. Qui paie la livraison au comptoir ?',
      options: {
        buyer: 'L’acheteur, avant que vous le déposiez.',
        nobody: 'Personne : elle est payée au retrait du colis.',
        you: 'Vous. Si l’acheteur paie la livraison, il vous la paie avec votre prix.',
      },
      why: 'La livraison est toujours payée quand vous déposez le colis. Votre lien dit si l’acheteur vous la rembourse.',
    },
    proof: {
      ask: 'Que regardez-vous avant de toucher “L’argent est là” ?',
      options: {
        account: 'Votre propre banque ou votre portefeuille.',
        picture: 'La photo du paiement que votre acheteur vous envoie dans la discussion.',
        word: 'Ce que dit le point relais.',
      },
      why: 'N’importe qui peut faire une photo, et le point relais ne voit pas votre compte. Seul votre propre compte vous le dit.',
    },
    days: {
      ask: 'Quelqu’un a commandé avec votre lien. Combien de temps avez-vous pour déposer le colis ?',
      options: {
        month: 'Un mois.',
        seven: '7 jours.',
        open: 'Aussi longtemps que vous voulez : la commande reste ouverte jusqu’à ce que vous la déposiez.',
      },
      why: 'Après 7 jours, la commande est annulée toute seule, et votre acheteur le lit sur sa page.',
    },
    told: {
      ask: 'Le colis est au point relais de votre acheteur. Qui prévient l’acheteur ?',
      options: {
        you: 'Vous, dans votre discussion.',
        text: 'SeeBuyGet, par un SMS sur le téléphone de l’acheteur.',
        call: 'Le point relais l’appelle.',
      },
      why: 'Nous vous le disons. Vous envoyez le message de la commande à votre acheteur, dans la discussion où vous parlez.',
    },
    look: {
      ask: 'Vous avez choisi “Oui, regarder d’abord, payer ensuite”. Quand votre acheteur paie-t-il ?',
      options: {
        order: 'Quand il commande.',
        counter: 'Au comptoir, après avoir regardé.',
        home: 'Chez lui, quelques jours après l’avoir emporté.',
      },
      why: 'L’acheteur regarde au comptoir et vous paie là. Le colis ne quitte le point relais qu’après que vous avez dit que l’argent est là.',
    },
    change: {
      ask: 'Vous changez le numéro où les acheteurs vous paient. Quand voient-ils le nouveau ?',
      options: {
        once: 'Tout de suite.',
        never: 'Jamais : le premier numéro que vous avez tapé reste tant que vous vendez.',
        day: 'Un jour plus tard.',
      },
      why: 'Ce jour est là pour vous protéger. Si quelqu’un d’autre l’a changé, vous avez le temps de le voir et de le corriger.',
    },
    id: {
      ask: 'Que devient la photo de votre pièce d’identité ?',
      options: {
        deleted: 'Notre équipe la regarde une seule fois, puis elle est supprimée.',
        shown: 'Vos acheteurs la voient sur la page de chaque lien que vous créez.',
        kept: 'Nous la gardons tant que vous vendez.',
      },
      why: 'Nous regardons une fois, décidons, et supprimons la photo. Les acheteurs ne la voient jamais.',
    },
    five: {
      ask: 'Vous débutez : vous pouvez avoir 5 commandes ouvertes en même temps. Quand cette limite disparaît-elle ?',
      options: {
        pay: 'Quand vous la payez.',
        three: 'Toute seule, après 3 commandes réussies.',
        always: 'Jamais : tous les vendeurs l’ont, même ceux qui vendent chez nous depuis longtemps.',
      },
      why: 'Un nouveau vendeur commence petit. Après 3 commandes réussies, vous pouvez avoir autant de commandes ouvertes que vous voulez.',
    },
  },
};
