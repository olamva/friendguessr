import { networkInterfaces } from "node:os";

const isPrivate = (ip: string) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

export const GET = (req: Request) => {
  const url = new URL(req.url);
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i?.family === "IPv4" && !i.internal)
    .map((i) => i!.address);
  const ip = ips.find(isPrivate) ?? ips[0];
  return Response.json({ origin: ip ? `${url.protocol}//${ip}:${url.port}` : url.origin });
};
