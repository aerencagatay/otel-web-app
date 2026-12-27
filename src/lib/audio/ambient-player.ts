/**
 * Ortam sesi oynatıcısı. Tek doğruluk kaynağı ses öğesinin kendisidir (`paused`): düğmenin ayrı tuttuğu bir durum,
 * dosya inerken basılan ikinci tıkta ya da medya tuşuyla durdurmada gerçekten koparıyordu.
 * Ses öğesi ilk açılışta oluşturulur; kullanıcı istemeden dosya indirilmez.
 */
export interface AmbientPlayer {
  toggle(): void;
  /** Sayfadan çıkarken: sesi durdurur. Çağrılmazsa DOM'da olmayan öğe çalmaya devam eder ve kapatılamaz. */
  dispose(): void;
}

export function createAmbientPlayer(
  createAudio: () => HTMLAudioElement,
  onChange: (playing: boolean) => void
): AmbientPlayer {
  let audio: HTMLAudioElement | null = null;
  const onPlay = () => onChange(true);
  const onPause = () => onChange(false);

  function open(): HTMLAudioElement {
    const a = createAudio();
    a.loop = true;
    a.volume = 0.35;
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    return a;
  }

  function drop() {
    if (!audio) return;
    audio.removeEventListener("play", onPlay);
    audio.removeEventListener("pause", onPause);
    audio.pause();
    audio = null;
  }

  return {
    toggle() {
      const a = (audio ??= open());
      if (!a.paused) {
        a.pause();
        return;
      }
      a.play().catch((err: unknown) => {
        // AbortError: yüklenirken kapatıldı; arkadan gelen yeni bir "aç" varsa ona dokunma.
        if (err instanceof Error && err.name === "AbortError") return;
        if (audio !== a) return;
        // Yüklenemeyen öğe hatayı saklar ve her play()'i reddeder: sonraki tık yeni öğeyle denesin.
        drop();
        onChange(false);
      });
    },
    dispose: drop,
  };
}
