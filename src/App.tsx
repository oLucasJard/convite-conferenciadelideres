import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page } from "react-pdf";

const PDF_URL = "/convite.pdf";
const AUDIO_URL = "/bencaos-isadora.mp3";
/** Início da primeira reprodução após carregar (segundos). Voltas seguintes: faixa inteira (`loop`). */
const AUDIO_START_SEC = 53;
const AUDIO_TARGET_VOLUME = 0.6;
const AUDIO_FADE_IN_SEC = 2.5;
const AUDIO_FADE_OUT_SEC = 2.5;

function useViewportWidth(): number {
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return width;
}

function useBackgroundAudio() {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let midFileFadeStart: number | null = null;
    let raf = 0;

    const applyVolume = () => {
      const dur = el.duration;
      const t = el.currentTime;
      if (!el.paused && dur > 0 && isFinite(dur)) {
        let fadeIn = 1;

        if (t < AUDIO_FADE_IN_SEC) {
          fadeIn = Math.min(1, t / AUDIO_FADE_IN_SEC);
          midFileFadeStart = null;
        } else if (midFileFadeStart !== null) {
          const elapsed = (performance.now() - midFileFadeStart) / 1000;
          fadeIn = Math.min(1, elapsed / AUDIO_FADE_IN_SEC);
          if (elapsed >= AUDIO_FADE_IN_SEC) {
            midFileFadeStart = null;
          }
        }

        let fadeOut = 1;
        if (t > dur - AUDIO_FADE_OUT_SEC) {
          fadeOut = Math.max(0, (dur - t) / AUDIO_FADE_OUT_SEC);
        }

        el.volume = AUDIO_TARGET_VOLUME * Math.min(fadeIn, fadeOut);
      }
    };

    const tick = () => {
      applyVolume();
      raf = requestAnimationFrame(tick);
    };

    const playFromStartOffset = () => {
      el.currentTime = AUDIO_START_SEC;
      el.volume = 0;
      midFileFadeStart = performance.now();
      el.muted = false;

      return el
        .play()
        .catch(() => {
          el.muted = true;
          return el.play();
        })
        .then(() => {
          if (el.muted) {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                el.muted = false;
              });
            });
          }
        })
        .catch(() => {});
    };

    const onLoadedMetadata = () => {
      void playFromStartOffset();
    };

    el.loop = true;
    el.volume = 0;
    el.addEventListener("loadedmetadata", onLoadedMetadata);

    raf = requestAnimationFrame(tick);

    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) {
      void playFromStartOffset();
    }

    const unlockOnInteraction = () => {
      if (el.paused) {
        void playFromStartOffset();
      }
      window.removeEventListener("pointerdown", unlockOnInteraction);
    };
    window.addEventListener("pointerdown", unlockOnInteraction);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
      window.removeEventListener("pointerdown", unlockOnInteraction);
    };
  }, []);

  return ref;
}

export default function App() {
  const width = useViewportWidth();
  const audioRef = useBackgroundAudio();
  const [numPages, setNumPages] = useState<number | null>(null);

  const onLoadSuccess = useCallback(
    ({ numPages: nextNumPages }: { numPages: number }) => {
      setNumPages(nextNumPages);
    },
    []
  );

  const stopChrome = useCallback((e: React.UIEvent) => {
    e.preventDefault();
  }, []);

  return (
    <div
      className="viewer"
      onContextMenu={stopChrome}
      role="presentation"
    >
      <audio
        ref={audioRef}
        className="bg-audio"
        src={AUDIO_URL}
        preload="auto"
        playsInline
        autoPlay
      />
      <Document file={PDF_URL} onLoadSuccess={onLoadSuccess} loading={null} error={null}>
        {numPages !== null &&
          Array.from({ length: numPages }, (_, index) => (
            <Page
              key={index + 1}
              pageNumber={index + 1}
              width={width}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              className="pdf-page"
            />
          ))}
      </Document>
    </div>
  );
}
