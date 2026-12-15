/** Map MongoDB lean documents to SQLite-shaped API rows (`id` instead of `_id`). */
export function mapDoc(doc: Record<string, unknown> | null | undefined): Record<string, any> | null {
  if (!doc) return null;
  const { _id, __v, ...rest } = doc;
  if (_id === undefined) return rest as Record<string, any>;
  return { ...rest, id: String(_id) } as Record<string, any>;
}

export function mapDocs(docs: Array<Record<string, unknown>>): Array<Record<string, any>> {
  return docs.map((d) => mapDoc(d)!);
}

/** Merge mapped document fields with extra API fields (keeps `Record<string, any>` typing). */
export function withDoc(
  doc: Record<string, unknown> | null | undefined,
  extra: Record<string, any> = {}
): Record<string, any> {
  return { ...(mapDoc(doc) ?? {}), ...extra };
}