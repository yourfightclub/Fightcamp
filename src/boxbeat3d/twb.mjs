import { compile } from '/opt/npm-tools/node_modules/tailwindcss/dist/lib.mjs';
import fs from 'fs';
const src = fs.readFileSync('/home/claude/gh/app.jsx','utf8');
const cands = new Set(src.split(/[\s'"`{}()<>,;=+]+/).filter(x=>x && x.length<80));
const input = `@import "tailwindcss";
@theme { --color-bg:#141414; --color-card:#1f1f1f; --color-sheet:#1c1c1e; --color-hot:#e8410c; --color-vio:#8b5cf6; --font-sans: Inter,-apple-system,system-ui,sans-serif; }`;
const c = await compile(input, { base: '/opt/npm-tools/node_modules/tailwindcss', loadStylesheet: async (id, base) => ({ path: '/opt/npm-tools/node_modules/tailwindcss/index.css', base, content: fs.readFileSync('/opt/npm-tools/node_modules/tailwindcss/index.css','utf8') }) });
fs.writeFileSync('/home/claude/gh/tw.css', c.build([...cands]));
