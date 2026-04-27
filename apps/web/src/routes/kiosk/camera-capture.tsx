import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';

interface Props {
  onCapture(blob: Blob): void;
  onCancel(): void;
}

export function CameraCapture({ onCapture, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setReady(true);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not access the camera. Please grant permission and try again.',
        );
      }
    })();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function snap() {
    const video = videoRef.current;
    if (!video) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (blob) onCapture(blob);
  }

  return (
    <div className="space-y-4">
      <div className="aspect-video w-full overflow-hidden rounded-xl bg-slate-900 grid place-items-center">
        {error ? (
          <div className="text-white text-sm p-6 text-center">{error}</div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className={cn('h-full w-full object-cover transition-opacity', ready ? 'opacity-100' : 'opacity-0')}
          />
        )}
      </div>
      <div className="flex gap-3 justify-center">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready || !!error}
          onClick={snap}
          className="rounded-md bg-brand text-brand-fg px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          Take photo
        </button>
      </div>
    </div>
  );
}
