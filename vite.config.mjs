import react from '/var/www/vendor/silverstripe/admin/node_modules/@vitejs/plugin-react/dist/index.js';

export default {
  plugins: [react()],
  build: {
    outDir: 'client/dist/esm',
    emptyOutDir: false,
    minify: false,
    lib: {
      entry: {
        HtmlEditorField: 'client/src/esm/HtmlEditorField.jsx',
      },
      cssFileName: 'HtmlEditorField',
      formats: ['es'],
      fileName: (format, name) => `${name}.js`,
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'prop-types', 'react-router-dom', '@silverstripe/admin'],
    },
  },
};
