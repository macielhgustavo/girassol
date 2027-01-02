import { createServer } from "node:http";
import { handler } from "./handler.js";
const server = createServer(handler);
server.listen(process.env.PORT || 3000, () =>
  console.log("Girassol " + server.address().port),
);
