# @cuewise/sync-engine

Maps domain entities to sync records, resolves conflicts and runs the enrol/pull/push cycle. It sits above `@cuewise/sync-client` (transport) and `@cuewise/crypto` (cipher).

Vocabulary: the **DK** (data key) seals every record and never leaves the device. The **MK** comes from the recovery code and is never stored. The **envelope** is the DK wrapped under the MK, stored opaquely on the server. No DK means a lost device (re-enrol); no envelope means a lost recovery path (regenerate).

- Conflict policy lives behind `ConflictStrategy`. Never inline last-write-wins at a call site.
- Sync metadata lives in `SyncMetadataStore`, never on `@cuewise/shared` entity types.
- A cycle that spans a round trip passes `update` a delta of what it owns, never the snapshot it held. The update chain is per instance, so it assumes one `SyncEngine` per `KeyValueStore`.
- Enqueue every ledger write synchronously after its cancel check. An `await` between the two lets a disable reset the ledger first.
- `armSyncPull` arms one wake. The host's `SchedulerHost.onFire` must call `engine.handlePullWake()` to keep polling. In the extension only the service worker holds the engine; the page forwards marks through `ChromeRuntimeSyncSink`.
- Build hosts with `createSyncEngine`, which also registers the engine as the store layer's sync sink.
