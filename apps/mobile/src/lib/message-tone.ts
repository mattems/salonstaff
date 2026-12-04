import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

// A soft pop: the same file as the website's (apps/web/src/assets/message.wav).
const TONE = require('@/assets/sounds/message.wav');

let player: AudioPlayer | undefined;

/** Loads the tone, so the first message plays it without a delay. */
export function loadMessageTone() {
  if (player) return player;
  // Quiet when the phone is on silent, and alongside the person's music rather than pausing it.
  void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  player = createAudioPlayer(TONE);
  return player;
}

/**
 * The pop for a message from the other side while the conversation is on screen (its push is
 * skipped then, D-18), and with the in-app notice for one elsewhere in the app (D-15). Never
 * throws: a tone that can't play is just skipped.
 */
export function playMessageTone() {
  const tone = loadMessageTone();
  tone
    .seekTo(0)
    .then(() => tone.play())
    .catch(() => {});
}
