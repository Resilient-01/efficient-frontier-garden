import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ASSETS, buildEfficientFrontier, portfolioStats } from "./src/portfolio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const srcDir = path.join(__dirname, "src");
const port = Number(process.env.PORT) || 3000;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (!body) return {};
  return JSON.parse(body);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (url.pathname === "/api/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ status: "ok", assets: ASSETS.length }));
      return;
    }

    if (url.pathname === "/api/portfolio" && request.method === "POST") {
      const body = await readJson(request);
      const dial = Number.isFinite(body.dial) ? Math.max(-1, Math.min(1, body.dial)) : 0;
      const weights = Array.isArray(body.weights) ? body.weights : [];
      const model = buildEfficientFrontier(dial);

      if (weights.length !== ASSETS.length) {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: `weights must contain ${ASSETS.length} values` }));
        return;
      }

      const normalized = weights.map(value => Math.max(0, Number(value) || 0));
      const sum = normalized.reduce((total, value) => total + value, 0);
      if (sum <= 0) {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: "weights must have a positive sum" }));
        return;
      }

      const portfolioWeights = normalized.map(value => value / sum);
      const stats = portfolioStats(portfolioWeights, model.covariance);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({
        dial,
        weights: portfolioWeights,
        risk: stats.risk,
        returnValue: stats.returnValue,
        maxSharpe: model.maxSharpe,
        minimumRisk: model.minimumRisk,
        frontier: model.frontier,
      }));
      return;
    }

    let filePath;
    if (url.pathname.startsWith("/src/")) {
      filePath = path.join(srcDir, path.basename(url.pathname));
    } else {
      const relativePath = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      filePath = path.join(publicDir, relativePath);
    }

    try {
      const data = await fs.readFile(filePath);
      response.writeHead(200, { "content-type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
      response.end(data);
    } catch {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
    }
  } catch (error) {
    response.writeHead(error instanceof SyntaxError ? 400 : 500, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: error instanceof SyntaxError ? "Invalid JSON" : "Server error" }));
  }
});

server.listen(port, () => {
  console.log(`Efficient Frontier Garden running at http://localhost:${port}`);
});
