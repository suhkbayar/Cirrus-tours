import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const track = { src: '/music/ner-ugui-salkhi.mp3', title: 'Нэр Үгүй Салхи — Цэцэгмаа' };
const volume = 0.45;
const preferenceKey = 'cirrus-music';
const positionKey = 'cirrus-music-position';
// Events that let a page start sound. On touch screens only the end of a tap counts (touchend,
// pointerup, click), and iOS Safari is strict about it; pointerdown/keydown cover mouse and keyboard.
// Scrolling never counts, so it cannot start the music.
const startEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

function readPreference() {
  try {
    return localStorage.getItem(preferenceKey) !== 'off';
  } catch {
    return true;
  }
}

function savePreference(on: boolean) {
  try {
    localStorage.setItem(preferenceKey, on ? 'on' : 'off');
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit only.
  }
}

/**
 * Site-wide background music. It lives outside the routes, so it keeps playing (and looping) while the
 * visitor moves between pages. Browsers only allow sound after the visitor interacts with the page, so
 * playback starts on the first click, tap or key press. The corner button lets visitors turn it off,
 * and that choice is remembered.
 */
export default function BackgroundMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fade = useRef(0);
  const [enabled, setEnabled] = useState(readPreference);
  const [playing, setPlaying] = useState(false);

  function fadeTo(target: number, onDone?: () => void) {
    const element = audio.current;
    if (!element) return;
    cancelAnimationFrame(fade.current);
    const from = element.volume;
    const started = performance.now();
    const step = (now: number) => {
      // A frame's timestamp can be slightly earlier than `started`, and volume must stay within 0–1.
      const progress = Math.min(Math.max((now - started) / 1200, 0), 1);
      element.volume = from + (target - from) * progress;
      if (progress < 1) fade.current = requestAnimationFrame(step);
      else onDone?.();
    };
    fade.current = requestAnimationFrame(step);
  }

  function start() {
    const element = audio.current;
    if (!element) return Promise.resolve();
    if (!element.paused) {
      fadeTo(volume); // e.g. turned back on while a fade-out was still running
      return Promise.resolve();
    }
    element.volume = 0;
    return element.play().then(() => fadeTo(volume));
  }

  // Start as soon as the browser allows it: right away if autoplay is permitted, otherwise on the
  // first interaction (except a press on the music button itself, which handles its own click).
  useEffect(() => {
    if (!enabled) return;
    const onInteract = (event: Event) => {
      if (toggle.current?.contains(event.target as Node)) return;
      start().then(stopListening, () => {});
    };
    const stopListening = () => startEvents.forEach((name) => window.removeEventListener(name, onInteract));
    start().then(stopListening, () => startEvents.forEach((name) => window.addEventListener(name, onInteract)));
    return stopListening;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `start` only reads refs, so it never goes stale.
  }, [enabled]);

  // Continue from the same point after a reload, and stay quiet while the tab is in the background.
  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    try {
      const saved = Number(sessionStorage.getItem(positionKey));
      if (saved > 0) element.currentTime = saved;
    } catch {
      // No saved position: start from the beginning.
    }
    const savePosition = () => {
      try {
        sessionStorage.setItem(positionKey, String(element.currentTime));
      } catch {
        // Ignore: the song will simply restart after a reload.
      }
    };
    let resumeWhenVisible = false;
    const onVisibility = () => {
      if (document.hidden) {
        resumeWhenVisible = !element.paused;
        element.pause();
      } else if (resumeWhenVisible) {
        resumeWhenVisible = false;
        element.play().catch(() => {});
      }
    };
    window.addEventListener('pagehide', savePosition);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', savePosition);
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(fade.current);
    };
  }, []);

  function onToggle() {
    const element = audio.current;
    if (!element) return;
    if (playing) {
      setEnabled(false);
      savePreference(false);
      fadeTo(0, () => element.pause());
    } else {
      setEnabled(true);
      savePreference(true);
      start().catch(() => {});
    }
  }

  return (
    <>
      <audio
        ref={audio}
        src={track.src}
        loop
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        ref={toggle}
        type="button"
        className="music-toggle"
        data-playing={playing}
        aria-pressed={playing}
        aria-label={playing ? 'Turn music off' : 'Turn music on'}
        title={track.title}
        onClick={onToggle}
      >
        {playing ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
        <span className="music-bars" aria-hidden="true"><i /><i /><i /></span>
      </button>
    </>
  );
}
