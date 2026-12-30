import type { TrainingWords } from '../training.types';

/**
 * 2026-12-30 — THE STORE APP'S LESSON FOR SOMEBODY WHO SELLS IN A CHAT. Short sentences: many read it on a small phone, between two
 * chats. Names of buttons are the app's own words (en.seller.ts), in the app's quotation marks. The money for the goods is never said to
 * pass through SeeBuyGet, because it does not.
 */
export const en: TrainingWords = {
  title: 'Sell in a chat: from your link to your money',
  summary: 'You sell on Telegram, TikTok, Instagram or WhatsApp. Learn how to make an order link, hand in the parcel, see your money first, and get goods back that a buyer did not want.',
  pages: {
    ready: {
      title: 'Before your first order',
      body: 'Two things are needed once. Buyers must know where to pay you: they pay you directly, and SeeBuyGet never holds this money. And our staff look once at a photo of your ID, because your buyers trust you with their money.',
      steps: [
        'Open “My store” and tap “Where buyers pay you”.',
        'Type the number you are paid on or your IBAN, or add your QR code: “How being paid with a QR code works” shows you how. Tap “Save”. Pay a small amount to it once, so that you know it is right.',
        'Tap “Your ID”. Take a photo of an ID card, a passport or a driving licence. You may cover the numbers. Tap “Send it”.',
      ],
      remember: 'Nobody from SeeBuyGet ever asks for the PIN or the password of your bank or wallet.',
    },
    link: {
      title: 'Make an order link',
      body: 'An order link is a small page for one thing you sell: a photo, your price and the shops where the buyer can collect it. The buyer needs no app. You can make a link while we still look at your ID; it takes orders after that.',
      steps: [
        'Tap “New link”. Add a photo of the thing itself, say what it is, and type your price.',
        'Choose the smallest size it fits in when it is packed. Tap “Next: how it goes”.',
        'Choose the shop where you hand it in, who pays the delivery, whether the buyer may look first, and who may see it: everybody on your page, or only who gets the link.',
        'Tap “Make my link”, then “Copy the message”. Paste it in your chat or under your video. For a status, tap “Make a picture for my status”.',
      ],
      remember: 'More people order when they may look first and pay after it.',
    },
    handin: {
      title: 'Somebody ordered: hand it in',
      body: 'Your phone tells you about each order. Pack the goods and bring them to the shop you chose, within 7 days. After that the order is cancelled by itself. You pay the delivery at the counter, also when the buyer pays it in the end: they pay it to you, with your price.',
      steps: [
        'In “Orders”, open the order. It shows a code.',
        'Show that code at the counter and pay the delivery there.',
        'You cannot send it after all? Tap “I cannot send this one”, and tell your buyer why in the chat.',
      ],
      remember: 'Hand it in within 7 days, with the code of that order.',
    },
    tell: {
      title: 'It is at the shop: tell your buyer',
      body: 'We tell you when the parcel is at the buyer’s shop. We do not send a text to your buyer. You do that, in the chat where you already talk.',
      steps: [
        'Open the order and tap “Copy the message”.',
        'Paste it in your chat. It says which shop it is, and it has the link to the buyer’s own page.',
        'The buyer goes to the shop, looks at the goods if you allowed it, and pays you there.',
      ],
      remember: 'Your buyer hears it from you, in your own chat.',
    },
    money: {
      title: 'Look in your own account first',
      body: 'The buyer stands at the counter and says that they paid. The shop keeps the parcel until you say that the money is there. So look now, and look in the right place: your own bank or wallet. A picture of a payment is easy to make, and a message can be false.',
      steps: [
        'Open the order. Read how much the buyer should pay you.',
        'Open your own bank or wallet and look for that amount.',
        'It is there? Tap “The money is here”. The buyer gets the parcel, and that cannot be undone.',
        'It is not there? Tap “I do not see it yet”. The buyer reads that, and can look again on their side.',
      ],
      remember: 'Say it is here only when you see it in your own account, never because of a picture.',
    },
    back: {
      title: 'The buyer did not want it',
      body: 'A buyer may say no at the counter, and pays nothing then. Or nobody comes in time. The goods are still yours, and they wait at that shop until you choose how you get them back.',
      steps: [
        'Open the order. It says why the buyer did not want it.',
        'Choose “Send it back to …”, with the price beside it, or “I collect it at …”.',
        'You get a code. Show it at the counter where you collect the goods.',
      ],
      remember: 'Choose soon: a shop does not keep goods for ever.',
    },
  },
  scenes: {
    picture: {
      situation: 'Marta sold a dress. Her buyer is at the shop and sends a picture in the chat: a payment of the right amount. The app asks Marta if the money is there. People are waiting behind the buyer.',
      options: {
        here: {
          say: 'Tap “The money is here”: the picture shows the right amount.',
          then: 'The buyer leaves with the dress. The picture was a fake: no money comes, and it cannot be undone.',
        },
        look: {
          say: 'Open her own bank or wallet, look for the amount, and then answer.',
          then: 'It takes a minute. She sees whether the money is really there, and says so in the app. An honest buyer has their parcel right away.',
        },
        leave: {
          say: 'Do nothing. The shop will know what to do.',
          then: 'The shop cannot see her account. The buyer keeps waiting, and after half an hour our staff have to look at it.',
        },
      },
      rule: 'Only you can see your account. Look there first, then answer at once: somebody is waiting.',
    },
    quiet: {
      situation: 'The shoes for Yonas have been at the shop since yesterday. Yonas has not come yet.',
      options: {
        tell: {
          say: 'Open the order, copy the message and paste it in the chat with Yonas.',
          then: 'Yonas did not know that the shoes were there. The message says which shop, and Yonas comes the same day.',
        },
        wait: {
          say: 'Wait. SeeBuyGet has told Yonas by text message.',
          then: 'We do not text buyers. Yonas looks at his page only when he thinks of it, and days go by.',
        },
        fetch: {
          say: 'Go to the shop and take the shoes back today.',
          then: 'The shop cannot give them back yet: they are kept for Yonas until the time to collect them is over.',
        },
      },
      rule: 'Tell your buyer yourself, in the chat. Ask once more when they do not come.',
    },
    caller: {
      situation: 'Somebody calls Marta: “I am from SeeBuyGet. A payment for you is stuck. Give me the PIN of your wallet, then I release it.”',
      options: {
        pin: {
          say: 'Give the PIN, so that the money comes.',
          then: 'The caller empties her wallet. There was no stuck payment: her buyers pay her directly.',
        },
        ask: {
          say: 'Give only the first two digits, to see if the caller is honest.',
          then: 'Every digit helps a thief. An honest caller never asks for even one.',
        },
        end: {
          say: 'End the call, and write to SeeBuyGet through Help in the app.',
          then: 'Her money is safe, and we can warn others. We never hold a seller’s money, so it can never be stuck with us.',
        },
      },
      rule: 'SeeBuyGet never asks for a PIN, a password or a code. Whoever asks for one is not us.',
    },
    unwanted: {
      situation: 'A buyer looked at a bag at the counter and said that it is not as in the photo. Marta does not agree. The bag is still at the shop.',
      options: {
        force: {
          say: 'Ask the shop to give the bag only after the buyer has paid.',
          then: 'The buyer may say no at the counter when Marta allowed looking first. The shop cannot make anybody pay.',
        },
        choose: {
          say: 'Open the order, read why, and choose how the bag comes back.',
          then: 'The bag comes back to the shop where she handed it in, or she collects it where it is. She takes a better photo for the next link, and sells it again.',
        },
        leave: {
          say: 'Leave the bag at the shop until another buyer comes for it.',
          then: 'A shop does not sell for her, and does not keep goods for ever. The longer she waits, the harder it is to get the bag back.',
        },
      },
      rule: 'Goods a buyer did not take are still yours. Open the order and choose how they come back.',
    },
  },
  questions: {
    who: {
      ask: 'A buyer pays for the goods. Who gets that money?',
      options: {
        sbg: 'SeeBuyGet keeps it for you until the parcel is collected.',
        you: 'You, directly, on your own number.',
        shop: 'The shop, which pays you later.',
      },
      why: 'Buyers pay you directly. SeeBuyGet and the shop never hold the money for the goods.',
    },
    delivery: {
      ask: 'You hand in a parcel. Who pays the delivery at the counter?',
      options: {
        buyer: 'The buyer, before you hand it in.',
        nobody: 'Nobody: it is paid when the parcel is collected.',
        you: 'You do. If the buyer pays the delivery, they pay it to you with your price.',
      },
      why: 'The delivery is always paid when you hand the parcel in. Your link says whether the buyer pays it back to you.',
    },
    proof: {
      ask: 'What do you look at before you tap “The money is here”?',
      options: {
        account: 'Your own bank or wallet.',
        picture: 'The picture of the payment that your buyer sends you in the chat.',
        word: 'What the shop says.',
      },
      why: 'A picture can be made by anybody, and the shop cannot see your account. Only your own account tells you.',
    },
    days: {
      ask: 'Somebody ordered with your link. How long do you have to hand the parcel in?',
      options: {
        month: 'A month.',
        seven: '7 days.',
        open: 'As long as you like: the order stays open until you hand it in.',
      },
      why: 'After 7 days the order is cancelled by itself, and your buyer reads that on their page.',
    },
    told: {
      ask: 'The parcel is at your buyer’s shop. Who tells the buyer?',
      options: {
        you: 'You do, in your chat.',
        text: 'SeeBuyGet, with a text message to the buyer’s phone.',
        call: 'The shop calls them.',
      },
      why: 'We tell you. You send the message from the order to your buyer, in the chat where you talk.',
    },
    look: {
      ask: 'You chose “Yes, look first, then pay”. When does your buyer pay?',
      options: {
        order: 'When they order.',
        counter: 'At the counter, after they looked at it.',
        home: 'At home, a few days after they took it with them.',
      },
      why: 'They look at the counter and pay you there. The parcel leaves the shop only after you say that the money is there.',
    },
    change: {
      ask: 'You change the number where buyers pay you. When do buyers see the new one?',
      options: {
        once: 'At once.',
        never: 'Never: the number you typed first stays for as long as you sell.',
        day: 'One day later.',
      },
      why: 'The day is there to protect you. If somebody else changed it, you have time to see it and put it right.',
    },
    id: {
      ask: 'What happens with the photo of your ID?',
      options: {
        deleted: 'Our staff look at it once, and then it is deleted.',
        shown: 'Your buyers see it on the page of every link that you make.',
        kept: 'We keep it for as long as you sell.',
      },
      why: 'We look once, decide, and delete the photo. Buyers never see it.',
    },
    five: {
      ask: 'You are new, and you can have 5 open orders at the same time. When does that limit go?',
      options: {
        pay: 'When you pay for it.',
        three: 'By itself, after 3 orders went well.',
        always: 'Never: every seller has it, however long they sell with us.',
      },
      why: 'A new seller starts small. After 3 orders that went well, you may have as many open orders as you like.',
    },
  },
};
