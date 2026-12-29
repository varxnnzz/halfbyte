/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#00522E",
        "primary-container": "#1E6B43",
        "on-primary": "#FFFFFF",
        "primary-fixed": "#E2F1E8",
        secondary: "#A04100",
        "secondary-container": "#FFE6D5",
        "on-secondary": "#FFFFFF",
        "on-secondary-container": "#682800",
        background: "#F7FAF4",
        surface: "#F7FAF4",
        "surface-container-lowest": "#FFFFFF",
        "surface-container-low": "#F1F5EF",
        "surface-container": "#ECEFE9",
        "surface-variant": "#DBE5DB",
        "on-surface": "#181D19",
        "on-surface-variant": "#404941",
        outline: "#707A71",
        "outline-variant": "#BFC9BF",
        error: "#BA1A1A",
        "error-container": "#FFDAD6",
        "on-error-container": "#93000A"
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Telugu"', "sans-serif"]
      }
    }
  },
  plugins: []
};
