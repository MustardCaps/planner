# Company plug-ins

Put code here only if the built-in adapters can't do what {{Company}} needs: a storage adapter for
an in-house data platform, a directory lookup, a holiday list. Each plug-in default-exports its
extension points, and `planner.config.json` lists the file under `plugins`:

```js
export default {
  storage: { 'our-platform': (options) => new OurPlatformStorage(options) },
};
```

Every plug-in must pass the contract suite for its kind (see `docs/adapters.md`).
Anything written here stays in this repo: changes flow from the core to {{Company}}, never back.
