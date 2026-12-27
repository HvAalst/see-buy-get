import type { TrainingWords } from '../training.types';

/** shop-returns, in Français: a translation of shop-returns.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "Un colis que personne ne retire, et un colis qui retourne",
  "summary": "Ce qui arrive à un colis qui attend sur votre étagère après son délai gratuit, ce que son destinataire peut répondre, ce que vous encaissez et gardez, et comment sont traitées les marchandises qui retournent à leur expéditeur, ou refusées à une porte.",
  "pages": {
    "free": {
      "title": "Trois jours gratuits sur votre étagère",
      "body": "Un colis en attente de retrait est gratuit sur votre étagère pendant trois jours à partir du moment où il y est mis. Son destinataire est prévenu dans son application SeeBuyGet, et relancé une fois de plus après un jour. Personne ne reçoit jamais de SMS au sujet d’un colis. Après trois jours, le colis a dépassé son délai gratuit, et il appartient toujours à son destinataire.",
      "steps": [
        "Ouvrez “Remettre”. “En attente de retrait” liste tous les colis sur votre étagère, avec leur étagère et depuis quand.",
        "Un colis qui a dépassé ses trois jours affiche “délai gratuit dépassé”.",
        "Le haut de l’application les compte aussi, par exemple “2 attendent trop longtemps”."
      ],
      "remember": "Trois jours sont gratuits ; ensuite le colis continue d’attendre, et appartient toujours à son destinataire."
    },
    "late": {
      "title": "Un retrait tardif : d’abord les jours supplémentaires",
      "body": "Passé le délai gratuit, rien n’est enlevé : le colis reste dans son emplacement, et le code de son destinataire l’ouvre toujours. À partir de là, chaque jour d’attente coûte un petit montant fixé par SeeBuyGet, pendant 14 jours au maximum et jamais plus que le coût du trajet du colis. L’application du destinataire lui montre le même chiffre. Il vous le paie en espèces, et votre point relais le garde : il ne sort pas de votre solde. Quand l’écran demande “Comment est-ce payé ?”, ils peuvent aussi payer par téléphone ou par code QR, et cela entre dans votre solde.",
      "steps": [
        "Demandez le code, scannez-le ou saisissez-le, et touchez “Trouver le colis”, comme toujours.",
        "Au-dessus du bouton de remise, l’écran dit “Encaisser … pour les jours supplémentaires”.",
        "Encaissez d’abord ce montant en espèces. Il est à garder pour votre point relais.",
        "Remettez ensuite le colis : “Remettre — tout est bon”, ou “Confirmer la remise” pour un code de quatre chiffres."
      ],
      "remember": "Un destinataire en retard retire toujours avec son code ; les espèces pour les jours supplémentaires passent d’abord."
    },
    "word": {
      "title": "Un mot de votre part",
      "body": "Le réseau relance une fois un destinataire pendant les jours gratuits, le prévient quand le délai gratuit se termine, et le prévient encore avant que le colis ne passe à l’équipe SeeBuyGet. Entre les deux, c’est à vous. À côté de chaque colis sous “En attente de retrait” se trouve “Message” : il écrit au client dans SeeBuyGet. Il n’atteint qu’un client connecté à l’application SeeBuyGet avec le numéro de téléphone qu’il a donné ; s’il n’y a personne à joindre, l’application le dit.",
      "steps": [
        "Trouvez le colis sous “En attente de retrait” : celui qui attend depuis le plus longtemps est en premier.",
        "Touchez “Message” à côté de lui, et dites quand vous êtes ouvert, ou que le colis est là depuis un moment.",
        "N’écrivez jamais un code dans un message : le destinataire a son code dans sa propre application."
      ],
      "remember": "SeeBuyGet n’envoie jamais de SMS au sujet d’un colis : vous écrivez par l’application."
    },
    "answers": {
      "title": "Ce que le destinataire peut répondre",
      "body": "Quand le délai gratuit se termine, le destinataire reçoit une notification dans son application SeeBuyGet : “Votre délai de retrait est écoulé”. Elle lui dit que le colis est toujours à lui, indique ce que sa garde coûte jusqu’ici, et propose quatre réponses.",
      "steps": [
        "“J’arrive — gardez-le pour moi” : trois jours de plus, gratuits la première fois. La deuxième fois, ces jours se paient à votre comptoir. Dans les deux cas, votre point relais est payé pour les jours supplémentaires comptés jusqu’ici.",
        "“Quelqu’un d’autre le retirera” : le destinataire nomme une personne et lui donne un code qui commence par COL-. Ce code ouvre le colis, tout comme celui du destinataire.",
        "“Je n’en veux pas” : le destinataire renonce au colis. Il reste dans son emplacement jusqu’à ce que l’équipe SeeBuyGet le clôture, et vos notifications vous le disent.",
        "“Je n’ai jamais commandé ceci” : l’équipe SeeBuyGet est prévenue, et examine le cas. Le colis n’est pas abandonné, et reste dans son emplacement."
      ],
      "remember": "Quelle que soit la réponse du destinataire, le colis reste dans son emplacement jusqu’à son retrait ou jusqu’à sa clôture par l’équipe."
    },
    "giveup": {
      "title": "Personne d’autre ne peut y renoncer",
      "body": "Les marchandises appartiennent à la personne à qui elles sont destinées. Seule cette personne peut y renoncer, dans sa propre application : ni l’expéditeur, ni la boutique en ligne, ni vous. Un colis abandonné va sur une liste que l’équipe SeeBuyGet traite, tout comme celui dont le destinataire n’a pas répondu pendant 14 jours après le délai gratuit. Elle le clôture selon les règles de votre pays, et votre point relais est payé pour les jours où il a gardé le colis. Sa notification dit ensuite quoi faire du carton : là où la règle de votre pays pour de telles marchandises n’est pas encore dans SeeBuyGet, gardez-le dans son emplacement, toujours à son propriétaire ; là où elle y est, remettez-le au prochain chauffeur qui emporte un sac vers le hub, scanné à son nom sur “Remettre au bus”, ou gardez-le de côté jusqu’à ce que l’équipe vienne le chercher. Vos notifications vous le disent à chaque étape, et chaque notification s’ouvre là où vous le faites.",
      "steps": [
        "Gardez le colis dans son emplacement jusqu’à ce qu’il quitte “En attente de retrait”.",
        "Ne le vendez jamais, ne l’ouvrez pas, ne le jetez pas et ne le remettez à personne sans code.",
        "Quelqu’un à votre comptoir dit qu’il ne veut pas son colis ? Une fois son délai gratuit écoulé, il répond à la notification dans sa propre application SeeBuyGet, sous Mes colis.",
        "Quand l’équipe le clôture, faites du carton ce que dit sa notification, et rien d’autre."
      ],
      "remember": "Seul son propriétaire peut renoncer à un colis, et seule l’équipe SeeBuyGet le clôture."
    },
    "closed": {
      "title": "Fermer pour le moment arrête le compteur",
      "body": "Tant que votre point relais est fermé avec “Fermer pour le moment”, personne ne peut retirer de colis, donc les jours gratuits des colis de votre étagère cessent de courir, et aucun jour supplémentaire n’est compté. On cesse de vous envoyer des clients et des bus, et les destinataires des colis de votre étagère sont prévenus. À la réouverture, le temps de fermeture est rajouté.",
      "steps": [
        "Dans “Mon point relais”, touchez “Fermer pour le moment”, puis “Oui, fermer pour le moment”.",
        "Gardez en sécurité les colis de votre étagère pendant la fermeture : ils restent sous votre garde.",
        "De retour au travail, touchez “Rouvrir le point relais” : les jours gratuits repartent d’où ils s’étaient arrêtés."
      ],
      "remember": "Fermez dans l’application, pas seulement la porte : le compteur s’arrête alors pour vos clients."
    },
    "wayback": {
      "title": "Des marchandises qui retournent à leur expéditeur",
      "body": "Quand l’équipe SeeBuyGet retire le colis d’une personne dans un hub, il revient au point relais où il a été déposé, sous un nouveau numéro et sur une nouvelle étiquette. Il est adressé à son expéditeur, qui le retire avec un code de quatre chiffres depuis son application SeeBuyGet et paie le retour en espèces à votre comptoir. Le colis d’une boutique en ligne rappelé dans un hub peut revenir de la même façon : la boutique en ligne le paie, et le retire avec son propre code. Quand l’écran demande “Comment est-ce payé ?”, proposez d’abord le téléphone ou le code QR : cet argent va à SeeBuyGet directement, et vous ne prenez pas d’espèces.",
      "steps": [
        "Saisissez le code à quatre chiffres de l’expéditeur dans “Remettre” et touchez “Trouver le colis” ; puis scannez l’étiquette du colis et touchez de nouveau “Trouver le colis”.",
        "L’écran dit “Encaisser … en espèces : son retour”. Encaissez d’abord cet argent.",
        "Le montant sort de votre solde quand vous remettez le colis. Si votre solde est trop bas, l’application vous demande de recharger d’abord.",
        "Vérifiez le code et touchez “Confirmer la remise”."
      ],
      "remember": "Les marchandises qui reviennent se remettent comme tout colis : le code, et les espèces d’abord."
    },
    "refused": {
      "title": "Fret refusé à la porte : l’expéditeur décide",
      "body": "Un chargement que vous avez publié depuis votre comptoir peut être refusé à la porte du destinataire, en totalité ou en partie. Les marchandises sont à l’expéditeur, donc l’expéditeur décide où elles vont et paie le trajet ; pour un chargement que vous avez publié, c’est votre point relais. Le chauffeur garde les marchandises jusqu’à votre réponse. Sans réponse dans les 48 heures, elles retournent là où elles ont été prises, à vos frais.",
      "steps": [
        "Ouvrez “Fret”. Le chargement dit “Refusé à la porte : dites où vont les marchandises avant …”.",
        "Si vous l’avez réservé pour un client, demandez-lui où les marchandises doivent aller.",
        "Choisissez “Retour à …”, “Vers un autre endroit” ou “Y renoncer”. Retour ou ailleurs, le chauffeur les prend comme un nouveau chargement au prix de son véhicule.",
        "Confirmez dans la feuille : “Les ramener”, “Les envoyer là-bas” ou “Y renoncer”. En cas de renonciation, le destinataire peut les garder, ou le transporteur s’en débarrasse à vos frais."
      ],
      "remember": "Marchandises refusées : l’expéditeur décide où elles vont, et paie le trajet."
    }
  },
  "scenes": {
    "late": {
      "situation": "Amina vient chercher son colis cinq jours après qu’il a été mis sur votre étagère, avec son code. L’écran dit “Encaisser … pour les jours supplémentaires”, avec un montant. Elle dit que personne ne l’a prévenue, et vous demande de laisser tomber.",
      "options": {
        "waive": {
          "say": "Remettre le colis et laisser tomber les jours supplémentaires.",
          "then": "L’historique dit que les jours supplémentaires ont été payés à votre comptoir, donc personne ne paiera plus tard votre point relais pour eux. Cet argent est tout simplement perdu pour vous."
        },
        "cash": {
          "say": "Encaisser en espèces le montant de l’écran, puis remettre le colis.",
          "then": "Amina paie ce que sa propre application lui a montré, et votre point relais le garde. Son colis est resté en sécurité dans son emplacement pendant tout ce temps."
        },
        "gone": {
          "say": "Lui dire que le colis n’est plus à elle, parce que le délai gratuit est terminé.",
          "then": "Ce n’est pas vrai : les marchandises sont toujours à elle, et son code ouvre toujours le colis. Elle repart sans ce qui lui appartenait."
        }
      },
      "rule": "Passé le délai gratuit, le colis reste au destinataire. Encaissez d’abord les espèces pour les jours supplémentaires, puis remettez-le."
    },
    "throw": {
      "situation": "Un colis est dans son emplacement depuis trois semaines, hors du délai gratuit. Votre étagère est presque pleine. Un voisin vous dit que les points relais vendent simplement de tels colis, ou les jettent.",
      "options": {
        "keep": {
          "say": "Le garder dans son emplacement. Il ne part qu’avec son code, ou quand l’équipe SeeBuyGet le clôture.",
          "then": "Les marchandises restent en sécurité pour leur propriétaire. Si le destinataire y renonce, ou ne répond jamais, il va à l’équipe SeeBuyGet, qui le clôture selon les règles de votre pays et paie votre point relais pour les jours où il l’a gardé."
        },
        "sell": {
          "say": "Le vendre, et garder l’argent pour l’emplacement.",
          "then": "Les marchandises n’ont jamais été à vous. L’historique montre que le colis était dans votre emplacement, et votre point relais en répond."
        },
        "open": {
          "say": "L’ouvrir pour voir s’il vaut la peine d’être gardé.",
          "then": "Vous avez ouvert le colis de quelqu’un. Ce qui manquera plus tard sera à la charge de votre point relais."
        }
      },
      "rule": "Un colis que personne ne retire appartient toujours à quelqu’un. Il reste dans son emplacement jusqu’à son retrait ou jusqu’à sa clôture par l’équipe SeeBuyGet."
    },
    "proxy": {
      "situation": "Un voisin vient chercher le colis d’Amina. Il dit qu’Amina l’a nommé dans son application, et montre un code qui commence par COL-.",
      "options": {
        "refuse": {
          "say": "Refuser : seule Amina peut retirer son propre colis.",
          "then": "Amina a nommé cette personne dans son application, et le code a été fait pour elle. Elle repart sans le colis, et il attend plus longtemps sur votre étagère."
        },
        "phone": {
          "say": "Le remettre sans le code, parce qu’il connaît le nom d’Amina et le numéro du colis.",
          "then": "N’importe qui peut connaître un nom et un numéro. Sans le code, personne ne peut montrer qui a pris le colis."
        },
        "code": {
          "say": "Saisir le code, toucher “Trouver le colis” et le remettre comme d’habitude.",
          "then": "Le code ouvre le colis, et l’historique montre qu’il a été retiré par la personne qu’Amina a nommée. Les espèces pour les jours supplémentaires, s’il y en a, sont encaissées d’abord, comme toujours."
        }
      },
      "rule": "Un code du destinataire ouvre le colis pour la personne qu’il a nommée. Ne remettez jamais sans code."
    },
    "wayback": {
      "situation": "Le colis de Peter a été retiré dans un hub et est revenu à votre point relais. Peter vient avec le code à quatre chiffres de son application. L’écran dit “Encaisser … en espèces : son retour”. Peter dit qu’il a déjà payé en l’envoyant.",
      "options": {
        "cash": {
          "say": "Encaisser en espèces le montant de l’écran, puis confirmer la remise.",
          "then": "Le retour est un trajet à part entière, et son expéditeur le paie. Le montant sort de votre solde quand vous le remettez, et les espèces que vous avez en main le couvrent."
        },
        "free": {
          "say": "Le remettre sans l’argent : il a déjà payé une fois.",
          "then": "Votre solde est débité du retour quand vous le remettez, quoi que vous ayez encaissé. Cela sort de votre poche."
        },
        "later": {
          "say": "Le remettre, et le laisser payer à sa prochaine visite.",
          "then": "Votre solde est débité maintenant. S’il ne revient pas, l’argent est perdu pour vous."
        }
      },
      "rule": "Marchandises qui retournent à leur expéditeur : encaissez d’abord les espèces pour le retour, puis le code et la remise."
    },
    "refused": {
      "situation": "Vous avez réservé du fret à votre comptoir pour un client. Sous “Fret que vous avez publié”, le chargement dit maintenant “Refusé à la porte : dites où vont les marchandises avant …”. Le client qui l’a réservé est à votre comptoir.",
      "options": {
        "nothing": {
          "say": "Ne rien faire : le chauffeur retentera la porte demain.",
          "then": "Le chauffeur garde les marchandises et attend une réponse. Sans réponse à temps, elles retournent là où elles ont été prises, à vos frais."
        },
        "giveup": {
          "say": "Toucher “Y renoncer”, pour que personne n’ait rien à payer.",
          "then": "Rien ne voyage, mais les marchandises sont perdues pour l’expéditeur : le destinataire peut les garder, ou le transporteur s’en débarrasse, et tout coût en est pour vous."
        },
        "ask": {
          "say": "Demander au client où les marchandises doivent aller, et le choisir avant l’heure indiquée.",
          "then": "Le chauffeur les emmène où l’expéditeur le dit, comme un nouveau chargement au prix de son véhicule. L’expéditeur a décidé, et paie le trajet."
        }
      },
      "rule": "Les marchandises refusées sont à l’expéditeur : l’expéditeur décide où elles vont, et paie le trajet."
    },
    "closed": {
      "situation": "Il y a des funérailles dans votre famille et vous devez fermer pendant trois jours. Cinq colis sont sur votre étagère en attente de retrait.",
      "options": {
        "away": {
          "say": "Verrouiller la porte et y mettre un mot.",
          "then": "L’application compte toujours votre point relais comme ouvert. Les jours gratuits des colis s’écoulent, les jours supplémentaires commencent à compter, et les destinataires arrivent devant une porte verrouillée."
        },
        "close": {
          "say": "Dans “Mon point relais”, toucher “Fermer pour le moment”, puis “Oui, fermer pour le moment”.",
          "then": "On cesse de vous envoyer des clients et des bus, et les jours gratuits cessent de courir. À la réouverture, le temps de fermeture est rajouté, et les destinataires sont prévenus."
        },
        "move": {
          "say": "Porter les colis dans le point relais d’un ami à côté pendant les trois jours.",
          "then": "Un colis n’est remis que dans le point relais auquel il a été envoyé : l’application de l’autre point relais ne peut pas le remettre, et les marchandises ont quitté votre garde."
        }
      },
      "rule": "Fermez dans l’application, pas seulement la porte : les jours gratuits de vos colis s’arrêtent jusqu’à la réouverture."
    }
  },
  "questions": {
    "free": {
      "ask": "Combien de temps un colis en attente de retrait est-il gratuit sur votre étagère ?",
      "options": {
        "three": "Trois jours à partir du moment où il est mis sur l’étagère.",
        "seven": "Sept jours, ou plus quand le destinataire demande plus de temps.",
        "one": "Un jour, puis il retourne à son expéditeur."
      },
      "why": "Le délai gratuit est de trois jours à partir du moment où le colis est sur votre étagère. Ensuite il reste au destinataire, et chaque jour supplémentaire coûte un peu."
    },
    "remind": {
      "ask": "Comment un destinataire est-il relancé pour un colis qui attend sur votre étagère ?",
      "options": {
        "app": "Une fois, dans son application SeeBuyGet, après un jour.",
        "text": "Par un SMS sur son téléphone, chaque jour jusqu’à ce qu’il vienne.",
        "shop": "Seulement par vous, en l’appelant au téléphone."
      },
      "why": "Le réseau relance un destinataire une fois, dans son application. Personne ne reçoit jamais de SMS au sujet d’un colis ; après la relance, vous pouvez écrire avec “Message”."
    },
    "still": {
      "ask": "Un colis a dépassé le délai gratuit, et son destinataire arrive avec le bon code. Que faites-vous ?",
      "options": {
        "hand": "Le remettre comme d’habitude, une fois les espèces pour les jours supplémentaires payées.",
        "refuse": "Le refuser : le délai gratuit est passé.",
        "staff": "Demander la permission à l’équipe SeeBuyGet avant de le remettre."
      },
      "why": "La fin du délai gratuit change ce qui est dû, jamais à qui est le colis. Le code l’ouvre toujours."
    },
    "extra": {
      "ask": "L’écran dit “Encaisser … pour les jours supplémentaires”. Quand encaissez-vous cet argent ?",
      "options": {
        "before": "Avant de remettre le colis.",
        "after": "Après la remise, si le client accepte de le payer.",
        "never": "Jamais : il est débité plus tard sur le compte du destinataire."
      },
      "why": "Le montant s’affiche avant le bouton de remise exprès : demander de l’argent quand le colis est déjà dans ses mains est une conversation que personne ne gagne."
    },
    "keeps": {
      "ask": "Un destinataire en retard vous paie les jours supplémentaires en espèces. À qui est cet argent ?",
      "options": {
        "shop": "À votre point relais : il ne sort pas de votre solde.",
        "float": "À SeeBuyGet : le mettre de côté pour la prochaine recharge de votre solde.",
        "sender": "À l’expéditeur : il le récupère une fois le colis retiré."
      },
      "why": "Votre point relais a gardé l’emplacement, donc l’argent des jours supplémentaires est à vous. Rien n’est prélevé sur votre solde pour cela."
    },
    "cap": {
      "ask": "Combien les jours supplémentaires peuvent-ils coûter au maximum à un destinataire ?",
      "options": {
        "cap": "Au maximum 14 jours, et jamais plus que le coût du trajet du colis.",
        "nolimit": "Il n’y a pas de limite : chaque jour ajoute le même montant.",
        "value": "Autant que ce que valent les marchandises."
      },
      "why": "Une facture supérieure aux marchandises pousserait les gens à abandonner leurs colis. Elle s’arrête donc après 14 jours, et ne dépasse jamais ce qu’a coûté le trajet."
    },
    "giveup": {
      "ask": "Un colis attend depuis trois semaines sur votre étagère. Qui peut y renoncer ?",
      "options": {
        "receiver": "Seulement la personne à qui il est destiné, dans sa propre application.",
        "store": "La boutique en ligne ou l’expéditeur, parce qu’ils ont payé le trajet.",
        "shop": "Votre point relais, parce qu’il tient l’emplacement."
      },
      "why": "Les marchandises appartiennent à la personne à qui elles sont destinées. Personne ne peut renoncer à ce qui n’est pas à lui."
    },
    "queue": {
      "ask": "Le destinataire a répondu “Je n’en veux pas”. Que devient le colis ?",
      "options": {
        "staff": "Il reste dans son emplacement jusqu’à ce que l’équipe SeeBuyGet le clôture.",
        "bin": "Il est à vous maintenant : le vendre ou le jeter.",
        "sender": "Vous le renvoyez vous-même à son expéditeur, comme un nouveau colis à vos frais."
      },
      "why": "Un colis abandonné va sur une liste pour l’équipe SeeBuyGet. Elle le clôture selon les règles de votre pays et paie votre point relais pour les jours où il l’a gardé. Vos notifications vous disent quand il est abandonné, et quand l’équipe le clôture. Sa notification dit quoi faire du carton."
    },
    "notmine": {
      "ask": "Le destinataire a répondu “Je n’ai jamais commandé ceci”. Que faites-vous du colis ?",
      "options": {
        "stays": "Le garder dans son emplacement : il n’est pas abandonné.",
        "throw": "Le jeter : personne n’en veut.",
        "give": "Le donner au premier qui vient le demander, puisque personne ne le réclame."
      },
      "why": "“Je n’ai jamais commandé ceci” est écrit dans l’historique du colis, et l’équipe SeeBuyGet est prévenue. Ce n’est pas la même chose que d’y renoncer : le colis reste où il est."
    },
    "silence": {
      "ask": "Un destinataire ne répond jamais au sujet d’un colis après son délai gratuit. Que se passe-t-il après 14 jours ?",
      "options": {
        "staff": "Il va à l’équipe SeeBuyGet pour décision, et reste dans son emplacement jusqu’à sa clôture.",
        "shop": "Il devient à votre point relais, à vendre ou à garder.",
        "wait": "Rien du tout : il attend sur votre étagère aussi longtemps qu’il le faut, même des semaines ou des mois."
      },
      "why": "Le silence a une fin : 14 jours après le délai gratuit, le colis va sur la liste de l’équipe, toujours à son destinataire. Vos notifications vous le disent, et votre point relais est payé pour les jours où il l’a gardé."
    },
    "closed": {
      "ask": "Vous fermez avec “Fermer pour le moment” pendant deux jours. Que deviennent les jours gratuits des colis de votre étagère ?",
      "options": {
        "stop": "Ils cessent de courir, et le temps de fermeture est rajouté à la réouverture.",
        "run": "Ils continuent comme d’habitude.",
        "end": "Ils se terminent aussitôt, et les colis repartent."
      },
      "why": "Personne ne peut retirer dans un point relais fermé, donc le délai gratuit de personne ne s’écoule pendant la fermeture, et aucun jour supplémentaire n’est compté."
    },
    "proxycode": {
      "ask": "Une personne que le destinataire a nommée vient retirer le colis. Que vous montre-t-elle ?",
      "options": {
        "col": "Un code qui commence par COL-, que le destinataire lui a donné.",
        "id": "Seulement sa carte d’identité ; aucun code n’est nécessaire.",
        "nothing": "Rien : le destinataire vous a téléphoné, et vous connaissez bien sa voix."
      },
      "why": "Le destinataire reçoit un code pour la personne qu’il nomme. Il ouvre le colis comme son propre code, et l’historique montre qui l’a pris."
    },
    "wayback": {
      "ask": "L’écran dit “Encaisser … en espèces : son retour”. Qu’est-ce qui est vrai ?",
      "options": {
        "cash": "Encaissez d’abord l’argent : le montant sort de votre solde quand vous remettez le colis.",
        "free": "Rien n’est dû : l’expéditeur a payé quand il l’a envoyé la première fois.",
        "float": "Remettez-le : SeeBuyGet le prélève sur le compte de l’expéditeur."
      },
      "why": "Le retour est un trajet à part entière, payé par l’expéditeur en espèces à votre comptoir. Votre solde est débité quand vous remettez le colis, donc les espèces passent d’abord."
    },
    "refused": {
      "ask": "Un chargement que vous avez publié a été refusé à la porte, et personne n’a répondu dans les 48 heures. Que se passe-t-il ?",
      "options": {
        "back": "Il retourne là où il a été pris, à vos frais.",
        "kept": "Le chauffeur garde les marchandises, et elles sont maintenant à lui pour les vendre.",
        "free": "Il est laissé à la porte du destinataire gratuitement."
      },
      "why": "Sans réponse de l’expéditeur à temps, le chauffeur qui a les marchandises les ramène là où elles ont été prises, et l’expéditeur paie."
    },
    "whopays": {
      "ask": "Des marchandises que vous avez publiées comme fret sont refusées à la porte. Qui décide où elles vont, et paie le trajet ?",
      "options": {
        "sender": "L’expéditeur : pour un chargement que vous avez publié, votre point relais.",
        "receiver": "Le destinataire qui les a refusées, parce que les marchandises allaient à sa porte.",
        "driver": "Le chauffeur qui les a, sur le prix qu’il a reçu."
      },
      "why": "Les marchandises refusées restent à l’expéditeur. L’expéditeur dit où elles vont, et paie le trajet."
    }
  }
};
