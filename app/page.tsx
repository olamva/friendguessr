"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, saved } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-4 py-10">
      <h1 className="text-center text-4xl font-black tracking-tight sm:text-5xl">Who Do You Know?</h1>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <Button size="lg" className="h-11 text-base" onClick={create} disabled={busy}>
            Create room
          </Button>
          <Separator />
          <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), router.push(`/play/${code}`)]}>
            <Input
              aria-label="Room code"
              className="h-11 text-center font-mono text-lg tracking-[0.3em] uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
              placeholder="CODE"
              maxLength={4}
              autoCapitalize="characters"
            />
            <Button type="submit" size="lg" variant="secondary" className="h-11 px-5 text-base" disabled={code.length !== 4}>
              Join
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
};

export default Home;
