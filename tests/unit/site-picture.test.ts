import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import {
  isPublicAddress,
  publicAddress,
  startPublicProxy,
} from "../../src/lib/server/public-proxy";

test("only public addresses count as public", () => {
  for (const a of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::1111"])
    assert.equal(isPublicAddress(a), true, a);
  for (const a of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fd00:ec2::254",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "2002:7f00:1::",
    "not-an-address",
  ])
    assert.equal(isPublicAddress(a), false, a);
});

test("a name is refused when any of its answers is private, or on odd ports", async () => {
  const to =
    (...a: string[]) =>
    async () =>
      a;
  assert.equal(await publicAddress("x.test", 443, to("8.8.8.8")), "8.8.8.8");
  await assert.rejects(publicAddress("x.test", 443, to("8.8.8.8", "10.0.0.1")));
  await assert.rejects(publicAddress("x.test", 443, to()));
  await assert.rejects(publicAddress("x.test", 5432, to("8.8.8.8")));
  await assert.rejects(publicAddress("127.0.0.1", 80));
  await assert.rejects(publicAddress("[::1]", 443));
});

test("the proxy refuses internal hosts for both plain and tunnelled requests", async () => {
  const proxy = await startPublicProxy({ resolve: async () => ["10.0.0.5"] });
  const port = Number(new URL(proxy.url).port);
  try {
    const plain = (path: string) =>
      new Promise<number | undefined>((done, fail) =>
        http
          .get({ host: "127.0.0.1", port, path }, (r) => {
            r.resume();
            done(r.statusCode);
          })
          .on("error", fail),
      );
    assert.equal(await plain("http://internal.test/"), 403);
    assert.equal(await plain("http://169.254.169.254/latest"), 403);
    assert.equal(await plain("http://127.0.0.1:3000/"), 403);
    const tunnel = (host: string) =>
      new Promise<string>((done, fail) => {
        const s = net.connect(port, "127.0.0.1", () =>
          s.write(`CONNECT ${host} HTTP/1.1\r\nHost: ${host}\r\n\r\n`),
        );
        s.once("data", (d) => {
          done(d.toString().split("\r\n")[0]);
          s.destroy();
        });
        s.on("error", fail);
      });
    for (const host of ["internal.test:443", "127.0.0.1:443", "[::1]:443"])
      assert.match(await tunnel(host), /403/, host);
  } finally {
    await proxy.close();
  }
});
