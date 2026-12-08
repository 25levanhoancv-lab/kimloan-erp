// Use with queries where products is aliased as p.
export const skuOrder = `coalesce(substring(upper(p.sku) FROM '^[^0-9]+'),'') COLLATE "C",
  substring(p.sku FROM '[0-9]+')::numeric NULLS LAST,
  coalesce(substring(upper(p.sku) FROM '[0-9]+(.*)$'),'') COLLATE "C", p.sku COLLATE "C"`;
