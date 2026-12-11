import fs from 'node:fs';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lookup(data: unknown, expression: string): unknown[] {
  if (expression === '@') {
    return [data];
  }
  if (!isRecord(data)) {
    return [];
  }
  const match = expression.match(
    /^@\.(subscriptions|servers)(?:\[\*\])?(?:\.(id|protocol))?$/
  );
  if (match) {
    const value = data[match[1]];
    const values: unknown[] =
      expression.includes('[*]') && Array.isArray(value) ? value : [value];
    const key = match[2];
    return key
      ? values.map((entry) => (isRecord(entry) ? entry[key] : undefined))
      : values;
  }
  const field = expression.match(
    /^@\.(selected_server|original_outbound|xray_options|xray_baseline)$/
  );
  return field && Object.hasOwn(data, field[1]) ? [data[field[1]]] : [];
}

function jsonType(value: unknown) {
  if (value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return 'array';
  }
  const type = typeof value;
  return type === 'undefined' ? undefined : type;
}

const args = process.argv.slice(2);
const file = args[args.indexOf('-i') + 1];
const mode = args.includes('-t') ? '-t' : '-e';
const expression = args[args.indexOf(mode) + 1];
let data: unknown;
try {
  data = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch {
  process.exit(1);
}

const values = lookup(data, expression);
if (!values.length) {
  process.exit(1);
}
if (mode === '-t') {
  const types = values.map(jsonType).filter(Boolean);
  if (types.length) {
    console.log(types.join('\\ '));
  }
} else {
  for (const value of values) {
    console.log(typeof value === 'string' ? value : JSON.stringify(value));
  }
}
