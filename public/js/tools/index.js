// Tool registry: each tool is a plain definition object (see workspace.js for the contract).
import converter from './converter.js';
import writing from './writing.js';
import reading from './reading.js';
import create from './create.js';
import classroom from './classroom.js';
import text from './text.js';
import { tr } from '../i18n.js';

export const tools = [...converter, ...writing, ...reading, ...create, ...classroom, ...text];

const byId = new Map(tools.map((x) => [x.id, x]));
export const toolById = (id) => byId.get(id);

export function searchTools(query, category = 'all') {
  const q = String(query || '').trim().toLowerCase();
  return tools.filter((tool) => {
    if (category !== 'all' && tool.category !== category) return false;
    if (!q) return true;
    const hay = [tool.name.en, tool.name.ar, tool.desc.en, tool.desc.ar, tool.keywords || ''].join(' ').toLowerCase();
    return q.split(/\s+/).every((part) => hay.includes(part));
  });
}
export { tr };
