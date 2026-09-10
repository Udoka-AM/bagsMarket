export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export function object(value: JsonValue): JsonObject | null {
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    return null;
  }

  return value;
}

export function array(value: JsonValue): JsonValue[] {
  return Array.isArray(value) ? value : [];
}

export function prop(source: JsonObject | null, key: string): JsonValue {
  return source?.[key] ?? null;
}

export function stringProp(source: JsonObject | null, key: string): string | null {
  const value = prop(source, key);
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function requiredStringProp(source: JsonObject | null, key: string, fallback: string): string {
  return stringProp(source, key) ?? fallback;
}

export function numberProp(source: JsonObject | null, key: string): number | null {
  const value = prop(source, key);

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

export function booleanProp(source: JsonObject | null, key: string): boolean {
  return prop(source, key) === true;
}

export function timestampProp(source: JsonObject | null, key: string): string | null {
  const value = numberProp(source, key);
  return value === null ? null : new Date(value * 1000).toISOString();
}
