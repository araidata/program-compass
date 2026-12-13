// PGlite shares one backend across sockets. Keep each extended-protocol cycle
// together so concurrent pg pools cannot overwrite the unnamed prepared query.
// Test transport only; native PostgreSQL needs no such adapter.
export function serializeExtendedQueries(server) {
  const queue = server.queryQueue;
  const enqueue = queue.enqueue.bind(queue);
  const pending = new Map();
  queue.enqueue = (id, message, onData) => {
    const kind = String.fromCharCode(message[0]);
    if (["P", "B", "D", "E", "C", "H"].includes(kind)) {
      const parts = pending.get(id) ?? [];
      parts.push(Buffer.from(message));
      pending.set(id, parts);
      return Promise.resolve(0);
    }
    if (kind === "S" && pending.has(id)) {
      const cycle = Buffer.concat([...pending.get(id), Buffer.from(message)]);
      pending.delete(id);
      return enqueue(id, cycle, onData);
    }
    return enqueue(id, message, onData);
  };
}
