# htmleditor-tinymce

This module is the rich text editor integration. It is part of the Silverstripe CMS 7 admin rebuild: React over a REST JSON API, in strict TypeScript.

## Where the new code lives

`client/src/**/*.ts(x)`; PHP in `src/` with tests in `tests/php/`; Vitest tests in `client/src/**/tests/*.test.ts(x)`.

## Old code that remains

keep 0, port 3, rewrite 9, delete 3 (15 files in all). The folders are `client/src/boot`, `components`, `entwine`, `lib` and `plugins`. Nothing here was converted in E0f. Epics: delete E2 3; port E5 2, E6 1; rewrite E5 6, E6 3.

## Skills

Load the `js` skill before editing TypeScript or JavaScript, the `css` skill before editing styles, and the `php` and `phpunit` skills for PHP.

## Commands

Run commands as the root `CLAUDE.md` gives them; start with `node jig/bin/gate.mjs fast`.
