import { useEffect, useState } from 'preact/hooks';
import { Icon } from './Icon';
import { t, useLocale } from '../i18n';

export interface ReadAloudProps {
  /**
   * A GETTER, not a string. The screen summary must reflect state at the moment of the tap
   * (capacity changes while the button sits there), which is why the legacy component took a
   * closure too — a captured string would speak yesterday's number.
   */
  text: () => string;
  /** Defaults to the translated "Read this screen aloud". Pass a getter/string only to override the label. */
  label?: string;
  /**
   * 2026-12-21 — the speaker alone, its words its name (the owner: "Read aloud only for three words is marginal"): beside
   * a few words already on show, a round icon button instead of the wide pill.
   */
  compact?: boolean;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
}

export function speak(text: string): void {
  if (!isSpeechSupported() || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel(); // never queue — the newest utterance is the only relevant one
  const u = new SpeechSynthesisUtterance(text);
  u.lang = document.documentElement.lang || 'en';
  u.rate = 0.95; // slightly slower aids comprehension
  synth.speak(u);
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/**
 * Tap to hear the screen. Second tap stops. Where the Web Speech API is missing the control
 * is not rendered at all — a dead speaker button teaches a non-reader that the app lies.
 */
export function ReadAloud({ text, label, compact }: ReadAloudProps) {
  useLocale(); // re-render (and re-translate the label) when the language changes
  const { supported, speaking, toggle } = useReadAloud(text);

  if (!supported) return null;
  const said = speaking ? t('common.stop') : (label ?? t('common.readAloud'));

  if (compact)
    return (
      <button type="button" class={`readaloud readaloud--icon${speaking ? ' readaloud--on' : ''}`} onClick={toggle} aria-pressed={speaking} aria-label={said} title={said}>
        <Icon name={speaking ? 'speakerOff' : 'speaker'} size={22} class="readaloud__ic" />
      </button>
    );

  return (
    <button
      type="button"
      class={`readaloud${speaking ? ' readaloud--on' : ''}`}
      onClick={toggle}
      aria-pressed={speaking}
    >
      <Icon name={speaking ? 'speakerOff' : 'speaker'} size={22} class="readaloud__ic" />
      <span>{said}</span>
    </button>
  );
}

/**
 * What a read-aloud control does, apart from how it is drawn — so the pill on a screen and the item in the signed-out bar
 * (SignedOutBar.tsx, 2026-11-02) speak, stop and reset themselves the same way. `supported` is false where the phone
 * cannot speak: a control drawn from this is then not drawn at all.
 */
export function useReadAloud(text: () => string): { supported: boolean; speaking: boolean; toggle: () => void } {
  const [supported] = useState(isSpeechSupported);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => stopSpeaking(), []);

  const toggle = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const value = text();
    speak(value);
    setSpeaking(true);
    // The utterance object is transient; poll the synth so the control resets itself when
    // the sentence finishes (onend does not fire reliably on Android WebView).
    const t = window.setInterval(() => {
      if (!window.speechSynthesis.speaking) {
        window.clearInterval(t);
        setSpeaking(false);
      }
    }, 400);
  };

  return { supported, speaking, toggle };
}
