module.exports = {
  plugins: {
    tailwindcss: {
      content: ["./src/**/*.{tsx,ts}"],
      corePlugins: { preflight: false },
    },
    autoprefixer: {},
  },
};
