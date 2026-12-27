import { describe, it, expect, vi } from "vitest";
import { createAmbientPlayer } from "./ambient-player";

/** HTMLAudioElement'in burada kullanılan davranışı: play() `paused`'u hemen değiştirir, söz sonra çözülür. */
class FakeAudio extends EventTarget {
  paused = true;
  loop = false;
  volume = 1;
  src = "x";
  private pending: { resolve: () => void; reject: (e: Error) => void }[] = [];
  play() {
    if (this.paused) {
      this.paused = false;
      this.dispatchEvent(new Event("play"));
    }
    return new Promise<void>((resolve, reject) => this.pending.push({ resolve, reject }));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
    const err = new Error("aborted");
    err.name = "AbortError";
    this.pending.splice(0).forEach((p) => p.reject(err));
  }
  fail(name: string) {
    const err = new Error(name);
    err.name = name;
    this.pending.splice(0).forEach((p) => p.reject(err));
  }
}

function setup() {
  const audios: FakeAudio[] = [];
  const onChange = vi.fn();
  const player = createAmbientPlayer(() => {
    const a = new FakeAudio();
    audios.push(a);
    return a as unknown as HTMLAudioElement;
  }, onChange);
  return { audios, onChange, player };
}

describe("createAmbientPlayer", () => {
  it("does not create (download) audio before the first toggle", () => {
    expect(setup().audios).toHaveLength(0);
  });

  it("shows on immediately and a second click stops it while still loading", () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    expect(onChange).toHaveBeenLastCalledWith(true);
    player.toggle();
    expect(audios[0].paused).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("on-off-on while loading ends on, with a single audio", async () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    player.toggle();
    player.toggle();
    await Promise.resolve();
    expect(audios).toHaveLength(1);
    expect(audios[0].paused).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("stops the sound when the page is left", () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    onChange.mockClear();
    player.dispose();
    expect(audios[0].paused).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("follows pauses made outside the button (media keys)", () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    audios[0].pause();
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("returns to off when playback fails", async () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    audios[0].fail("NotSupportedError");
    await new Promise((r) => setTimeout(r));
    expect(audios[0].paused).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("retries with a fresh audio after a failed load", async () => {
    const { audios, onChange, player } = setup();
    player.toggle();
    audios[0].fail("NotSupportedError");
    await new Promise((r) => setTimeout(r));
    player.toggle();
    expect(audios).toHaveLength(2);
    expect(audios[1].paused).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(true);
  });
});
