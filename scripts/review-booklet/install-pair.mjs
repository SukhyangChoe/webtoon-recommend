import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PAIR_COMIC_JOBS } from './pair-comics.mjs';

const [key, source] = process.argv.slice(2);
const job = PAIR_COMIC_JOBS.find(job => job.key === key);
if (!job || !source) throw Error('Expected episode key and generated image path');
const info = await sharp(source).metadata();
if (!info.width || !info.height || Math.abs(info.width / info.height - 1) > .03) throw Error('Expected square four-panel image');
await fs.mkdir(path.dirname(job.path), { recursive: true });
await sharp(source).resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toFile(job.path);
await fs.mkdir('.qa-tmp/review-booklet', { recursive: true });
await fs.writeFile(`.qa-tmp/review-booklet/${key}.json`, JSON.stringify({ source, path: job.path, panels: job.panels }));
console.log(JSON.stringify({ key, path: job.path, bytes: (await fs.stat(job.path)).size }));
