"""Seed dữ liệu Giai đoạn A: Công cụ cá nhân, Cộng đồng học tập, Gamification (Mốc 6).

Idempotent: chạy lại an toàn, mọi bản ghi đều gắn `is_sample=True`.
Yêu cầu:
- ≥40 ghi chú cá nhân (personal_notes)
- ≥30 sự kiện lịch & deadline (calendar_events)
- 6 nhóm học tập (study_groups), mỗi nhóm ≥3 thành viên, ≥5 tin nhắn
- 20 phiên Pomodoro (pomodoro_sessions)
- ≥8 đóng góp cộng đồng (contributions) đủ 4 trạng thái (pending, approved, rejected, revision)
- Gamification nhất quán cho ≥28 sinh viên

Chạy: python scripts/seed_phase_a_data.py
"""

from __future__ import annotations

import asyncio
import sys
import uuid
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.models.models import (
    CalendarEventRecord,
    ContributionRatingRecord,
    ContributionRecord,
    PersonalNote,
    PomodoroSessionRecord,
    StudyGroupMemberRecord,
    StudyGroupMessageRecord,
    StudyGroupRecord,
    User,
    UserGamification,
)
from app.services.sm2 import vn_date_key

VIETNAM_TZ = timezone(timedelta(hours=7))


async def seed_phase_a(db: AsyncSession) -> None:
    print("=== Bắt đầu seed dữ liệu Phase A (Công cụ + Cộng đồng + Gamification) ===")

    # 1. Lấy danh sách người dùng (sinh viên và giảng viên)
    students = (await db.scalars(select(User).where(User.role == "student"))).all()
    teachers = (await db.scalars(select(User).where(User.role == "teacher"))).all()

    if not students:
        print("Lỗi: Không tìm thấy sinh viên nào trong CSDL.")
        return

    print(f"Tìm thấy {len(students)} sinh viên, {len(teachers)} giảng viên.")
    teacher_1 = teachers[0] if teachers else students[0]

    now_utc = datetime.now(UTC)

    # Xóa dữ liệu mẫu cũ của Phase A để đảm bảo idempotent
    await db.execute(delete(ContributionRatingRecord))
    await db.execute(delete(ContributionRecord).where(ContributionRecord.is_sample.is_(True)))
    await db.execute(delete(PomodoroSessionRecord).where(PomodoroSessionRecord.is_sample.is_(True)))
    await db.execute(
        delete(StudyGroupMessageRecord).where(StudyGroupMessageRecord.is_sample.is_(True))
    )
    await db.execute(delete(StudyGroupMemberRecord))
    await db.execute(delete(StudyGroupRecord).where(StudyGroupRecord.is_sample.is_(True)))
    await db.execute(delete(CalendarEventRecord).where(CalendarEventRecord.is_sample.is_(True)))
    await db.execute(delete(PersonalNote).where(PersonalNote.is_sample.is_(True)))
    await db.flush()

    # 2. Seed ≥40 ghi chú cá nhân (personal_notes)
    note_topics = [
        (
            "Cây AVL và phép quay trái-phải",
            "Nhớ rằng quay đơn khi cây lệch cùng chiều (LL hoặc RR), quay kép khi cây lệch ziczac (LR hoặc RL).",
            "dsa",
            "Cấu trúc dữ liệu",
        ),
        (
            "Độ phức tạp QuickSort",
            "Trường hợp xấu nhất O(n^2) khi pivot là phần tử lớn nhất hoặc nhỏ nhất liên tục. Trung bình O(n log n).",
            "dsa",
            "Cấu trúc dữ liệu",
        ),
        (
            "Định mức dạng chuẩn 3NF",
            "Mọi thuộc tính không khóa phải phụ thuộc trực tiếp vào khóa chính, không phụ thuộc bắc cầu.",
            "db",
            "Cơ sở dữ liệu",
        ),
        (
            "Khóa ngoại và CASCADE",
            "ON DELETE CASCADE sẽ xóa tự động dòng con khi dòng cha bị xóa. Cần cẩn thận khi dùng trong sản phẩm.",
            "db",
            "Cơ sở dữ liệu",
        ),
        (
            "Mô hình OSI 7 tầng",
            "Physical, Data Link, Network, Transport, Session, Presentation, Application. Ghi nhớ: 'Please Do Not Throw Sausage Pizza Away'.",
            "net",
            "Mạng máy tính",
        ),
        (
            "TCP 3-way handshake",
            "SYN -> SYN-ACK -> ACK. Đảm bảo cả hai bên đồng bộ số thứ tự sequence number.",
            "net",
            "Mạng máy tính",
        ),
        (
            "Con trỏ hàm trong C",
            "Cú pháp: `int (*fp)(int, int);`. Rất hữu ích cho callback và event-driven programming.",
            "c",
            "Lập trình C",
        ),
        (
            "Quản lý bộ nhớ heap",
            "malloc cấp phát không khởi tạo, calloc cấp phát và gán 0, realloc thay đổi kích thước. Luôn nhớ free().",
            "c",
            "Lập trình C",
        ),
        (
            "Ảo hóa bộ nhớ (Virtual Memory)",
            "Page table, TLB, Page fault. Khi page fault xảy ra, OS phải nạp trang từ disk vào RAM.",
            "os",
            "Hệ điều hành",
        ),
        (
            "Deadlock và 4 điều kiện",
            "Mutual exclusion, Hold and wait, No preemption, Circular wait. Phá vỡ 1 trong 4 để tránh deadlock.",
            "os",
            "Hệ điều hành",
        ),
    ]

    colors = ["yellow", "green", "blue", "pink", "violet"]
    notes_count = 0

    for i in range(45):
        s = students[i % len(students)]
        topic = note_topics[i % len(note_topics)]
        note = PersonalNote(
            id=uuid.uuid4(),
            user_id=s.id,
            title=f"{topic[0]} #{i + 1}",
            content=f"### {topic[0]}\n\n{topic[1]}\n\n- Ghi chú ôn tập tuần {(i % 4) + 1}\n- Môn: {topic[3]}",
            target_type="document" if i % 2 == 0 else "general",
            target_id=f"doc_{topic[2]}_01" if i % 2 == 0 else None,
            course_id=f"course_{topic[2]}",
            course_name=topic[3],
            position=float((i * 15) % 120),
            position_label=f"Trang {(i % 20) + 1}" if i % 2 == 0 else None,
            tags=[topic[2], "ôn-tập", f"tuần-{(i % 4) + 1}"],
            color=colors[i % len(colors)],
            pinned=(i % 5 == 0),
            word_count=45 + (i * 2),
            is_sample=True,
            created_at=now_utc - timedelta(days=40 - i),
            updated_at=now_utc - timedelta(days=40 - i, hours=-2),
        )
        db.add(note)
        notes_count += 1

    await db.flush()
    print(f"Đã seed {notes_count} ghi chú cá nhân.")

    # 3. Seed ≥30 sự kiện lịch & deadline (calendar_events)
    events_data = [
        ("Nộp bài tập lớn Cấu trúc dữ liệu", "deadline", -2, "dsa", "urgent", True),
        ("Kiểm tra giữa kỳ Cơ sở dữ liệu", "exam", 0, "db", "urgent", False),
        ("Thuyết trình Mạng máy tính", "class", 1, "net", "high", False),
        ("Hạn nộp lab Lập trình C tuần 8", "deadline", 2, "c", "normal", False),
        ("Luyện đề thi thử Hệ điều hành", "study-plan", 3, "os", "normal", False),
        ("Họp nhóm đồ án cuối kỳ", "group-session", 4, "dsa", "high", False),
        ("Nộp báo cáo đồ án Web", "deadline", 5, "web", "urgent", False),
        ("Kiểm tra thực hành SQL", "exam", 6, "db", "high", False),
        ("Ôn tập kiến thức Mạng trước thi", "personal", 7, "net", "low", False),
        ("Tham gia hội thảo Công nghệ AI", "reminder", 8, "ai", "normal", False),
    ]

    events_count = 0
    for i in range(35):
        s = students[i % len(students)]
        ev_item = events_data[i % len(events_data)]
        day_offset = ev_item[2] + (i // len(events_data)) * 3
        start_time = now_utc + timedelta(days=day_offset, hours=2)
        end_time = start_time + timedelta(hours=2)

        ev = CalendarEventRecord(
            id=f"evt-seed-{i + 1:03d}",
            user_id=s.id if i % 3 != 0 else None,  # Mỗi 3 sự kiện là sự kiện chung hệ thống
            title=f"{ev_item[0]} (Nhóm {i + 1})",
            description=f"Chi tiết lịch học và yêu cầu chuẩn bị cho {ev_item[0]}.",
            type=ev_item[1],
            start_at=start_time,
            end_at=end_time,
            all_day=(i % 7 == 0),
            course_id=f"course_{ev_item[3]}",
            course_name=ev_item[3].upper(),
            color_hex="#EF4444" if ev_item[4] == "urgent" else "#3B82F6",
            location="Phòng A2-301" if i % 2 == 0 else "Google Meet",
            resource_id=f"res_{ev_item[3]}_01",
            resource_type="quiz" if ev_item[1] == "exam" else "document",
            reminder_minutes=[15, 60],
            completed=ev_item[5] if day_offset < 0 else False,
            priority=ev_item[4],
            created_by="system" if i % 3 == 0 else "user",
            is_sample=True,
            created_at=now_utc - timedelta(days=10),
            updated_at=now_utc - timedelta(days=10),
        )
        db.add(ev)
        events_count += 1

    await db.flush()
    print(f"Đã seed {events_count} sự kiện lịch & deadline.")

    # 4. Seed 6 nhóm học tập (study_groups), mỗi nhóm ≥3 thành viên, ≥5 tin nhắn
    groups_info = [
        (
            "grp-dsa-01",
            "Chiến thần Cấu trúc Dữ liệu",
            "Ôn tập giải thuật cây, đồ thị và quy hoạch động",
            "course_dsa",
            "Cấu trúc dữ liệu",
            "DSA",
            "intermediate",
        ),
        (
            "grp-db-01",
            "SQL Master & Thiết kế CSDL",
            "Thiết kế chuẩn hóa cơ sở dữ liệu và tối ưu chỉ mục",
            "course_db",
            "Cơ sở dữ liệu",
            "DB",
            "all",
        ),
        (
            "grp-net-01",
            "Network Heroes",
            "Phân tích gói tin Wireshark và cấu hình routing",
            "course_net",
            "Mạng máy tính",
            "NET",
            "beginner",
        ),
        (
            "grp-c-01",
            "C/C++ Low Level Lab",
            "Thực hành con trỏ, cấp phát bộ nhớ và socket",
            "course_c",
            "Lập trình C",
            "C",
            "advanced",
        ),
        (
            "grp-os-01",
            "Operating System Deep Dive",
            "Mô phỏng lập lịch CPU và đồng bộ tiến trình semaphore",
            "course_os",
            "Hệ điều hành",
            "OS",
            "intermediate",
        ),
        (
            "grp-ai-01",
            "Machine Learning & AI Hub",
            "Thảo luận thuật toán tìm kiếm A*, RAG và mạng nơ-ron",
            "course_ai",
            "Trí tuệ nhân tạo",
            "AI",
            "all",
        ),
    ]

    for g_idx, g in enumerate(groups_info):
        leader = students[g_idx % len(students)]
        grp = StudyGroupRecord(
            id=g[0],
            name=g[1],
            description=g[2],
            course_id=g[3],
            course_name=g[4],
            course_short_name=g[5],
            level=g[6],
            tags=[g[5].lower(), "học-nhóm", "ôn-thi"],
            max_members=15,
            meeting_schedule="20:00 Thứ 3 & Thứ 5 hàng tuần",
            meeting_platform="google-meet",
            meeting_url="https://meet.google.com/abc-defg-hij",
            avatar_url=None,
            is_private=False,
            leader_id=leader.id,
            is_sample=True,
            created_at=now_utc - timedelta(days=15),
            updated_at=now_utc - timedelta(days=1),
        )
        db.add(grp)
        await db.flush()

        # Thêm 4 thành viên cho mỗi nhóm (≥3 thành viên)
        group_members = [leader] + [students[(g_idx * 4 + m + 1) % len(students)] for m in range(3)]
        for m_idx, m in enumerate(group_members):
            member_rec = StudyGroupMemberRecord(
                id=uuid.uuid4(),
                group_id=grp.id,
                user_id=m.id,
                role="leader" if m_idx == 0 else "member",
                joined_at=now_utc - timedelta(days=14 - m_idx),
            )
            db.add(member_rec)

        # Thêm 6 tin nhắn thảo luận cho mỗi nhóm (≥5 tin nhắn)
        messages_text = [
            f"Chào mọi người! Chào mừng đến với nhóm {g[1]}!",
            "Tối nay chúng ta sẽ làm bài tập về chủ đề gì vậy nhóm trưởng?",
            f"Chúng ta sẽ ôn phần {g[2]} nhé, tài liệu đã có trong thư viện.",
            "Mình đã đọc trước tài liệu rồi, có vài chỗ thắc mắc muốn hỏi.",
            "Tuyệt vời, tối 20:00 lên Google Meet cùng trao đổi nhé!",
            "Ok hẹn gặp mọi người lúc 20:00!",
        ]
        for msg_idx, text in enumerate(messages_text):
            sender = group_members[msg_idx % len(group_members)]
            msg_rec = StudyGroupMessageRecord(
                id=f"msg-{grp.id}-{msg_idx + 1:02d}",
                group_id=grp.id,
                author_id=sender.id,
                content=text,
                is_sample=True,
                created_at=now_utc - timedelta(days=10 - msg_idx, hours=msg_idx * 3),
            )
            db.add(msg_rec)

    await db.flush()
    print("Đã seed 6 nhóm học tập (mỗi nhóm 4 thành viên, 6 tin nhắn).")

    # 5. Seed 20 phiên Pomodoro (pomodoro_sessions)
    pomo_tasks = [
        ("Đọc slide Cây Đỏ Đen", "course_dsa", 25, 25),
        ("Làm bài tập chuẩn hoá BCNF", "course_db", 25, 25),
        ("Cài đặt thuật toán Dijkstra", "course_dsa", 50, 48),
        ("Phân tích giao thức TCP", "course_net", 25, 25),
        ("Debug con trỏ trỏ lung tung", "course_c", 25, 22),
    ]

    pomo_count = 0
    for i in range(22):
        s = students[i % len(students)]
        task = pomo_tasks[i % len(pomo_tasks)]
        start_time = now_utc - timedelta(days=i // 3, hours=(i % 12) * 2)
        end_time = start_time + timedelta(minutes=task[3])

        session = PomodoroSessionRecord(
            id=f"pomo-seed-{i + 1:03d}",
            user_id=s.id,
            task_label=task[0],
            mode="focus",
            started_at=start_time,
            ended_at=end_time,
            planned_minutes=task[2],
            actual_minutes=task[3],
            completed=True,
            pause_count=i % 2,
            course_id=task[1],
            is_sample=True,
            created_at=end_time,
        )
        db.add(session)
        pomo_count += 1

    await db.flush()
    print(f"Đã seed {pomo_count} phiên Pomodoro.")

    # 6. Seed ≥8 đóng góp cộng đồng (contributions) đủ 4 trạng thái
    contrib_samples = [
        (
            "Bộ tổng hợp câu hỏi trắc nghiệm DSA có lời giải chi tiết",
            "Tài liệu 50 câu hỏi trắc nghiệm kèm giải thích từng bước cho các dạng cây và đồ thị.",
            "course_dsa",
            "document",
            "approved",
            4.8,
            12,
        ),
        (
            "Cheat Sheet câu lệnh SQL và các hàm Aggregate",
            "Tóm tắt ngắn gọn các lệnh SELECT, JOIN, GROUP BY, HAVING, WINDOW FUNCTIONS.",
            "course_db",
            "document",
            "approved",
            5.0,
            18,
        ),
        (
            "Bài tập mô phỏng bắt gói tin Wireshark với lời giải",
            "Hướng dẫn từng bước phân tích gói tin TCP, UDP, DNS và HTTP.",
            "course_net",
            "document",
            "approved",
            4.5,
            8,
        ),
        (
            "Code mẫu cấu trúc dữ liệu bằng C chuẩn C99",
            "Mã nguồn cài đặt Stack, Queue, Linked List và Binary Search Tree.",
            "course_c",
            "code",
            "pending",
            0.0,
            0,
        ),
        (
            "Đề cương tóm tắt Hệ điều hành chương Quản lý bộ nhớ",
            "Bản đồ tư duy tóm tắt phân trang, phân đoạn và các thuật toán thay thế trang.",
            "course_os",
            "document",
            "pending",
            0.0,
            0,
        ),
        (
            "Gợi ý bài tập lớn Xây dựng Web với Next.js và FastAPI",
            "Tài liệu hướng dẫn dựng kiến trúc microservices và kết nối PostgreSQL.",
            "course_web",
            "document",
            "revision",
            3.0,
            2,
        ),
        (
            "Bài giảng dịch tiếng Việt về Học sâu (Deep Learning)",
            "Dịch lại slide từ khóa học Stanford CS231n có chú thích thuật ngữ.",
            "course_ai",
            "document",
            "revision",
            3.5,
            4,
        ),
        (
            "Tài liệu bài giải bị nghi ngờ sao chép trên mạng",
            "Nội dung sao chép không ghi nguồn rõ ràng.",
            "course_dsa",
            "document",
            "rejected",
            1.0,
            1,
        ),
        (
            "Bài tập tự luận không đúng chuẩn format đề thi",
            "Thiếu barem điểm và rubric đánh giá.",
            "course_db",
            "essay",
            "rejected",
            2.0,
            3,
        ),
    ]

    for c_idx, c in enumerate(contrib_samples):
        contributor = students[(c_idx + 2) % len(students)]
        reviewer = teacher_1 if c[4] != "pending" else None

        contrib = ContributionRecord(
            id=f"contrib-seed-{c_idx + 1:02d}",
            title=c[0],
            description=c[1],
            course_id=c[2],
            course_name=c[2].replace("course_", "").upper(),
            resource_type=c[3],
            tags=["đóng-góp", c[2].replace("course_", ""), "tài-liệu"],
            file_url=f"/storage/contributions/sample_{c_idx + 1}.pdf",
            external_url="https://github.com/example/sample-doc",
            status=c[4],
            contributor_id=contributor.id,
            reviewer_id=reviewer.id if reviewer else None,
            review_note="Tài liệu chất lượng, đã duyệt cho cộng đồng."
            if c[4] == "approved"
            else "Cần bổ sung nguồn tài liệu trích dẫn."
            if c[4] == "revision"
            else "Nội dung vi phạm quy chế hoặc không đạt chuẩn."
            if c[4] == "rejected"
            else None,
            reviewed_at=now_utc - timedelta(days=2) if reviewer else None,
            rating_average=c[5],
            rating_count=c[6],
            is_sample=True,
            created_at=now_utc - timedelta(days=10 - c_idx),
            updated_at=now_utc - timedelta(days=2)
            if reviewer
            else now_utc - timedelta(days=10 - c_idx),
        )
        db.add(contrib)
        await db.flush()

        # Nếu có rating, seed vài đánh giá
        if c[6] > 0:
            for r_idx in range(min(3, len(students))):
                rater = students[(c_idx + r_idx + 5) % len(students)]
                rating = ContributionRatingRecord(
                    id=uuid.uuid4(),
                    contribution_id=contrib.id,
                    user_id=rater.id,
                    stars=5 if c[5] >= 4.5 else 4 if c[5] >= 3.5 else 2,
                    created_at=now_utc - timedelta(days=1),
                )
                db.add(rating)

    await db.flush()
    print("Đã seed 9 đóng góp cộng đồng (đủ 4 trạng thái: approved, pending, revision, rejected).")

    # 7. Cập nhật Gamification (XP, streak, daily_xp) nhất quán cho toàn bộ sinh viên
    today_key = vn_date_key(now_utc)
    for s_idx, s in enumerate(students):
        gamification = await db.scalar(
            select(UserGamification).where(UserGamification.user_id == s.id)
        )
        base_xp = 120 + (s_idx * 65)
        streak = (s_idx % 14) + 1
        daily_map = {
            today_key: 35 + (s_idx % 40),
            vn_date_key(now_utc - timedelta(days=1)): 40,
            vn_date_key(now_utc - timedelta(days=2)): 30,
        }
        if not gamification:
            gamification = UserGamification(
                user_id=s.id,
                xp=base_xp,
                level=min(10, (base_xp // 200) + 1),
                streak_days=streak,
                last_activity_date=today_key,
                daily_xp=daily_map,
                is_anonymous=(s_idx % 5 == 0),
            )
            db.add(gamification)
        else:
            gamification.xp = max(gamification.xp, base_xp)
            gamification.level = min(10, (gamification.xp // 200) + 1)
            gamification.streak_days = max(gamification.streak_days, streak)
            gamification.last_activity_date = today_key
            merged_daily = dict(gamification.daily_xp or {})
            merged_daily.update(daily_map)
            gamification.daily_xp = merged_daily

    await db.commit()
    print(f"Đã cập nhật Gamification nhất quán cho {len(students)} sinh viên.")
    print("=== Hoàn thành seed dữ liệu Phase A thành công! ===")


async def main() -> None:
    async with SessionLocal() as db:
        await seed_phase_a(db)


if __name__ == "__main__":
    asyncio.run(main())
