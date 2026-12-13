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
