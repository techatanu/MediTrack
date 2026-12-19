import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The browser only ever talks to this site's own /api, as in production, where Vercel
// forwards it (vercel.json). Here it goes to the backend on your machine.
const proxy = { "/api": process.env.API_URL || "http://localhost:5050" };

// `npm run serve` sends production's security headers, so problems show up before deploying.
const { headers } = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url)));
const productionHeaders = Object.fromEntries(headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, open: !process.env.BROWSER, proxy },
  preview: { port: 5173, proxy, headers: productionHeaders },
});
