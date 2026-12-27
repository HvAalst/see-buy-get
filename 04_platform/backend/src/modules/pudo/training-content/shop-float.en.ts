import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE SHOP APP, MODULE 2: THE SHOP'S MONEY WITH SEEBUYGET. What it says is what the app does (the help articles
 * "Top up your wallet, and see your earnings", "Set your price per parcel" and "Your records" are its sources, and the server's
 * wallet behind them); a change of the balance, the top-up or a shop's pay changes this in the same commit, and raises the
 * version. Names of buttons and notes are the app's own words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Your shop’s money with SeeBuyGet',
  summary: 'Your balance is your shop’s deposit with SeeBuyGet. Learn how to top it up, what each parcel takes from it and pays into it, what the cash in your till is, what happens below zero, and how to read every line in Records.',
  pages: {
    balance: {
      title: 'Your balance: your shop’s deposit',
      body: 'The money you pay in is your shop’s deposit with SeeBuyGet, kept in your country’s money. A parcel taken in for cash is paid from it, and your pay for each step you do is paid into it. SeeBuyGet charges nothing for keeping it: it earns when a parcel moves. A deposit you may have paid for equipment when your shop joined is not part of this balance, and parcels never draw on it.',
      steps: [
        'Open “My shop”. “Money in your wallet” is your balance now.',
        'Under it, “You charge … per parcel” shows your own price per parcel.',
        'Only the shop’s own sign-in sees the balance. The people at the counter do not see it.',
      ],
      remember: 'Parcels draw on your balance, and your work fills it.',
    },
    topup: {
      title: 'Topping up: ask, pay, then wait for the word',
      body: 'Topping up is asking to pay. Your balance does not move when you tap the button: it moves once the payment is confirmed, by the amount confirmed. You never choose how the money travels: the app uses the way of paying that serves your country. Topping up needs a signal. A new shop pays in first: once it is approved, “My shop” says “Your shop is approved”, and its first parcel can be taken in after its first top-up.',
      steps: [
        'On “My shop”, tap “Top up”.',
        'Type the amount at “Amount, in KES”. Where a top-up costs a fee, the sheet shows the “Top-up fee” and what your float rises by, before you pay.',
        'Type the phone that pays at “Phone to send the payment request to”, tap “Send a request for …”, and approve the request on that phone.',
        'No request on the phone? Pay with the reference under “Quote this reference”, exactly as it is shown.',
        'Tap “Check again”. Until the payment is confirmed, “My shop” shows the payment you are waiting for.',
      ],
      remember: 'Money counts once it is confirmed, never when it is asked for.',
    },
    takein: {
      title: 'What a parcel takes, and what it gives',
      body: 'When you take in a parcel paid in cash, its whole price leaves your balance the moment you tap the button. The cash the sender gave you stays in your till: it takes the place of what left your balance. Then your pay for taking it in comes into your balance. A parcel paid online, one paid at your counter by phone or QR code, or one prepaid by a store, takes nothing from your balance, and you are still paid for taking it in.',
      steps: [
        '“How is it paid?”: offer “By phone” or “With a QR code” first, and wait until the screen says it is paid. “In cash” is the second choice, and goes like this:',
        '“Collect in cash” shows 350 KES: take the 350 KES first, then tap “Collect … and take it in”.',
        'Your balance goes down by 350 KES, and your take-in pay comes into it.',
        'Took one in by mistake? Use “Undo a drop-off” within five minutes: the 350 KES comes back to your balance, and the take-in pay goes back. Then give the sender back their cash.',
      ],
      remember: 'The cash in your till and the money that left your balance are the same money.',
    },
    cash: {
      title: 'Cash at the counter, both ways',
      body: 'Take exactly the amount the screen shows. Your balance pays that amount whatever you took: take less, and the difference comes out of your own pocket. At hand-out, money can be due too. Goods coming back to their sender, and a parcel from abroad, are paid for as they are collected: by phone or QR code first, in cash second. In cash, that amount leaves your balance as you hand them over. The extra days a parcel waited past its free time are paid to your shop in cash, and nothing leaves your balance for them. Where the screen asks “How is it paid?”, they can pay by phone or QR code too, and it comes onto your balance.',
      steps: [
        '“Collect … in cash: its way back”: take the money first. It leaves your balance as you hand the goods over.',
        '“Collect … for the extra days”: take the money first. It is your shop’s.',
        'Then hand the parcel over as usual, with the code the customer shows you.',
        'At the end of the day: “Cash-up” on “My shop” says what left your balance for the cash parcels. “Top up …” puts just that back.',
      ],
      remember: 'Cash first, and always the amount on the screen.',
    },
    pay: {
      title: 'What you are paid, and when',
      body: 'Your shop is paid for each step it does, into your balance, as the step is done. Your price per parcel is the least you are paid for a parcel you take in, and for a parcel you put on your shelf for collection: more where your company’s figure for the step is higher. A parcel already sold keeps the fee it was sold at.',
      steps: [
        'Taking a parcel in: your take-in pay.',
        'Putting a parcel on your shelf for collection: your shelving pay, paid then, whether or not anybody comes for it.',
        'Handing a parcel out to the person it is for: your company’s release pay, less any part of it your own price already paid at shelving.',
        'Handing parcels to the bus driver: a pay for the hand-over, once for the batch, where your company pays one.',
        'To change your price: tap “Change my price” on “My shop”, type the new price, then tap “Save the new price”. Your price is public: nearby shops see it.',
        'Where your country lets shops take money out: tap “Take money out” under the balance. What stands above zero goes to your own payout number, once a day, after SeeBuyGet staff approve it. Your credit is never taken out.',
      ],
      remember: 'Each step pays when it is done, and taking in and shelving pay at least your own price.',
    },
    credit: {
      title: 'Below zero, and a locked counter',
      body: 'An empty balance does not turn a paying customer away at once. Your shop can go on taking in cash parcels on credit, up to a limit SeeBuyGet sets. The balance then reads below zero: that is what your shop owes. The next top-up pays that back first, and only what is left is added to your balance. “My shop” shows the limit under your balance, with what is left of it now: “Credit left: … of …”.',
      steps: [
        'At the end of the credit, “My shop” says “Account locked” and “Top up your wallet to start accepting parcels again.”',
        '“Take in a parcel” then says “Top up your wallet first”, and no parcel can be taken in for cash. Where paying by phone or QR code works, a parcel paid that way still goes in.',
        'Handing out goes on: the parcels on your shelf still go to their people. Money due at hand-out still needs room in your balance and its credit.',
        'Top up. Once the payment is confirmed and the balance is high enough, the counter opens again by itself.',
      ],
      remember: 'Credit is a loan for a busy day: the next top-up pays it back first.',
    },
    records: {
      title: 'Every movement, line by line, in Records',
      body: 'Every movement of your balance is its own line under “Records”, in “Earnings”, with its parcel number or payment reference and its date. Money in has a plus, money out a minus. Only the shop’s own sign-in sees Records.',
      steps: [
        'Tap “Records”, then “Earnings”. At the top: “Wallet balance”.',
        '“Top-up”: money you paid in. “Top-up fee”: what moving it cost, on a line of its own.',
        '“Shipping fee”: money a parcel took from your balance, at take-in or at hand-out. “Handling pay”: your pay for a step.',
        '“Paid by phone or QR code”: what a customer paid at your counter to SeeBuyGet itself, with a plus. The parcel’s “Shipping fee” takes the same amount off beside it.',
        '“Refund”: a price given back to your balance, for example after “Undo a drop-off”.',
        '“Filters” chooses the type, money in or out, and the dates. The list can be saved as a CSV file.',
        '“Taken out”: money you took out to your payout number, with a minus. One that came back has a line of its own, with a plus.',
      ],
      remember: 'Check the lines, not only the total.',
    },
    nofloat: {
      title: 'Where SeeBuyGet holds no money',
      body: 'In some countries SeeBuyGet holds no money for shops yet. There your shop has no balance at all, which is not the same as an empty one: there is nothing to top up and nothing to lock. Before you take goods in, the screen says who answers for them. Where a partner company contracts and pays for the network, that company pays your shop itself.',
      steps: [
        '“My shop” says “No float here”: there is nothing to top up.',
        'Where a partner company pays: “Records”, then “Earnings”, shows the card “What the partner owes you”, with each step you did and what is paid.',
        'The partner pays once a day, to the “Payout number” or “Payout bank account” you set in “Settings”. With none set, your pay waits for one.',
      ],
      remember: 'No float is not an empty float: there is nothing to top up.',
    },
  },
  scenes: {
    pending: {
      situation: 'Ten minutes ago you paid in 2,000 KES with the reference. “My shop” says “Your payment of 2,000 KES has arrived”, and that it is being checked. Your balance has not moved yet, the counter is locked, and a customer is waiting with a cash parcel.',
      options: {
        again: {
          say: 'Pay the 2,000 KES again with the same reference, so that it goes faster.',
          then: 'A second payment is checked like the first, not faster. Your shop has now paid 4,000 KES, and the first payment was never stuck.',
        },
        wait: {
          say: 'Tell the customer it takes a few minutes, and tap “Check again”.',
          then: 'The check ends, the 2,000 KES goes into your balance, and the counter opens by itself. The customer is served a few minutes later.',
        },
        staff: {
          say: 'Ring SeeBuyGet and ask them to add the 2,000 KES now.',
          then: 'Nobody adds money because somebody says it was paid. The payment is already being checked, and there is nothing more to do.',
        },
      },
      rule: 'A payment counts once it is confirmed. Paying again only pays twice.',
    },
    undo: {
      situation: 'Three minutes ago you took in a parcel for 350 KES in cash. The sender comes back: they gave the wrong town, and want their parcel and their money back.',
      options: {
        undo: {
          say: 'Open “Undo a drop-off”, photograph the torn label, tap “Undo and refund me”, and give the 350 KES back.',
          then: 'The 350 KES comes back to your balance, and the take-in pay goes back. The sender has their parcel and their cash, and can book again with the right town.',
        },
        keep: {
          say: 'Give the sender 350 KES from your till, and let the parcel go as it is.',
          then: 'Your balance paid 350 KES for a parcel going to the wrong town, and your till is 350 KES short. Your shop has paid for somebody else’s mistake.',
        },
        later: {
          say: 'Ask them to come back tomorrow, when it is quieter.',
          then: 'After five minutes a drop-off can no longer be undone at the counter. Then only the control tower can help.',
        },
      },
      rule: 'A mistake at take-in is undone within five minutes: the price comes back, and the take-in pay goes back.',
    },
    credit: {
      situation: 'After a busy market day your balance reads below zero. A neighbour says: “That is free money. Keep taking parcels in until it locks.”',
      options: {
        wait: {
          say: 'Keep taking parcels in, and top up only when the counter locks.',
          then: 'The counter locks in the middle of a busy hour, with a customer in front of you. And the top-up you need then is bigger, because it pays back everything owed first.',
        },
        cash: {
          say: 'Spend the day’s parcel cash on stock for the shop.',
          then: 'That cash is the money that left your balance. Once it is spent, nothing is left to pay back what your shop owes.',
        },
        topup: {
          say: 'Top up as soon as you can, from the cash the parcels brought in.',
          then: 'The top-up pays back what your shop owes first, and the rest is your balance again. The counter stays open.',
        },
      },
      rule: 'Below zero is a loan, not money: the next top-up pays it back first.',
    },
    caller: {
      situation: 'Somebody rings and says they are from SeeBuyGet. Your account will be locked today, they say, unless you send 5,000 KES to their phone number at once.',
      options: {
        send: {
          say: 'Send the 5,000 KES, so that the counter stays open.',
          then: 'The money goes to a stranger’s phone. It never reaches your balance: money for your balance goes only through “Top up”.',
        },
        app: {
          say: 'Hang up. Look at “My shop”, and top up only through “Top up”.',
          then: '“My shop” shows your balance and anything wrong with it. Money paid through “Top up” reaches your balance, and nothing else does.',
        },
        password: {
          say: 'Give them your password, so that they can check your balance for you.',
          then: 'SeeBuyGet staff never ask for your password. With it, the caller can open your shop’s app as you.',
        },
      },
      rule: 'Money for your balance goes only through “Top up”. SeeBuyGet staff never ask for your password.',
    },
    holding: {
      situation: 'A customer comes for a parcel that waited four days past its free time. The screen says “Collect 40 KES for the extra days”. The customer says they will pay SeeBuyGet online later.',
      options: {
        free: {
          say: 'Hand the parcel over and let it go: it is only 40 KES.',
          then: 'Your shop kept the parcel four extra days and is paid nothing for them.',
        },
        later: {
          say: 'Hand it over, and trust them to pay later.',
          then: 'The hand-over records the extra days as paid. Nothing asks for them again, so the 40 KES is lost to your shop.',
        },
        cash: {
          say: 'Take the 40 KES in cash first, then hand the parcel over.',
          then: 'The money is your shop’s, for the days it kept the parcel. Nothing leaves your balance for it.',
        },
      },
      rule: 'Money due at hand-out is paid before the parcel is handed over.',
    },
    less: {
      situation: 'A booking shows “Collect in cash” and 350 KES. The sender has only 300 KES, and promises to bring the rest tomorrow.',
      options: {
        full: {
          say: 'Ask for the 350 KES. Without it, the parcel stays with the sender until they have it.',
          then: 'The sender comes back with the full amount, the same day or another. Your balance and your till stay equal.',
        },
        short: {
          say: 'Take the 300 KES and take the parcel in.',
          then: 'Your balance pays 350 KES whatever you took. The 50 KES comes out of your own pocket, and may never come back.',
        },
        price: {
          say: 'Lower your price per parcel with “Change my price”, so that the parcel costs 300 KES.',
          then: 'Your price is your fee on parcels sold after the change. This booking keeps the price it was made at, and every parcel after it is sold for less.',
        },
      },
      rule: 'Your balance pays the amount on the screen, so that is the amount you take.',
    },
  },
  questions: {
    what: {
      ask: 'What is your shop’s balance in the Shop app?',
      options: {
        deposit: 'Your shop’s deposit with SeeBuyGet: parcels draw on it, and your pay goes into it.',
        fee: 'A monthly fee your shop pays SeeBuyGet.',
        sales: 'What your shop took today from everything it sells.',
      },
      why: 'The money you pay in is held for your shop. A cash parcel is paid from it, and your pay for each step comes into it.',
    },
    confirmed: {
      ask: 'You asked for a top-up of 2,000 KES. When does your balance rise?',
      options: {
        asked: 'The moment you tap the button that names the amount, before anything has been paid.',
        confirmed: 'Once the payment is confirmed.',
        staff: 'When SeeBuyGet staff read your message.',
      },
      why: 'Topping up is asking to pay. The balance rises by the amount confirmed, once it is confirmed.',
    },
    cashleaves: {
      ask: 'A booking shows “Collect in cash” and 350 KES. You take the cash and tap the button. What happens to your balance?',
      options: {
        nothing: 'Nothing: the cash in your till is the payment, so your balance stays exactly as it was.',
        full: '350 KES leaves it, and your take-in pay comes into it.',
        fee: 'Only your price per parcel leaves it.',
      },
      why: 'Your balance pays the whole price the moment the parcel is taken in. The cash in your till takes its place.',
    },
    till: {
      ask: 'After a cash take-in, whose is the 350 KES in your till?',
      options: {
        sbg: 'SeeBuyGet’s: keep it apart until somebody from SeeBuyGet comes to collect it.',
        sender: 'The sender’s, until their parcel has arrived.',
        shop: 'Your shop’s: the same amount already left your balance.',
      },
      why: 'Your balance paid the price as you took the parcel in. The cash takes the place of that money.',
    },
    password: {
      ask: 'Somebody rings, says they are from SeeBuyGet, and asks for your shop’s password to check your balance. What do you do?',
      options: {
        give: 'Give it, so that they can look at the balance for you while you serve your customers.',
        never: 'Do not give it.',
        change: 'Give it, and change it afterwards.',
      },
      why: 'SeeBuyGet staff never ask for your password. With it, anybody can open your shop’s app as you.',
    },
    least: {
      ask: 'Your price per parcel is 35 KES. What is the least you are paid for taking a parcel in?',
      options: {
        own: '35 KES, or more where your company’s figure is higher.',
        company: 'Your company’s figure for the step, even where it is less than your own price.',
        delivered: 'Nothing until the parcel is delivered.',
      },
      why: 'Your own price is the least you are paid for a parcel you take in or put on your shelf.',
    },
    shelf: {
      ask: 'A parcel goes on your shelf for collection, and nobody ever comes for it. When was your shelving pay paid?',
      options: {
        collected: 'Never: shelving pay is paid only when somebody collects the parcel from you.',
        month: 'At the end of the month, with the rest of your pay.',
        shelved: 'When it went on the shelf.',
      },
      why: 'The work is done when the parcel is on the shelf, so the shelving pay is paid then.',
    },
    below: {
      ask: 'Your balance reads below zero. What does that mean?',
      options: {
        owe: 'Your shop took parcels in on credit, and owes that amount.',
        error: 'The app made a mistake: ask SeeBuyGet to set your balance back to zero.',
        owed: 'SeeBuyGet owes your shop that amount.',
      },
      why: 'Below zero is credit your shop has used. The next top-up pays it back first.',
    },
    repay: {
      ask: 'Your balance reads 500 KES below zero. You top up 2,000 KES with no top-up fee, and it is confirmed. What does your balance read then?',
      options: {
        whole: '2,000 KES: what your shop owes is paid back later, a little from each parcel’s pay.',
        rest: '1,500 KES.',
        more: '2,500 KES.',
      },
      why: 'A top-up pays back what your shop owes first. Only what is left is added.',
    },
    locked: {
      ask: '“My shop” says “Account locked”. What opens the counter again?',
      options: {
        call: 'A call to SeeBuyGet staff, asking them to unlock it for one more day.',
        wait: 'A night: it opens again by itself the next morning.',
        topup: 'A top-up, once it is confirmed.',
      },
      why: 'The counter locked because the credit was used up. A confirmed top-up brings the balance up again, and the counter opens by itself.',
    },
    extra: {
      ask: 'At hand-out the screen says “Collect … for the extra days”. Whose is that cash?',
      options: {
        shop: 'Your shop’s: nothing leaves your balance for it.',
        sbg: 'SeeBuyGet’s: it leaves your balance as you hand the parcel over, as the money for a way back does.',
        sender: 'The sender’s: give it to them the next time they come in.',
      },
      why: 'The extra days pay your shop for keeping the parcel. Nothing is taken from your balance for them.',
    },
    wayback: {
      ask: 'The screen says “Collect … in cash: its way back”. What happens to your balance as you hand the goods over?',
      options: {
        nothing: 'Nothing: the cash is your shop’s to keep.',
        leaves: 'That amount leaves it; the cash in your hand takes its place.',
        adds: 'It goes up by that amount.',
      },
      why: 'The way back is paid as a take-in is: from your balance, with the cash taking its place in your till.',
    },
    undo: {
      ask: 'You took in a cash parcel by mistake two minutes ago, and undo it with “Undo a drop-off”. What happens to your balance?',
      options: {
        keep: 'The price comes back, and you keep the take-in pay for the work you did.',
        back: 'The price comes back, and the take-in pay goes back.',
        none: 'Nothing: only the parcel is cancelled.',
      },
      why: 'An undone parcel earned nothing: its price is given back, and so is its take-in pay.',
    },
    nofloat: {
      ask: '“My shop” says “No float here”. What does it mean?',
      options: {
        empty: 'Your balance is empty: top up before your next parcel, as any shop does.',
        closed: 'Your shop is closed for now.',
        none: 'SeeBuyGet holds no money for shops in your country yet, so there is nothing to top up.',
      },
      why: 'No float is not an empty float. Where SeeBuyGet holds no money for shops, there is nothing to top up.',
    },
  },
};
