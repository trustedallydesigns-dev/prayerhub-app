import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    // In API-only deployments (e.g. Railway with separate frontend hosting),
    // the static folder won't exist. Log a warning but don't crash.
    console.warn(
      `[PrayerHub] Static build directory not found at ${distPath}. ` +
      `Running in API-only mode. Frontend should be hosted separately.`
    );
    // Return a helpful JSON response for any non-API route
    app.use("/{*path}", (_req, res) => {
      res.json({ status: "PrayerHub API is running", mode: "api-only" });
    });
    return;
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
