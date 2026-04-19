import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f4ebdf",
        ink: "#112339",
        moss: "#177765",
        clay: "#e07a3f",
        mist: "#ddd2c6",
        lagoon: "#0f5b63",
        ember: "#f29e4c",
        cloud: "#fbf7f1",
      },
      boxShadow: {
        card: "0 24px 70px rgba(17, 35, 57, 0.14)",
      },
      fontFamily: {
        display: ["Iowan Old Style", "Palatino Linotype", "Book Antiqua", "Georgia", "serif"],
        body: ["Avenir Next", "Segoe UI", "Helvetica Neue", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
