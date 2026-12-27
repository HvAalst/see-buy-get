import type { TrainingModule } from '../training.types';
import { am as shopFloatAm } from './shop-float.am';
import { bg as shopFloatBg } from './shop-float.bg';
import { fr as shopFloatFr } from './shop-float.fr';
import { ar as shopFloatAr } from './shop-float.ar';
import { en as shopFloatEn } from './shop-float.en';
import { nl as shopFloatNl } from './shop-float.nl';
import { sw as shopFloatSw } from './shop-float.sw';

/**
 * 2026-12-14 — THE SHOP APP, MODULE 2: THE SHOP'S MONEY WITH SEEBUYGET. Its balance (the shop's deposit account,
 * AgentService.balance), topping it up (a payment rail confirms, never the shop's word: WalletGateService.topUp), what a
 * parcel takes from it and gives to it (chargeShipping, payLabour), the cash at the counter both ways, credit and a locked
 * counter (TRADE_CREDIT_PARCELS, refreshLock), Records › Earnings, and a country where SeeBuyGet holds no money (balance
 * null). No practice round: it is read, then tried in its scenes. A change of any of these changes this in the same commit,
 * and raises the version.
 */
export const SHOP_FLOAT: TrainingModule = {
  def: {
    id: 'shop.float',
    audience: 'shop',
    // 2026-12-14 — version 2: "My shop" shows the credit line under the balance, and the credit page says where it is seen.
    // 2026-12-15 (E2) — version 3: where a country lets shops take money out, "What you are paid" says how, and Records names the
    // "Taken out" line.
    // 2026-12-27 — version 4: by phone or QR code first, cash second (CounterPayCard), such a parcel in at a locked counter, its
    // line in Records, and “Cash-up” that tops up what left the balance.
    version: 4,
    asksAgainFrom: 1,
    minutes: 8,
    pages: [
      { id: 'balance', icon: 'wallet', help: 'wallet-and-earnings', picture: 'float.balance' },
      { id: 'topup', icon: 'phone', help: 'wallet-and-earnings', picture: 'float.topUp' },
      { id: 'takein', icon: 'box', help: 'take-in-a-booked-parcel', picture: 'float.ledger' },
      { id: 'cash', icon: 'person', help: 'hand-out-a-parcel', picture: 'float.handOut' },
      { id: 'pay', icon: 'plus', help: 'your-price' },
      { id: 'credit', icon: 'lock', help: 'wallet-and-earnings', picture: 'float.locked' },
      { id: 'records', icon: 'grid', help: 'shop-records' },
      { id: 'nofloat', icon: 'globe', help: 'what-the-partner-owes-you' },
    ],
    scenes: [
      { id: 'pending', options: ['again', 'wait', 'staff'], best: 'wait', help: 'wallet-and-earnings' },
      { id: 'undo', options: ['undo', 'keep', 'later'], best: 'undo', help: 'undo-a-drop-off' },
      { id: 'credit', options: ['wait', 'cash', 'topup'], best: 'topup', help: 'wallet-and-earnings' },
      { id: 'caller', options: ['send', 'app', 'password'], best: 'app', help: 'wallet-and-earnings' },
      { id: 'holding', options: ['free', 'later', 'cash'], best: 'cash', help: 'hand-out-a-parcel' },
      { id: 'less', options: ['full', 'short', 'price'], best: 'full', help: 'take-in-a-booked-parcel' },
    ],
    pool: [
      { id: 'what', options: ['deposit', 'fee', 'sales'], right: 'deposit' },
      { id: 'confirmed', options: ['asked', 'confirmed', 'staff'], right: 'confirmed' },
      { id: 'cashleaves', options: ['nothing', 'full', 'fee'], right: 'full' },
      { id: 'till', options: ['sbg', 'sender', 'shop'], right: 'shop' },
      { id: 'password', options: ['give', 'never', 'change'], right: 'never' },
      { id: 'least', options: ['own', 'company', 'delivered'], right: 'own' },
      { id: 'shelf', options: ['collected', 'month', 'shelved'], right: 'shelved' },
      { id: 'below', options: ['owe', 'error', 'owed'], right: 'owe' },
      { id: 'repay', options: ['whole', 'rest', 'more'], right: 'rest' },
      { id: 'locked', options: ['call', 'wait', 'topup'], right: 'topup' },
      { id: 'extra', options: ['shop', 'sbg', 'sender'], right: 'shop' },
      { id: 'wayback', options: ['nothing', 'leaves', 'adds'], right: 'leaves' },
      { id: 'undo', options: ['keep', 'back', 'none'], right: 'back' },
      { id: 'nofloat', options: ['empty', 'closed', 'none'], right: 'none' },
    ],
    draw: 8,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en: shopFloatEn, nl: shopFloatNl, sw: shopFloatSw, am: shopFloatAm, bg: shopFloatBg, fr: shopFloatFr, ar: shopFloatAr },
};
