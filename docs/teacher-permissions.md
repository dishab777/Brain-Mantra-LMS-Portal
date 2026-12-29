
# BrainMantra role permissions

| Operation | Admin | Teacher | Student |
|---|---|---|---|
| Manage accounts, academy settings and assignments | Academy-wide | Own display name and password | Own profile and password |
| Read courses | Academy-wide | Assigned courses | Published enrolled courses |
| Edit and publish course records | Academy-wide | — | — |
| Manage modules, lessons, resources and worksheets | Academy-wide | Assigned courses | Read eligible published content |
| Read student progress and attendance | Academy-wide | Current enrollments in assigned courses | Own academic records |
| Record attendance | Academy-wide | — | — |
| Create, publish or archive announcements | Academy-wide | — | — |
| Read announcements | Academy-wide | Active academy and assigned-course announcements | Active academy and enrolled-course announcements |
| Attempt worksheets | — | — | Eligible worksheets in enrolled courses |
| Review and evaluate submitted work | Academy-wide | Current enrollments in assigned courses | Own results and feedback |

The Admin settings page links to teacher account management. A course overview links
to the assignment form. Teacher accounts are created with trusted Supabase Auth
application metadata. The administrator finalizes the role on the newly created
profile. The account owner signs in with the registered address using
Google or the existing email-link flow. The account page can set a password after
a recent authenticated sign-in.

The trusted profile determines the current role and activation status. Each
teacher request also checks the current course assignment. Evaluation additionally
checks the student's current enrollment. Assignment changes and deactivation do
not rewrite attempt history. Private resources use time-limited signed URLs.
Subsequent link requests recheck the current course scope. An issued URL can
remain valid for up to 30 seconds.
