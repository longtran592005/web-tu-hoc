"""Bộ định tuyến hợp nhất của API v1 (thứ tự: thật → stub hợp đồng → thật B2a → catch-all).

Thứ tự xử lý:
  1. Endpoint thật (B1): auth, users, admin, courses, notifications.
  2. Stub 501: endpoint CÓ trong hợp đồng nhưng chưa triển khai (stubs_contract.py).
  3. Endpoint thật (B2a): documents — sau stub để stub tĩnh không bị route động che.
  4. Catch-all 404: đường dẫn NGOÀI hợp đồng (stubs.py) — không phải 501.
"""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    admin_restore,
    ai,
    analytics,
    auth,
    calendar,
    career,
    code,
    contributions,
    courses,
    curriculum,
    dashboard,
    documents,
    essays,
    fields,
    flashcards,
    forum,
    gamification,
    groups,
    knowledge_graph,
    learning_events,
    notes,
    notifications,
    placement,
    personalization,
    pomodoro,
    programs,
    quiz,
    roadmap,
    search,
    stubs,
    stubs_contract,
    study,
    surveys,
    users,
)

api_router = APIRouter()
# 1) Endpoint thật phạm vi B1 & B2a & B-FAST & TEACH-1 & ADAPT-1 & BIG-A.
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(admin.router)
api_router.include_router(admin_restore.router)
api_router.include_router(courses.router)
api_router.include_router(notifications.router)
api_router.include_router(documents.router)
api_router.include_router(study.router)
api_router.include_router(notes.router)
api_router.include_router(calendar.router)
api_router.include_router(groups.router)
api_router.include_router(pomodoro.router)
api_router.include_router(search.router)
api_router.include_router(contributions.router)
api_router.include_router(flashcards.router)
api_router.include_router(quiz.router)
api_router.include_router(dashboard.router)
api_router.include_router(ai.router)
api_router.include_router(forum.router)
api_router.include_router(gamification.router)
api_router.include_router(knowledge_graph.router)
api_router.include_router(placement.router)
api_router.include_router(personalization.router)
api_router.include_router(roadmap.router)
api_router.include_router(career.router)
api_router.include_router(learning_events.router)
api_router.include_router(code.router)
api_router.include_router(code.judge_router)
api_router.include_router(essays.router)
api_router.include_router(analytics.router)
api_router.include_router(analytics.teachers_colleagues_router)
api_router.include_router(surveys.router)
api_router.include_router(curriculum.router)
api_router.include_router(programs.router)
api_router.include_router(fields.router)

# 2) Stub 501 sinh từ hợp đồng cho các chức năng còn lại (RAG nâng cao, Judge0, essays, ...).
api_router.include_router(stubs_contract.router)

# 3) Catch-all cuối: đường dẫn NGOÀI hợp đồng → 404 (không phải 501).
api_router.include_router(stubs.router)
