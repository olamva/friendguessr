"use client";

import { Monitor } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, saved } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const Home = () => {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const room = await post<{ code: string; adminKey: string }>("/api/rooms", {}).catch(() => undefined);
    if (!room) return setBusy(false);
    saved.set(`admin:${room.code}`, room.adminKey);
    router.push(`/admin/${room.code}`);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-16 px-4 py-10">
      <h1 className="text-center text-5xl font-black tracking-tight text-balance sm:text-8xl">Hvem kjenner du?</h1>
      <Button size="xl" className="h-20 px-14 text-3xl" onClick={create} disabled={busy}>
        Lag rom
      </Button>
      <form
        className="flex flex-wrap items-center justify-center gap-3"
        onSubmit={(e) => [e.preventDefault(), code.length === 4 && router.push(`/play/${code}`)]}
      >
        <Input
          aria-label="Romkode"
          className="h-14 w-44 text-center font-mono text-2xl tracking-[0.3em] uppercase md:text-2xl"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
          placeholder="KODE"
          maxLength={4}
          autoCapitalize="characters"
        />
        <Button type="submit" size="xl" variant="secondary" disabled={code.length !== 4}>
          Bli med
        </Button>
        <Button type="button" size="xl" variant="outline" disabled={code.length !== 4} onClick={() => router.push(`/present/${code}`)}>
          <Monitor /> TV-visning
        </Button>
      </form>
    </main>
  );
};

export default Home;
