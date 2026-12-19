// Loaded only by the isolated two-application harness, never application code.
if (process.env.COMPASS_ISOLATED_TEST !== "1")
  throw new Error("Test-only preload");
const original = globalThis.fetch;
globalThis.fetch = (input, options) => {
  const url = new URL(
    typeof input === "string" || input instanceof URL ? input : input.url,
  );
  const ports = { "www.vrocks.org": "3298", "pc.vrocks.org": "3299" };
  if (ports[url.hostname]) {
    if (url.pathname.endsWith("/token/introspection"))
      console.log("COMPASS_INTROSPECTION");
    url.protocol = "http:";
    url.host = `127.0.0.1:${ports[url.hostname]}`;
    // The provider correctly blocks private-IP callbacks in production. This
    // explicit test-only rewrite uses the normal loopback dispatcher instead.
    return original(url, { ...options, dispatcher: undefined }).then(
      (response) => {
        if (url.pathname.includes("backchannel"))
          console.log("Isolated backchannel response", response.status);
        return response;
      },
    );
  }
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw new Error("Isolated test blocked external request");
  return original(input, options);
};
