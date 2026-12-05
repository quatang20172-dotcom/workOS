# M1 — Annotation metadata

No SQL applied, no new collection. Geometry remains x/y and region.width/height on review-comments. Website context is nested in the existing region JSON group as region.proof: pageUrl (HTTPS including path/query), preset, viewportWidth, manually recorded scrollY, optional PNG/JPEG data-URL attachment (1 MB file cap). Snapshot projects this nested value as Annot.proof; review RPC packs it back into region. The collection declares the nested JSON field so the payload engine retains it. Existing JSON document storage supports this without a table migration.

Future proposal, not implemented: move screenshots to scoped review-media uploads rather than repeating inline screenshot data, add per-user durable read receipts and structured mention references with notification delivery; transactionally append comments/replies and revision decisions to prevent concurrent lost replies and partially saved batches. No SQL should be applied from this batch.
