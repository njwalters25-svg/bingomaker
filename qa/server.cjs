const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const root = path.resolve(__dirname, "..");
const output = path.join(root, "qa/results");
fs.mkdirSync(output, { recursive: true });
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "POST" && url.pathname.startsWith("/qa-save/")) {
      const name = decodeURIComponent(url.pathname.slice(9));
      if (!/^[a-zA-Z0-9_.-]+$/.test(name)) {
        res.statusCode = 400;
        res.end();
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      fs.writeFileSync(path.join(output, name), Buffer.concat(chunks));
      res.end("saved");
      return;
    }
    const name = decodeURIComponent(
      url.pathname === "/" ? "/index.html" : url.pathname,
    );
    const file = path.resolve(root, "." + name);
    if (!file.startsWith(root + path.sep)) {
      res.statusCode = 403;
      res.end();
      return;
    }
    try {
      let body = fs.readFileSync(file);
      if (name === "/index.html" && url.searchParams.has("qa")) {
        body = body
          .toString()
          .replace(/<script[^>]*src="[^"]*supabase[^>]*><\/script>/g, "")
          .replace(
            /https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/jspdf\/[^" ]+/g,
            "qa/vendor/jspdf.js",
          )
          .replace(
            /https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/html2canvas\/[^" ]+/g,
            "qa/vendor/html2canvas.js",
          )
          .replace(
            /https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/qrcode-generator\/[^" ]+/g,
            "qa/vendor/qrcode.js",
          )
          .replace(
            /https:\/\/cdnjs.cloudflare.com\/ajax\/libs\/jszip\/[^" ]+/g,
            "qa/vendor/jszip.js",
          )
          .replace(
            "</body>",
            '<script src="qa/music-pdf-qa.js"></script></body>',
          );
      }
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html",
          ".js": "text/javascript",
          ".css": "text/css",
          ".png": "image/png",
          ".svg": "image/svg+xml",
          ".json": "application/json",
          ".ttf": "font/ttf",
          ".pdf": "application/pdf",
        }[path.extname(file)] || "application/octet-stream",
      );
      res.end(body);
    } catch (e) {
      res.statusCode = 404;
      res.end("not found");
    }
  })
  .listen(4197, "127.0.0.1", () =>
    console.log("PDF development: http://127.0.0.1:4197/"),
  );
