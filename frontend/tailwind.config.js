/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "IBM Plex Mono",
          "JetBrains Mono",
          "SFMono-Regular",
          "Consolas",
          "ui-monospace",
          "monospace",
        ],
        mono: ["IBM Plex Mono", "JetBrains Mono", "SFMono-Regular", "Consolas", "ui-monospace", "monospace"],
      },
      keyframes: {
        "lamp-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.45" },
        },
      },
      animation: {
        "lamp-pulse": "lamp-pulse 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
