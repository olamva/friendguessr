"use client";

import { ScanQrCode } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { roomTarget } from "@/lib/client";
import { useT } from "@/lib/lang";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface Zoom {
  track: MediaStreamTrack;
  min: number;
  max: number;
  step: number;
}

interface ScannerProps {
  onScan: (target: string) => void;
}

const Scanner = ({ onScan }: ScannerProps) => {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  const found = useEffectEvent((data: string) => {
    const target = roomTarget(data);
    if (target) onScan(target);
    else setError(t.notGameQr);
    return !!target;
  });
  const failed = useEffectEvent(() => setError(t.cameraFailed));
  const [zoom, setZoom] = useState<Zoom>();

  useEffect(() => {
    let live = true;
    let stop = () => {};
    import("qr-scanner").then(({ default: QrScanner }) => {
      if (!live || !video.current) return;
      const scanner = new QrScanner(video.current, ({ data }) => found(data) && scanner.stop(), {
        returnDetailedScanResult: true,
        preferredCamera: "environment",
        calculateScanRegion: (v) => ({ x: 0, y: 0, width: v.videoWidth, height: v.videoHeight }),
      });
      stop = () => scanner.destroy();
      scanner.start().then(
        () => {
          const track = (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
          const range = (track?.getCapabilities?.() as { zoom?: Omit<Zoom, "track"> } | undefined)?.zoom;
          if (live && track && range && range.max > range.min) setZoom({ track, ...range });
        },
        () => live && failed(),
      );
    });
    return () => {
      live = false;
      stop();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <video ref={video} muted playsInline className="aspect-square w-full rounded-xl bg-black object-cover" />
      {zoom && (
        <input
          type="range"
          aria-label={t.zoom}
          min={zoom.min}
          max={zoom.max}
          step={zoom.step}
          defaultValue={zoom.min}
          onChange={(e) =>
            zoom.track.applyConstraints({ advanced: [{ zoom: +e.target.value } as MediaTrackConstraintSet] }).catch(() => {})
          }
          className="w-full accent-primary"
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

export const QrScanButton = ({ onScan }: ScannerProps) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" size="icon-xl" className="size-14" aria-label={t.scanQr} />}>
        <ScanQrCode className="size-6" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.scanQr}</DialogTitle>
        </DialogHeader>
        {open && <Scanner onScan={(target) => [setOpen(false), onScan(target)]} />}
      </DialogContent>
    </Dialog>
  );
};
