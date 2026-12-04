/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"],
        serif: ["Newsreader", "Georgia", "ui-serif", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular"]
      },
      colors: {
        noska: {
          bg: "#F7F6F3",
          surface: "#FFFFFF",
          accent: "#EFE7FF",
          "accent-deep": "#6E46C9",
          "accent-light": "#F6F0FF",
          sidebar: "#F7F6F3",
          hover: "#EAE7E0",
          blue: "#1A1A18",
          blueGlow: "rgba(26, 26, 24, 0.12)",
          blueSoft: "rgba(26, 26, 24, 0.06)",
          blueLight: "#5C5A54",
          blueDark: "#141413"
        }
      }
    }
  },
  plugins: []
};
