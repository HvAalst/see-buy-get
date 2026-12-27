import type { TrainingWords } from '../training.types';

/** shop-float, in Français: a translation of shop-float.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "L’argent de votre point relais chez SeeBuyGet",
  "summary": "Votre solde est le dépôt de votre point relais chez SeeBuyGet. Apprenez à le recharger, ce que chaque colis y prélève et y verse, ce que sont les espèces de votre caisse, ce qui se passe sous zéro, et comment lire chaque ligne dans l’historique.",
  "pages": {
    "balance": {
      "title": "Votre solde : le dépôt de votre point relais",
      "body": "L’argent que vous versez est le dépôt de votre point relais chez SeeBuyGet, conservé dans la monnaie de votre pays. Un colis pris en charge contre espèces est payé sur ce solde, et votre rémunération pour chaque étape que vous effectuez y est versée. SeeBuyGet ne facture rien pour le garder : il gagne quand un colis circule. Un dépôt que vous avez peut-être payé pour du matériel à l’inscription de votre point relais ne fait pas partie de ce solde, et les colis n’y puisent jamais.",
      "steps": [
        "Ouvrez “Mon point relais”. “Argent dans votre portefeuille” est votre solde actuel.",
        "Dessous, “Vous facturez … par colis” indique votre propre prix par colis.",
        "Seule la connexion du point relais lui-même voit le solde. Les personnes au comptoir ne le voient pas."
      ],
      "remember": "Les colis puisent dans votre solde, et votre travail l’alimente."
    },
    "topup": {
      "title": "Recharger : demandez, payez, puis attendez la confirmation",
      "body": "Recharger, c’est demander à payer. Votre solde ne bouge pas quand vous touchez le bouton : il bouge une fois le paiement confirmé, du montant confirmé. Vous ne choisissez jamais comment l’argent circule : l’application utilise le moyen de paiement qui sert votre pays. Recharger demande du signal. Un nouveau point relais paie d’abord : une fois approuvé, “Mon point relais” affiche “Votre point relais est approuvé”, et son premier colis peut être pris en charge après sa première recharge.",
      "steps": [
        "Sur “Mon point relais”, touchez “Recharger”.",
        "Saisissez le montant dans “Montant, en KES”. Là où une recharge coûte des frais, la feuille montre les “Frais de recharge” et de combien votre solde augmente, avant que vous ne payiez.",
        "Saisissez le téléphone qui paie dans “Téléphone où envoyer la demande de paiement”, touchez “Envoyer une demande de …”, et approuvez la demande sur ce téléphone.",
        "Pas de demande sur le téléphone ? Payez avec la référence sous “Indiquez cette référence”, exactement comme elle est affichée.",
        "Touchez “Vérifier de nouveau”. Tant que le paiement n’est pas confirmé, “Mon point relais” affiche le paiement que vous attendez."
      ],
      "remember": "L’argent compte une fois confirmé, jamais quand il est demandé."
    },
    "takein": {
      "title": "Ce qu’un colis prélève, et ce qu’il verse",
      "body": "Quand vous prenez en charge un colis payé en espèces, son prix entier quitte votre solde dès que vous touchez le bouton. Les espèces que l’expéditeur vous a données restent dans votre caisse : elles prennent la place de ce qui a quitté votre solde. Ensuite, votre rémunération pour la prise en charge entre dans votre solde. Un colis payé en ligne, à votre comptoir par téléphone ou par code QR, ou prépayé par une boutique en ligne, ne prélève rien sur votre solde, et vous êtes quand même payé pour sa prise en charge.",
      "steps": [
        "“Comment est-ce payé ?” : proposez d’abord “Par téléphone” ou “Avec un code QR”, et attendez que l’écran dise que c’est payé. “En espèces” vient en second, et se passe ainsi :",
        "“Encaisser en espèces” affiche 350 KES : encaissez d’abord les 350 KES, puis touchez “Encaisser … et le prendre en charge”.",
        "Votre solde baisse de 350 KES, et votre rémunération de prise en charge y entre.",
        "Vous en avez pris un en charge par erreur ? Utilisez “Annuler un dépôt” dans les cinq minutes : les 350 KES reviennent sur votre solde, et la rémunération de prise en charge est reprise. Rendez ensuite ses espèces à l’expéditeur."
      ],
      "remember": "Les espèces de votre caisse et l’argent qui a quitté votre solde sont le même argent."
    },
    "cash": {
      "title": "Espèces au comptoir, dans les deux sens",
      "body": "Encaissez exactement le montant que l’écran affiche. Votre solde paie ce montant, quoi que vous ayez encaissé : si vous encaissez moins, la différence sort de votre poche. À la remise, de l’argent peut aussi être dû. Des marchandises qui retournent à leur expéditeur, et un colis de l’étranger, se paient au retrait : d’abord par téléphone ou par code QR, ensuite en espèces. En espèces, ce montant quitte votre solde quand vous les remettez. Les jours supplémentaires qu’un colis a attendu après son délai gratuit sont payés à votre point relais en espèces, et rien ne quitte votre solde pour eux. Quand l’écran demande “Comment est-ce payé ?”, ils peuvent aussi payer par téléphone ou par code QR, et cela entre dans votre solde.",
      "steps": [
        "“Encaisser … en espèces : son retour” : encaissez d’abord l’argent. Il quitte votre solde quand vous remettez les marchandises.",
        "“Encaisser … pour les jours supplémentaires” : encaissez d’abord l’argent. Il est à votre point relais.",
        "Remettez ensuite le colis comme d’habitude, avec le code que le client vous montre.",
        "En fin de journée : “Caisse du jour” dans “Mon point relais” dit ce qui a quitté votre solde pour les colis en espèces. “Recharger …” remet exactement cela."
      ],
      "remember": "Les espèces d’abord, et toujours le montant de l’écran."
    },
    "pay": {
      "title": "Ce que vous touchez, et quand",
      "body": "Votre point relais est payé pour chaque étape qu’il effectue, sur votre solde, au moment où l’étape est faite. Votre prix par colis est le minimum que vous touchez pour un colis que vous prenez en charge, et pour un colis que vous mettez sur votre étagère en attente de retrait : davantage là où le chiffre de votre entreprise pour l’étape est plus élevé. Un colis déjà vendu garde les frais auxquels il a été vendu.",
      "steps": [
        "Prendre un colis en charge : votre rémunération de prise en charge.",
        "Mettre un colis sur votre étagère en attente de retrait : votre rémunération de rangement, versée à ce moment-là, que quelqu’un vienne le chercher ou non.",
        "Remettre un colis à la personne à qui il est destiné : la rémunération de remise de votre entreprise, moins la part que votre propre prix a déjà payée au rangement.",
        "Remettre des colis au chauffeur du bus : une rémunération pour la remise, une fois pour le lot, là où votre entreprise en paie une.",
        "Pour changer votre prix : touchez “Changer mon prix” sur “Mon point relais”, saisissez le nouveau prix, puis touchez “Enregistrer le nouveau prix”. Votre prix est public : les points relais voisins le voient.",
        "Là où votre pays autorise les points relais à retirer de l’argent : touchez “Retirer de l’argent” sous le solde. Ce qui est au-dessus de zéro va sur votre propre numéro de versement, une fois par jour, après approbation de l’équipe SeeBuyGet. Votre crédit n’est jamais retiré."
      ],
      "remember": "Chaque étape paie quand elle est faite, et la prise en charge et le rangement paient au moins votre propre prix."
    },
    "credit": {
      "title": "Sous zéro, et un comptoir verrouillé",
      "body": "Un solde vide ne renvoie pas tout de suite un client qui paie. Votre point relais peut continuer à prendre en charge des colis payés en espèces à crédit, jusqu’à une limite que SeeBuyGet fixe. Le solde passe alors sous zéro : c’est ce que doit votre point relais. La prochaine recharge rembourse d’abord cette somme, et seul le reste s’ajoute à votre solde. “Mon point relais” montre la limite sous votre solde, avec ce qu’il en reste maintenant : “Crédit restant : … sur …”.",
      "steps": [
        "Quand le crédit est épuisé, “Mon point relais” affiche “Compte bloqué” et “Rechargez votre portefeuille pour recommencer à accepter des colis.”",
        "“Prendre un colis en charge” affiche alors “Rechargez d’abord votre portefeuille”, et aucun colis ne peut être pris en charge en espèces. Là où le paiement par téléphone ou par code QR fonctionne, un colis payé ainsi peut encore entrer.",
        "La remise continue : les colis sur votre étagère vont toujours à leurs destinataires. L’argent dû à la remise a toujours besoin de place dans votre solde et son crédit.",
        "Rechargez. Une fois le paiement confirmé et le solde assez haut, le comptoir se rouvre tout seul."
      ],
      "remember": "Le crédit est un prêt pour un jour chargé : la prochaine recharge le rembourse d’abord."
    },
    "records": {
      "title": "Chaque mouvement, ligne par ligne, dans l’historique",
      "body": "Chaque mouvement de votre solde est une ligne à part sous “Historique”, dans “Gains”, avec son numéro de colis ou sa référence de paiement et sa date. L’argent qui entre a un plus, l’argent qui sort un moins. Seule la connexion du point relais lui-même voit l’historique.",
      "steps": [
        "Touchez “Historique”, puis “Gains”. En haut : “Solde du portefeuille”.",
        "“Recharge” : l’argent que vous avez versé. “Frais de recharge” : ce que son transfert a coûté, sur une ligne à part.",
        "“Frais d’expédition” : l’argent qu’un colis a prélevé sur votre solde, à la prise en charge ou à la remise. “Rémunération du traitement” : votre rémunération pour une étape.",
        "“Payé par téléphone ou code QR” : ce qu’un client a payé à votre comptoir directement à SeeBuyGet, avec un plus. Les “Frais d’expédition” du colis retirent à côté le même montant.",
        "“Remboursement” : un prix rendu à votre solde, par exemple après “Annuler un dépôt”.",
        "“Filtres” choisit le type, l’argent entrant ou sortant, et les dates. La liste peut être enregistrée en fichier CSV.",
        "“Retiré” : l’argent que vous avez retiré vers votre numéro de versement, avec un moins. Un retrait qui est revenu a sa propre ligne, avec un plus."
      ],
      "remember": "Vérifiez les lignes, pas seulement le total."
    },
    "nofloat": {
      "title": "Là où SeeBuyGet ne détient pas d’argent",
      "body": "Dans certains pays, SeeBuyGet ne détient pas encore d’argent pour les points relais. Votre point relais n’y a alors aucun solde, ce qui n’est pas la même chose qu’un solde vide : il n’y a rien à recharger et rien à bloquer. Avant que vous ne preniez des marchandises en charge, l’écran dit qui en répond. Là où une entreprise partenaire passe contrat et paie pour le réseau, cette entreprise paie elle-même votre point relais.",
      "steps": [
        "“Mon point relais” affiche “Pas de solde ici” : il n’y a rien à recharger.",
        "Là où une entreprise partenaire paie : “Historique”, puis “Gains”, montre la carte “Ce que le partenaire vous doit”, avec chaque étape que vous avez faite et ce qui est payé.",
        "Le partenaire paie une fois par jour, sur le “Numéro de versement” ou le “Compte bancaire de versement” que vous avez indiqué dans “Paramètres”. Sans rien d’indiqué, votre paiement attend."
      ],
      "remember": "Pas de solde n’est pas un solde vide : il n’y a rien à recharger."
    }
  },
  "scenes": {
    "pending": {
      "situation": "Il y a dix minutes, vous avez versé 2 000 KES avec la référence. “Mon point relais” affiche “Votre paiement de 2 000 KES est arrivé”, et dit qu’il est en cours de vérification. Votre solde n’a pas encore bougé, le comptoir est verrouillé, et un client attend avec un colis payé en espèces.",
      "options": {
        "again": {
          "say": "Payer de nouveau les 2 000 KES avec la même référence, pour que ça aille plus vite.",
          "then": "Un deuxième paiement est vérifié comme le premier, pas plus vite. Votre point relais a maintenant payé 4 000 KES, et le premier paiement n’a jamais été bloqué."
        },
        "wait": {
          "say": "Dire au client que cela prend quelques minutes, et toucher “Vérifier de nouveau”.",
          "then": "La vérification se termine, les 2 000 KES entrent dans votre solde, et le comptoir se rouvre tout seul. Le client est servi quelques minutes plus tard."
        },
        "staff": {
          "say": "Appeler SeeBuyGet et leur demander d’ajouter les 2 000 KES maintenant.",
          "then": "Personne n’ajoute d’argent parce que quelqu’un dit qu’il a été payé. Le paiement est déjà en cours de vérification, et il n’y a rien de plus à faire."
        }
      },
      "rule": "Un paiement compte une fois confirmé. Payer de nouveau, c’est seulement payer deux fois."
    },
    "undo": {
      "situation": "Il y a trois minutes, vous avez pris en charge un colis pour 350 KES en espèces. L’expéditeur revient : il s’est trompé de ville, et veut récupérer son colis et son argent.",
      "options": {
        "undo": {
          "say": "Ouvrir “Annuler un dépôt”, photographier l’étiquette déchirée, toucher “Annuler et me rembourser”, et rendre les 350 KES.",
          "then": "Les 350 KES reviennent sur votre solde, et la rémunération de prise en charge est reprise. L’expéditeur a son colis et ses espèces, et peut réserver de nouveau avec la bonne ville."
        },
        "keep": {
          "say": "Donner 350 KES de votre caisse à l’expéditeur, et laisser partir le colis tel quel.",
          "then": "Votre solde a payé 350 KES pour un colis qui va dans la mauvaise ville, et il manque 350 KES dans votre caisse. Votre point relais a payé l’erreur de quelqu’un d’autre."
        },
        "later": {
          "say": "Lui demander de revenir demain, quand il y aura moins de monde.",
          "then": "Après cinq minutes, un dépôt ne peut plus être annulé au comptoir. Seule la tour de contrôle peut alors aider."
        }
      },
      "rule": "Une erreur à la prise en charge s’annule dans les cinq minutes : le prix revient, et la rémunération de prise en charge est reprise."
    },
    "credit": {
      "situation": "Après un jour de marché chargé, votre solde passe sous zéro. Un voisin dit : “C’est de l’argent gratuit. Continuez à prendre des colis en charge jusqu’au blocage.”",
      "options": {
        "wait": {
          "say": "Continuer à prendre des colis en charge, et ne recharger que quand le comptoir se verrouille.",
          "then": "Le comptoir se verrouille en pleine heure chargée, avec un client devant vous. Et la recharge qu’il vous faut alors est plus grosse, parce qu’elle rembourse d’abord tout ce qui est dû."
        },
        "cash": {
          "say": "Dépenser les espèces des colis du jour en marchandises pour le point relais.",
          "then": "Ces espèces sont l’argent qui a quitté votre solde. Une fois dépensées, il ne reste rien pour rembourser ce que doit votre point relais."
        },
        "topup": {
          "say": "Recharger dès que possible, avec les espèces que les colis ont rapportées.",
          "then": "La recharge rembourse d’abord ce que doit votre point relais, et le reste redevient votre solde. Le comptoir reste ouvert."
        }
      },
      "rule": "Sous zéro, c’est un prêt, pas de l’argent : la prochaine recharge le rembourse d’abord."
    },
    "caller": {
      "situation": "Quelqu’un appelle et dit qu’il est de SeeBuyGet. Votre compte sera bloqué aujourd’hui, dit-il, sauf si vous envoyez tout de suite 5 000 KES à son numéro de téléphone.",
      "options": {
        "send": {
          "say": "Envoyer les 5 000 KES, pour que le comptoir reste ouvert.",
          "then": "L’argent va sur le téléphone d’un inconnu. Il n’arrive jamais sur votre solde : l’argent pour votre solde passe uniquement par “Recharger”."
        },
        "app": {
          "say": "Raccrocher. Regarder “Mon point relais”, et ne recharger que par “Recharger”.",
          "then": "“Mon point relais” montre votre solde et tout ce qui cloche. L’argent payé par “Recharger” arrive sur votre solde, et rien d’autre n’y arrive."
        },
        "password": {
          "say": "Lui donner votre mot de passe, pour qu’il vérifie votre solde à votre place.",
          "then": "L’équipe SeeBuyGet ne demande jamais votre mot de passe. Avec lui, la personne qui appelle peut ouvrir l’application de votre point relais comme si c’était vous."
        }
      },
      "rule": "L’argent pour votre solde passe uniquement par “Recharger”. L’équipe SeeBuyGet ne demande jamais votre mot de passe."
    },
    "holding": {
      "situation": "Un client vient chercher un colis qui a attendu quatre jours après son délai gratuit. L’écran dit “Encaisser 40 KES pour les jours supplémentaires”. Le client dit qu’il paiera SeeBuyGet en ligne plus tard.",
      "options": {
        "free": {
          "say": "Remettre le colis et laisser tomber : ce n’est que 40 KES.",
          "then": "Votre point relais a gardé le colis quatre jours de plus et n’est payé de rien pour eux."
        },
        "later": {
          "say": "Le remettre, et lui faire confiance pour payer plus tard.",
          "then": "La remise enregistre les jours supplémentaires comme payés. Rien ne les redemande, donc les 40 KES sont perdus pour votre point relais."
        },
        "cash": {
          "say": "Encaisser d’abord les 40 KES en espèces, puis remettre le colis.",
          "then": "L’argent est à votre point relais, pour les jours où il a gardé le colis. Rien ne quitte votre solde pour cela."
        }
      },
      "rule": "L’argent dû à la remise se paie avant que le colis soit remis."
    },
    "less": {
      "situation": "Une réservation affiche “Encaisser en espèces” et 350 KES. L’expéditeur n’a que 300 KES, et promet d’apporter le reste demain.",
      "options": {
        "full": {
          "say": "Demander les 350 KES. Sans eux, le colis reste chez l’expéditeur jusqu’à ce qu’il les ait.",
          "then": "L’expéditeur revient avec le montant complet, le même jour ou un autre. Votre solde et votre caisse restent égaux."
        },
        "short": {
          "say": "Encaisser les 300 KES et prendre le colis en charge.",
          "then": "Votre solde paie 350 KES, quoi que vous ayez encaissé. Les 50 KES sortent de votre poche, et ne reviendront peut-être jamais."
        },
        "price": {
          "say": "Baisser votre prix par colis avec “Changer mon prix”, pour que le colis coûte 300 KES.",
          "then": "Votre prix est votre rémunération sur les colis vendus après le changement. Cette réservation garde le prix auquel elle a été faite, et chaque colis suivant est vendu moins cher."
        }
      },
      "rule": "Votre solde paie le montant de l’écran, c’est donc ce montant que vous encaissez."
    }
  },
  "questions": {
    "what": {
      "ask": "Qu’est-ce que le solde de votre point relais dans l’application Shop ?",
      "options": {
        "deposit": "Le dépôt de votre point relais chez SeeBuyGet : les colis y puisent, et votre rémunération y est versée.",
        "fee": "Des frais mensuels que votre point relais paie à SeeBuyGet.",
        "sales": "Ce que votre point relais a encaissé aujourd’hui sur tout ce qu’il vend."
      },
      "why": "L’argent que vous versez est conservé pour votre point relais. Un colis payé en espèces est payé sur ce solde, et votre rémunération pour chaque étape y entre."
    },
    "confirmed": {
      "ask": "Vous avez demandé une recharge de 2 000 KES. Quand votre solde augmente-t-il ?",
      "options": {
        "asked": "Dès que vous touchez le bouton qui indique le montant, avant que quoi que ce soit ait été payé.",
        "confirmed": "Une fois le paiement confirmé.",
        "staff": "Quand l’équipe SeeBuyGet lit votre message."
      },
      "why": "Recharger, c’est demander à payer. Le solde augmente du montant confirmé, une fois qu’il est confirmé."
    },
    "cashleaves": {
      "ask": "Une réservation affiche “Encaisser en espèces” et 350 KES. Vous encaissez l’argent et touchez le bouton. Que devient votre solde ?",
      "options": {
        "nothing": "Rien : les espèces de votre caisse sont le paiement, donc votre solde reste exactement comme il était.",
        "full": "350 KES le quittent, et votre rémunération de prise en charge y entre.",
        "fee": "Seul votre prix par colis le quitte."
      },
      "why": "Votre solde paie le prix entier dès que le colis est pris en charge. Les espèces de votre caisse prennent sa place."
    },
    "till": {
      "ask": "Après une prise en charge contre espèces, à qui sont les 350 KES de votre caisse ?",
      "options": {
        "sbg": "À SeeBuyGet : les garder à part jusqu’à ce que quelqu’un de SeeBuyGet vienne les chercher.",
        "sender": "À l’expéditeur, jusqu’à l’arrivée de son colis.",
        "shop": "À votre point relais : la même somme a déjà quitté votre solde."
      },
      "why": "Votre solde a payé le prix quand vous avez pris le colis en charge. Les espèces prennent la place de cet argent."
    },
    "password": {
      "ask": "Quelqu’un appelle, dit qu’il est de SeeBuyGet, et demande le mot de passe de votre point relais pour vérifier votre solde. Que faites-vous ?",
      "options": {
        "give": "Le donner, pour qu’il regarde le solde à votre place pendant que vous servez vos clients.",
        "never": "Ne pas le donner.",
        "change": "Le donner, et le changer ensuite."
      },
      "why": "L’équipe SeeBuyGet ne demande jamais votre mot de passe. Avec lui, n’importe qui peut ouvrir l’application de votre point relais comme si c’était vous."
    },
    "least": {
      "ask": "Votre prix par colis est de 35 KES. Quel est le minimum que vous touchez pour prendre un colis en charge ?",
      "options": {
        "own": "35 KES, ou plus là où le chiffre de votre entreprise est plus élevé.",
        "company": "Le chiffre de votre entreprise pour l’étape, même s’il est inférieur à votre propre prix.",
        "delivered": "Rien avant que le colis soit livré."
      },
      "why": "Votre propre prix est le minimum que vous touchez pour un colis que vous prenez en charge ou mettez sur votre étagère."
    },
    "shelf": {
      "ask": "Un colis est mis sur votre étagère en attente de retrait, et personne ne vient jamais le chercher. Quand votre rémunération de rangement a-t-elle été versée ?",
      "options": {
        "collected": "Jamais : la rémunération de rangement n’est versée que lorsque quelqu’un retire le colis chez vous.",
        "month": "À la fin du mois, avec le reste de votre rémunération.",
        "shelved": "Quand il a été mis sur l’étagère."
      },
      "why": "Le travail est fait quand le colis est sur l’étagère, donc la rémunération de rangement est versée à ce moment-là."
    },
    "below": {
      "ask": "Votre solde passe sous zéro. Qu’est-ce que cela signifie ?",
      "options": {
        "owe": "Votre point relais a pris des colis en charge à crédit, et doit cette somme.",
        "error": "L’application s’est trompée : demandez à SeeBuyGet de remettre votre solde à zéro.",
        "owed": "SeeBuyGet doit cette somme à votre point relais."
      },
      "why": "Sous zéro, c’est du crédit que votre point relais a utilisé. La prochaine recharge le rembourse d’abord."
    },
    "repay": {
      "ask": "Votre solde est à 500 KES sous zéro. Vous rechargez 2 000 KES sans frais de recharge, et c’est confirmé. Que montre alors votre solde ?",
      "options": {
        "whole": "2 000 KES : ce que doit votre point relais est remboursé plus tard, un peu sur la rémunération de chaque colis.",
        "rest": "1 500 KES.",
        "more": "2 500 KES."
      },
      "why": "Une recharge rembourse d’abord ce que doit votre point relais. Seul le reste est ajouté."
    },
    "locked": {
      "ask": "“Mon point relais” affiche “Compte bloqué”. Qu’est-ce qui rouvre le comptoir ?",
      "options": {
        "call": "Un appel à l’équipe SeeBuyGet, pour lui demander de le débloquer un jour de plus.",
        "wait": "Une nuit : il se rouvre tout seul le lendemain matin.",
        "topup": "Une recharge, une fois confirmée."
      },
      "why": "Le comptoir s’est verrouillé parce que le crédit était épuisé. Une recharge confirmée remonte le solde, et le comptoir se rouvre tout seul."
    },
    "extra": {
      "ask": "À la remise, l’écran dit “Encaisser … pour les jours supplémentaires”. À qui sont ces espèces ?",
      "options": {
        "shop": "À votre point relais : rien ne quitte votre solde pour cela.",
        "sbg": "À SeeBuyGet : elles quittent votre solde quand vous remettez le colis, comme l’argent d’un retour.",
        "sender": "À l’expéditeur : les lui donner à sa prochaine visite."
      },
      "why": "Les jours supplémentaires paient votre point relais pour avoir gardé le colis. Rien n’est prélevé sur votre solde pour eux."
    },
    "wayback": {
      "ask": "L’écran dit “Encaisser … en espèces : son retour”. Que devient votre solde quand vous remettez les marchandises ?",
      "options": {
        "nothing": "Rien : les espèces sont à votre point relais.",
        "leaves": "Ce montant le quitte ; les espèces que vous avez en main prennent sa place.",
        "adds": "Il augmente de ce montant."
      },
      "why": "Le retour se paie comme une prise en charge : sur votre solde, les espèces prenant sa place dans votre caisse."
    },
    "undo": {
      "ask": "Vous avez pris en charge un colis payé en espèces par erreur il y a deux minutes, et vous l’annulez avec “Annuler un dépôt”. Que devient votre solde ?",
      "options": {
        "keep": "Le prix revient, et vous gardez la rémunération de prise en charge pour le travail fait.",
        "back": "Le prix revient, et la rémunération de prise en charge est reprise.",
        "none": "Rien : seul le colis est annulé."
      },
      "why": "Un colis annulé n’a rien rapporté : son prix est rendu, et sa rémunération de prise en charge aussi."
    },
    "nofloat": {
      "ask": "“Mon point relais” affiche “Pas de solde ici”. Que signifie-t-il ?",
      "options": {
        "empty": "Votre solde est vide : rechargez avant votre prochain colis, comme tout point relais.",
        "closed": "Votre point relais est fermé pour le moment.",
        "none": "SeeBuyGet ne détient pas encore d’argent pour les points relais dans votre pays, donc il n’y a rien à recharger."
      },
      "why": "Pas de solde n’est pas un solde vide. Là où SeeBuyGet ne détient pas d’argent pour les points relais, il n’y a rien à recharger."
    }
  }
};
