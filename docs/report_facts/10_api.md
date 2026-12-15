# 10. Danh mục API từ OpenAPI (trích xuất 2026-12-15 16:16:51 +07:00)

Nguồn: `docs/report_facts/openapi.json` (tổng **464** operations trên **394** paths).

## Thống kê theo nhóm (`tag`)
| Nhóm | Số endpoint |
|---|---|
| `documents` | 38 |
| `admin` | 36 |
| `curriculum` | 29 |
| `ai` | 28 |
| `flashcards` | 25 |
| `personalization` | 25 |
| `code` | 24 |
| `quiz` | 23 |
| `essays` | 19 |
| `study` | 19 |
| `programs` | 17 |
| `roadmap` | 17 |
| `users` | 14 |
| `fields` | 13 |
| `forum` | 12 |
| `gamification` | 11 |
| `auth` | 10 |
| `career` | 10 |
| `placement` | 10 |
| `courses` | 9 |
| `untagged` | 8 |
| `analytics` | 7 |
| `groups` | 7 |
| `notifications` | 7 |
| `pomodoro` | 7 |
| `calendar` | 6 |
| `contributions` | 6 |
| `knowledge-graph` | 5 |
| `notes` | 4 |
| `surveys` | 4 |
| `stub` | 3 |
| `learning-events` | 3 |
| `search` | 3 |
| `dashboard` | 2 |
| `judge` | 2 |
| `teachers` | 1 |

## Danh sách đầy đủ
| Method | Path | Tag | Mô tả |
|---|---|---|---|
| `GET` | `/` | `untagged` | Root |
| `GET` | `/api/v1/admin/ai/config` | `admin` | Get Ai Config |
| `PUT` | `/api/v1/admin/ai/config` | `admin` | Save Ai Config |
| `POST` | `/api/v1/admin/ai/config/impact` | `admin` | Estimate Ai Config Impact |
| `POST` | `/api/v1/admin/ai/config/restore-defaults` | `admin` | Restore Ai Config Defaults |
| `GET` | `/api/v1/admin/ai/cost-analytics` | `admin` | Get Ai Cost Analytics |
| `GET` | `/api/v1/admin/ai/usage-logs` | `admin` | Get Admin Ai Usage Logs |
| `POST` | `/api/v1/admin/ai/users/{id}/reveal` | `admin` | Reveal Top User Identity |
| `GET` | `/api/v1/admin/audit` | `admin` | List Audit |
| `GET` | `/api/v1/admin/audit/export.csv` | `admin` | Export Audit Csv |
| `GET` | `/api/v1/admin/courses` | `admin` | List Courses |
| `DELETE` | `/api/v1/admin/courses/{course_id}` | `admin` | Delete Course |
| `POST` | `/api/v1/admin/courses/{course_id}/concepts` | `admin` | Assign Course Concepts |
| `GET` | `/api/v1/admin/data-health` | `admin` | Get Admin Data Health |
| `POST` | `/api/v1/admin/data-restore/jobs` | `admin` | Start Restore |
| `GET` | `/api/v1/admin/data-restore/jobs/{job_id}` | `admin` | Get Restore Job |
| `GET` | `/api/v1/admin/data-restore/snapshots` | `admin` | List Snapshots |
| `POST` | `/api/v1/admin/evaluation/run` | `admin` | Run Rag Evaluation |
| `GET` | `/api/v1/admin/evaluation/runs` | `admin` | List Rag Runs |
| `GET` | `/api/v1/admin/evaluation/runs/{run_id}/export` | `admin` | Export Rag Run |
| `GET` | `/api/v1/admin/evaluation/sus` | `admin` | Get Admin Sus Summary |
| `GET` | `/api/v1/admin/fields` | `fields` | List Admin Fields |
| `GET` | `/api/v1/admin/fields/{code}` | `fields` | Get Admin Field Detail |
| `PUT` | `/api/v1/admin/fields/{code}` | `fields` | Update Admin Field |
| `GET` | `/api/v1/admin/fields/{code}/analytics` | `fields` | Get Field Analytics |
| `POST` | `/api/v1/admin/fields/{code}/modules` | `fields` | Add Module To Field |
| `DELETE` | `/api/v1/admin/fields/{code}/modules/{module_code}` | `fields` | Remove Module From Field |
| `PUT` | `/api/v1/admin/fields/{code}/prerequisites` | `fields` | Update Field Prerequisites |
| `POST` | `/api/v1/admin/fields/{code}/publish` | `fields` | Publish Field Version |
| `POST` | `/api/v1/admin/fields/{code}/reorder` | `fields` | Reorder Field Modules |
| `POST` | `/api/v1/admin/fields/{code}/revert/{version}` | `fields` | Revert Field Version |
| `GET` | `/api/v1/admin/fields/{code}/students` | `fields` | List Field Students |
| `GET` | `/api/v1/admin/jobs` | `admin` | List Processing Jobs |
| `POST` | `/api/v1/admin/jobs/{id}/trigger` | `stub` | Stub Admin Post Admin Jobs Id Trigger |
| `DELETE` | `/api/v1/admin/jobs/{job_id}` | `admin` | Cancel Processing Job |
| `POST` | `/api/v1/admin/jobs/{job_id}/cancel` | `admin` | Cancel Processing Job |
| `POST` | `/api/v1/admin/jobs/{job_id}/retry` | `admin` | Retry Processing Job |
| `GET` | `/api/v1/admin/logs/export.csv` | `admin` | Export System Logs Csv |
| `PUT` | `/api/v1/admin/onboarding-settings` | `fields` | Update Onboarding Settings |
| `GET` | `/api/v1/admin/pending-students` | `admin` | List Pending Students |
| `GET` | `/api/v1/admin/programs/{code}` | `programs` | Admin Get Program |
| `PUT` | `/api/v1/admin/programs/{code}/courses/{course_id}` | `programs` | Admin Update Program Course |
| `PUT` | `/api/v1/admin/programs/{code}/elective-groups/{group_id}` | `programs` | Admin Update Elective Group |
| `POST` | `/api/v1/admin/programs/{code}/import/apply` | `programs` | Admin Import Apply |
| `POST` | `/api/v1/admin/programs/{code}/import/preview` | `programs` | Admin Import Preview |
| `POST` | `/api/v1/admin/programs/{code}/publish` | `programs` | Admin Publish Program |
| `POST` | `/api/v1/admin/programs/{code}/revert/{version}` | `programs` | Admin Revert Program |
| `GET` | `/api/v1/admin/search/students` | `admin` | Search Students |
| `POST` | `/api/v1/admin/students/{user_id}/path-overrides` | `fields` | Create Student Path Override |
| `GET` | `/api/v1/admin/system/youtube-status` | `admin` | Get System Youtube Status |
| `GET` | `/api/v1/admin/users` | `admin` | List Users |
| `POST` | `/api/v1/admin/users/import-csv` | `admin` | Import Csv |
| `GET` | `/api/v1/admin/users/{user_id}` | `admin` | Get User |
| `POST` | `/api/v1/admin/users/{user_id}/approve` | `admin` | Approve User |
| `POST` | `/api/v1/admin/users/{user_id}/assign` | `admin` | Assign Teacher |
| `POST` | `/api/v1/admin/users/{user_id}/reset-password` | `admin` | Reset User Password |
| `PATCH` | `/api/v1/admin/users/{user_id}/role` | `admin` | Update User Role |
| `POST` | `/api/v1/admin/users/{user_id}/toggle-status` | `admin` | Toggle User Status |
| `GET` | `/api/v1/ai/cache` | `ai` | List Cache Entries |
| `POST` | `/api/v1/ai/chat` | `ai` | Send Message |
| `GET` | `/api/v1/ai/config` | `stub` | Stub Ai Get Ai Config |
| `PATCH` | `/api/v1/ai/config` | `stub` | Stub Ai Patch Ai Config |
| `GET` | `/api/v1/ai/conversations` | `ai` | List Conversations |
| `POST` | `/api/v1/ai/conversations` | `ai` | Create Conversation |
| `GET` | `/api/v1/ai/conversations/{conversation_id}` | `ai` | Get Conversation |
| `PATCH` | `/api/v1/ai/conversations/{conversation_id}` | `ai` | Update Conversation |
| `DELETE` | `/api/v1/ai/conversations/{conversation_id}` | `ai` | Delete Conversation |
| `POST` | `/api/v1/ai/conversations/{conversation_id}/pin` | `ai` | Toggle Pin Conversation |
| `POST` | `/api/v1/ai/document-content` | `ai` | Query Document Content |
| `POST` | `/api/v1/ai/escalations` | `ai` | Escalate To Teacher |
| `GET` | `/api/v1/ai/faq` | `ai` | Get Faq Entries |
| `GET` | `/api/v1/ai/forum-threads` | `ai` | List Forum Threads |
| `POST` | `/api/v1/ai/messages` | `ai` | Send Message |
| `POST` | `/api/v1/ai/messages/{message_id}/faq` | `ai` | Save As Faq |
| `POST` | `/api/v1/ai/messages/{message_id}/feedback` | `ai` | Send Feedback |
| `POST` | `/api/v1/ai/messages/{message_id}/report` | `ai` | Report Answer |
| `POST` | `/api/v1/ai/quick-suggestions` | `ai` | Find Quick Suggestions |
| `GET` | `/api/v1/ai/quota` | `ai` | Get Quota |
| `GET` | `/api/v1/ai/quota/state` | `ai` | Get Quota State |
| `GET` | `/api/v1/ai/saving-tip` | `ai` | Get Saving Tip |
| `POST` | `/api/v1/ai/similar-questions` | `ai` | Find Similar Questions |
| `GET` | `/api/v1/ai/suggestions` | `ai` | Get Suggestions |
| `GET` | `/api/v1/ai/teacher-inbox` | `ai` | List Teacher Inbox |
| `POST` | `/api/v1/ai/teacher-inbox/{item_id}/answer` | `ai` | Answer Teacher Inbox |
| `POST` | `/api/v1/ai/teacher-inbox/{item_id}/assign` | `ai` | Assign Teacher Inbox |
| `PATCH` | `/api/v1/ai/teacher-inbox/{item_id}/status` | `ai` | Update Teacher Inbox Status |
| `GET` | `/api/v1/ai/usage-logs` | `ai` | List Usage Logs |
| `GET` | `/api/v1/ai/usage/my` | `ai` | Get My Usage |
| `GET` | `/api/v1/analytics/assigned-classes` | `analytics` | Get Assigned Classes |
| `GET` | `/api/v1/analytics/class` | `analytics` | Get Class Analytics |
| `GET` | `/api/v1/analytics/class/activity` | `analytics` | Get Class Activity |
| `GET` | `/api/v1/analytics/evaluation` | `analytics` | Get Evaluation Report |
| `GET` | `/api/v1/analytics/student-risks` | `analytics` | Get Student Risks |
| `GET` | `/api/v1/analytics/student-risks/export-csv` | `analytics` | Export Student Risks Csv |
| `GET` | `/api/v1/analytics/student-risks/{student_id}` | `analytics` | Get Student Risk Detail |
| `POST` | `/api/v1/auth/change-password` | `auth` | Change Password |
| `GET` | `/api/v1/auth/devices` | `auth` | List Devices |
| `DELETE` | `/api/v1/auth/devices/{device_id}` | `auth` | Revoke Device |
| `POST` | `/api/v1/auth/forgot-password` | `auth` | Forgot Password |
| `POST` | `/api/v1/auth/login` | `auth` | Login |
| `POST` | `/api/v1/auth/logout` | `auth` | Logout |
| `GET` | `/api/v1/auth/me` | `auth` | Me |
| `POST` | `/api/v1/auth/refresh` | `auth` | Refresh |
| `POST` | `/api/v1/auth/register` | `auth` | Register |
| `POST` | `/api/v1/auth/reset-password` | `auth` | Reset Password |
| `GET` | `/api/v1/calendar/deadlines` | `calendar` | Get Deadlines |
| `GET` | `/api/v1/calendar/events` | `calendar` | List Events |
| `POST` | `/api/v1/calendar/events` | `calendar` | Create Event |
| `PATCH` | `/api/v1/calendar/events/{event_id}` | `calendar` | Update Event |
| `DELETE` | `/api/v1/calendar/events/{event_id}` | `calendar` | Delete Event |
| `GET` | `/api/v1/calendar/export.ics` | `calendar` | Export Ics |
| `GET` | `/api/v1/career/advisor-summary` | `career` | Get Advisor Summary |
| `GET` | `/api/v1/career/matches` | `career` | Get Matches |
| `GET` | `/api/v1/career/survey` | `career` | Get Survey |
| `PUT` | `/api/v1/career/survey` | `career` | Save Survey |
| `DELETE` | `/api/v1/career/survey` | `career` | Reset Survey |
| `GET` | `/api/v1/career/survey/questions` | `career` | Get Survey Questions |
| `POST` | `/api/v1/career/survey/submit` | `career` | Submit Survey |
| `GET` | `/api/v1/career/tracks` | `career` | List Tracks |
| `GET` | `/api/v1/career/tracks/{track_id}` | `career` | Get Track Detail |
| `POST` | `/api/v1/career/tracks/{track_id}/roadmap` | `career` | Create Roadmap For Track |
| `POST` | `/api/v1/code/explain-error` | `code` | Post Explain Error |
| `POST` | `/api/v1/code/judge/run` | `code` | Post Run Code |
| `POST` | `/api/v1/code/judge/submit` | `code` | Post Submit Code |
| `GET` | `/api/v1/code/playground/draft` | `code` | Get Playground Draft |
| `PUT` | `/api/v1/code/playground/draft` | `code` | Put Playground Draft |
| `GET` | `/api/v1/code/problems` | `code` | Get Problems |
| `POST` | `/api/v1/code/problems` | `code` | Post Problems |
| `GET` | `/api/v1/code/problems/slug/{id}` | `code` | Get Problem By Slug |
| `GET` | `/api/v1/code/problems/{id}` | `code` | Get Problem Detail |
| `PATCH` | `/api/v1/code/problems/{id}` | `code` | Patch Problem |
| `DELETE` | `/api/v1/code/problems/{id}` | `code` | Delete Problem |
| `GET` | `/api/v1/code/problems/{id}/draft` | `code` | Get Code Draft |
| `PUT` | `/api/v1/code/problems/{id}/draft` | `code` | Put Code Draft |
| `DELETE` | `/api/v1/code/problems/{id}/draft` | `code` | Delete Code Draft |
| `POST` | `/api/v1/code/problems/{id}/hints` | `code` | Post Unlock Hint |
| `GET` | `/api/v1/code/problems/{id}/solution` | `code` | Get Solution |
| `GET` | `/api/v1/code/problems/{id}/submissions` | `code` | Get Problem Submissions |
| `GET` | `/api/v1/code/problems/{id}/teacher` | `code` | Get Problem Teacher |
| `POST` | `/api/v1/code/run` | `code` | Post Run Code |
| `GET` | `/api/v1/code/submissions` | `code` | Get All Submissions |
| `GET` | `/api/v1/code/submissions/{id}` | `code` | Get Submission Detail |
| `POST` | `/api/v1/code/submit` | `code` | Post Submit Code |
| `GET` | `/api/v1/code/suggested-problem` | `code` | Get Suggested Problem |
| `GET` | `/api/v1/code/summary` | `code` | Get Code Summary |
| `GET` | `/api/v1/contributions` | `contributions` | List Contributions |
| `POST` | `/api/v1/contributions` | `contributions` | Create Contribution |
| `POST` | `/api/v1/contributions/{contribution_id}/approve` | `contributions` | Approve Contribution |
| `POST` | `/api/v1/contributions/{contribution_id}/rate` | `contributions` | Rate |
| `POST` | `/api/v1/contributions/{contribution_id}/reject` | `contributions` | Reject Contribution |
| `POST` | `/api/v1/contributions/{contribution_id}/revision` | `contributions` | Request Revision |
| `GET` | `/api/v1/courses` | `courses` | List Courses |
| `GET` | `/api/v1/courses/enrolled/me` | `courses` | Get Enrolled Courses |
| `GET` | `/api/v1/courses/progress/me` | `courses` | Get My Course Progress |
| `GET` | `/api/v1/courses/{course_id}` | `courses` | Get Course By Id |
| `GET` | `/api/v1/courses/{course_id}/chapters` | `courses` | Get Course Chapters |
| `GET` | `/api/v1/courses/{course_id}/progress` | `courses` | Get Course Progress |
| `GET` | `/api/v1/curriculum/bank/search` | `curriculum` | Search Practice Bank |
| `POST` | `/api/v1/curriculum/enrollments` | `curriculum` | Enroll Track |
| `GET` | `/api/v1/curriculum/enrollments/me` | `curriculum` | List My Enrollments |
| `PATCH` | `/api/v1/curriculum/enrollments/{enrollment_id}` | `curriculum` | Patch Enrollment |
| `POST` | `/api/v1/curriculum/enrollments/{enrollment_id}/generate` | `curriculum` | Generate Curriculum Roadmap |
| `GET` | `/api/v1/curriculum/enrollments/{enrollment_id}/graph` | `curriculum` | Get Enrollment Graph |
| `GET` | `/api/v1/curriculum/enrollments/{enrollment_id}/modules/{module_code}/preferences` | `curriculum` | Get User Module Preferences |
| `PUT` | `/api/v1/curriculum/enrollments/{enrollment_id}/modules/{module_code}/preferences` | `curriculum` | Update User Module Preferences |
| `GET` | `/api/v1/curriculum/enrollments/{enrollment_id}/weeks` | `curriculum` | List Enrollment Weeks |
| `GET` | `/api/v1/curriculum/enrollments/{enrollment_id}/weeks/{week_no}` | `curriculum` | Get Week Detail |
| `POST` | `/api/v1/curriculum/items/{item_id}/complete` | `curriculum` | Complete Item |
| `GET` | `/api/v1/curriculum/library/search` | `curriculum` | Search Learning Library |
| `GET` | `/api/v1/curriculum/me/progress` | `curriculum` | Get My Overall Progress |
| `GET` | `/api/v1/curriculum/modules` | `curriculum` | List Curriculum Modules |
| `GET` | `/api/v1/curriculum/modules/{module_code}/editor` | `curriculum` | Get Module Editor Data |
| `POST` | `/api/v1/curriculum/modules/{module_code}/items` | `curriculum` | Create Curriculum Item |
| `PATCH` | `/api/v1/curriculum/modules/{module_code}/items/{item_id}` | `curriculum` | Update Curriculum Item |
| `DELETE` | `/api/v1/curriculum/modules/{module_code}/items/{item_id}` | `curriculum` | Delete Curriculum Item |
| `POST` | `/api/v1/curriculum/modules/{module_code}/publish` | `curriculum` | Publish Curriculum Version |
| `PUT` | `/api/v1/curriculum/modules/{module_code}/reorder` | `curriculum` | Reorder Curriculum Items |
| `GET` | `/api/v1/curriculum/modules/{module_code}/resources` | `curriculum` | Get Module Resources |
| `POST` | `/api/v1/curriculum/modules/{module_code}/rollback/{version_id}` | `curriculum` | Rollback Curriculum Version |
| `GET` | `/api/v1/curriculum/modules/{module_code}/versions` | `curriculum` | List Curriculum Versions |
| `POST` | `/api/v1/curriculum/placement/accept` | `curriculum` | Accept Placement Decision |
| `POST` | `/api/v1/curriculum/placement/evaluate` | `curriculum` | Evaluate Placement |
| `GET` | `/api/v1/curriculum/placement/questions` | `curriculum` | Get Placement Questions |
| `GET` | `/api/v1/curriculum/resource-sets/{set_id}/units` | `curriculum` | Get Resource Set Units |
| `GET` | `/api/v1/curriculum/tracks` | `curriculum` | List Tracks |
| `GET` | `/api/v1/curriculum/tracks/{track_id}` | `curriculum` | Get Track Detail |
| `GET` | `/api/v1/dashboard/study-comparison` | `dashboard` | Get Study Comparison |
| `GET` | `/api/v1/dashboard/summary` | `dashboard` | Get Dashboard Summary |
| `GET` | `/api/v1/documents` | `documents` | List Documents |
| `POST` | `/api/v1/documents/link` | `documents` | Add Link Document |
| `PATCH` | `/api/v1/documents/notes/{note_id}` | `documents` | Update Document Note |
| `DELETE` | `/api/v1/documents/notes/{note_id}` | `documents` | Delete Document Note |
| `POST` | `/api/v1/documents/official-metadata` | `documents` | Set Official Metadata |
| `POST` | `/api/v1/documents/preview/link` | `documents` | Preview Link |
| `POST` | `/api/v1/documents/preview/youtube` | `documents` | Preview Youtube |
| `GET` | `/api/v1/documents/tags` | `documents` | List Document Tags |
| `POST` | `/api/v1/documents/upload` | `documents` | Upload Document |
| `POST` | `/api/v1/documents/versions` | `documents` | Publish Version |
| `GET` | `/api/v1/documents/versions` | `documents` | List Versions |
| `PATCH` | `/api/v1/documents/video-notes/{note_id}` | `documents` | Update Video Note |
| `DELETE` | `/api/v1/documents/video-notes/{note_id}` | `documents` | Delete Video Note |
| `GET` | `/api/v1/documents/videos` | `documents` | List Videos |
| `GET` | `/api/v1/documents/without-lecture-notes` | `documents` | List Without Lecture Notes |
| `GET` | `/api/v1/documents/{document_id}` | `documents` | Get Document |
| `DELETE` | `/api/v1/documents/{document_id}` | `documents` | Delete Document |
| `POST` | `/api/v1/documents/{document_id}/ai-summary` | `documents` | Get Document Ai Summary |
| `GET` | `/api/v1/documents/{document_id}/ai-summary` | `documents` | Get Document Ai Summary |
| `PATCH` | `/api/v1/documents/{document_id}/duration` | `documents` | Update Document Duration |
| `POST` | `/api/v1/documents/{document_id}/favorite` | `documents` | Toggle Favorite |
| `GET` | `/api/v1/documents/{document_id}/file` | `documents` | Serve Document File |
| `GET` | `/api/v1/documents/{document_id}/lecture-notes` | `documents` | Get Lecture Notes |
| `PUT` | `/api/v1/documents/{document_id}/lecture-notes` | `documents` | Save Lecture Notes |
| `POST` | `/api/v1/documents/{document_id}/lecture-notes/publish` | `documents` | Publish Lecture Notes |
| `GET` | `/api/v1/documents/{document_id}/lecture-notes/versions` | `documents` | List Lecture Note Versions |
| `POST` | `/api/v1/documents/{document_id}/lecture-notes/versions/{version_id}/restore` | `documents` | Restore Lecture Note Version |
| `GET` | `/api/v1/documents/{document_id}/notes` | `documents` | List Document Notes |
| `POST` | `/api/v1/documents/{document_id}/notes` | `documents` | Create Document Note |
| `GET` | `/api/v1/documents/{document_id}/outline` | `documents` | Get Document Outline |
| `GET` | `/api/v1/documents/{document_id}/player` | `documents` | Get Player Data |
| `GET` | `/api/v1/documents/{document_id}/processing` | `documents` | Get Document Processing State |
| `POST` | `/api/v1/documents/{document_id}/retry` | `documents` | Retry Document Processing |
| `POST` | `/api/v1/documents/{document_id}/retry-processing` | `documents` | Retry Document Processing |
| `GET` | `/api/v1/documents/{document_id}/search` | `documents` | Search In Document |
| `POST` | `/api/v1/documents/{document_id}/toggle-visibility` | `documents` | Toggle Visibility |
| `POST` | `/api/v1/documents/{document_id}/versions` | `documents` | Upload New Version |
| `POST` | `/api/v1/documents/{document_id}/video-notes` | `documents` | Create Video Note |
| `GET` | `/api/v1/essays` | `essays` | Get Assignments |
| `POST` | `/api/v1/essays/assignments` | `essays` | Post Create Assignment |
| `PUT` | `/api/v1/essays/assignments/{id}/rubric` | `essays` | Put Update Rubric |
| `POST` | `/api/v1/essays/attachments/lookup` | `essays` | Post Lookup Attachment |
| `GET` | `/api/v1/essays/attachments/{attachment_id}/file` | `essays` | Get Attachment File |
| `GET` | `/api/v1/essays/review-queue` | `essays` | Get Review Queue |
| `GET` | `/api/v1/essays/submissions/{id}` | `essays` | Get Submission Detail |
| `POST` | `/api/v1/essays/submissions/{id}/ai-feedback` | `essays` | Post Ai Feedback |
| `POST` | `/api/v1/essays/submissions/{id}/grade` | `essays` | Post Grade Submission |
| `POST` | `/api/v1/essays/submissions/{id}/reopen` | `essays` | Post Reopen Submission |
| `GET` | `/api/v1/essays/{id}` | `essays` | Get Assignment Detail |
| `POST` | `/api/v1/essays/{id}/attachments` | `essays` | Post Upload Attachment |
| `GET` | `/api/v1/essays/{id}/draft` | `essays` | Get Essay Draft |
| `PUT` | `/api/v1/essays/{id}/draft` | `essays` | Put Essay Draft |
| `DELETE` | `/api/v1/essays/{id}/draft` | `essays` | Delete Essay Draft |
| `GET` | `/api/v1/essays/{id}/my-submission` | `essays` | Get My Submission |
| `POST` | `/api/v1/essays/{id}/precheck` | `essays` | Post Essay Precheck |
| `GET` | `/api/v1/essays/{id}/submissions` | `essays` | Get Assignment Submissions |
| `POST` | `/api/v1/essays/{id}/submit` | `essays` | Post Submit Essay |
| `GET` | `/api/v1/flashcards/ai-batches` | `flashcards` | List Ai Batches |
| `POST` | `/api/v1/flashcards/ai-batches/accept` | `flashcards` | Accept Ai Batches |
| `POST` | `/api/v1/flashcards/ai-batches/generate` | `flashcards` | Generate Ai Batches |
| `GET` | `/api/v1/flashcards/cards` | `flashcards` | Search Cards |
| `PATCH` | `/api/v1/flashcards/cards/{card_id}` | `flashcards` | Update Card |
| `DELETE` | `/api/v1/flashcards/cards/{card_id}` | `flashcards` | Delete Card |
| `GET` | `/api/v1/flashcards/decks` | `flashcards` | List Decks |
| `POST` | `/api/v1/flashcards/decks` | `flashcards` | Create Deck |
| `GET` | `/api/v1/flashcards/decks/{deck_id}` | `flashcards` | Get Deck |
| `PATCH` | `/api/v1/flashcards/decks/{deck_id}` | `flashcards` | Update Deck |
| `DELETE` | `/api/v1/flashcards/decks/{deck_id}` | `flashcards` | Delete Deck |
| `GET` | `/api/v1/flashcards/decks/{deck_id}/cards` | `flashcards` | List Deck Cards |
| `POST` | `/api/v1/flashcards/decks/{deck_id}/cards` | `flashcards` | Create Card |
| `GET` | `/api/v1/flashcards/decks/{deck_id}/export` | `flashcards` | Export Csv |
| `POST` | `/api/v1/flashcards/decks/{deck_id}/import` | `flashcards` | Import Csv |
| `GET` | `/api/v1/flashcards/decks/{deck_id}/stats` | `flashcards` | Get Deck Stats |
| `GET` | `/api/v1/flashcards/due-summary` | `flashcards` | Get Due Summary |
| `GET` | `/api/v1/flashcards/overview` | `flashcards` | Get Overview |
| `GET` | `/api/v1/flashcards/preferences` | `flashcards` | Get Preferences |
| `PATCH` | `/api/v1/flashcards/preferences` | `flashcards` | Update Preferences |
| `POST` | `/api/v1/flashcards/reviews` | `flashcards` | Review Card |
| `POST` | `/api/v1/flashcards/sessions` | `flashcards` | Start Session |
| `GET` | `/api/v1/flashcards/sessions/{session_id}` | `flashcards` | Get Session |
| `POST` | `/api/v1/flashcards/sessions/{session_id}/finish` | `flashcards` | Finish Session |
| `POST` | `/api/v1/flashcards/sessions/{session_id}/undo` | `flashcards` | Undo Last Review |
| `POST` | `/api/v1/forum/answers` | `forum` | Create Answer Direct |
| `GET` | `/api/v1/forum/questions` | `forum` | List Questions |
| `POST` | `/api/v1/forum/questions` | `forum` | Create Question |
| `GET` | `/api/v1/forum/questions/{question_id}` | `forum` | Get Question |
| `DELETE` | `/api/v1/forum/questions/{question_id}` | `forum` | Delete Question |
| `PUT` | `/api/v1/forum/questions/{question_id}` | `forum` | Update Question |
| `POST` | `/api/v1/forum/questions/{question_id}/accept/{answer_id}` | `forum` | Accept Answer |
| `POST` | `/api/v1/forum/questions/{question_id}/ai-answer` | `forum` | Generate Ai Forum Answer |
| `POST` | `/api/v1/forum/questions/{question_id}/answers` | `forum` | Create Answer |
| `GET` | `/api/v1/forum/tags` | `forum` | List Tags |
| `POST` | `/api/v1/forum/vote` | `forum` | Vote |
| `POST` | `/api/v1/forum/votes` | `forum` | Vote |
| `GET` | `/api/v1/gamification/badges/me` | `gamification` | Get My Badges |
| `GET` | `/api/v1/gamification/heatmap/me` | `gamification` | Get My Heatmap |
| `GET` | `/api/v1/gamification/leaderboard` | `gamification` | Get Leaderboard |
| `PUT` | `/api/v1/gamification/leaderboard/anonymous` | `gamification` | Set Anonymity |
| `GET` | `/api/v1/gamification/ledger` | `gamification` | Get My Ledger |
| `GET` | `/api/v1/gamification/levels` | `gamification` | Get Levels |
| `GET` | `/api/v1/gamification/progress/me` | `gamification` | Get My Progress |
| `GET` | `/api/v1/gamification/quests/me` | `gamification` | Get My Quests |
| `POST` | `/api/v1/gamification/quests/{quest_id}/claim` | `gamification` | Claim Quest |
| `GET` | `/api/v1/gamification/rewards/me` | `gamification` | Get My Rewards |
| `GET` | `/api/v1/gamification/streak/me` | `gamification` | Get My Streak |
| `GET` | `/api/v1/groups` | `groups` | List Groups |
| `POST` | `/api/v1/groups` | `groups` | Create Group |
| `GET` | `/api/v1/groups/buddy-match` | `groups` | Get Buddy Match |
| `GET` | `/api/v1/groups/{group_id}` | `groups` | Get Group Detail |
| `POST` | `/api/v1/groups/{group_id}/join` | `groups` | Join Group |
| `POST` | `/api/v1/groups/{group_id}/leave` | `groups` | Leave Group |
| `POST` | `/api/v1/groups/{group_id}/messages` | `groups` | Send Message |
| `POST` | `/api/v1/judge/run` | `judge` | Post Run Code |
| `POST` | `/api/v1/judge/submit` | `judge` | Post Submit Code |
| `GET` | `/api/v1/knowledge-graph` | `knowledge-graph` | Get Knowledge Graph |
| `GET` | `/api/v1/knowledge-graph/concepts` | `knowledge-graph` | List Concepts |
| `POST` | `/api/v1/knowledge-graph/document-concepts` | `knowledge-graph` | Set Document Concepts |
| `GET` | `/api/v1/knowledge-graph/gaps` | `knowledge-graph` | Get Knowledge Gaps |
| `GET` | `/api/v1/knowledge-graph/nodes/{concept_id}` | `knowledge-graph` | Get Node Detail |
| `POST` | `/api/v1/learning-events` | `learning-events` | Emit Learning Event |
| `GET` | `/api/v1/learning-events` | `learning-events` | List Learning Events |
| `DELETE` | `/api/v1/learning-events` | `learning-events` | Clear Learning Events |
| `GET` | `/api/v1/majors` | `courses` | List Majors |
| `GET` | `/api/v1/me/header-stats` | `users` | Get My Header Stats |
| `GET` | `/api/v1/me/program` | `programs` | Get My Program |
| `POST` | `/api/v1/me/program` | `programs` | Enroll My Program |
| `GET` | `/api/v1/me/program/electives` | `programs` | Get My Electives |
| `PUT` | `/api/v1/me/program/electives` | `programs` | Update My Electives |
| `GET` | `/api/v1/me/program/progress` | `programs` | Get My Program Progress |
| `GET` | `/api/v1/notes` | `notes` | List Notes |
| `POST` | `/api/v1/notes` | `notes` | Create Note |
| `PATCH` | `/api/v1/notes/{note_id}` | `notes` | Update Note |
| `DELETE` | `/api/v1/notes/{note_id}` | `notes` | Delete Note |
| `GET` | `/api/v1/notifications` | `notifications` | List Notifications |
| `GET` | `/api/v1/notifications/preferences` | `notifications` | Get Notification Preferences |
| `PATCH` | `/api/v1/notifications/preferences` | `notifications` | Update Notification Preferences |
| `POST` | `/api/v1/notifications/read-all` | `notifications` | Mark All Notifications Read |
| `GET` | `/api/v1/notifications/summary` | `notifications` | Get Notifications Summary |
| `DELETE` | `/api/v1/notifications/{notification_id}` | `notifications` | Delete Notification |
| `PATCH` | `/api/v1/notifications/{notification_id}/read` | `notifications` | Mark Notification Read |
| `GET` | `/api/v1/personalization/advisor-context` | `personalization` | Get Advisor Learner Context |
| `POST` | `/api/v1/personalization/cat/next-question` | `personalization` | Get Next Cat Question |
| `GET` | `/api/v1/personalization/daily-quests` | `personalization` | Get Personalized Daily Quests |
| `GET` | `/api/v1/personalization/data/export` | `personalization` | Export My Personalization Data |
| `DELETE` | `/api/v1/personalization/data/reset` | `personalization` | Reset My Personalization Data |
| `GET` | `/api/v1/personalization/error-patterns` | `personalization` | Get My Error Patterns |
| `POST` | `/api/v1/personalization/errors/analyze-code` | `personalization` | Analyze And Record Code Errors |
| `GET` | `/api/v1/personalization/evaluation/summary` | `personalization` | Get Personalization Eval Summary |
| `GET` | `/api/v1/personalization/goals` | `personalization` | Get My Goals |
| `PUT` | `/api/v1/personalization/goals` | `personalization` | Upsert My Goal |
| `GET` | `/api/v1/personalization/interleaved-review` | `personalization` | Get Interleaved Review Session |
| `GET` | `/api/v1/personalization/modules/{module_code}/recommended-resources` | `personalization` | Get Recommended Resources |
| `GET` | `/api/v1/personalization/next-actions` | `personalization` | Get Next Best Actions |
| `GET` | `/api/v1/personalization/peer-benchmark` | `personalization` | Get Anonymous Peer Benchmark |
| `POST` | `/api/v1/personalization/plan/backward` | `personalization` | Preview Backward Plan |
| `GET` | `/api/v1/personalization/profile` | `personalization` | Get Personalization Profile |
| `GET` | `/api/v1/personalization/profile/concepts/{concept_id}/history` | `personalization` | Get Concept History |
| `POST` | `/api/v1/personalization/recommendations/{rec_id}/respond` | `personalization` | Respond To Recommendation |
| `POST` | `/api/v1/personalization/recompute` | `personalization` | Recompute My Profile |
| `POST` | `/api/v1/personalization/roadmap/proposals/{proposal_id}/respond` | `personalization` | Respond To Roadmap Proposal |
| `GET` | `/api/v1/personalization/roadmap/{enrollment_id}/proposals` | `personalization` | Get Roadmap Proposals |
| `POST` | `/api/v1/personalization/variants/generate` | `personalization` | Generate Verified Practice Variant |
| `GET` | `/api/v1/personalization/weekly-reflection` | `personalization` | Get Weekly Reflection |
| `POST` | `/api/v1/personalization/weekly-reflection` | `personalization` | Save Weekly Reflection |
| `GET` | `/api/v1/personalization/zpd-questions` | `personalization` | Get Zpd Recommended Questions |
| `POST` | `/api/v1/placement/attempts/{attempt_id}/next` | `placement` | Next Question |
| `PUT` | `/api/v1/placement/attempts/{attempt_id}/progress` | `placement` | Save Progress |
| `POST` | `/api/v1/placement/attempts/{attempt_id}/submit` | `placement` | Submit Attempt |
| `GET` | `/api/v1/placement/results` | `placement` | List Results |
| `POST` | `/api/v1/placement/sessions` | `placement` | Create Session |
| `POST` | `/api/v1/placement/sessions/{attempt_id}/submit` | `placement` | Submit Attempt |
| `GET` | `/api/v1/placement/tests` | `placement` | List Tests |
| `GET` | `/api/v1/placement/tests/{test_id}` | `placement` | Get Test |
| `GET` | `/api/v1/placement/tests/{test_id}/result` | `placement` | Get Test Result |
| `POST` | `/api/v1/placement/tests/{test_id}/start` | `placement` | Start Test |
| `GET` | `/api/v1/pomodoro/sessions` | `pomodoro` | List Sessions |
| `POST` | `/api/v1/pomodoro/sessions` | `pomodoro` | Record Session |
| `GET` | `/api/v1/pomodoro/settings` | `pomodoro` | Get Settings |
| `PUT` | `/api/v1/pomodoro/settings` | `pomodoro` | Update Settings |
| `PATCH` | `/api/v1/pomodoro/settings` | `pomodoro` | Update Settings |
| `GET` | `/api/v1/pomodoro/stats` | `pomodoro` | Get Summary |
| `GET` | `/api/v1/pomodoro/summary` | `pomodoro` | Get Summary |
| `GET` | `/api/v1/programs` | `programs` | List Programs |
| `GET` | `/api/v1/programs/{code}` | `programs` | Get Program Detail |
| `GET` | `/api/v1/programs/{code}/graph` | `programs` | Get Program Graph |
| `POST` | `/api/v1/quiz/attempts/{attempt_id}/abandon` | `quiz` | Abandon Attempt |
| `GET` | `/api/v1/quiz/attempts/{attempt_id}/result` | `quiz` | Get Attempt Result |
| `POST` | `/api/v1/quiz/attempts/{attempt_id}/submit` | `quiz` | Submit Attempt |
| `POST` | `/api/v1/quiz/attempts/{attempt_id}/to-flashcards` | `quiz` | Add Wrong To Flashcards |
| `GET` | `/api/v1/quiz/banks` | `quiz` | List Banks |
| `GET` | `/api/v1/quiz/banks/{bank_id}` | `quiz` | Get Bank |
| `DELETE` | `/api/v1/quiz/banks/{bank_id}` | `quiz` | Remove Bank |
| `PUT` | `/api/v1/quiz/drafts/{attempt_id}` | `quiz` | Save Draft |
| `GET` | `/api/v1/quiz/drafts/{attempt_id}` | `quiz` | Get Draft |
| `DELETE` | `/api/v1/quiz/drafts/{attempt_id}` | `quiz` | Clear Draft |
| `GET` | `/api/v1/quiz/exams` | `quiz` | List Exams |
| `GET` | `/api/v1/quiz/exams/{exam_id}` | `quiz` | Get Exam |
| `GET` | `/api/v1/quiz/history` | `quiz` | List History |
| `POST` | `/api/v1/quiz/practice` | `quiz` | Start Practice |
| `GET` | `/api/v1/quiz/quality-stats` | `quiz` | Get Question Quality Stats |
| `POST` | `/api/v1/quiz/questions` | `quiz` | Create Question |
| `GET` | `/api/v1/quiz/questions/ai-generated` | `quiz` | List Ai Generated Questions |
| `POST` | `/api/v1/quiz/questions/{question_id}/review` | `quiz` | Review Ai Question |
| `POST` | `/api/v1/quiz/review-list` | `quiz` | Add To Review List |
| `GET` | `/api/v1/quiz/review-list` | `quiz` | Get Review List |
| `POST` | `/api/v1/quiz/review-list/remove` | `quiz` | Remove From Review List |
| `POST` | `/api/v1/quiz/sessions` | `quiz` | Start Session |
| `GET` | `/api/v1/quiz/sessions/{attempt_id}` | `quiz` | Get Session |
| `GET` | `/api/v1/roadmap` | `roadmap` | List Paths |
| `POST` | `/api/v1/roadmap` | `roadmap` | Generate Path |
| `GET` | `/api/v1/roadmap/goals` | `roadmap` | List Goals |
| `GET` | `/api/v1/roadmap/me` | `roadmap` | List Paths |
| `GET` | `/api/v1/roadmap/paths` | `roadmap` | List Paths |
| `POST` | `/api/v1/roadmap/paths` | `roadmap` | Generate Path |
| `GET` | `/api/v1/roadmap/paths/active` | `roadmap` | Get Active Path |
| `POST` | `/api/v1/roadmap/paths/from-placement` | `roadmap` | Create From Placement |
| `GET` | `/api/v1/roadmap/paths/{path_id}` | `roadmap` | Get Path |
| `DELETE` | `/api/v1/roadmap/paths/{path_id}` | `roadmap` | Delete Path |
| `PATCH` | `/api/v1/roadmap/paths/{path_id}` | `roadmap` | Update Path Status |
| `POST` | `/api/v1/roadmap/paths/{path_id}/apply` | `roadmap` | Apply Suggestions |
| `PATCH` | `/api/v1/roadmap/paths/{path_id}/items/{item_id}` | `roadmap` | Toggle Item |
| `POST` | `/api/v1/roadmap/paths/{path_id}/regenerate` | `roadmap` | Regenerate Path |
| `POST` | `/api/v1/roadmap/paths/{path_id}/reorder` | `roadmap` | Reorder Items |
| `POST` | `/api/v1/roadmap/paths/{path_id}/tune` | `roadmap` | Tune Path |
| `GET` | `/api/v1/roadmap/progress` | `roadmap` | Get Progress |
| `GET` | `/api/v1/search` | `search` | Search |
| `GET` | `/api/v1/search/history` | `search` | Get Search History |
| `DELETE` | `/api/v1/search/history` | `search` | Clear Search History |
| `GET` | `/api/v1/semesters` | `courses` | List Semesters |
| `GET` | `/api/v1/semesters/current` | `courses` | Get Current Semester |
| `GET` | `/api/v1/study/bookmarks` | `study` | List Bookmarks |
| `POST` | `/api/v1/study/bookmarks` | `study` | Create Bookmark |
| `PATCH` | `/api/v1/study/bookmarks/{bookmark_id}` | `study` | Update Bookmark |
| `DELETE` | `/api/v1/study/bookmarks/{bookmark_id}` | `study` | Delete Bookmark |
| `POST` | `/api/v1/study/complete/{resource_id}` | `study` | Complete |
| `POST` | `/api/v1/study/heartbeat` | `study` | Heartbeat |
| `POST` | `/api/v1/study/heartbeat/batch` | `study` | Heartbeat Batch |
| `GET` | `/api/v1/study/pomodoro/settings` | `study` | Pomodoro Settings |
| `PATCH` | `/api/v1/study/pomodoro/settings` | `study` | Update Pomodoro Settings |
| `GET` | `/api/v1/study/pomodoro/summary` | `study` | Pomodoro Summary |
| `POST` | `/api/v1/study/progress/{resource_id}` | `study` | Video Progress |
| `POST` | `/api/v1/study/reading/{resource_id}` | `study` | Reading Progress |
| `GET` | `/api/v1/study/resume-points` | `study` | Resume Points |
| `GET` | `/api/v1/study/sessions` | `study` | List Sessions |
| `POST` | `/api/v1/study/sessions` | `study` | Start Session |
| `GET` | `/api/v1/study/sessions/export.csv` | `study` | Export Csv |
| `POST` | `/api/v1/study/sessions/{session_id}/end` | `study` | End Session |
| `GET` | `/api/v1/study/stats` | `study` | Stats |
| `GET` | `/api/v1/study/summary` | `study` | Study Summary |
| `POST` | `/api/v1/surveys/sus` | `surveys` | Submit Sus Survey |
| `GET` | `/api/v1/surveys/sus/me` | `surveys` | Get My Sus Status |
| `GET` | `/api/v1/surveys/sus/summary` | `surveys` | Get Sus Summary |
| `POST` | `/api/v1/sus` | `surveys` | Submit Sus Survey |
| `GET` | `/api/v1/teacher/programs/{code}` | `programs` | Teacher Get Program |
| `PUT` | `/api/v1/teacher/programs/{code}/courses/{course_id}` | `programs` | Teacher Update Program Course |
| `GET` | `/api/v1/teacher/students` | `users` | List Teacher Students |
| `GET` | `/api/v1/teacher/students/export.csv` | `users` | Export Teacher Students Csv |
| `POST` | `/api/v1/teacher/students/notify` | `users` | Notify Teacher Students |
| `GET` | `/api/v1/teacher/students/{student_id}` | `users` | Get Teacher Student Detail |
| `GET` | `/api/v1/teachers/colleagues` | `teachers` | Get Teacher Colleagues |
| `GET` | `/api/v1/teachers/{user_id}/profile` | `users` | Get Teacher Profile |
| `GET` | `/api/v1/users` | `users` | List Users |
| `POST` | `/api/v1/users` | `users` | Create User |
| `POST` | `/api/v1/users/bulk-status` | `users` | Bulk Update Status |
| `GET` | `/api/v1/users/export.csv` | `users` | Export Users Csv |
| `PATCH` | `/api/v1/users/me` | `users` | Update Me |
| `GET` | `/api/v1/users/{user_id}` | `users` | Get User |
| `PATCH` | `/api/v1/users/{user_id}` | `users` | Update User |
| `DELETE` | `/api/v1/users/{user_id}` | `users` | Delete User |
| `GET` | `/api/v1/{full_path}` | `untagged` | Stub Any Get |
| `POST` | `/api/v1/{full_path}` | `untagged` | Stub Any Post |
| `PUT` | `/api/v1/{full_path}` | `untagged` | Stub Any Put |
| `PATCH` | `/api/v1/{full_path}` | `untagged` | Stub Any Patch |
| `DELETE` | `/api/v1/{full_path}` | `untagged` | Stub Any Delete |
| `GET` | `/health` | `untagged` | Health |
| `GET` | `/ready` | `untagged` | Ready |
