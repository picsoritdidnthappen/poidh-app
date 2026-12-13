// Local, gesture-triggered holiday audio. No third-party audio requests.
export function playChristmasSound(kind: 'bells' | 'santa') {
  try {
    if (localStorage.getItem('poidh-christmas-muted') === 'true') return;
    const audio = new Audio('/christmas/' + kind + '.wav');
    audio.volume = 0.3;
    void audio.play().catch(() => undefined);
  } catch {
    // Audio is decorative; never block the underlying action.
  }
}

let music: HTMLAudioElement | undefined;
export function setChristmasMusic(enabled: boolean) {
  try {
    if (!enabled) {
      music?.pause();
      return;
    }
    if (!music) {
      music = new Audio('/christmas/jingle-bells.wav');
      music.loop = true;
      music.volume = 0.22;
    }
    void music.play().catch(() => undefined);
  } catch {
    /* decorative audio */
  }
}
