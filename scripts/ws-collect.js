import { WebSocketServer } from "ws";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(__dirname, "..", "data");

const wss = new WebSocketServer({ port: 3998 });
console.log("ws collector on ws://localhost:3998");

wss.on("connection", (socket) => {
  console.log("client connected");
  socket.on("message", (data) => {
    try {
      const parsed = JSON.parse(data.toString());
      const name = (parsed.file || "dump").replace(/[^a-z0-9_-]/gi, "");
      const items = parsed.data ?? {};
      fs.mkdirSync(DATA, { recursive: true });
      fs.writeFileSync(path.join(DATA, name + ".json"), JSON.stringify(items, null, 1), "utf8");
      console.log("saved", items.length, "items ->", name + ".json");
      socket.send(JSON.stringify({ ok: true, count: items.length, file: name + ".json" }));
    } catch (e) {
      console.log("ERR", e.message);
      socket.send(JSON.stringify({ ok: false, error: e.message }));
    }
  });
});
