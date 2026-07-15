import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// The backend runs on :8000 with permissive CORS, so the dev server can call it
// directly. Override the target with VITE_API_URL if you host the API elsewhere.
export default defineConfig({
    plugins: [react()],
    server: { port: 5173 },
});
