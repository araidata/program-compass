// Browser-only TLS transport: preserves real redirects and host-only Secure
// cookies without resolving or contacting either production hostname.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, basename, resolve } from "node:path";
import assert from "node:assert/strict";

export async function compassBrowserProxy() {
  const directory = await mkdtemp(join(tmpdir(), "compass-sso-tls-"));
  const key = join(directory, "key.pem"),
    cert = join(directory, "cert.pem");
  execFileSync(
    process.env.COMPASS_TEST_OPENSSL ??
      (process.platform === "win32"
        ? "C:/Program Files/Git/usr/bin/openssl.exe"
        : "openssl"),
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=*.vrocks.org",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const sockets = new Set();
  const ports = { "www.vrocks.org": 3298, "pc.vrocks.org": 3299 };
  const tls = https.createServer(
    { key: await readFile(key), cert: await readFile(cert) },
    (request, response) => {
      const port = ports[request.headers.host];
      if (!port) {
        response.writeHead(403).end();
        return;
      }
      const upstream = http.request(
        {
          host: "127.0.0.1",
          port,
          path: request.url,
          method: request.method,
          headers: request.headers,
        },
        (reply) => {
          response.writeHead(reply.statusCode, reply.headers);
          reply.pipe(response);
        },
      );
      upstream.on("error", () => {
        if (!response.headersSent) response.writeHead(502);
        response.end();
      });
      request.pipe(upstream);
    },
  );
  await new Promise((resolve) => tls.listen(0, "127.0.0.1", resolve));
  const proxy = http.createServer((_request, response) =>
    response.writeHead(403).end(),
  );
  proxy.on("connect", (request, client, head) => {
    if (!Object.keys(ports).some((host) => request.url === `${host}:443`)) {
      client.destroy();
      return;
    }
    const upstream = net.connect(tls.address().port, "127.0.0.1", () => {
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length) upstream.write(head);
      client.pipe(upstream);
      upstream.pipe(client);
    });
    upstream.on("error", () => client.destroy());
    client.on("error", () => upstream.destroy());
    client.on("close", () => upstream.destroy());
  });
  for (const server of [tls, proxy])
    server.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  return {
    server: `http://127.0.0.1:${proxy.address().port}`,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await Promise.all([
        new Promise((resolve) => proxy.close(resolve)),
        new Promise((resolve) => tls.close(resolve)),
      ]);
      assert.equal(dirname(directory), resolve(tmpdir()));
      assert.ok(basename(directory).startsWith("compass-sso-tls-"));
      await rm(directory, { recursive: true });
    },
  };
}
