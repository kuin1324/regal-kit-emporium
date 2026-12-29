- [x] Add admin parent-folder selection/drop, child-folder previews and ordered photo imports.
- [x] Make persisted imported products available in collections, details and ordering; verified with an actual temporary product and order, then cleaned up.
- [x] Add private availability/reply controls to shirt requests; verified real save and persistence after reload.
- [x] Test folder grouping, ordering, prices, access and the admin interaction; all 21 tests passed.
- [x] Add both checked email drafts and direct Outlook replies, with duplicate-send protection; deployed authentication/validation checked, UI send success simulated. Real Outlook delivery was not tested to avoid contacting customers.

- [x] Support a 10 GB total folder limit and per-product thumbnail changes; live small-folder import, stored photo bytes and collection display verified. A full 10 GB upload was not exercised.
- [x] Verify the hidden mobile admin access: seven quick top-left taps open /admin; admin sign-in remains required.

- [x] Refresh the open website after publishing, thumbnail changes and deletion; verified a real temporary import via direct viewing without reload, anonymous product/photo access and cleanup. All 26 tests passed.
