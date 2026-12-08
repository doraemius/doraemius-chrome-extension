# Privacy review (never omittable when required)

Promises: docs/PROMISES.md.
- [ ] No network API, remote resource, `eval`, or new permission (guards pass without new allow comments).
- [ ] Nothing new stored, or the storage is described in docs/privacy.md.
- [ ] Exports still redact embedded IPs; no cookies, form values or request bodies are read.
- [ ] AI info still only targets on-device AI.
- [ ] docs/privacy.md and docs/PROMISES.md updated together if anything above changed.
