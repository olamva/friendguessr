"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, saved } from "@/lib/client";
import { Button } from "./components";

const Home = () => {
  const router = useRouter();
  const [code, setCode] = useState("");

  const create = async () => {
    const room = await post<{ code: string; adminKey: string }>("/api/rooms", {});
    saved.set(`admin:${room.code}`, room.adminKey);
    router.push(`/admin/${room.code}`);
  };

  return (
    <main className="center">
      <h1>Who Do You Know?</h1>
      <p className="muted">Two players. One mystery person. Only one of them really knows who it is.</p>
      <section className="card center">
        <h2>Host a game</h2>
        <Button onClick={create}>Create room</Button>
      </section>
      <section className="card center">
        <h2>Join a game</h2>
        <form className="row" onSubmit={(e) => [e.preventDefault(), router.push(`/play/${code.toUpperCase()}`)]}>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Room code" maxLength={4} />
          <button className="primary" disabled={code.length !== 4}>Join</button>
        </form>
      </section>
    </main>
  );
};

export default Home;
