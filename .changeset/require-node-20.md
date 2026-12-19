---
"tagparse": major
---

Drop support for Node.js 18. tagparse now requires Node.js 20 or later (`engines.node` is `>=20.0.0`) and is tested on Node 20, 22, 24 and 26. The rendering API and the published ES2022 output are unchanged; if you are still on Node 18, stay on tagparse 2.x until you upgrade Node.
