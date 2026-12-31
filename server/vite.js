import express from "express";
import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";

export function log(message, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export async function setupVite(app, server) {
  // Only import Vite and its config when actually needed (development mode)
  const { createServer: createViteServer, createLogger } = await import("vite");
  const viteConfig = (await import("../vite.config.js")).default;
  
  const viteLogger = createLogger();
  
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  // Only serve frontend for non-API routes
  app.use((req, res, next) => {
    // Skip frontend serving for API routes
    if (req.originalUrl.startsWith('/api/')) {
      return next();
    }

    // Serve frontend for all other routes
    const url = req.originalUrl;

    (async () => {
      try {
        const clientTemplate = path.resolve(
          import.meta.dirname,
          "..",
          "client",
          "index.html",
        );

        // always reload the index.html file from disk incase it changes
        let template = await fs.promises.readFile(clientTemplate, "utf-8");
        template = template.replace(
          `src="/src/main.jsx"`,
          `src="/src/main.jsx?v=${nanoid()}"`,
        );
        const page = await vite.transformIndexHtml(url, template);
        const cleanPath = (req.path || "").replace(/\/+$/, "") || "/";
        if (cleanPath === "/verify" || cleanPath === "/registration-success") {
          res.setHeader("Referrer-Policy", "no-referrer");
        }
        res.status(200).set({ "Content-Type": "text/html" }).end(page);
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    })();
  });
}

export function serveStatic(app) {
  const distPath = path.resolve(import.meta.dirname, "..", "dist", "public");

  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("*", (req, res) => {
    const cleanPath = (req.path || "").replace(/\/+$/, "") || "/";
    if (cleanPath === "/verify" || cleanPath === "/registration-success") {
      res.setHeader("Referrer-Policy", "no-referrer");
    }
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}



