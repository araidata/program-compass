/**
 * A loopback proxy that reaches public web addresses only. The capture browser
 * is given no other way out, so a pasted link, a redirect or a page's own
 * script cannot reach an internal host. Names are resolved here and the checked
 * address is the one connected to, so an answer cannot change in between.
 */
import { lookup } from "node:dns/promises";
import http from "node:http";
import net from "node:net";

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  blocked.addSubnet(address, prefix, "ipv4");
// Inside global unicast, but reserved or able to wrap an IPv4 address.
for (const [address, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  blocked.addSubnet(address, prefix, "ipv6");
const globalUnicast = new net.BlockList();
globalUnicast.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address: string) {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6)
    return (
      globalUnicast.check(address, "ipv6") && !blocked.check(address, "ipv6")
    );
  return false;
}

export type Resolve = (host: string) => Promise<string[]>;
const resolveName: Resolve = async (host) =>
  (await lookup(host, { all: true })).map((a) => a.address);

/** The address to connect to, or an error when any answer is not public. */
export async function publicAddress(
  host: string,
  port: number,
  resolve: Resolve = resolveName,
) {
  if (port !== 80 && port !== 443) throw new Error("Port not allowed");
  const name = host.replace(/^\[|\]$/g, "");
  const found = net.isIP(name) ? [name] : await resolve(name);
  if (!found.length || !found.every(isPublicAddress))
    throw new Error("Address not allowed");
  return found.find((a) => net.isIPv4(a)) ?? found[0];
}

export async function startPublicProxy({
  maxBytes = 80_000_000,
  resolve,
}: { maxBytes?: number; resolve?: Resolve } = {}) {
  let received = 0;
  const open = new Set<net.Socket>();
  const track = (socket: net.Socket) => {
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => socket.destroy());
    socket.setTimeout(20_000, () => socket.destroy());
  };
  const count = (socket: net.Socket) =>
    socket.on("data", (chunk) => {
      received += chunk.length;
      if (received > maxBytes) for (const s of open) s.destroy();
    });

  const server = http.createServer(async (request, response) => {
    try {
      const target = new URL(request.url ?? "");
      if (target.protocol !== "http:") throw new Error("Protocol not allowed");
      const port = Number(target.port || 80);
      const address = await publicAddress(target.hostname, port, resolve);
      const headers: http.OutgoingHttpHeaders = {
        ...request.headers,
        host: target.host,
      };
      delete headers["proxy-connection"];
      const upstream = http.request(
        {
          host: address,
          port,
          method: request.method,
          path: target.pathname + target.search,
          headers,
          agent: false,
        },
        (answer) => {
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
        },
      );
      upstream.on("socket", (s) => {
        track(s);
        count(s);
      });
      upstream.on("error", () => response.destroy());
      request.pipe(upstream);
    } catch {
      response.writeHead(403).end();
    }
  });
  server.on("connection", track);
  server.on("connect", async (request, stream, head) => {
    const client = stream as net.Socket;
    try {
      const target = new URL(`http://${request.url}`);
      // URL drops ":80", its default port.
      const port = Number(target.port || 80);
      const address = await publicAddress(target.hostname, port, resolve);
      if (client.destroyed) return;
      const upstream = net.connect(port, address, () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (head.length) upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      });
      track(upstream);
      count(upstream);
      upstream.on("close", () => client.destroy());
      client.on("close", () => upstream.destroy());
    } catch {
      client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", done);
  });
  return {
    url: `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`,
    close: async () => {
      for (const s of open) s.destroy();
      await new Promise((done) => server.close(done));
    },
  };
}
