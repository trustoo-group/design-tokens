#!/usr/bin/env node
/**
 * build.mjs — Generate distributable files from token sources.
 *
 * Reads:  tokens/*.json
 * Writes:
 *   dist/tokens.json          merged JSON (all tokens, structured)
 *   dist/tokens.css           Tailwind v4 @theme block (CSS variables)
 *   dist/tokens.js            ES module exporting nested TS object
 *   dist/tokens.d.ts          TypeScript declarations
 *   dist/tokens-tailwind.css  CSS variables ready to import standalone
 *
 * Convention:
 *   - Source files in tokens/ are nested JSON objects
 *   - CSS variable names are flattened with `-` between keys
 *     (e.g. color.text-primary → --color-text-primary)
 *   - Typography 'size' + 'lineHeight' generate two CSS vars each:
 *     --text-display-1 and --text-display-1--line-height
 *
 * Use --verify to check tokens compile without writing files.
 */

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const TOKENS_DIR = join(__dirname, 'tokens')
const DIST_DIR = join(__dirname, 'dist')
const VERIFY_ONLY = process.argv.includes('--verify')

/**
 * Read all JSON files in tokens/ and merge them into one object.
 * Throws if two source files declare the same top-level key.
 */
async function readSources() {
  const files = (await readdir(TOKENS_DIR))
    .filter((f) => f.endsWith('.json'))
    .sort()

  const merged = {}
  for (const file of files) {
    const content = JSON.parse(await readFile(join(TOKENS_DIR, file), 'utf-8'))
    for (const key of Object.keys(content)) {
      if (key in merged) {
        throw new Error(
          `Duplicate token namespace "${key}" found in ${file} (already declared elsewhere).`,
        )
      }
      merged[key] = content[key]
    }
  }
  return merged
}

/**
 * Flatten a nested object into a list of CSS variable entries.
 * Handles typography specially: `{ size, lineHeight }` becomes two vars.
 *
 * Example input:
 *   { color: { brand: '#0b3b5a' } }
 * Example output:
 *   [{ name: '--color-brand', value: '#0b3b5a' }]
 */
function flattenToCssVars(obj, prefix = '') {
  const out = []
  for (const [key, value] of Object.entries(obj)) {
    const name = prefix ? `${prefix}-${key}` : key

    if (value && typeof value === 'object' && 'size' in value && 'lineHeight' in value) {
      // Typography entry — size + line-height, plus an optional letter-spacing.
      out.push({ name: `--${name}`, value: value.size })
      out.push({ name: `--${name}--line-height`, value: value.lineHeight })
      if ('letterSpacing' in value) {
        out.push({ name: `--${name}--letter-spacing`, value: value.letterSpacing })
      }
    } else if (value && typeof value === 'object') {
      out.push(...flattenToCssVars(value, name))
    } else {
      out.push({ name: `--${name}`, value: String(value) })
    }
  }
  return out
}

/**
 * Produce the Tailwind v4 @theme block — drop-in for global.css.
 */
function renderThemeBlock(cssVars) {
  const lines = cssVars.map(({ name, value }) => `  ${name}: ${value};`)
  return [
    '/* GENERATED — do not edit by hand.',
    ' * Source: @trustoo/design-tokens (tokens/*.json)',
    ' * Regenerate: npm run build (in design-tokens repo)',
    ' */',
    '@theme {',
    ...lines,
    '}',
    '',
  ].join('\n')
}

/**
 * Produce a standalone CSS file with :root { --vars }.
 * For consumers that don't use Tailwind v4 @theme.
 */
function renderStandaloneCss(cssVars) {
  const lines = cssVars.map(({ name, value }) => `  ${name}: ${value};`)
  return [
    '/* GENERATED — do not edit by hand.',
    ' * Source: @trustoo/design-tokens',
    ' */',
    ':root {',
    ...lines,
    '}',
    '',
  ].join('\n')
}

/**
 * Produce an ES module exporting the nested token tree as TRUSTOO.
 * Strapi-friendly: import { TRUSTOO } from '@trustoo/design-tokens'.
 */
function renderEsModule(tokens) {
  return [
    '// GENERATED — do not edit by hand.',
    "// Source: @trustoo/design-tokens (tokens/*.json)",
    '// Regenerate: npm run build (in design-tokens repo)',
    '',
    'export const TRUSTOO = ' + JSON.stringify(tokens, null, 2) + ' ;',
    '',
    'export default TRUSTOO;',
    '',
  ].join('\n')
}

/**
 * Produce a TypeScript declaration file for the exported tokens.
 * Strong typing helps Strapi/Astro callers (autocomplete in VSCode).
 */
function renderTypeDeclarations(tokens) {
  // Build a literal type tree from the runtime structure.
  function typeOf(val) {
    if (val === null) return 'null'
    if (typeof val === 'number') return 'number'
    if (typeof val === 'string') return 'string'
    if (Array.isArray(val)) return `${typeOf(val[0])}[]`
    if (typeof val === 'object') {
      const entries = Object.entries(val).map(
        ([k, v]) => `  ${JSON.stringify(k)}: ${typeOf(v)};`,
      )
      return `{\n${entries.join('\n')}\n}`
    }
    return 'unknown'
  }

  const treeType = typeOf(tokens)
  return [
    '// GENERATED — do not edit by hand.',
    '// Source: @trustoo/design-tokens',
    '',
    `export declare const TRUSTOO: ${treeType.replace(/^/gm, '')};`,
    'export default TRUSTOO;',
    '',
  ].join('\n')
}

async function main() {
  console.log(`📦 Building @trustoo/design-tokens${VERIFY_ONLY ? ' (verify only)' : ''}...`)

  const tokens = await readSources()
  const cssVars = flattenToCssVars(tokens)

  console.log(`   ✓ ${Object.keys(tokens).length} namespaces`)
  console.log(`   ✓ ${cssVars.length} CSS variables`)

  if (VERIFY_ONLY) {
    console.log('✅ Verify passed — no files written.')
    return
  }

  await mkdir(DIST_DIR, { recursive: true })

  const jsonOut = JSON.stringify(tokens, null, 2) + '\n'
  const themeOut = renderThemeBlock(cssVars)
  const standaloneCssOut = renderStandaloneCss(cssVars)
  const esmOut = renderEsModule(tokens)
  const dtsOut = renderTypeDeclarations(tokens)

  await Promise.all([
    writeFile(join(DIST_DIR, 'tokens.json'), jsonOut),
    writeFile(join(DIST_DIR, 'tokens.css'), themeOut),
    writeFile(join(DIST_DIR, 'tokens-tailwind.css'), standaloneCssOut),
    writeFile(join(DIST_DIR, 'tokens.js'), esmOut),
    writeFile(join(DIST_DIR, 'tokens.d.ts'), dtsOut),
  ])

  console.log('✅ Build complete:')
  console.log('   dist/tokens.json')
  console.log('   dist/tokens.css           (Tailwind v4 @theme)')
  console.log('   dist/tokens-tailwind.css  (standalone :root)')
  console.log('   dist/tokens.js            (ESM)')
  console.log('   dist/tokens.d.ts          (TypeScript types)')
}

main().catch((err) => {
  console.error('❌ Build failed:', err.message)
  process.exit(1)
})
