# htmleditor-tinymce

This module is the rich text editor integration. It is part of the Silverstripe CMS 7 admin rebuild: React over a REST JSON API, in strict TypeScript.

## Where the new code lives

`client/src/**/*.ts(x)`; PHP in `src/` with tests in `tests/php/`; Vitest tests in `client/src/**/tests/*.test.ts(x)`.

## Old code that remains

No `.js`, `.jsx` or `.scss` file is left in `client/src/`. `_config.php` puts the `ssmedia` and `ssembed` buttons in the toolbar and the context menu when `silverstripe/asset-admin` is installed, and the plugins of the same names in `client/src/lib/` add them. `client/lang/*.js` are the translation files generated from `client/lang/src/`.

## Skills

Load the `js` skill before editing TypeScript or JavaScript, the `css` skill before editing styles, and the `php` and `phpunit` skills for PHP.

## Commands

Run commands as the root `CLAUDE.md` gives them; start with `node jig/bin/gate.mjs fast`.
