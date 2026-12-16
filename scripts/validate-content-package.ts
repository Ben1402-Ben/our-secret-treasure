import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateContentPackage } from '../src/lib/contentPackage';

const files =
  process.argv.slice(2).length > 0
    ? process.argv.slice(2)
    : ['content/demo-package-v1.json', 'content/alt-demo-package-v1.json'];

let hasFailure = false;

console.log('\n=== OUR SECRET TREASURE — Content Package Validator ===\n');

for (const file of files) {
  const fullPath = resolve(process.cwd(), file);
  try {
    const raw = JSON.parse(readFileSync(fullPath, 'utf8'));
    const result = validateContentPackage(raw);

    if (result.valid) {
      console.log(
        `  [PASS] ${file} (${result.summary.assets} assets, ${result.summary.items} items, ${result.summary.puzzles} puzzles)`
      );
    } else {
      hasFailure = true;
      console.error(`  [FAIL] ${file}`);
      for (const err of result.errors) {
        console.error(`         • ${err}`);
      }
    }
    for (const warn of result.warnings) {
      console.warn(`         ! ${warn}`);
    }
  } catch (err) {
    hasFailure = true;
    console.error(`  [FAIL] ${file}: ${(err as Error).message}`);
  }
}

console.log('');
if (hasFailure) {
  process.exit(1);
}
