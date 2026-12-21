import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { io } from "socket.io-client";
import { createHost } from "./server.ts";

void test(
  "sincroniza clientes, recusa ação fora do turno e trata saída",
  { timeout: 5000 },
  async (t) => {
    const host = createHost();
    host.http.listen(0, "127.0.0.1");
    await once(host.http, "listening");
    const address = host.http.address();
    if (address === null || typeof address === "string") {
      throw new Error("Endereço HTTP inválido");
    }
    const url = "http://127.0.0.1:" + address.port;
    const a = io(url);
    const b = io(url);
    t.after(async () => {
      a.disconnect();
      b.disconnect();
      await host.io.close();
    });
    a.emit("join", { room: "teste" });
    await receive(a, "state");
    b.emit("join", { room: "teste" });
    const [[state], [other]] = await Promise.all([receive(a, "state"), receive(b, "state")]);
    assert.deepEqual(other, state);
    assert.equal(state.players.length, 2);
    b.emit("action", { type: "end", revision: state.revision });
    const [[reason]] = await Promise.all([receive(b, "denied"), receive(b, "state")]);
    assert.equal(reason, "Fora do turno");
    a.emit("action", { type: "end", revision: state.revision });
    const [[next], [copy]] = await Promise.all([receive(a, "state"), receive(b, "state")]);
    assert.deepEqual(copy, next);
    assert.equal(next.active, b.id);
    b.disconnect();
    const [last] = await receive(a, "state");
    assert.equal(last.active, a.id);
  },
);

type State = ReturnType<typeof import("../../packages/engine/engine.ts").snapshot>;
function receive(socket: ReturnType<typeof io>, event: "state"): Promise<[State]>;
function receive(socket: ReturnType<typeof io>, event: "denied"): Promise<[string]>;
function receive(socket: ReturnType<typeof io>, event: string) {
  return new Promise<unknown[]>((resolve) => {
    socket.once(event, (...args) => {
      resolve(args);
    });
  });
}
