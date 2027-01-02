import { createServer } from "node:http";
import { initialImageUrl } from "./catImages";

createServer((request, response) => {
  if (request.method !== "GET" || request.url !== "/v1/images/search") {
    response.writeHead(404).end();
    return;
  }

  response
    .writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    })
    .end(JSON.stringify([{ url: initialImageUrl }]));
}).listen(3101, "127.0.0.1");
