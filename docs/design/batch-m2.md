# M2 — Vector markup and mobile discussion

Keep the existing proof layout, typography and accent. Add a wrapping toolbar with 44px targets: pin, rectangle, arrow, pen, text and highlighter. Five fixed colours and stroke sizes retain consistent contrast. Every gesture has percentage inputs and an explicit add button. Vector geometry uses the 0–100 coordinate space; SVG paths are generated from validated points, never supplied markup. Each committed shape becomes one existing discussion annotation; its vector is nested in region.proof.shape so legacy projections retain it.

Mobile: open discussion as a modal bottom sheet with a backdrop, drag handle, expand/collapse, safe area and a bounded scrolling body. Close via button, Escape or browser Back; restore focus. Desktop retains the inline panel.

No dependencies, schema migrations or new collections. Keep AI output private until explicit approval; never call an agent from a public review token.
