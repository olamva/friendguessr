"use client";

import { ScanQrCode } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { roomTarget } from "@/lib/client";
import { useT } from "@/lib/lang";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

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

  useEffect(() => {
    let live = true;
    let stop = () => {};
    import("qr-scanner").then(({ default: QrScanner }) => {
      if (!live || !video.current) return;
      const scanner = new QrScanner(video.current, ({ data }) => found(data) && scanner.stop(), {
        returnDetailedScanResult: true,
        preferredCamera: "environment",
      });
      stop = () => scanner.destroy();
      scanner.start().catch(() => live && failed());
    });
    return () => {
      live = false;
      stop();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <video ref={video} muted playsInline className="aspect-square w-full rounded-xl bg-black object-cover" />
      <p role={error ? "alert" : undefined} className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {error ?? t.pointAtQr}
      </p>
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
