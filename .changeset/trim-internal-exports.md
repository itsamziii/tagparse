---
"tagparse": major
---

Stop exporting the lexer internals: `Lexer`, `Stream`, `TokenKindValues`, `NodeKindValues` and the `Token` and `TokenKind` types. They were never documented and only served the parser. To check a node's kind, compare `node.kind` with its string, such as `"Tag"`; the `NodeKind` type is still exported.
