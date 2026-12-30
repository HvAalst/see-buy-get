import type { TrainingModule } from '../training.types';
import { am } from './store-selling.am';
import { ar } from './store-selling.ar';
import { bg } from './store-selling.bg';
import { en } from './store-selling.en';
import { fr } from './store-selling.fr';
import { nl } from './store-selling.nl';
import { sw } from './store-selling.sw';

/**
 * 2026-12-30 — THE STORE APP FOR SOMEBODY WHO SELLS IN A CHAT (the owner: "build the store app as recommended. Also put in the learning
 * curve."). One short lesson, from the link to the money and the goods that come back, with a practice round on the app's own screens
 * (apps/vendor/learn). What it says is what sale.service.ts and seller.service.ts do. Its id is never renamed: records are kept under it.
 */
export const STORE_SELLING: TrainingModule = {
  def: {
    id: 'store.selling',
    audience: 'store',
    version: 1,
    asksAgainFrom: 1,
    minutes: 6,
    practice: { app: 'vendor', lesson: 'first-sale' },
    pages: [
      { id: 'ready', icon: 'wallet', help: 'sell-in-a-chat', picture: 'store.needs' },
      { id: 'link', icon: 'plus', help: 'sell-in-a-chat', picture: 'store.link' },
      { id: 'handin', icon: 'box', help: 'sell-in-a-chat', picture: 'store.code' },
      { id: 'tell', icon: 'chat', help: 'sell-in-a-chat' },
      { id: 'money', icon: 'check', help: 'sell-in-a-chat', picture: 'store.money' },
      { id: 'back', icon: 'refresh', help: 'goods-back-from-a-buyer', picture: 'store.back' },
    ],
    scenes: [
      { id: 'picture', options: ['here', 'look', 'leave'], best: 'look', help: 'sell-in-a-chat' },
      { id: 'quiet', options: ['tell', 'wait', 'fetch'], best: 'tell', help: 'sell-in-a-chat' },
      { id: 'caller', options: ['pin', 'ask', 'end'], best: 'end', help: 'sell-in-a-chat' },
      { id: 'unwanted', options: ['force', 'choose', 'leave'], best: 'choose', help: 'goods-back-from-a-buyer' },
    ],
    pool: [
      { id: 'who', options: ['sbg', 'you', 'shop'], right: 'you' },
      { id: 'delivery', options: ['buyer', 'nobody', 'you'], right: 'you' },
      { id: 'proof', options: ['account', 'picture', 'word'], right: 'account' },
      { id: 'days', options: ['month', 'seven', 'open'], right: 'seven' },
      { id: 'told', options: ['you', 'text', 'call'], right: 'you' },
      { id: 'look', options: ['order', 'counter', 'home'], right: 'counter' },
      { id: 'change', options: ['once', 'never', 'day'], right: 'day' },
      { id: 'id', options: ['deleted', 'shown', 'kept'], right: 'deleted' },
      { id: 'five', options: ['pay', 'three', 'always'], right: 'three' },
    ],
    draw: 5,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en, nl, sw, am, bg, fr, ar },
};
