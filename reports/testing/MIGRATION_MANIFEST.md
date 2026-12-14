# Ordered migration manifest

Apply the bootstrap only to a new database or after separately verifying the migration history of an existing project. These SHA-256 values use UTF-8 without a BOM and LF line endings to make the manifest stable across checkouts.

Phase 3 restored all 14 local migration-history records from the offline database backup. The hosted project returned no recorded migrations. See the [catalog comparison](DATABASE_AUDIT.md#phase-3-catalog-and-recovery) before deciding how to adopt the hosted baseline.

| Order | Migration | SHA-256 |
| ---: | --- | --- |
| 1 | 20260806000000_bootstrap_techmon.sql | 1350893c0343a3c442a54ae2943686d79c69df926e62fa45c7927b801482b03f |
| 2 | 20261212113339_protect_profile_moderation_and_archives.sql | 0e3c1f5a25f33b7db58c4d70932fdddd2706feb316a99029dc3f798a5e58cdab |
| 3 | 20261212113709_make_message_attachments_private.sql | fb2384469daa71d57393f46512b725308263ad42d2c885404dcf008e70cb7149 |
| 4 | 20261212113840_restore_group_and_post_counts.sql | 2dbe91674b3204c2b04af255dd730e3869f65ac1d251e4ba018ec44129a41f74 |
| 5 | 20261212114316_constrain_group_memberships.sql | bd17368cc466f370a532e406755ed8aa618bf012b798462fb320896588355c17 |
| 6 | 20261212121058_queue_story_storage_cleanup.sql | 3db4a81dc770950ca62f48324ddbdb62d0a42060bf41b7a0da692bba47b7f3c9 |
| 7 | 20261212121102_reconcile_application_schema.sql | 076bce93eeb68108bc58b3d948831cf5c6aeac0f840bc0a1d6d322c825aff638 |
| 8 | 20261212121543_enforce_account_bans.sql | fd4c87b0778a25bef8a6480539d4c0e1c6bf1206e061f208d496f076848fdddf |
| 9 | 20261212121545_scope_message_and_notification_changes.sql | dae26c3a75a0cac584911a274492fb3ee3d4c07ca46929af008681d31644b48b |
| 10 | 20261212122427_enforce_media_bucket_limits.sql | 5f352df3a1332f7740d557da88805a5e911a144870fd5b4af853d697bbeae4ad |
| 11 | 20261212123523_reconcile_group_and_story_rows.sql | 3685e89e71494f72c4c2f92012aa0b1d710ec874c3aaa6ec52f69e8fa3b034b1 |
| 12 | 20261212124325_bind_notifications_to_authorized_events.sql | 74484a2e3c7618503d19346d67e853d0f8f51b4f8477fd94e2d444d4f91c074e |
| 13 | 20261212162418_fix_group_membership_removal.sql | 50252372f3eb517d64ece619972add2586ec4fc980e3b057d322a721ee9e6f0e |
| 14 | 20261212164021_index_messages_by_conversation_created_at.sql | 3f22d52a34c43ca2f6ed438e750bab9927fcb77999c91698a68b66c1bc1ef021 |
| 15 | 20261212170258_bound_group_member_count_visibility.sql | d36938cccca09ab55e2545b290e9df8f397efc81a13b9ec26ad351ddc1e0cf84 |
| 16 | 20261213111256_isolate_group_count_lookups.sql | f5e155f6927a2de79d023793654737a203a9227c70b6d6eef56bdb2ff3bbeaa3 |
| 17 | 20261213114513_allow_reading_expired_highlight_stories.sql | ffe6903494e52fe950175f5c2ce3016e118a2b10452c13fd58ff767455652be9 |
| 18 | 20261214173000_clean_orphan_message_attachments.sql | b724fd32dcd56aacba4f66bd9724cb44097f1d8fecd957e84da5a93ee41c37cc |
