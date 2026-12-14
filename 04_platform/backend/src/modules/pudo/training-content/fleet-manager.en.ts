import type { TrainingWords } from '../training.types';

/**
 * 2026-12-14 — THE FLEET APP, MODULE 1: RUNNING THE FLEET OFFICE. What it says is what the app does (the help articles
 * "Renew insurance, inspection or a licence", "When SeeBuyGet staff stop a fleet", "Take a driver on or off your fleet",
 * "The shift limit and rest between shifts", "Register a vehicle, price it and print its sticker" and "A vehicle standing
 * still, or a phone gone silent" are its source); a change of the office's work changes this in the same commit, and
 * raises the version. Names of buttons and notes are the app's own words, in the app's quotation marks.
 */
export const en: TrainingWords = {
  title: 'Running the fleet office: drivers, vehicles and papers',
  summary: 'Your drivers and vehicles work on the dates and the stickers you record. Record a paper only from what you read, keep work moving when staff stop new work, put somebody else on a run before a driver leaves, let a tired driver rest, and call before you guess.',
  pages: {
    papers: {
      title: 'Paper dates switch work off and on',
      body: 'Insurance, inspection and a driver’s licence each carry an expiry date. Once it passes, that vehicle or driver takes on nothing new, in any vehicle, and a shift under way on it is ended, with the driver told why. A paper with no date switches nothing off, and nothing watches it for you either.',
      steps: [
        'Under Vehicles, record a vehicle’s dates with “Papers” under it, as you read them on the paper.',
        'A renewed licence sent from the Driver app: under Drivers, tap “Read the card”, and type the expiry date you read on the photo yourself.',
        'A date that differs from theirs is pointed out before it is saved. Cannot accept it: “Not accepted”, with a reason in a sentence the driver is shown.',
        'The new date counts the moment it is recorded.',
      ],
      remember: 'The date is there to replace the driver’s own word: type only what you read yourself.',
    },
    drivers: {
      title: 'Drivers leaving, and the runs they were on',
      body: 'A driver carrying one of your loads, or on one of your runs, cannot be taken off until the load is delivered or handed back and somebody else is on the run. A driver may also leave by themselves, from their own app, once nothing of yours is in their hands. A run that has not left yet does not hold them.',
      steps: [
        'A driver tells you they will leave: under Runs, on their run, tap “Call it off”, say there is no driver, and put another driver on it. Every booking stays.',
        'Taking a driver off: under Drivers, tap “Take off fleet” beside their name, and choose why.',
        'Your bell tells you when a driver leaves, with any of your runs that now has no driver.',
      ],
      remember: 'Put somebody else on a driver’s runs before they go, not after.',
    },
    codes: {
      title: 'Badges, badge photos and vehicle stickers',
      body: 'Counters show a new badge photo only once SeeBuyGet has compared it with the driver’s ID. Five wrong codes tried with a badge give it a new code at once, and your bell says whose and where. A vehicle’s sticker that started a shift you did not expect may have been photographed.',
      steps: [
        'Send a badge photo with “Badge photo” under the driver, in Drivers. Until it is compared, counters show the photo from before.',
        'Your bell tells you of wrong codes, or of a shift started by a sticker you did not expect: call the driver first.',
        'Still not expected: under the vehicle, tap “QR”, then “Make a new sticker”, and stick the new one over the old. The old one stops working at once.',
        '“Sold or scrapped” is only for a vehicle you no longer have, and never while a shift runs on it.',
      ],
      remember: 'A code or a start you did not expect: call the driver before you change anything.',
    },
    shifts: {
      title: 'Shifts, the 13-hour limit and rest',
      body: 'You choose a driver’s vehicle under Shifts, and they are told; the driver starts the shift themselves, with their own PIN. After 13 hours on duty a driver takes nothing new, and Dispatch puts nothing on them. After a working day of four hours or more, the next shift waits for 9 hours of rest.',
      steps: [
        'A driver over the limit is marked on the Fleet screen and under Shifts, and your bell tells you.',
        'Ask them to deliver what is aboard, end the shift and rest.',
        'Put a new load on another driver on shift, from Dispatch.',
      ],
      remember: 'A new shift started too soon is refused, so give the work to somebody else and let the tired driver rest.',
    },
    dispatch: {
      title: 'Dispatch, and orders for your partners',
      body: 'From Dispatch you put a load on a driver on shift, seeing the market as that driver would: you can never put on them what they could not have claimed. A load posted for a price to be agreed cannot be put on a driver; the driver can send the shipper a price from their own board.',
      steps: [
        'Under Dispatch, or “Find a load” beside a driver: choose the driver, read the market for them, and tap “Put on …”.',
        'An order your own trucks cannot take: open it and tap “Offer it to your partners”. All your partners are asked at once, and the first to take it carries it.',
        'What no partner takes: “Put it on the open board”.',
      ],
      remember: 'You stay the carrier your shipper ordered from, whoever carries the goods.',
    },
    money: {
      title: 'Money: booked, paid out, and partners',
      body: 'Under Earnings, “Booked as owed to you” means the network has written down what it owes you. “Paid out” means a payment rail confirmed the money left. The price between you and a partner, or a carrier from the open board, is yours to agree and pay: SeeBuyGet does not handle it.',
      steps: [
        'On the Fleet screen, open the card “Earnings”.',
        'Read “Where the money is”: booked, on its way, and paid out.',
      ],
      remember: 'Booked and paid out are not the same thing: only paid out means the money has left.',
    },
    still: {
      title: 'A vehicle standing still, or a phone gone silent',
      body: 'The card “Standing still or silent” on the Fleet screen lists vehicles on a shift that stand still where they have no reason to, or whose phone has said nothing for longer than you set. A phone that is off or out of signal says nothing too, so silence is not proof that something is wrong.',
      steps: [
        'Call the driver.',
        'Say how it was: “All well”, “No answer” or “Something is wrong”, with what is wrong.',
        'To set after how many minutes you are told, tap “Change”.',
      ],
      remember: 'A case ends by itself when the phone is heard again, but only your call tells you early when something is wrong.',
    },
    stopped: {
      title: 'When SeeBuyGet staff stop your fleet',
      body: 'Staff can stop your fleet from taking new work: new runs, new orders and new loads. What is under way is finished: shifts go on, loads aboard are delivered, runs already sold leave with what was booked. You read the staff’s words on the bell and the home screen, but not who stopped it.',
      steps: [
        'Tell your drivers to keep their phones on, deliver what they carry, and collect any load or bag they had already claimed.',
        'To answer staff, write to SeeBuyGet from the help.',
        'Partners’ orders taken back while you were stopped do not come back by themselves: the fleet that offered them can offer them again.',
      ],
      remember: 'Keep delivering: only what is new waits until staff let your fleet work again.',
    },
  },
  scenes: {
    licence: {
      situation: 'A driver’s licence ran out yesterday. They say the renewed card is at home, and ask you to type a date a year ahead so that they can work today.',
      options: {
        type: {
          say: 'Type the date they tell you, so that they can drive today.',
          then: 'The date is the switch: once saved, they are back on the road on a card nobody has read. The date is there to replace the driver’s own word, not to repeat it.',
        },
        read: {
          say: 'Ask them to send a photo of the renewed card from the Driver app, and record the date you read on it.',
          then: 'It arrives under Drivers with “Read the card”. You type the date you read yourself, and they take on new work again the moment it is recorded.',
        },
        vehicle: {
          say: 'Put them on another vehicle for today.',
          then: 'The paper that lapsed is the driver’s licence, not the vehicle’s. In any vehicle they are offered nothing new, and every new load is refused.',
        },
      },
      rule: 'Record a paper’s date only from the paper you have read yourself.',
    },
    stopped: {
      situation: 'SeeBuyGet staff have stopped your fleet from taking new work. A driver rings: they carry two loads, and ask whether to bring them back to your depot.',
      options: {
        return: {
          say: 'Bring everything back to the depot until staff let the fleet work again.',
          then: 'Goods stand still at your depot while their senders and receivers wait. A stop refuses only new work: what is under way is still yours to finish.',
        },
        hide: {
          say: 'Tell every driver to switch off their phone until it is over.',
          then: 'Shifts go on while the fleet is stopped. With phones off, the loads aboard stand still and nobody can reach the drivers.',
        },
        deliver: {
          say: 'Deliver what they carry, and collect any load or bag they had already claimed.',
          then: 'What is under way is finished. Nothing new is taken on until staff let the fleet work again. To answer staff, write to SeeBuyGet from the help.',
        },
      },
      rule: 'A stop refuses only new work. What your fleet already carries or claimed is finished as usual.',
    },
    leave: {
      situation: 'A driver tells you they will leave your fleet on Friday. They are on one of your runs that leaves next Monday.',
      options: {
        replace: {
          say: 'Put another driver on the run now, under “Call off this run”, so that every booking stays.',
          then: 'The run leaves with its bookings and a driver. When the driver goes, nothing of yours is left waiting on them.',
        },
        hold: {
          say: 'Tell them they cannot leave while they are on your run.',
          then: 'A run that has not left yet does not hold them. They leave from their own app, nobody’s permission is needed, and they come off the run.',
        },
        wait: {
          say: 'Wait for the bell when they leave, and deal with the run then.',
          then: 'The bell tells you of the run that now has no driver, perhaps when it is about to leave, and the shippers who booked space wait.',
        },
      },
      rule: 'A driver may leave once nothing of yours is in their hands. Put somebody else on their runs before they go.',
    },
    dispatch: {
      situation: 'A driver has been on duty for more than 13 hours and has delivered everything aboard. A load comes in near them, and the shipper is in a hurry.',
      options: {
        put: {
          say: 'Put the load on them from Dispatch: they are the nearest.',
          then: 'Dispatch will not put a load on a driver over the limit. The load is still waiting, and so is the shipper.',
        },
        start: {
          say: 'Ask them to end their shift and start a new one straight away.',
          then: 'After a working day of four hours or more, the next shift waits for 9 hours of rest. The start is refused, and says how long they must wait.',
        },
        rest: {
          say: 'Ask them to end their shift and rest. Put the load on another driver on shift, from Dispatch.',
          then: 'The load goes to a driver who may take it. The tired driver can start again 9 hours after the shift ends.',
        },
      },
      rule: 'Past the shift limit a driver takes nothing new. End the shift and let them rest.',
    },
    sticker: {
      situation: 'Your bell says one of your drivers started a shift in a vehicle by its sticker, though the vehicle was not on their list. You did not expect it.',
      options: {
        nothing: {
          say: 'Do nothing: the sticker worked, so it must be fine.',
          then: 'The sticker may have been photographed. Whoever holds the photo can start a shift in that vehicle again.',
        },
        renew: {
          say: 'Call the driver. If it is still not expected, tap “Make a new sticker” under “QR” and stick the new one over the old.',
          then: 'The old sticker stops working at once, and the vehicle comes off the list of a driver who reached it by its sticker alone.',
        },
        scrap: {
          say: 'Tap “Sold or scrapped”, so that nobody can use the vehicle.',
          then: 'A vehicle cannot be taken off while a shift runs on it, and the vehicle was not sold. The old sticker still works.',
        },
      },
      rule: 'A start you did not expect: call first. Still not expected, make a new sticker.',
    },
    still: {
      situation: '“Standing still or silent” lists one of your vehicles on a shift. Its phone has said nothing for longer than you set.',
      options: {
        call: {
          say: 'Call the driver, then say how it was: “All well”, “No answer” or “Something is wrong”.',
          then: 'You know what happened, and the case says so. If something is wrong, you hear it early.',
        },
        assume: {
          say: 'Report the vehicle stolen straight away.',
          then: 'A phone with no signal or a flat battery also says nothing. Silence is a reason to call, not proof that something is wrong.',
        },
        ignore: {
          say: 'Wait: the case ends by itself.',
          then: 'It ends when the phone is heard again. If something is wrong, nobody has called the driver in the meantime.',
        },
      },
      rule: 'A vehicle standing still or silent is a reason to call the driver, not a reason to guess.',
    },
  },
  questions: {
    nodate: {
      ask: 'A vehicle’s insurance has no expiry date recorded. What does that mean?',
      options: {
        off: 'The vehicle is off the road until a date is recorded.',
        staff: 'SeeBuyGet staff keep watch over it for you, and tell you a month before it runs out.',
        nothing: 'Nothing switches off, and nothing watches it for you either.',
      },
      why: 'Only a recorded date is watched. With no date, the Papers card counts it among the papers with no date at all.',
    },
    lapse: {
      ask: 'A vehicle’s inspection lapses while a driver is on a shift in it. What happens?',
      options: {
        goes: 'The shift goes on until the driver ends it, and the vehicle is taken off the road after that.',
        ended: 'The shift is ended, and the driver is told why.',
        warn: 'The driver is warned and may finish the week.',
      },
      why: 'The network checks every fleet every six hours. Your contact address is emailed what is off the road and what runs out soon.',
    },
    card: {
      ask: 'A driver sent a photo of their renewed licence. The date you read on it is not the date they typed. What do you do?',
      options: {
        yours: 'Type the date you read yourself.',
        theirs: 'Save the date they typed: it is their card.',
        silent: 'Choose “Not accepted”, and give them no reason.',
      },
      why: 'A date that differs from theirs is pointed out before it is saved. “Not accepted” needs a reason, in a sentence the driver is shown.',
    },
    stopnew: {
      ask: 'SeeBuyGet staff stopped your fleet. What is refused?',
      options: {
        all: 'All work, the loads already aboard included.',
        new: 'New work: new runs, new orders and new loads.',
        nothing: 'Nothing is refused: the bell only says so, and the fleet works on as before.',
      },
      why: 'Loads aboard are delivered, runs already sold leave with what was booked, and orders already placed are still yours to deliver.',
    },
    who: {
      ask: 'Your fleet is stopped. Can you see which member of SeeBuyGet staff stopped it?',
      options: {
        bell: 'Yes: the bell names them.',
        yes: 'Yes, on the home screen beside the reason, with the day it was stopped.',
        no: 'No: you read their words, not their name.',
      },
      why: 'Who stopped it is kept where only SeeBuyGet staff read it. To answer, write to SeeBuyGet from the help.',
    },
    orders: {
      ask: 'Orders a partner offered you were taken back while your fleet was stopped. What happens to them when you may work again?',
      options: {
        gone: 'They do not come back by themselves.',
        back: 'They come back to you by themselves, in the order they were first offered.',
        kept: 'They waited for you all along.',
      },
      why: 'The fleet that offered them can offer them again.',
    },
    shift: {
      ask: 'Who starts a driver’s shift?',
      options: {
        office: 'The office, from Shifts, once a vehicle is chosen.',
        driver: 'The driver, with their own PIN.',
        either: 'Either of them: whoever is first.',
      },
      why: 'You choose their vehicle under Shifts and they are told. Nobody starts a shift for somebody else.',
    },
    takeoff: {
      ask: 'You want to take a driver off your fleet. They are carrying one of your loads. When can you?',
      options: {
        now: 'At once: the load moves with them.',
        after: 'Once the load is delivered or handed back.',
        office: 'At once: the load comes back to the office by itself, and you put it on another driver.',
      },
      why: 'A driver carrying one of your loads, or on one of your runs, is taken off only once the load is delivered or handed back and somebody else is on the run.',
    },
    badgephoto: {
      ask: 'You sent a new badge photo for a driver. When do counters show it?',
      options: {
        sent: 'As soon as you send it.',
        driver: 'Once the driver says yes to it in their own app.',
        checked: 'Once SeeBuyGet has compared it with the driver’s ID.',
      },
      why: 'Until then counters show the photo from before, or none. A photo nobody compared could be anyone’s face.',
    },
    wrongcodes: {
      ask: 'Your bell says five wrong codes were tried with one of your drivers’ badges. What do you do?',
      options: {
        call: 'If you did not expect it, call the driver.',
        new: 'Make a new badge for them under Drivers, and print it for them to carry.',
        stop: 'Take them off the fleet.',
      },
      why: 'The badge already has a new code: the bell says whose, and where the fifth was typed. The driver opens “Show my badge” again.',
    },
    partner: {
      ask: 'You offer an order to your partners. Who carries it?',
      options: {
        cheapest: 'The partner who asks the lowest price.',
        first: 'The first partner to take it.',
        you: 'The partner you choose among those who answered.',
      },
      why: 'All your partners are asked at once; the first to take an order carries it. You stay the carrier your shipper ordered from.',
    },
    price: {
      ask: 'Who handles the money between your fleet and a partner that carries one of your orders?',
      options: {
        sbg: 'SeeBuyGet, out of what the shipper paid.',
        shipper: 'The shipper pays the partner directly.',
        you: 'You and the partner, between you.',
      },
      why: 'The price between you and a partner, or a carrier from the board, is yours to agree and pay. SeeBuyGet does not handle it.',
    },
    assign: {
      ask: 'A load is posted for the sender to agree a price. Can you put it on a driver from Dispatch?',
      options: {
        yes: 'Yes, at the price the load shows on the market.',
        no: 'No: the driver can send the shipper a price from their own board.',
        office: 'Yes, at a price the office types in.',
      },
      why: 'The office can never put on a driver what the driver could not have claimed. A load to agree a price on is answered with a price.',
    },
    booked: {
      ask: 'Under Earnings, what is the difference between “booked” and “paid out”?',
      options: {
        same: 'There is none: they are two words for the money that reached you.',
        bank: 'Booked means it is in your bank already.',
        differ: 'Booked is written down as owed; paid out means the money left.',
      },
      why: 'Booked means the network has written down what it owes you. Paid out means a payment rail confirmed the money left.',
    },
  },
};
