#!/usr/bin/env node
// The review sign-off, on your machine, before you open the pull request.
// Usage: npm run review -- <pr-description.md>   (files = what your branch changes against origin/main)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkReview, requiredReviews } from './check-review.mjs';

const body = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : '';
const files = execFileSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const uncommitted = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
console.log(`changed files (committed, vs origin/main): ${files.length}${uncommitted ? ' — note: you also have uncommitted changes' : ''}`);
console.log(`reviews required: ${requiredReviews(files).join(', ') || 'none'}`);
if (!body) { console.log('no description given: write one from .github/pull_request_template.md and pass its path'); process.exit(1); }
const res = checkReview(body, files);
console.log(res.signedOff ? 'SIGNED OFF' : 'NOT SIGNED OFF\n' + res.problems.map(p => '  - ' + p).join('\n'));
process.exit(res.signedOff ? 0 : 1);
