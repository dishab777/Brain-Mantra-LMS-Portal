# Teacher records and access

The application has Admin and Student portals. Teacher profiles and course assignments
are retained for administration and historical relationships; they do not grant access
to a separate portal or to academic management. A signed-in teacher sees an account
status page and can sign out. Administrators manage course content and evaluations.

The `admin_only_academic_operations` migration removes teacher-based academic access
without deleting accounts, assignments, submissions, or results. Reinstating teacher
access would require a separately reviewed authorization change.
