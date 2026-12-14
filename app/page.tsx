"use client";

import { Loader2, Monitor, Plus, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { post, saved } from "@/lib/client";
import { useT } from "@/lib/lang";
import { Or, TopBar } from "@/components/game";
import { QrScanButton } from "@/components/qr-scan";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const isPhone = () => matchMedia("(pointer: coarse) and ((max-width: 639px) or (max-height: 639px))").matches;

const Home = () => {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState("play");
  useEffect(() => setPage((!isPhone() && saved.get("homePage")) || "play"), []);

  const join = async (target: string, page = "play") => {
    setChecking(true);
    setError(undefined);
    const res = await fetch(`/api/rooms/${target}`).catch(() => undefined);
    if (res?.ok) return router.push(`/${page}/${target}`);
    setError(!res ? t.connectFailed : res.status === 404 ? t.noRoom(target) : t.somethingWrong);
    setChecking(false);
    requestAnimationFrame(() => input.current?.select());
  };

  const type = (value: string) => {
    const next = value
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4);
    setCode(next);
    setError(undefined);
    if (next.length === 4 && next !== code) join(next, page);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || checking) return;
      if (/^[a-z]$/i.test(e.key)) type(error ? e.key : code + e.key);
      else if (e.key === "Backspace") type(error ? "" : code.slice(0, -1));
      else return;
      e.preventDefault();
      input.current?.focus();
    };
    const onPaste = (e: ClipboardEvent) => e.target !== input.current && !checking && type(e.clipboardData?.getData("text") ?? "");
    addEventListener("keydown", onKey);
    addEventListener("paste", onPaste);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("paste", onPaste);
    };
  });

  const create = async () => {
    setCreating(true);
    const room = await post<{ code: string; adminKey: string }>("/api/rooms", {}).catch(() => undefined);
    if (!room) return setCreating(false);
    saved.set(`admin:${room.code}`, room.adminKey);
    router.push(`/${isPhone() ? "admin" : "present"}/${room.code}`);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 px-4 py-20">
      <TopBar />
      <h1 className="flex items-center gap-3 text-4xl font-black tracking-tight sm:gap-5 sm:text-7xl">
        <img src="/icon.svg" alt="" className="size-10 sm:size-18" />
        {t.name}
      </h1>
      <Card className="w-full max-w-sm">
        <CardHeader className="flex flex-col items-center gap-4 text-center">
          <CardTitle className="text-xl">{t.joinRoom}</CardTitle>
          <ToggleGroup
            variant="outline"
            spacing={0}
            value={[page]}
            onValueChange={(v) => v[0] && [setPage(v[0]), saved.set("homePage", v[0]), input.current?.focus()]}
            aria-label={t.view}
            className="phone:hidden"
          >
            <ToggleGroupItem value="play" className="h-9 px-4">
              <Smartphone /> {t.phone}
            </ToggleGroupItem>
            <ToggleGroupItem value="present" className="h-9 px-4">
              <Monitor /> {t.tv}
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={(e) => [e.preventDefault(), join(code, page)]}>
            <div className="group relative">
              <div aria-hidden className={cn("grid grid-cols-4 gap-3", error && "shake")}>
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex h-16 items-center justify-center rounded-xl border border-input bg-input/30 font-mono text-3xl font-bold transition-all sm:h-20 sm:text-4xl",
                      code[i] && "border-foreground/30",
                      !error &&
                        !checking &&
                        i === Math.min(code.length, 3) &&
                        "group-focus-within:border-ring group-focus-within:ring-3 group-focus-within:ring-ring/50",
                      error && "border-destructive bg-destructive/10",
                      checking && "opacity-70",
                    )}
                  >
                    {code[i]}
                  </div>
                ))}
              </div>
              <input
                ref={input}
                aria-label={t.roomCode}
                aria-invalid={!!error}
                aria-describedby={error ? "room-code-error" : undefined}
                className="absolute inset-0 cursor-text text-base opacity-0"
                value={code}
                autoFocus
                autoCapitalize="characters"
                autoComplete="off"
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
                data-form-type="other"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                readOnly={checking}
                onFocus={(e) => error && e.currentTarget.select()}
                onChange={(e) => type(e.target.value)}
              />
            </div>
            <p id="room-code-error" role="alert" className="-my-2 min-h-5 text-center text-sm text-destructive">
              {error}
            </p>
            <div className="flex gap-3">
              <Button type="submit" size="xl" className="flex-1" disabled={code.length !== 4 || checking}>
                {checking && <Loader2 className="animate-spin" />}
                {page === "present" ? t.openTv : t.join}
              </Button>
              <QrScanButton onScan={(target) => router.push(target)} />
            </div>
          </form>
        </CardContent>
      </Card>
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Or />
        <Button variant="outline" size="lg" onClick={create} disabled={creating}>
          {creating ? <Loader2 className="animate-spin" /> : <Plus />}
          {t.createRoom}
        </Button>
      </div>
    </main>
  );
};

export default Home;
