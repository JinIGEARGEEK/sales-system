// pnpm rules:sync: copy the API's generated rules contract
// (sales-system-api/contracts/rules.json) to contracts/api-rules.json, which
// tests/contracts/apiRules.nuxt.spec.ts checks the frontend's hand-kept
// mirrors against. Looks for a sibling ../sales-system-api checkout, or
// SALES_SYSTEM_API_DIR. Regenerate the API copy first if its rules changed:
//   cd ../sales-system-api && go run ./cmd/rules-contract > contracts/rules.json
import { copyFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const apiDir = resolve(root, process.env.SALES_SYSTEM_API_DIR || '../sales-system-api')
const source = resolve(apiDir, 'contracts/rules.json')
const target = resolve(root, 'contracts/api-rules.json')

if (!existsSync(source)) {
  console.error(`rules:sync: ${source} not found.\n`
    + 'Check out sales-system-api next to this repo (../sales-system-api) or set SALES_SYSTEM_API_DIR to its path,\n'
    + 'and generate the file there with: go run ./cmd/rules-contract > contracts/rules.json')
  process.exit(1)
}
copyFileSync(source, target)
console.log(`rules:sync: copied ${source} -> contracts/api-rules.json`)
