import { handler } from "../handler.js";
export default async function route(req, res) {
  const url = new URL(req.url, "https://girassol.invalid");
  if (url.pathname === "/api/index") {
    const file = url.searchParams.get("file");
    req.url = file
      ? "/media/" + file
      : "/api/" + url.searchParams.get("action");
  }
  return handler(req, res);
}
