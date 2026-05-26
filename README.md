# @trustoo/design-tokens

Single source of truth for Trustoo's design language. Used by:

- **trustoo-website-astro** — site marketing (consumes `dist/tokens.css`)
- **trustoo-strapi-cms** — admin CKEditor styles (consumes `dist/tokens.js`)
- **trustoo-app** — main SaaS app (consumes `dist/tokens.css`)
- *future:* trustoo-inspection-app, etc.

---

## What's a token?

A token is a **named design decision**. Examples:

- `color.brand` = `#0b3b5a` (the Trustoo navy)
- `text.display-1.size` = `2.5rem` (hero title size)
- `radius.sm` = `0.75rem` (small rounding for buttons/cards)
- `breakpoint.md` = `1024px` (tablet threshold)

Changing a token in this repo propagates to every consumer the next time they install — no manual sync needed.

---

## Repo structure
tokens/                source files (JSON), one per category
colors.json
typography.json
layout.json
spacing.json
radii.json
z-index.json
breakpoints.json
dist/                  generated files (gitignored, built on install)
tokens.json          all tokens merged
tokens.css           Tailwind v4 @theme block (drop into global.css)
tokens-tailwind.css  standalone :root { --vars } for non-Tailwind consumers
tokens.js            ESM export — import { TRUSTOO } from '@trustoo/design-tokens'
tokens.d.ts          TypeScript declarations
build.mjs              the build script

---

## How to use

### In `trustoo-website-astro` (Tailwind v4)

In `src/styles/global.css`:

```css
@import 'tailwindcss';
@import '@trustoo/design-tokens/css';

/* your fonts, layers, utilities, etc. */
```

Tailwind v4 picks up the `@theme` declarations and generates utility classes (`bg-brand`, `text-text-primary`, etc.) automatically.

### In `trustoo-strapi-cms` (CKEditor styles)

In `src/admin/ckeditor/tokens.js`:

```js
import { TRUSTOO } from '@trustoo/design-tokens'

export { TRUSTOO }
```

Then in `styles.js`:

```js
import { TRUSTOO } from './tokens'

export const trustooEditorStyles = css`
  .ck-editor__editable {
    color: ${TRUSTOO.color.brand};
    font-size: ${TRUSTOO.text['body'].size};
    line-height: ${TRUSTOO.text['body'].lineHeight};
  }
`
```

### In any TS / JS project

```ts
import { TRUSTOO } from '@trustoo/design-tokens'

console.log(TRUSTOO.color.brand) // '#0b3b5a'
console.log(TRUSTOO.text['display-1'].size) // '2.5rem'
console.log(TRUSTOO.breakpoint.md) // '1024px'
```

---

## How to modify a token

1. Edit the relevant `tokens/*.json` file
2. Commit + push
3. In each consumer repo: `npm update @trustoo/design-tokens`
4. (Optional) tag a new version here for reproducibility

Example: changing the brand navy from `#0b3b5a` to `#0a3550`:

```diff
// tokens/colors.json
-    "brand": "#0b3b5a",
+    "brand": "#0a3550",
```

Push, then in each consumer:

```bash
npm update @trustoo/design-tokens
npm run dev
```

The change applies everywhere instantly.

---

## How to add a new token

1. Decide which category file it belongs to (`colors.json`, `layout.json`, etc.)
2. Add the key/value pair following the existing nesting
3. Run `npm run build` locally to verify it compiles
4. Commit + push

Naming conventions:

- Colors: `color.{role}` (`color.brand`) or `color.{role}-{variant}` (`color.text-muted`)
- Typography: `text.{name}.size` + `text.{name}.lineHeight`
- Radii: `radius.{size}` (`radius.sm`, `radius.lg`)
- Spacing: bare key (`rhythm`)
- Z-index: `z.{role}` (`z.modal`, `z.sticky`)

---

## How to install in a consumer repo

```bash
npm install git+https://github.com/trustoo-group/design-tokens.git
```

This runs `build.mjs` automatically via `postinstall`, populating `node_modules/@trustoo/design-tokens/dist/`.

To pin to a specific commit/tag for reproducibility:

```bash
npm install git+https://github.com/trustoo-group/design-tokens.git#v0.1.0
```

---

## Local development workflow

If you want to test changes before pushing:

```bash
# In design-tokens
npm install   # only needed once
npm run build # regenerates dist/

# In a consumer repo (e.g. trustoo-website-astro)
npm install /Users/you/path/to/design-tokens
```

Or use `npm link` for bi-directional live updates.

---

## CI

The GitHub Actions workflow (`.github/workflows/build.yml`) verifies that `npm run build` succeeds on every push. It does NOT publish anything — consumers install directly from Git.

---

## Why not Style Dictionary / Theo / Tokens Studio?

We considered these tools. For a 40-token system used by 3-4 repos, they add more complexity than value. The current approach:

- One JSON file per category (modular, diff-friendly)
- One small build script (~150 lines, no dependencies)
- Generated outputs match exactly what each consumer needs

When/if the system grows past ~150 tokens or we need transforms (e.g. RGB→HSL conversions, opacity variants), we'll reconsider.

---

## Versioning

- `0.x.y` — pre-1.0, breaking changes possible between minor versions
- `1.x.y` and beyond — semver
  - **Patch** (`x.y.Z`): token value change (e.g. brand color tweak)
  - **Minor** (`x.Y.z`): new tokens added, no removals
  - **Major** (`X.y.z`): tokens renamed or removed (consumers must update)

Tag releases with `git tag v0.1.0 && git push --tags` so consumers can pin to a version.
