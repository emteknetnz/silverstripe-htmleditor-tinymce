import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { createModuleBuild } from '../../../vite.module';

const require = createRequire(import.meta.url);

// TinyMCEConfig reads these places, in the folder beside the ES modules.
const copyTinyMce = (): Plugin => {
  let distDir = '';
  return {
    name: 'copy-tinymce',
    configResolved(config) {
      distDir = path.dirname(path.resolve(config.root, config.build.outDir));
    },
    writeBundle() {
      const source = path.dirname(require.resolve('tinymce/package.json'));
      const client = path.join(import.meta.dirname, 'client/src');
      const tinymce = path.join(distDir, 'tinymce');
      const styles = path.join(distDir, 'styles');
      for (const target of [tinymce, styles]) {
        rmSync(target, { recursive: true, force: true });
      }
      const names = [
        'tinymce.min.js',
        'license.txt',
        'icons',
        'models',
        'plugins',
        'skins',
        'themes',
      ];
      for (const name of names) {
        cpSync(path.join(source, name), path.join(tinymce, name), { recursive: true });
      }
      const skin = 'skins/ui/silverstripe';
      cpSync(path.join(client, 'tinymce', skin), path.join(tinymce, skin), { recursive: true });
      cpSync(path.join(client, 'styles/editor.css'), path.join(styles, 'editor.css'));
    },
  };
};

export default defineConfig(({ mode }) => {
  const config = createModuleBuild({
    root: import.meta.dirname,
    entries: { 'fields/HtmlEditorField': 'client/src/fields/HtmlEditorField.tsx' },
    mode,
  });
  return { ...config, plugins: [...(config.plugins ?? []), copyTinyMce()] };
});
